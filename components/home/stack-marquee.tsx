'use client'

import Link from 'next/link'
import { useState } from 'react'
import { type Brand, BrandLogo } from '../brand-logo'
import { ArrowIcon } from '../icons'

export type StackGroup = { label: string; items: { brand: Brand; href: string }[] }

/**
 * "Runs with": rows of logos that drift in opposite directions. Each row holds its groups twice, the
 * second copy inert and hidden from screen readers, so the loop has no seam. Pointing at a row,
 * focusing a logo or the pause button stops them; under reduced motion they stand still and wrap.
 */
export function StackMarquee({
  rows,
  labels,
}: {
  rows: StackGroup[][]
  labels: { label: string; hosts: string; hostsHref: string; pause: string; play: string }
}) {
  const [paused, setPaused] = useState(false)
  return (
    <>
      <div className="stack-head">
        <span className="label">{labels.label}</span>
        <Link className="proof-link" href={labels.hostsHref}>
          {labels.hosts} <ArrowIcon />
        </Link>
        <button
          type="button"
          className="marquee-pause"
          aria-pressed={paused}
          aria-label={paused ? labels.play : labels.pause}
          title={paused ? labels.play : labels.pause}
          onClick={() => setPaused((p) => !p)}
        >
          <svg viewBox="0 0 12 12" fill="currentColor" aria-hidden="true">
            {paused ? (
              <path d="M3 1.8v8.4a.6.6 0 0 0 .9.5l6.8-4.2a.6.6 0 0 0 0-1L3.9 1.3a.6.6 0 0 0-.9.5Z" />
            ) : (
              <>
                <rect x="2" y="1.5" width="2.6" height="9" rx="1" />
                <rect x="7.4" y="1.5" width="2.6" height="9" rx="1" />
              </>
            )}
          </svg>
        </button>
      </div>
      <div className="marquee" data-paused={paused || undefined}>
        {rows.map((groups, i) => (
          <div key={i} className={i % 2 ? 'marquee-row rev' : 'marquee-row'}>
            <Track groups={groups} />
            <Track groups={groups} copy />
          </div>
        ))}
      </div>
    </>
  )
}

function Track({ groups, copy = false }: { groups: StackGroup[]; copy?: boolean }) {
  return (
    <ul className="marquee-track" aria-hidden={copy || undefined} inert={copy || undefined}>
      {groups.map((g) => (
        <li key={g.label}>
          <span className="marquee-group">{g.label}</span>
          <ul>
            {g.items.map((it) => (
              <li key={it.brand}>
                <Link className="marquee-chip" href={it.href}>
                  <BrandLogo name={it.brand} label />
                </Link>
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  )
}
