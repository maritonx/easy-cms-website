'use client'

import { type KeyboardEvent, type ReactNode, useEffect, useRef, useState } from 'react'
import { tourHash } from '@/lib/why/tour'

export type TourStop = { id: string; n: string; title: string; caption: ReactNode; visual: ReactNode }

/**
 * The persona pages' hero: a tab per point, each showing that point's screenshot or code. Every
 * panel is rendered on the server; this only picks which one shows, from a click, the arrow keys
 * or the page's #see-<doc> hash.
 */
export function PersonaTour({ label, stops }: { label: string; stops: readonly TourStop[] }) {
  const [at, setAt] = useState(0)
  const tabs = useRef<(HTMLButtonElement | null)[]>([])

  useEffect(() => {
    const fromHash = () => {
      const i = stops.findIndex((s) => `#${tourHash(s.id)}` === window.location.hash)
      if (i >= 0) setAt(i)
    }
    fromHash()
    window.addEventListener('hashchange', fromHash)
    return () => window.removeEventListener('hashchange', fromHash)
  }, [stops])

  const onKey = (e: KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowLeft: -1, Home: -at, End: stops.length - 1 - at }[e.key]
    if (step === undefined) return
    e.preventDefault()
    const next = (at + step + stops.length) % stops.length
    setAt(next)
    tabs.current[next]?.focus()
  }

  return (
    <div className="pt-tour">
      <div className="pt-tabs" role="tablist" aria-label={label} onKeyDown={onKey}>
        {stops.map((s, i) => (
          <button
            key={s.id}
            ref={(el) => { tabs.current[i] = el }}
            id={tourHash(s.id)}
            type="button"
            role="tab"
            aria-selected={i === at}
            aria-controls={`${tourHash(s.id)}-panel`}
            tabIndex={i === at ? 0 : -1}
            onClick={() => setAt(i)}
          >
            <span aria-hidden="true">{s.n}</span>
            {s.title}
          </button>
        ))}
      </div>
      {stops.map((s, i) => (
        <div key={s.id} id={`${tourHash(s.id)}-panel`} className="pt-panel" role="tabpanel" aria-labelledby={tourHash(s.id)} hidden={i !== at}>
          {s.visual}
          <div className="pt-cap">{s.caption}</div>
        </div>
      ))}
    </div>
  )
}
