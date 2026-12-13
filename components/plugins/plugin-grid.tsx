'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'
import { ArrowIcon, FeatureIcon, SearchIcon } from '../icons'

export type PluginCard = {
  slug: string
  pkg: string
  group: string
  icon: string
  name: string
  summary: string
  experimental: boolean
  downloads: number | null
  href: string
}

type Sort = 'group' | 'name' | 'downloads'

export type PluginGridLabels = {
  all: string
  search: string
  none: string
  experimental: string
  stable: string
  downloads: string
  groups: string
  sort: string
  sortGroup: string
  sortName: string
  sortDownloads: string
  /** {n} is how many plugins show, {t} how many there are. */
  shown: string
  shownOf: string
}

/**
 * The plugins as one row each, with the search box and groups in a column beside them that stays
 * in view, and a sort. Without script every plugin shows by group, so the page works as plain links.
 */
export function PluginGrid({
  cards,
  groups,
  labels,
  locale,
}: {
  cards: PluginCard[]
  groups: { key: string; title: string; text: string }[]
  labels: PluginGridLabels
  locale: string
}) {
  const [group, setGroup] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<Sort>('group')
  const q = query.trim().toLowerCase()
  const shown = useMemo(() => {
    const list = cards.filter(
      (c) => (!group || c.group === group) && (!q || `${c.name} ${c.pkg} ${c.summary}`.toLowerCase().includes(q)),
    )
    if (sort === 'name') return [...list].sort((a, b) => a.name.localeCompare(b.name, locale))
    if (sort === 'downloads') return [...list].sort((a, b) => (b.downloads ?? -1) - (a.downloads ?? -1))
    return list
  }, [cards, group, q, sort, locale])
  const count = (shown.length === cards.length ? labels.shown : labels.shownOf)
    .replace('{n}', String(shown.length))
    .replace('{t}', String(cards.length))

  const row = (c: PluginCard) => (
    <li key={c.slug}>
      <Link className="pl-row" href={c.href}>
        <span className="pl-icon"><FeatureIcon name={c.icon} /></span>
        <div className="pl-row-main">
          <div className="pl-row-top">
            <h3>{c.name}</h3>
            <span className={`pl-status${c.experimental ? ' exp' : ''}`}>
              {c.experimental ? labels.experimental : labels.stable}
            </span>
            <code>{c.pkg}</code>
          </div>
          <p>{c.summary}</p>
        </div>
        <span className="pl-row-dl">
          {c.downloads !== null && (
            <>
              <b>{c.downloads.toLocaleString('en-US')}</b> <small>{labels.downloads}</small>
            </>
          )}
        </span>
        <ArrowIcon className="pl-row-go" />
      </Link>
    </li>
  )

  return (
    <div className="pl-catalog">
      <aside className="pl-side-nav">
        <div className="pl-search">
          <SearchIcon />
          <input
            type="search"
            placeholder={labels.search}
            aria-label={labels.search}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <div>
          <p className="pl-side-h" aria-hidden="true">{labels.groups}</p>
          <div className="pl-filter" role="group" aria-label={labels.groups}>
            <button type="button" aria-pressed={group === null} onClick={() => setGroup(null)}>
              {labels.all} <span>{cards.length}</span>
            </button>
            {groups.map((g) => (
              <button key={g.key} type="button" aria-pressed={group === g.key} onClick={() => setGroup(group === g.key ? null : g.key)}>
                {g.title} <span>{cards.filter((c) => c.group === g.key).length}</span>
              </button>
            ))}
          </div>
        </div>
      </aside>
      <div>
        <div className="pl-bar">
          <p className="pl-count" role="status">{count}</p>
          <label>
            {labels.sort}
            <select value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
              <option value="group">{labels.sortGroup}</option>
              <option value="name">{labels.sortName}</option>
              <option value="downloads">{labels.sortDownloads}</option>
            </select>
          </label>
        </div>
        {shown.length === 0 && <p className="pl-none">{labels.none}</p>}
        {sort === 'group' ? (
          groups.map((g) => {
            const inGroup = shown.filter((c) => c.group === g.key)
            if (inGroup.length === 0) return null
            return (
              <section className="pl-group" key={g.key} aria-labelledby={`pl-${g.key}`}>
                <div className="pl-group-head">
                  <h2 id={`pl-${g.key}`}>
                    {g.title} · {inGroup.length}
                  </h2>
                  <p>{g.text}</p>
                </div>
                <ul className="pl-rows">{inGroup.map(row)}</ul>
              </section>
            )
          })
        ) : (
          shown.length > 0 && <ul className="pl-rows pl-rows-flat">{shown.map(row)}</ul>
        )}
      </div>
    </div>
  )
}
