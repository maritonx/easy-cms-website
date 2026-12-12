'use client'

import { useEffect, useRef, useState, type KeyboardEvent } from 'react'

export type AiDuoLabels = {
  you: string
  /** What you ask for in the first stage: the config it writes is `html`. */
  prompt: string
  /** The two tabs, each a title and what it runs on. */
  tabs: readonly [readonly [string, string], readonly [string, string]]
  tabsLabel: string
  writing: string
  added: string
  connected: string
  context: string
  /** The second stage: what you ask, and what each tool call gave back. */
  work: {
    ask: string
    /** The name the assistant looks for, as it would type it. */
    name: string
    customer: string
    booking: string
    saved: string
    same: string
    call: string
    notOffered: string
    blocked: string
  }
  pause: string
  play: string
}

/** The second stage's steps: you, three tool calls, and the one the key leaves out. */
const ITEMS = 5
const TYPE_STEP = 3
const TYPE_MS = 40
const LINE_MS = 160
const ITEM_MS = 1300
const HOLD = 3200

type Frame = { stage: 0 | 1; typed: number; lines: number; items: number; ms: number }

/** Every step of the loop: the request types in, the config's lines arrive, then the MCP session plays. */
function frames(prompt: number, lines: number): Frame[] {
  const out: Frame[] = []
  for (let k = 0; k < prompt; k += TYPE_STEP) out.push({ stage: 0, typed: k, lines: 0, items: 0, ms: TYPE_MS })
  for (let l = 0; l <= lines; l++) out.push({ stage: 0, typed: prompt, lines: l, items: 0, ms: l === lines ? HOLD : LINE_MS })
  for (let i = 1; i <= ITEMS; i++) out.push({ stage: 1, typed: prompt, lines, items: i, ms: i === ITEMS ? HOLD : ITEM_MS })
  return out
}

const PAUSE_ICON = <svg viewBox="0 0 12 12" fill="currentColor" aria-hidden="true"><rect x="2" y="1" width="3" height="10" rx="1" /><rect x="7" y="1" width="3" height="10" rx="1" /></svg>
const PLAY_ICON = <svg viewBox="0 0 12 12" fill="currentColor" aria-hidden="true"><path d="M3 1.5v9l7.5-4.5z" /></svg>
const CHECK = <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M2.5 6.5l2.5 2.5 4.5-6" /></svg>

/**
 * What an AI assistant does with Easy CMS, in two stages: it writes a collection into the config,
 * then, connected through MCP, works with the content only as far as its API key allows. Opens on
 * the finished config, moves on its own while in view, and holds still under reduced motion.
 */
