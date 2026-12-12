'use client'

import { useEffect, useRef, useState } from 'react'

type Screen = 'posts' | 'login' | 'media' | 'dashboard'

export type HeroBuildLabels = {
  /** The badge on the config card. */
  live: string
  /** Around the window, one per config line from `db` to `jobs`; each jumps to its line. */
  chips: readonly [db: string, api: string, signIn: string, files: string, jobs: string]
  /** The chips' group, for screen readers: what pressing one does. */
  chipsLabel: string
  /** On the window, per line from `db` to the closing `})`: what the line gave you, and how. */
  captions: readonly (readonly [string, string])[]
  saved: string
  /** Which line is in, as `{n}` of `{total}` (a string, since it crosses to the client). */
  line: string
  pause: string
  play: string
}

/** The config's lines that bring up a screen of their own, by line number (0 is `export default …`). */
const SCREEN_AT: Record<number, Screen> = { 2: 'posts', 3: 'login', 4: 'media', 6: 'dashboard' }
const SCREENS: Screen[] = ['posts', 'login', 'media', 'dashboard']
/** The line each chip lights up on. */
const CHIP_AT = [1, 2, 3, 4, 5]
const LINES = 7
const LAST = LINES - 1
const TICK = 1500
const HOLD = 4500

/** The screen the window shows with the file up to line `n`: the last one brought up so far. */
const screenAt = (n: number) => Object.entries(SCREEN_AT).filter(([l]) => Number(l) <= n).pop()?.[1] as Screen | undefined

/**
 * The hero's picture: the admin in a tilted window, and the config that makes it. It opens finished,
 * then the file arrives line by line and each line with a screen of its own renders it in the window.
 * Holds still under reduced motion, off screen, or when paused.
 */
export function HeroBuild({ html, shots, alt, labels }: { html: string; shots: string; alt: string; labels: HeroBuildLabels }) {
  // The last line in, and the screen shown before it (it stays under the new one while that renders).
  const [{ n, from }, setPos] = useState<{ n: number; from?: Screen }>({ n: LAST })
  const go = (next: (n: number) => number) => setPos((p) => ({ n: next(p.n), from: screenAt(p.n) }))
  const [paused, setPaused] = useState(false)
  const [still, setStill] = useState(true)
  // Set once the loop has run, so the first finished view needs no render animation.
  const [moved, setMoved] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const code = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = root.current
    if (!el) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)')
    let seen = false
    const update = () => setStill(reduce.matches || !seen)
    const io = new IntersectionObserver(([en]) => {
      seen = !!en?.isIntersecting
      update()
    })
    io.observe(el)
    reduce.addEventListener('change', update)
    return () => {
      io.disconnect()
      reduce.removeEventListener('change', update)
    }
  }, [])

  useEffect(() => {
    if (still || paused) return
    const t = setTimeout(() => {
      setMoved(true)
      go((i) => (i >= LAST ? 0 : i + 1))
    }, n >= LAST ? HOLD : TICK)
    return () => clearTimeout(t)
  }, [n, still, paused])

  // A chip shows the file up to its line and holds there; play goes on from it.
  function jump(line: number) {
    setMoved(true)
    setPaused(true)
    go(() => line)
  }

  // The highlighted lines come from the server; show those typed so far and light the newest.
  useEffect(() => {
    code.current?.querySelectorAll<HTMLElement>('.line').forEach((el, i) => {
      el.classList.toggle('shown', i <= n)
      el.classList.toggle('now', moved && i === n && i > 0 && i < LAST)
    })
  }, [n, moved])

  const screen = screenAt(n)
  const caption = n > 0 ? labels.captions[n - 1] : undefined
  // Before the first screen line the window is empty, so nothing stays under it.
  const prev = moved && screen && from !== screen ? from : undefined

  return (
    <div className={`hb${moved ? ' is-moving' : ''}${still || paused ? ' is-still' : ''}`} ref={root}>
      <div className="hb-scene">
        <div className="window hb-window">
          <div className="window-bar">
            <div className="dots"><i /><i /><i /></div>
            <div className="url">localhost:3000<b>/admin</b></div>
          </div>
          <div className="hb-screens">
            {SCREENS.map((s) => (
              /* eslint-disable-next-line @next/next/no-img-element -- static screenshots of the admin */
              <img
                key={s}
                src={`/screenshots/${s === 'login' ? 'login-sso' : s}-${shots}-dark.webp`}
                alt={s === 'dashboard' ? alt : ''}
                width={1440}
                height={900}
                className={s === screen ? `on${moved ? ' render' : ''}` : s === prev ? 'prev' : undefined}
                fetchPriority={s === 'dashboard' ? 'high' : 'low'}
                decoding="async"
              />
            ))}
            {moved && screen && <span key={`edge-${screen}`} className="hb-edge" aria-hidden="true" />}
            {caption && (
              <span key={`cap-${n}`} className="hb-caption" aria-hidden="true">
                <i>→</i>
                {caption[0]} <small>{caption[1]}</small>
              </span>
            )}
          </div>
        </div>
      </div>
      <ul className="hb-chips" aria-label={labels.chipsLabel}>
        {labels.chips.map((c, k) => {
          const at = CHIP_AT[k] ?? 0
          return (
            <li key={c} data-k={k}>
              <button
                type="button"
                className={at === n || n >= LAST ? 'on' : at < n ? 'done' : undefined}
                aria-pressed={at === n}
                aria-controls="hb-config"
                onClick={() => jump(at)}
              >
                {c}
              </button>
            </li>
          )
        })}
      </ul>
      <div className="hb-cfg">
        <div className="hb-cfg-in">
          <div className="hb-head">
            <span className="hb-live">{labels.live}</span>
            <span className="hb-file">easy-cms.config.ts</span>
            <span className="hb-status">{n >= LAST ? labels.saved : labels.line.replace('{n}', String(n + 1)).replace('{total}', String(LINES))}</span>
            <button
              type="button"
              className="hb-pause"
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
          <div className="hb-code" id="hb-config" ref={code} dangerouslySetInnerHTML={{ __html: html }} />
        </div>
      </div>
    </div>
  )
}
