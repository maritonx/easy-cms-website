'use client'

import Link from 'next/link'
import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ArrowIcon, FeatureIcon } from '../icons'

export type BackendItem = {
  /** The feature's icon, also its id: key, shield, layout, db, media, api, clock, bolt, spark. */
  id: string
  group: string
  title: string
  text: React.ReactNode
  href: string
}

export type BackendDemoLabels = {
  email: string
  password: string
  signIn: string
  migration: string
  writeAi: string
  writtenByAi: string
  undo: string
}

export type BackendLabels = {
  hint: string
  /** How many features are on, as `{n}` of `{total}` (a string, since it crosses to the client). */
  count: string
  oneFile: string
  /** The config's lines, for screen readers: what pressing one does. */
  linesLabel: string
  /** Phones show one group of features at a time: the name of that choice. */
  groupsLabel: string
  pause: string
  play: string
  demo: BackendDemoLabels
}

/** The config key that turns each feature on, shown on its card. */
const KEYS: Record<string, string> = {
  key: 'auth.providers',
  shield: 'auth.roles',
  layout: 'admin',
  db: 'db',
  media: 'upload.storage',
  api: 'routes.api',
  clock: 'workflows',
  bolt: 'stateMachine',
  spark: 'aiPlugin()',
}
/** The cards whose demo is dark, like code. */
const DARK = new Set(['api', 'clock'])
const FILE = 'easy-cms.config.ts'
const TICK = 1500
const TOUR = 2800
const BOOT = 90
/** The wide layout, where the file sits in the middle and a trace can run to each card. */
const WIDE = '(min-width: 1061px)'
/** Phones: one group at a time and one card open, as an accordion. Matches the CSS. */
const NARROW = '(max-width: 640px)'

/**
 * One backend: the config in the middle and the nine features around it. Pointing at a line or a
 * card (or the tour, when nobody does) links the two with a trace through the gutters, and only that
 * card's demo moves; the others hold their last frame. The page is complete without any of it:
 * everything is shown from the start under reduced motion or when the section is already on screen.
 */
