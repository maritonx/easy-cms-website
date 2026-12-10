'use client'

import { useSearchParams } from 'next/navigation'

const FILTERS = ['all', 'Release', 'Guide', 'Engineering', 'Community'] as const

type Card = { category: string; node: React.ReactNode }

/**
 * Category chips over the featured post and the server-rendered cards. The chosen category is in
 * the address (`?category=guide`), so going back from a post or sharing the link keeps it; the
 * featured post hides too when it is in another category.
 */
export function BlogList({
  featured,
  cards,
  labels,
  label,
}: {
  featured: Card
  cards: (Card & { id: string | number })[]
  labels: Record<(typeof FILTERS)[number], string>
  label: string
}) {
  const param = useSearchParams().get('category')
  const filter = FILTERS.find((value) => value !== 'all' && value.toLowerCase() === param) ?? 'all'
  const present = new Set([featured.category, ...cards.map((c) => c.category)])
  const matches = (c: Card) => filter === 'all' || c.category === filter
  const choices = FILTERS.filter((value) => value === 'all' || present.has(value))

  function choose(value: (typeof FILTERS)[number]) {
    const params = new URLSearchParams(window.location.search)
    if (value === 'all') params.delete('category')
    else params.set('category', value.toLowerCase())
    const query = params.toString()
    window.history.replaceState(null, '', `${window.location.pathname}${query ? `?${query}` : ''}`)
  }

  return (
    <>
      <div className="filters" role="group" aria-label={label}>
        {choices.map((value) => (
          <button key={value} type="button" aria-pressed={filter === value} onClick={() => choose(value)}>
            {labels[value]}
          </button>
        ))}
      </div>
      {matches(featured) && featured.node}
      {cards.some(matches) && (
        <div className="post-grid">
          {cards.filter(matches).map((c) => (
            <div key={c.id} style={{ display: 'grid' }}>{c.node}</div>
          ))}
        </div>
      )}
    </>
  )
}
