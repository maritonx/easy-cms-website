'use client'

import { useRef, useState } from 'react'

/**
 * Phones: Easy CMS next to one other product at a time, picked here; the CSS hides the other
 * columns under `data-pick`. Wider screens show the whole table and no picker.
 */
export function ComparePick({ names, label, children }: { names: readonly string[]; label: string; children: React.ReactNode }) {
  const [pick, setPick] = useState(1)
  const buttons = useRef<(HTMLButtonElement | null)[]>([])

  function move(e: React.KeyboardEvent, i: number) {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
    if (!step) return
    e.preventDefault()
    const others = names.length - 1
    const next = ((i - 1 + step + others) % others) + 1
    setPick(next)
    buttons.current[next]?.focus()
  }

  return (
    <div className="vs-pick" data-pick={pick}>
      <div className="vs-chips" role="radiogroup" aria-label={label}>
        <span aria-hidden="true">{label}</span>
        {names.map((name, i) =>
          i === 0 ? null : (
            <button
              type="button"
              role="radio"
              key={name}
              aria-checked={i === pick}
              tabIndex={i === pick ? 0 : -1}
              ref={(el) => { buttons.current[i] = el }}
              onClick={() => setPick(i)}
              onKeyDown={(e) => move(e, i)}
            >
              {name}
            </button>
          ),
        )}
      </div>
      {children}
    </div>
  )
}