export function BackendCore({
  items,
  lines,
  pins,
  labels,
}: {
  items: BackendItem[]
  /** One highlighted line each, from the server: the inside of Shiki's `.line` span. */
  lines: string[]
  /** For each feature, the index of its line. */
  pins: Record<string, number>
  labels: BackendLabels
}) {
  const [active, setActive] = useState<string | null>(null)
  const [pinned, setPinned] = useState<string | null>(null)
  const [engaged, setEngaged] = useState(false)
  const [paused, setPaused] = useState(false)
  const [still, setStill] = useState(true)
  const [inView, setInView] = useState(false)
  /** Lines shown so far; all of them unless the file is still writing itself. */
  const [shown, setShown] = useState(lines.length)
  /** The linked card's demo frame, counted per card so a new card starts at its first frame. */
  const [tick, setTick] = useState<{ id: string | null; n: number }>({ id: null, n: 0 })
  const [trace, setTrace] = useState<{ id: string; d: string; a: [number, number]; b: [number, number] } | null>(null)
  const groups = useMemo(() => [...new Set(items.map((it) => it.group))], [items])
  const [group, setGroup] = useState(groups[0] ?? '')
  const [open, setOpen] = useState<string | null>(items[0]?.id ?? null)
  const [narrow, setNarrow] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const heads = useRef<Record<string, HTMLButtonElement | null>>({})
  const tabs = useRef<Record<string, HTMLButtonElement | null>>({})
  const cfg = useRef<HTMLDivElement>(null)
  const tiles = useRef<Record<string, HTMLAnchorElement | null>>({})
  const rows = useRef<Record<string, HTMLButtonElement | null>>({})
  // The features in the file's order, which the tour and the arrow keys follow.
  const order = useMemo(() => items.map((it) => it.id).sort((a, b) => (pins[a] ?? 0) - (pins[b] ?? 0)), [items, pins])
  // On a phone the open card is the linked one, whose demo moves.
  const lit = narrow ? open : active
  const booted = shown >= lines.length
  const moving = !still && !paused && inView

  // Visible or not, and reduced motion: the file writes itself once, the first time it comes into view.
  useEffect(() => {
    const el = root.current
    if (!el) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => setStill(reduce.matches)
    update()
    reduce.addEventListener('change', update)
    let started = reduce.matches || el.getBoundingClientRect().top < window.innerHeight
    let timer: ReturnType<typeof setInterval> | undefined
    if (!started) setShown(0)
    const io = new IntersectionObserver(
      ([en]) => {
        setInView(!!en?.isIntersecting)
        if (en?.isIntersecting && !started) {
          started = true
          timer = setInterval(() => setShown((n) => {
            if (n + 1 >= lines.length) clearInterval(timer)
            return n + 1
          }), BOOT)
        }
      },
      { threshold: 0.2 },
    )
    io.observe(el)
    return () => {
      io.disconnect()
      clearInterval(timer)
      reduce.removeEventListener('change', update)
    }
  }, [lines.length])

  useEffect(() => {
    const mq = window.matchMedia(NARROW)
    const update = () => setNarrow(mq.matches)
    update()
    mq.addEventListener('change', update)
    return () => mq.removeEventListener('change', update)
  }, [])
  const rest = narrow ? open : pinned

  // When nobody is pointing, the tour walks the lines one by one. Phones have no tour.
  useEffect(() => {
    if (narrow || !moving || !booted || pinned || engaged) return
    const t = setInterval(() => {
      setActive((a) => order[(order.indexOf(a ?? '') + 1) % order.length] ?? null)
    }, TOUR)
    return () => clearInterval(t)
  }, [narrow, moving, booted, pinned, engaged, order])

  // Only the linked card's demo moves, from its first frame.
  useEffect(() => {
    if (!moving || !lit) return
    const t = setInterval(() => setTick((k) => ({ id: lit, n: k.id === lit ? k.n + 1 : 1 })), TICK)
    return () => clearInterval(t)
  }, [moving, lit])
  const frame = tick.id === lit ? tick.n : 0

  // The trace: from the file's edge at the line, along the gutters, to the card's nearest edge.
  const draw = useCallback(() => {
    const hub = root.current
    const box = cfg.current
    const tile = active ? tiles.current[active] : null
    const row = active ? rows.current[active] : null
    if (!hub || !box || !tile || !row || !window.matchMedia(WIDE).matches) return setTrace(null)
    const H = hub.getBoundingClientRect()
    const rel = (el: Element) => {
      const r = el.getBoundingClientRect()
      return { l: r.left - H.left, r: r.right - H.left, t: r.top - H.top, b: r.bottom - H.top, cx: r.left - H.left + r.width / 2, cy: r.top - H.top + r.height / 2 }
    }
    const c = rel(box)
    const t = rel(tile)
    const y = rel(row).cy
    const gap = 7
    const left = t.cx < c.cx
    const ex = left ? c.l : c.r
    const gx = left ? c.l - gap : c.r + gap
    const tx = Math.min(Math.max(t.cx, t.l + 40), t.r - 40)
    let pts: [number, number][]
    if (t.b <= c.t + 1) pts = [[ex, y], [gx, y], [gx, c.t - gap], [tx, c.t - gap], [tx, t.b]]
    else if (t.t >= c.b - 1) pts = [[ex, y], [gx, y], [gx, c.b + gap], [tx, c.b + gap], [tx, t.t]]
    else {
      const ty = Math.min(Math.max(y, t.t + 30), t.b - 30)
      pts = [[ex, y], [gx, y], [gx, ty], [left ? t.r : t.l, ty]]
    }
    const b = pts[pts.length - 1]!
    // The card's edge lights where the trace lands.
    tile.style.setProperty('--mx', `${b[0] - t.l}px`)
    tile.style.setProperty('--my', `${b[1] - t.t}px`)
    setTrace({ id: active!, d: rounded(pts), a: pts[0]!, b })
  }, [active])

  useLayoutEffect(draw, [draw])
  useEffect(() => {
    const hub = root.current
    if (!hub) return
    const ro = new ResizeObserver(() => draw())
    ro.observe(hub)
    return () => ro.disconnect()
  }, [draw])

  // A soft light on every card's border follows the pointer.
  function spot(e: React.PointerEvent) {
    for (const [id, el] of Object.entries(tiles.current)) {
      if (!el || id === active) continue
      const r = el.getBoundingClientRect()
      el.style.setProperty('--mx', `${e.clientX - r.left}px`)
      el.style.setProperty('--my', `${e.clientY - r.top}px`)
    }
  }

  function pick(id: string) {
    if (narrow) {
      const g = items.find((it) => it.id === id)?.group
      if (g) setGroup(g)
      setOpen(id)
      requestAnimationFrame(() => heads.current[id]?.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'nearest' }))
      return
    }
    const next = pinned === id ? null : id
    setPinned(next)
    setActive(next ?? id)
    // Narrow screens have no trace: bring the card into view instead.
    if (next && !window.matchMedia(WIDE).matches) {
      tiles.current[next]?.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'nearest' })
    }
  }

  function choose(g: string) {
    setGroup(g)
    setOpen(items.find((it) => it.group === g)?.id ?? null)
  }

  /** The groups are a radio group: the arrow keys move between them and choose. */
  function moveGroup(e: React.KeyboardEvent, g: string) {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
    if (!step) return
    e.preventDefault()
    const next = groups[(groups.indexOf(g) + step + groups.length) % groups.length]
    if (!next) return
    choose(next)
    tabs.current[next]?.focus()
  }

  function move(e: React.KeyboardEvent, id: string) {
    const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0
    if (!step) return
    e.preventDefault()
    const next = order[(order.indexOf(id) + step + order.length) % order.length]
    if (next) rows.current[next]?.focus()
  }

  const on = items.filter((it) => (pins[it.id] ?? 0) < shown).length
  const hover = (id: string) => () => {
    if (booted) setActive(id)
  }

  return (
    <div
      className={`bc${booted ? '' : ' is-booting'}${moving ? '' : ' is-still'}`}
      ref={root}
      onPointerEnter={() => setEngaged(true)}
      onPointerLeave={() => {
        setEngaged(false)
        setActive(rest)
      }}
      onPointerMove={spot}
      onFocus={() => setEngaged(true)}
      onBlur={(e) => {
        if (e.currentTarget.contains(e.relatedTarget as Node | null)) return
        setEngaged(false)
        setActive(rest)
      }}
    >
      {trace && (
        <svg className="bc-trace" aria-hidden="true">
          <path className="bc-trace-base" d={trace.d} />
          <path className="bc-trace-glow" d={trace.d} pathLength={1} key={trace.id} id="bc-trace" />
          <circle className="bc-port" cx={trace.a[0]} cy={trace.a[1]} r={4} />
          <circle className="bc-port" cx={trace.b[0]} cy={trace.b[1]} r={4} />
          {moving && (
            <circle className="bc-spark" r={3.2} key={`s-${trace.id}`}>
              <animateMotion dur="1.4s" repeatCount="indefinite" calcMode="spline" keyTimes="0;1" keySplines=".4 0 .2 1">
                <mpath href="#bc-trace" />
              </animateMotion>
            </circle>
          )}
        </svg>
      )}

      <div className="bc-cfg" ref={cfg}>
        <div className="bc-cfg-bar">
          <span className="dots" aria-hidden="true"><i /><i /><i /></span>
          <b>{FILE}</b>
          <span className="bc-hint">{labels.hint}</span>
        </div>
        <div className="bc-code" role="group" aria-label={labels.linesLabel}>
          {lines.map((html, i) => {
            const id = Object.keys(pins).find((k) => pins[k] === i)
            const cls = `bc-line${i < shown ? ' in' : ''}${id && id === lit ? ' on' : ''}`
            const body = (
              <>
                <span className="bc-ln" aria-hidden="true">{i + 1}</span>
                <span dangerouslySetInnerHTML={{ __html: html || ' ' }} />
              </>
            )
            if (!id) return <div className={cls} key={i} aria-hidden="true">{body}</div>
            const item = items.find((it) => it.id === id)
            return (
              <button
                type="button"
                key={i}
                className={cls}
                ref={(el) => { rows.current[id] = el }}
                aria-pressed={pinned === id}
                aria-label={`${KEYS[id]}: ${item?.title ?? ''}`}
                onPointerEnter={hover(id)}
                onFocus={() => setActive(id)}
                onClick={() => pick(id)}
                onKeyDown={(e) => move(e, id)}
              >
                {body}
              </button>
            )
          })}
        </div>
        <div className="bc-cfg-foot">
          <span className="bc-live" aria-hidden="true" />
          <span>
            <b>{labels.count.replace('{n}', String(on)).replace('{total}', String(items.length))}</b>
            <span className="bc-wide"> · {labels.oneFile}</span>
          </span>
          {!still && (
            <button type="button" className="bc-pause" aria-pressed={paused} onClick={() => setPaused((p) => !p)}>
              <svg viewBox="0 0 12 12" fill="currentColor" aria-hidden="true">
                {paused ? <path d="M3 2v8l7-4z" /> : <path d="M3 2h2v8H3zM7 2h2v8H7z" />}
              </svg>
              {paused ? labels.play : labels.pause}
            </button>
          )}
        </div>
      </div>

      <div className="bc-groups" role="radiogroup" aria-label={labels.groupsLabel}>
        {groups.map((g) => (
          <button
            type="button"
            role="radio"
            key={g}
            aria-checked={g === group}
            tabIndex={g === group ? 0 : -1}
            ref={(el) => { tabs.current[g] = el }}
            onClick={() => choose(g)}
            onKeyDown={(e) => moveGroup(e, g)}
          >
            {g}
          </button>
        ))}
      </div>

      {items.map((it) => {
        const live = lit === it.id
        const off = (pins[it.id] ?? 0) >= shown
        const away = it.group !== group ? ' away' : ''
        const isOpen = open === it.id
        return (
          <Fragment key={it.id}>
          <button
            type="button"
            className={`bc-row${away}`}
            aria-expanded={isOpen}
            aria-controls={`bc-${it.id}`}
            ref={(el) => { heads.current[it.id] = el }}
            onClick={() => setOpen(isOpen ? null : it.id)}
          >
            <FeatureIcon name={it.id} />
            <span>{it.title}</span>
            <svg className="chev" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m4 6 4 4 4-4" /></svg>
          </button>
          <Link
            id={`bc-${it.id}`}
            href={it.href}
            className={`bc-tile${live ? ' linked' : ''}${off ? ' off' : ''}${away}${isOpen ? ' open' : ''}`}
            style={{ gridArea: it.id }}
            ref={(el) => { tiles.current[it.id] = el }}
            onPointerEnter={hover(it.id)}
            onFocus={() => setActive(it.id)}
          >
            <span className="bc-head">
              <span className="bc-group">{it.group}</span>
              <code className="bc-key">{KEYS[it.id]}</code>
            </span>
            <span className={`bc-demo${DARK.has(it.id) ? ' dark' : ''}`} aria-hidden="true">
              <Demo id={it.id} frame={live && moving ? frame : null} labels={labels.demo} />
            </span>
            <span className="bc-txt">
              <span className="bc-title">
                <FeatureIcon name={it.id} />
                <h3>{it.title}</h3>
                <span className="go" aria-hidden="true"><ArrowIcon /></span>
              </span>
              <span className="bc-text">{it.text}</span>
            </span>
          </Link>
          </Fragment>
        )
      })}
    </div>
  )
}

