'use client'

import { Fragment, useCallback, useEffect, useId, useRef, useState } from 'react'

export type CodeNote = {
  /** Index of the line the note explains. */
  line: number
  title: string
  text: React.ReactNode
}

export type CodeStep = {
  key: string
  title: string
  text: React.ReactNode
  file: string
  /** One highlighted line each, from the server: the inside of Shiki's `.line` span. */
  lines: string[]
  notes: CodeNote[]
  /** Short tags for what the file gives you. */
  gets: string[]
}

type Labels = { steps: string; notes: string; lines: string }

/**
 * The three files, one at a time. Marked lines carry a numbered note: beside the code on wide
 * screens, under its line on narrow ones (CSS picks which). Pointing at a note or its line lights both.
 */
export function CodeSteps({ steps, labels }: { steps: CodeStep[]; labels: Labels }) {
  const [active, setActive] = useState(0)
  const [notesOn, setNotesOn] = useState(true)
  const [hot, setHot] = useState<number | null>(null)
  const body = useRef<HTMLDivElement>(null)
  const tabs = useRef<(HTMLButtonElement | null)[]>([])
  const id = useId()
  const step = steps[active]!

  // Each side note starts level with its line, or just under the note above it.
  const place = useCallback(() => {
    const box = body.current
    if (!box) return
    const pre = box.querySelector<HTMLElement>('pre')
    if (pre) box.style.setProperty('--cf-w', `${pre.clientWidth}px`)
    let y = 0
    box.querySelectorAll<HTMLElement>('.cf-side .cf-note').forEach((note) => {
      const line = box.querySelector<HTMLElement>(`.line[data-note="${note.dataset.note}"]`)
      if (!line) return
      const top = Math.max(line.offsetTop - 6, y)
      note.style.top = `${top}px`
      y = top + note.offsetHeight + 8
    })
    box.querySelector<HTMLElement>('.cf-side')?.style.setProperty('min-height', `${y}px`)
  }, [])

  useEffect(() => {
    const box = body.current
    const pre = box?.querySelector<HTMLElement>('pre')
    if (!box || !pre) return
    // Code wider than the card fades at the edge still hidden, so it's clear it scrolls sideways.
    const edge = () => {
      pre.toggleAttribute('data-scrolls', pre.scrollWidth > pre.clientWidth + 1)
      pre.toggleAttribute('data-at-end', pre.scrollLeft + pre.clientWidth >= pre.scrollWidth - 1)
    }
    const update = () => {
      edge()
      place()
    }
    update()
    pre.scrollLeft = 0
    pre.addEventListener('scroll', edge, { passive: true })
    const observer = new ResizeObserver(update)
    observer.observe(box)
    document.fonts?.ready.then(update)
    return () => {
      pre.removeEventListener('scroll', edge)
      observer.disconnect()
    }
  }, [active, notesOn, place])

  const pick = (i: number) => {
    setActive(i)
    setHot(null)
  }
  // Arrow keys move along the steps, as in any tab list.
  const onKey = (e: React.KeyboardEvent) => {
    const move = { ArrowRight: 1, ArrowLeft: -1, Home: -active, End: steps.length - 1 - active }[e.key]
    if (move === undefined) return
    e.preventDefault()
    const next = (active + move + steps.length) % steps.length
    pick(next)
    tabs.current[next]?.focus()
  }

  const note = (n: CodeNote, i: number) => (
    <span
      className={`cf-note${hot === i ? ' on' : ''}`}
      data-note={i}
      onPointerEnter={() => setHot(i)}
      onPointerLeave={() => setHot(null)}
    >
      <span className="cf-pin" aria-hidden="true">{i + 1}</span>
      <span>
        <b>{n.title}</b> {n.text}
      </span>
    </span>
  )

  return (
    <div className="cf">
      <div className="cf-steps" role="tablist" aria-label={labels.steps} onKeyDown={onKey}>
        {steps.map((s, i) => (
          <button
            key={s.key}
            ref={(el) => {
              tabs.current[i] = el
            }}
            role="tab"
            id={`${id}-tab-${i}`}
            aria-selected={i === active}
            aria-controls={`${id}-panel`}
            tabIndex={i === active ? 0 : -1}
            onClick={() => pick(i)}
          >
            <span className="cf-n" aria-hidden="true">{i + 1}</span>
            <b>{s.title}</b>
            <small>{s.file}</small>
          </button>
        ))}
      </div>

      <div className={`cf-editor${notesOn ? '' : ' no-notes'}`} id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-tab-${active}`}>
        <div className="cf-bar">
          <span className="cf-dots" aria-hidden="true"><i /><i /><i /></span>
          <span className="cf-path">{step.file}</span>
          <button type="button" className="cf-switch" role="switch" aria-checked={notesOn} onClick={() => setNotesOn((on) => !on)}>
            <i aria-hidden="true" />
            {labels.notes}
          </button>
          <span className="cf-count">{step.lines.length} {labels.lines}</span>
        </div>
        <div className="cf-body" ref={body} key={step.key}>
          <pre className="shiki" tabIndex={0}>
            <code>
              {step.lines.map((html, n) => {
                const i = step.notes.findIndex((x) => x.line === n)
                const marked = i >= 0
                return (
                  <Fragment key={n}>
                    <span
                      className={`line${marked && hot === i ? ' on' : ''}`}
                      data-n={n + 1}
                      data-pin={marked ? i + 1 : undefined}
                      data-note={marked ? i : undefined}
                      onPointerEnter={marked ? () => setHot(i) : undefined}
                      onPointerLeave={marked ? () => setHot(null) : undefined}
                      dangerouslySetInnerHTML={{ __html: html }}
                    />
                    {marked && notesOn && note(step.notes[i]!, i)}
                  </Fragment>
                )
              })}
            </code>
          </pre>
          {notesOn && (
            <div className="cf-side">
              {step.notes.map((n, i) => (
                <Fragment key={i}>{note(n, i)}</Fragment>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="cf-gets">
        <span>{step.text}</span>
        <ul>
          {step.gets.map((g) => (
            <li key={g}>{g}</li>
          ))}
        </ul>
      </div>
    </div>
  )
}
