'use client'

import { type KeyboardEvent, type ReactNode, useRef, useState } from 'react'

type Tab = { key: string; label: string; lead: string; strong: string; tail: string }

/**
 * The /why hero's editor: the config on the left, and on the right what it gives you (the admin,
 * typed queries, the database). The chosen tab lights the config lines it comes from; the lines
 * carry data-k, so the light is CSS. Arrow keys move between the tabs.
 */
export function ConfigEditor({
  file,
  label,
  tabs,
  panels,
}: {
  file: string
  label: string
  tabs: readonly Tab[]
  panels: Record<string, ReactNode>
}) {
  const [active, setActive] = useState(0)
  const refs = useRef<(HTMLButtonElement | null)[]>([])

  function onKey(e: KeyboardEvent, i: number) {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]
    if (!step) return
    e.preventDefault()
    const next = (i + step + tabs.length) % tabs.length
    setActive(next)
    refs.current[next]?.focus()
  }

  return (
    <div className="why3-ide" data-k={tabs[active].key}>
      <div className="why3-ide-code">
        <div className="why3-ide-files">
          <span className="on">easy-cms.config.ts</span>
          <span>app/posts/page.tsx</span>
        </div>
        <div className="why3-ide-src" dangerouslySetInnerHTML={{ __html: file }} />
      </div>
      <div className="why3-ide-out">
        <div role="tablist" aria-label={label}>
          {tabs.map((t, i) => (
            <button
              key={t.key}
              ref={(el) => {
                refs.current[i] = el
              }}
              type="button"
              role="tab"
              id={`why3-tab-${t.key}`}
              aria-controls={`why3-panel-${t.key}`}
              aria-selected={i === active}
              tabIndex={i === active ? 0 : -1}
              onClick={() => setActive(i)}
              onKeyDown={(e) => onKey(e, i)}
            >
              {t.label}
            </button>
          ))}
        </div>
        {tabs.map((t, i) => (
          <div key={t.key} role="tabpanel" id={`why3-panel-${t.key}`} aria-labelledby={`why3-tab-${t.key}`} hidden={i !== active}>
            <p className="why3-say">
              {t.lead} <b>{t.strong}</b>
              {t.tail}
            </p>
            {panels[t.key]}
          </div>
        ))}
      </div>
    </div>
  )
}
