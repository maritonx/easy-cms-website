'use client'

import { useId, useRef, useState, type KeyboardEvent } from 'react'
import { CopyIcon } from '@/components/icons'
import { translateCommands } from '@/lib/docs/commands'
import { copyText, PACKAGE_MANAGERS, setPackageManager, usePackageManager } from '@/lib/package-manager'
import { DEMO_URL } from '@/lib/site'

/** Studio's ten templates (guide/studio.md), each started with `--template <id>`. */
export const APP_IDS = ['blog', 'company', 'shop', 'booking', 'crm', 'jobs', 'restaurant', 'courses', 'real-estate', 'saas'] as const
export type AppId = (typeof APP_IDS)[number]

export type AppPickerLabels = {
  label: string
  all: string
  tryIt: string
  /** Each template's name and what it shows, as a sentence in that language. */
  apps: Record<AppId, readonly [string, string]>
}

const ICONS: Record<AppId, string> = {
  blog: 'M4 4h16v16H4zM8 8h8M8 12h8M8 16h5',
  company: 'M3 21h18M5 21V7l7-4 7 4v14M9 9h1M14 9h1M9 13h1M14 13h1M10 21v-4h4v4',
  shop: 'M4 7h16l-1.5 12h-13zM9 7a3 3 0 0 1 6 0',
  booking: 'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM16 3v4M8 3v4M3 11h18M8 15h3',
  crm: 'M4 6h16M6 12h12M9 18h6',
  jobs: 'M5 7h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2zM9 7V5h6v2M3 13h18',
  restaurant: 'M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M17 3c-2 0-3 3-3 7h3v11',
  courses: 'M3 9l9-5 9 5-9 5zM7 11v5c3 2 7 2 10 0v-5',
  'real-estate': 'M3 11l9-7 9 7M5 10v10h14V10M10 20v-6h4v6',
  saas: 'M4.5 4h15A1.5 1.5 0 0 1 21 5.5v3a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 8.5v-3A1.5 1.5 0 0 1 4.5 4zM4.5 14h15a1.5 1.5 0 0 1 1.5 1.5v3a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5v-3A1.5 1.5 0 0 1 4.5 14zM7 7h.01M7 17h.01',
}

/** Getting started, "From a Studio template", for one template. */
const npmCommands = (id: AppId) => {
  const dir = `my-${id}`
  return `npm create easy-cms@latest -- ${dir} --template ${id}\ncd ${dir}\nnpm run seed\nnpm run dev`
}

/**
 * The final call to action's right side: pick one of Studio's templates and get the commands that
 * start a project from it, in the reader's package manager.
 */
export function AppPicker({
  labels,
  copyLabel,
  copiedLabel,
  from,
}: {
  labels: AppPickerLabels
  copyLabel: string
  copiedLabel: string
  from: string
}) {
  const pm = usePackageManager()
  const [app, setApp] = useState<AppId>('crm')
  const [copied, setCopied] = useState<string | null>(null)
  const bodyRef = useRef<HTMLDivElement>(null)
  const radios = useRef<Partial<Record<AppId, HTMLButtonElement | null>>>({})
  const labelId = useId()

  const lines = (translateCommands(npmCommands(app), pm) ?? npmCommands(app)).split('\n')
  const [name, shows] = labels.apps[app]
  const studio = DEMO_URL && `${DEMO_URL}/?template=${app}`

  async function copy() {
    const result = await copyText(lines.join('\n'), bodyRef.current)
    setCopied(result === 'Copied' ? copiedLabel : result)
    setTimeout(() => setCopied(null), 1600)
  }

  function onKeyDown(event: KeyboardEvent) {
    const step = ['ArrowRight', 'ArrowDown'].includes(event.key) ? 1 : ['ArrowLeft', 'ArrowUp'].includes(event.key) ? -1 : 0
    if (!step) return
    event.preventDefault()
    const next = APP_IDS[(APP_IDS.indexOf(app) + step + APP_IDS.length) % APP_IDS.length] as AppId
    setApp(next)
    radios.current[next]?.focus()
  }

  return (
    <div className="ap">
      <div className="ap-head">
        <span id={labelId}>{labels.label}</span>
        {DEMO_URL && (
          <a href={DEMO_URL} data-umami-event="open-studio" data-umami-event-from={from}>{labels.all}</a>
        )}
      </div>
      <div className="ap-apps" role="radiogroup" aria-labelledby={labelId} onKeyDown={onKeyDown}>
        {APP_IDS.map((id) => (
          <button
            key={id}
            ref={(el) => { radios.current[id] = el }}
            type="button"
            role="radio"
            aria-checked={id === app}
            tabIndex={id === app ? 0 : -1}
            onClick={() => setApp(id)}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d={ICONS[id]} />
            </svg>
            {labels.apps[id][0]}
          </button>
        ))}
      </div>
      <div className="installer ap-term">
        <div className="ap-bar">
          <div className="pm-tabs" role="tablist" aria-label="Package manager">
            {PACKAGE_MANAGERS.map((p) => (
              <button key={p} type="button" role="tab" aria-selected={p === pm} onClick={() => setPackageManager(p)}>
                {p}
              </button>
            ))}
          </div>
          <button
            className="copy-btn"
            type="button"
            onClick={copy}
            data-umami-event="copy-install"
            data-umami-event-from={from}
            data-umami-event-pm={pm}
            data-umami-event-template={app}
          >
            <CopyIcon />
            <span>{copied ?? copyLabel}</span>
          </button>
        </div>
        <div className="ap-lines" ref={bodyRef} key={`${app}-${pm}`}>
          {lines.map((line, i) => (
            <div key={i}>
              <span className="prompt" aria-hidden="true">$</span>
              <code>{line}</code>
            </div>
          ))}
        </div>
      </div>
      <p className="ap-shows" aria-live="polite">
        <span><b>{name}</b>: {shows}</span>
        {studio && (
          <a href={studio} data-umami-event="open-studio" data-umami-event-from={`${from}-${app}`}>
            {labels.tryIt} →
          </a>
        )}
      </p>
    </div>
  )
}
