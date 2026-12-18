'use client'

import Link from 'next/link'
import { type KeyboardEvent, useRef, useState } from 'react'
import { ArrowIcon } from '../icons'

type Item = { slug: string; name: string; vs: string; summary: string; href: string }

/**
 * The comparisons as a picker: one product at a time, its summary and a link to the whole page.
 * A vertical list beside the panel on wide screens, a row that scrolls on phones.
 */
export function ComparePicker({
  items,
  label,
  read,
  table,
}: {
  items: readonly Item[]
  label: string
  read: string
  table: { href: string; label: string }
}) {
  const [active, setActive] = useState(0)
  const refs = useRef<(HTMLButtonElement | null)[]>([])

  function onKey(e: KeyboardEvent, i: number) {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]
    if (!step) return
    e.preventDefault()
    const next = (i + step + items.length) % items.length
    setActive(next)
    refs.current[next]?.focus()
  }

  return (
    <div className="why3-picker">
      <div role="tablist" aria-label={label} aria-orientation="vertical">
        {items.map((c, i) => (
          <button
            key={c.slug}
            ref={(el) => {
              refs.current[i] = el
            }}
            type="button"
            role="tab"
            id={`why3-vs-${c.slug}`}
            aria-controls={`why3-vsp-${c.slug}`}
            aria-selected={i === active}
            tabIndex={i === active ? 0 : -1}
            onClick={() => setActive(i)}
            onKeyDown={(e) => onKey(e, i)}
          >
            {c.name}
          </button>
        ))}
      </div>
      {items.map((c, i) => (
        <div key={c.slug} role="tabpanel" id={`why3-vsp-${c.slug}`} aria-labelledby={`why3-vs-${c.slug}`} hidden={i !== active}>
          <h3>{c.vs}</h3>
          <p>{c.summary}</p>
          <div className="cta-row">
            <Link className="btn primary" href={c.href}>
              {read} <ArrowIcon />
            </Link>
            <Link className="btn" href={table.href}>
              {table.label}
            </Link>
          </div>
        </div>
      ))}
    </div>
  )
}
