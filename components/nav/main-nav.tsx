'use client'

import Link from 'next/link'
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import type { NavItem, NavMenu } from '@/lib/nav-menu'
import { PanelBody } from './nav-panel'
import type { NavPosts } from './use-nav-posts'

/** The item a path belongs to: /docs and /docs/…, not /docs-md. */
export const currentItem = (items: NavItem[], pathname: string) =>
  items.find((i) => pathname === i.match || pathname.startsWith(`${i.match}/`))?.key ?? null

/**
 * The menu on wide screens: a track of items with a highlight that slides to the item under the
 * pointer (or the open one, else the current page's), and a panel under four of them. A panel
 * opens on hover after a short wait, on click, and from the keyboard; it closes on Escape, on a
 * click outside, when focus leaves the menu and on a new page.
 */
export function MainNav({
  menu,
  pathname,
  posts,
  loadPosts,
}: {
  menu: NavMenu
  pathname: string
  posts: NavPosts
  loadPosts: () => void
}) {
  const [open, setOpen] = useState<string | null>(null)
  const [hot, setHot] = useState<string | null>(null)
  const [shownFor, setShownFor] = useState(pathname)
  if (shownFor !== pathname) {
    setShownFor(pathname)
    setOpen(null)
    setHot(null)
  }
  const id = useId()
  const nav = useRef<HTMLElement>(null)
  const track = useRef<HTMLDivElement>(null)
  const pill = useRef<HTMLSpanElement>(null)
  const triggers = useRef(new Map<string, HTMLElement>())
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const openedBy = useRef<'hover' | 'click'>('hover')
  const pillShown = useRef(false)

  const current = currentItem(menu.items, pathname)
  const target = hot ?? open ?? current

  // Moves the highlight by writing its style: no re-render for a measurement.
  useLayoutEffect(() => {
    const el = pill.current
    const box = track.current
    if (!el || !box) return
    const place = (instant: boolean) => {
      const trig = target ? triggers.current.get(target) : undefined
      if (!trig) {
        el.style.opacity = '0'
        pillShown.current = false
        return
      }
      const x = trig.getBoundingClientRect().left - box.getBoundingClientRect().left
      // The first time it shows it appears in place instead of sliding in from the edge.
      if (instant || !pillShown.current) el.style.transition = 'none'
      el.style.transform = `translateX(${x}px)`
      el.style.width = `${trig.offsetWidth}px`
      el.style.opacity = '1'
      void el.offsetWidth
      el.style.transition = ''
      pillShown.current = true
    }
    place(false)
    // The labels change width when the fonts arrive.
    const observer = new ResizeObserver(() => place(true))
    observer.observe(box)
    return () => observer.disconnect()
  }, [target])

  useEffect(() => {
    if (!open) return
    const onPointer = (e: PointerEvent) => {
      if (!nav.current?.contains(e.target as Node)) setOpen(null)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      triggers.current.get(open)?.focus()
      setOpen(null)
    }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  useEffect(() => () => clearTimeout(timer.current), [])

  const enter = (item: NavItem) => (e: React.PointerEvent) => {
    if (e.pointerType === 'touch') return
    clearTimeout(timer.current)
    setHot(item.key)
    loadPosts()
    if (!item.panel) {
      if (open) timer.current = setTimeout(() => setOpen(null), 80)
      return
    }
    // Across the bar with a panel open, the next one opens at once; the first waits a little,
    // so a pointer passing over the menu doesn't open anything.
    const openNow = () => {
      openedBy.current = 'hover'
      setOpen(item.key)
    }
    if (open) openNow()
    else timer.current = setTimeout(openNow, 100)
  }
  const leave = (e: React.PointerEvent) => {
    if (e.pointerType === 'touch') return
    clearTimeout(timer.current)
    if (openedBy.current === 'hover') timer.current = setTimeout(() => setOpen(null), 200)
  }
  const click = (key: string) => {
    clearTimeout(timer.current)
    loadPosts()
    // A click on a panel the pointer just opened keeps it open.
    if (open === key && openedBy.current === 'click') setOpen(null)
    else {
      openedBy.current = 'click'
      setOpen(key)
    }
  }

  return (
    <nav
      className="main-nav"
      ref={nav}
      aria-label={menu.label}
      onBlur={(e) => {
        if (nav.current?.contains(e.relatedTarget as Node)) return
        setOpen(null)
        setHot(null)
      }}
    >
      <div className="nav-track" ref={track} onPointerLeave={() => setHot(null)}>
        <span className="nav-pill" ref={pill} aria-hidden="true" />
        <ul>
          {menu.items.map((item) => {
            const ref = (el: HTMLElement | null) => {
              if (el) triggers.current.set(item.key, el)
              else triggers.current.delete(item.key)
            }
            const isCurrent = current === item.key
            if (!item.panel) {
              return (
                <li key={item.key} onPointerEnter={enter(item)} onPointerLeave={leave}>
                  <Link
                    className="nav-trigger"
                    href={item.href}
                    ref={ref}
                    aria-current={isCurrent ? 'page' : undefined}
                    onFocus={() => setHot(item.key)}
                  >
                    {item.label}
                  </Link>
                </li>
              )
            }
            const isOpen = open === item.key
            const panelId = `${id}-${item.key}`
            return (
              <li key={item.key} onPointerEnter={enter(item)} onPointerLeave={leave}>
                <button
                  type="button"
                  className="nav-trigger"
                  ref={ref}
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  data-current={isCurrent || undefined}
                  onClick={() => click(item.key)}
                  onFocus={() => setHot(item.key)}
                >
                  {item.label}
                  <svg className="nav-chev" viewBox="0 0 12 12" aria-hidden="true">
                    <path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>
                <div
                  className={`nav-panel nav-panel-${item.key}`}
                  id={panelId}
                  data-open={isOpen || undefined}
                  inert={!isOpen}
                  onClick={(e) => {
                    // A link to the page already open doesn't change the path: close anyway.
                    if ((e.target as Element).closest('a')) setOpen(null)
                  }}
                >
                  <PanelBody panel={item.panel} posts={posts} />
                </div>
              </li>
            )
          })}
        </ul>
      </div>
    </nav>
  )
}