/** An orthogonal path with rounded corners. */
function rounded(pts: [number, number][], r = 8) {
  return pts
    .map(([x, y], i) => {
      if (i === 0) return `M${x},${y}`
      if (i === pts.length - 1) return `L${x},${y}`
      const [px, py] = pts[i - 1]!
      const [nx, ny] = pts[i + 1]!
      const d1 = Math.min(r, Math.hypot(x - px, y - py) / 2)
      const d2 = Math.min(r, Math.hypot(nx - x, ny - y) / 2)
      const ax = x - Math.sign(x - px) * d1
      const ay = y - Math.sign(y - py) * d1
      const bx = x + Math.sign(nx - x) * d2
      const by = y + Math.sign(ny - y) * d2
      return `L${ax},${ay} Q${x},${y} ${bx},${by}`
    })
    .join(' ')
}

const PROVIDERS = ['Password', 'Google', 'Microsoft', 'GitHub', 'OpenID Connect']
const ROLE_TICKS = [1, 1, 1, 1, 1, 1, 1, 0, 1, 0, 0, 0]
const STATES = ['draft', 'pending', 'approved', 'paid']
/** The guide's example: `submit` has the label, `approve` and `pay` show their names. */
const MOVES = ['Submit for approval', 'Approve', 'Pay', 'Pay', 'Pay']