export function AiDuo({ html, lines, labels }: { html: string; lines: number; labels: AiDuoLabels }) {
  const all = frames(labels.prompt.length, lines)
  const firstOf = (stage: 0 | 1) => all.findIndex((f) => f.stage === stage)
  const lastOf = (stage: 0 | 1) => all.findLastIndex((f) => f.stage === stage)
  // Starts on the written config: complete without JavaScript and for the first look.
  const [f, setF] = useState(() => lastOf(0))
  const [moved, setMoved] = useState(false)
  const [paused, setPaused] = useState(false)
  const [still, setStill] = useState(true)
  const root = useRef<HTMLDivElement>(null)
  const code = useRef<HTMLDivElement>(null)
  const tabs = useRef<(HTMLButtonElement | null)[]>([])
  const frame = all[f] ?? all[all.length - 1]!

  useEffect(() => {
    const el = root.current
    if (!el) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)')
    let seen = false
    const update = () => setStill(reduce.matches || !seen)
    const io = new IntersectionObserver(([en]) => {
      seen = !!en?.isIntersecting
      update()
    }, { threshold: 0.3 })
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
      setF((i) => (i + 1) % all.length)
    }, frame.ms)
    return () => clearTimeout(t)
  }, [f, still, paused, frame.ms, all.length])

  // The config comes highlighted from the server; hide the lines still to come and light the newest.
  useEffect(() => {
    code.current?.querySelectorAll<HTMLElement>('.line').forEach((el, i) => {
      el.classList.toggle('wait', moved && i >= frame.lines)
      el.classList.toggle('now', moved && frame.stage === 0 && i === frame.lines - 1 && frame.lines < lines)
    })
  }, [frame.lines, frame.stage, moved, lines])

  // A tab starts its stage again, or shows it whole when nothing moves.
  function show(stage: 0 | 1) {
    setMoved(true)
    setF(still || paused ? lastOf(stage) : firstOf(stage))
  }

  function onKey(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    const next = frame.stage === 0 ? 1 : 0
    show(next)
    tabs.current[next]?.focus()
  }

  const span = lastOf(frame.stage) - firstOf(frame.stage)
  const progress = span > 0 ? ((f - firstOf(frame.stage)) / span) * 100 : 100
  const shown = (i: number) => frame.stage === 1 && i < frame.items ? undefined : 'wait'
  const w = labels.work

  return (
    <div className={`ad${moved ? ' is-moving' : ''}${still || paused ? ' is-still' : ''}`} ref={root}>
      <div className="ad-rail" role="tablist" aria-label={labels.tabsLabel} onKeyDown={onKey}>
        {labels.tabs.map(([title, sub], k) => (
          <button
            key={title}
            ref={(el) => { tabs.current[k] = el }}
            type="button"
            role="tab"
            id={`ad-tab-${k}`}
            aria-controls={`ad-panel-${k}`}
            aria-selected={frame.stage === k}
            tabIndex={frame.stage === k ? 0 : -1}
            style={frame.stage === k ? { ['--prog' as string]: `${progress}%` } : undefined}
            onClick={() => show(k as 0 | 1)}
          >
            <b>{k + 1} · {title}</b>
            <span>{sub}</span>
          </button>
        ))}
      </div>
      <div className="ad-card">
        <div className="ad-in">
          <div className="ad-head">
            {/* eslint-disable-next-line @next/next/no-img-element -- a small static logo */}
            <img src="/logos/claude.svg" alt="" width={16} height={16} />
            <span className="ad-file">Claude Code · {frame.stage === 0 ? 'easy-cms.config.ts' : 'easy-cms (MCP)'}</span>
            <span className="ad-status">
              {frame.stage === 1 ? labels.connected : frame.lines >= lines ? labels.added : labels.writing}
            </span>
            <button
              type="button"
              className="ad-pause"
              aria-pressed={paused}
              aria-label={paused ? labels.play : labels.pause}
              title={paused ? labels.play : labels.pause}
              onClick={() => setPaused((p) => !p)}
            >
              {paused ? PLAY_ICON : PAUSE_ICON}
            </button>
          </div>

          <div className="ad-panel" role="tabpanel" id="ad-panel-0" aria-labelledby="ad-tab-0" hidden={frame.stage !== 0}>
            <div className="ad-ctx">
              <span>{labels.context}</span>
              <span className="ad-pill">{CHECK}llms.txt</span>
              <span className="ad-pill">{CHECK}defineConfig</span>
            </div>
            <div className="ad-ask">
              <small>{labels.you}</small>
              <span className="sr-only">{labels.prompt}</span>
              <span aria-hidden="true" className={frame.typed < labels.prompt.length ? 'ad-caret' : undefined}>
                {labels.prompt.slice(0, frame.typed)}
              </span>
            </div>
            <div className="ad-code" ref={code} dangerouslySetInnerHTML={{ __html: html }} />
          </div>

          <div className="ad-panel" role="tabpanel" id="ad-panel-1" aria-labelledby="ad-tab-1" hidden={frame.stage !== 1}>
            <div className="ad-key">
              <span>API key <b>front-desk-bot</b></span>
              <span className="ad-perm">bookings: read</span>
              <span className="ad-perm">create</span>
              <span className="ad-perm">update</span>
              <span className="ad-perm no">delete</span>
              <span className="ad-perm">customers: read</span>
            </div>
            <ol className="ad-steps">
              <li className={`you ${shown(0) ?? ''}`}>
                <div className="ad-msg"><small>{labels.you}</small>{w.ask}</div>
              </li>
              <li className={shown(1)}>
                <div className="ad-call">
                  <small>{w.call}</small>
                  <code><b>find_customers</b>({'{'} where: {'{'} name: {'{'} like: <i>&apos;{w.name}&apos;</i> {'}'} {'}'} {'}'})</code>
                  <div className="ad-res">→ <b>{w.customer}</b></div>
                </div>
              </li>
              <li className={shown(2)}>
                <div className="ad-call">
                  <small>{w.call}</small>
                  <code><b>find_bookings</b>({'{'} where: {'{'} customer: {'{'} equals: id {'}'} {'}'} {'}'})</code>
                  <div className="ad-res">→ <b>{w.booking}</b></div>
                </div>
              </li>
              <li className={shown(3)}>
                <div className="ad-call">
                  <small>{w.call}</small>
                  <code><b>update_bookings</b>({'{'} id, data: {'{'} startsAt {'}'} {'}'})</code>
                  <div className="ad-res">→ <b>{w.saved}</b> · {w.same}</div>
                </div>
              </li>
              <li className={`blocked ${shown(4) ?? ''}`}>
                <div className="ad-call">
                  <small>{w.notOffered}</small>
                  <code><b>delete_bookings</b></code>
                  <div className="ad-res">{w.blocked}</div>
                </div>
              </li>
            </ol>
          </div>
        </div>
      </div>
    </div>
  )
}
