'use client'

import Link from 'next/link'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { type Brand, BrandLogo } from '../brand-logo'
import { ArrowIcon } from '../icons'

export type RuntimeOption = {
  key: string
  title: string
  uses: string
  /** The first is the runtime's own mark; the rest are what it runs with. */
  logos: readonly Brand[]
  /** The whole config for this host, highlighted on the server, its `db` and `upload` lines marked. */
  html: string
  command: string
  guide: string
}

type Labels = { core: string; count: string; guide: string; pause: string; play: string }

/** Where each host sits around the config on a wide screen, and the side its trace comes in from. */
const SIDE: Record<string, 'l' | 'r' | 'b'> = { vps: 'l', vercel: 'l', workers: 'r', docker: 'r', deno: 'b' }
const DWELL = 4500
const TYPE_MS = 20

/**
 * "One config. Every runtime.": the config in the middle, the hosts around it, a trace from it to
 * each. Picking a host (or waiting) swaps the config's db and upload lines and types its command.
 */
export function RuntimeCore({ options, labels }: { options: RuntimeOption[]; labels: Labels }) {
  const [active, setActive] = useState(0)
  const [paused, setPaused] = useState(false)
  // How much of which command has been typed so far.
  const [typed, setTyped] = useState({ command: '', n: 0 })
  const [paths, setPaths] = useState<string[]>([])
  const [still, setStill] = useState(true)
  // Bumped to wait another round while the pointer is over the map.
  const [tick, setTick] = useState(0)
  const map = useRef<HTMLDivElement>(null)
  const core = useRef<HTMLDivElement>(null)
  const nodes = useRef<(HTMLButtonElement | null)[]>([])
  const hover = useRef(false)
  const seen = useRef(false)

  // Motion only where it is welcome, and only while the section is on screen.
  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)')
    const el = map.current
    if (!el) return
    const io = new IntersectionObserver(([en]) => {
      seen.current = !!en?.isIntersecting
      setStill(reduce.matches || !seen.current)
    })
    io.observe(el)
    const onChange = () => setStill(reduce.matches || !seen.current)
    reduce.addEventListener('change', onChange)
    return () => {
      io.disconnect()
      reduce.removeEventListener('change', onChange)
    }
  }, [])

  // The next host after a while, unless paused, hovered or still.
  useEffect(() => {
    if (paused || still) return
    const t = setTimeout(() => {
      if (hover.current) setTick((n) => n + 1)
      else setActive((i) => (i + 1) % options.length)
    }, DWELL)
    return () => clearTimeout(t)
  }, [active, paused, still, tick, options.length])

  // The command, typed out.
  const command = options[active]?.command ?? ''
  useEffect(() => {
    if (still) return
    let n = 0
    const t = setInterval(() => {
      n += 1
      setTyped({ command, n })
      if (n >= command.length) clearInterval(t)
    }, TYPE_MS)
    return () => clearInterval(t)
  }, [command, still])
  const shown = still ? command : typed.command === command ? command.slice(0, typed.n) : ''

  // The traces, measured from where the cards actually are.
  const draw = useCallback(() => {
    const m = map.current
    const c = core.current
    if (!m || !c) return
    const box = m.getBoundingClientRect()
    const k = c.getBoundingClientRect()
    if (getComputedStyle(m).getPropertyValue('--traces').trim() !== '1') return setPaths([])
    const R = 12
    setPaths(
      options.map((o, i) => {
        const r = nodes.current[i]?.getBoundingClientRect()
        if (!r) return ''
        const side = SIDE[o.key] ?? 'b'
        if (side === 'b') {
          const x = k.left - box.left + k.width / 2
          return `M${x},${k.bottom - box.top} L${x},${r.top - box.top}`
        }
        const left = side === 'l'
        const sx = (left ? k.left : k.right) - box.left
        const ex = (left ? r.right : r.left) - box.left
        const ey = r.top - box.top + r.height / 2
        const mid = k.top - box.top + k.height / 2
        const sy = k.top - box.top + k.height * (ey < mid ? 0.3 : 0.7)
        if (Math.abs(ey - sy) < R * 2) return `M${sx},${sy} L${ex},${ey}`
        const mx = (sx + ex) / 2
        const d = left ? -1 : 1
        const v = ey > sy ? 1 : -1
        return `M${sx},${sy} L${mx - d * R},${sy} Q${mx},${sy} ${mx},${sy + v * R} L${mx},${ey - v * R} Q${mx},${ey} ${mx + d * R},${ey} L${ex},${ey}`
      }),
    )
  }, [options])

  useLayoutEffect(() => {
    draw()
    const ro = new ResizeObserver(draw)
    if (map.current) ro.observe(map.current)
    return () => ro.disconnect()
  }, [draw])

  function pick(i: number) {
    setActive(i)
    setPaused(true)
  }

  const current = options[active]

  return (
    <div
      className={`rt-map${still ? ' is-still' : ''}`}
      ref={map}
      onPointerEnter={() => (hover.current = true)}
      onPointerLeave={() => (hover.current = false)}
    >
      <svg className="rt-traces" aria-hidden="true">
        {paths.map((d, i) =>
          d ? (
            <g key={i} className={i === active ? 'on' : undefined}>
              <path id={`rt-trace-${i}`} d={d} />
              {!still &&
                [0, 1, 2].map((n) => (
                  <circle key={n} r="2.5">
                    <animateMotion dur="2.4s" repeatCount="indefinite" begin={`${-n * 0.8 - i * 0.3}s`}>
                      <mpath href={`#rt-trace-${i}`} />
                    </animateMotion>
                  </circle>
                ))}
            </g>
          ) : null,
        )}
      </svg>

      <div className="rt-core" ref={core}>
        <div className="rt-core-in">
          <div className="rt-core-head">
            <span className="rt-live">{labels.core}</span>
            <span className="rt-file">easy-cms.config.ts</span>
            <span className="rt-count">{labels.count}</span>
          </div>
          <div className="rt-code" id="rt-config">
            {options.map((o, i) => (
              <div
                key={o.key}
                className={`rt-pane${i === active ? ' on' : ''}`}
                aria-hidden={i !== active}
                dangerouslySetInnerHTML={{ __html: o.html }}
              />
            ))}
          </div>
          <div className="rt-core-foot">
            <div className="rt-cmd">
              <span aria-hidden="true">$</span>
              <code>{shown}</code>
            </div>
            <Link className="why-more" href={current?.guide ?? '#'}>
              {labels.guide} <ArrowIcon />
            </Link>
            <button
              type="button"
              className="rt-pause"
              aria-pressed={paused}
              aria-label={paused ? labels.play : labels.pause}
              title={paused ? labels.play : labels.pause}
              onClick={() => setPaused((p) => !p)}
            >
              {paused ? (
                <svg viewBox="0 0 12 12" fill="currentColor" aria-hidden="true"><path d="M3 1.5v9l7.5-4.5z" /></svg>
              ) : (
                <svg viewBox="0 0 12 12" fill="currentColor" aria-hidden="true"><rect x="2" y="1" width="3" height="10" rx="1" /><rect x="7" y="1" width="3" height="10" rx="1" /></svg>
              )}
            </button>
          </div>
        </div>
        <div className="rt-scan" aria-hidden="true" />
      </div>

      {/* Buttons that each show their host's config; on a wide screen they sit around it (grid areas in CSS). */}
      {options.map((o, i) => {
          const [mark, ...more] = o.logos
          return (
            <button
              key={o.key}
              ref={(el) => {
                nodes.current[i] = el
              }}
              type="button"
              className="rt-node"
              data-k={o.key}
              data-side={SIDE[o.key] ?? 'b'}
              aria-controls="rt-config"
              aria-pressed={i === active}
              onClick={() => pick(i)}
            >
              {mark && (
                <span className="rt-mark" aria-hidden="true">
                  {/* eslint-disable-next-line @next/next/no-img-element -- small static SVG */}
                  <img src={`/logos/${mark}.svg`} alt="" width={24} height={24} />
                </span>
              )}
              <b>{o.title}</b>
              <small>{o.uses}</small>
              {more.length > 0 && (
                <span className="rt-tags">
                  {more.map((b) => <BrandLogo key={b} name={b} label />)}
                </span>
              )}
              <span className="rt-port" aria-hidden="true" />
            </button>
          )
        })}

      {/* Phones: the hosts above are a row of marks, and the one picked is spelled out here. */}
      {current && (
        <div className="rt-pick" aria-hidden="true">
          <b>{current.title}</b>
          <small>{current.uses}</small>
          {current.logos.length > 1 && (
            <span className="rt-tags">
              {current.logos.slice(1).map((b) => <BrandLogo key={b} name={b} label />)}
            </span>
          )}
        </div>
      )}
    </div>
  )
}