/**
 * A card's small picture of the feature. `frame` counts up while the card is linked and moving;
 * `null` is its still picture.
 */
function Demo({ id, frame, labels }: { id: string; frame: number | null; labels: BackendDemoLabels }) {
  const f = frame ?? -1
  // Which of `n` is lit: `rest` when still.
  const at = (n: number, rest: number) => (frame === null ? rest : f % n)
  switch (id) {
    case 'key': {
      const lit = at(PROVIDERS.length, 1)
      return (
        <span className="d-signin">
          <span className="d-login">
            <i>{labels.email}</i>
            <i>{labels.password}</i>
            <i className="d-btn">{labels.signIn}</i>
          </span>
          <span className="d-pills">{PROVIDERS.map((p, i) => <span key={p} className={i === lit ? 'on' : undefined}>{p}</span>)}</span>
        </span>
      )
    }
    case 'shield': {
      const n = frame === null ? ROLE_TICKS.length : f % (ROLE_TICKS.length + 4)
      return (
        <table className="d-matrix">
          <thead><tr><th>Editor</th><th>read</th><th>create</th><th>change</th><th>delete</th></tr></thead>
          <tbody>
            {['title', 'body', 'price'].map((field, r) => (
              <tr key={field}>
                <td>{field}</td>
                {[0, 1, 2, 3].map((c) => {
                  const i = r * 4 + c
                  return <td key={c}><span className={i < n && ROLE_TICKS[i] ? 'box on' : 'box'} /></td>
                })}
              </tr>
            ))}
          </tbody>
        </table>
      )
    }
    case 'layout': {
      const dark = frame !== null && f % 4 >= 2
      const th = frame !== null && f % 2 === 1
      return (
        <span className={`d-admin${dark ? ' dark' : ''}`}>
          <span className="bar"><span>{th ? 'โพสต์' : 'Posts'}</span><b>{th ? 'TH' : 'EN'}</b></span>
          <span className="rows"><i /><i /><i /></span>
        </span>
      )
    }
    case 'db': {
      const k = frame === null ? 3 : f % 4
      const lit = at(3, 2)
      return (
        <span className="d-db">
          <span className="d-pills">{['SQLite', 'Turso', 'Postgres'].map((p, i) => <span key={p} className={i === lit ? 'on' : undefined}>{p}</span>)}</span>
          <span className="d-diff">
            fields: [<span className={k >= 1 ? 'add on' : 'add'}>+ {"{ name: 'slug', type: 'slug' }"},</span>]
            <span className={k >= 2 ? 'out on' : 'out'}>→ {labels.migration}</span>
          </span>
        </span>
      )
    }
    case 'media': {
      const lit = at(4, 1)
      return (
        <span className="d-media">
          <span className="d-sizes"><i /><i /><i /></span>
          <span className="d-pills col">{['Disk', 'S3', 'Cloudflare R2', 'Vercel Blob'].map((p, i) => <span key={p} className={i === lit ? 'on' : undefined}>{p}</span>)}</span>
        </span>
      )
    }
    case 'api': {
      const k = frame === null ? 0 : f % 3
      return (
        <span className="d-api">
          <span className="d-tabs">{['REST', 'GraphQL', 'Local API'].map((p, i) => <span key={p} className={i === k ? 'on' : undefined}>{p}</span>)}</span>
          <span className="d-req">
            {k === 0 && <><b>GET</b> /api/cms/posts?sort=-createdAt&amp;limit=20</>}
            {k === 1 && <><b>POST</b> /api/cms/graphql</>}
            {k === 2 && <>await cms.<b>find</b>(&apos;posts&apos;, {'{ limit: 10 }'})</>}
            <i className="caret" />
          </span>
        </span>
      )
    }
    case 'clock': {
      const k = frame === null ? 5 : f % 6
      const jobs: [string, number, string, string][] = [
        ['sync-crm', k >= 1 ? 100 : 30, k >= 1 ? 'done' : 'running', k >= 1 ? 'done' : ''],
        ['send-receipt', k >= 2 ? 100 : k >= 1 ? 40 : 0, k >= 2 ? 'done' : k >= 1 ? 'running' : 'waiting', k >= 2 ? 'done' : ''],
        ['sync-crm', k >= 5 ? 100 : k === 4 ? 55 : k === 3 ? 100 : k === 2 ? 45 : 0, k >= 5 ? 'done' : k === 4 ? 'retry 1' : k === 3 ? 'failed' : k === 2 ? 'running' : 'waiting', k >= 5 ? 'done' : k === 3 ? 'fail' : ''],
      ]
      return (
        <span className="d-jobs">
          {jobs.map(([name, w, st, cls], i) => (
            <span key={i} className={`job ${cls}`}>
              <span>{name}</span>
              <span className="track"><i style={{ width: `${w}%` }} /></span>
              <span className="st">{st}</span>
            </span>
          ))}
        </span>
      )
    }
    case 'bolt': {
      const k = frame === null ? 2 : f % 5
      const now = Math.min(k, 3)
      return (
        <span className="d-states">
          <span className="flow">
            {STATES.map((s, i) => <span key={s} className={i === now ? 'st on' : i < now ? 'st past' : 'st'}><i />{s}</span>)}
          </span>
          <span className="move">{MOVES[k]}</span>
        </span>
      )
    }
    case 'spark': {
      const k = frame === null ? 2 : f % 3
      const lit = at(3, 0)
      return (
        <span className="d-ai">
          <span className="alt">
            <span className="img" />
            <span className="field">{k === 0 ? <b className="d-btn">{labels.writeAi}</b> : k === 1 ? '…' : <><b>✦ {labels.writtenByAi}</b> · {labels.undo}</>}</span>
          </span>
          <span className="d-pills">
            {['Claude', 'GPT', 'Gemini'].map((p, i) => <span key={p} className={i === lit ? 'on' : undefined}>{p}</span>)}
            <span className="dash">MCP · preview</span>
          </span>
        </span>
      )
    }
    default:
      return null
  }
}
