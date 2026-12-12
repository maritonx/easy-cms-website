'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import type { NavMenu } from '@/lib/nav-menu'
import { DEMO_URL, GITHUB_URL, otherLanguagePath, TRY_ONLINE, VERSION } from '@/lib/site'
import { ArrowIcon, GitHubIcon, GlobeIcon, Logo } from './icons'
import { MainNav } from './nav/main-nav'
import { MobileMenu } from './nav/mobile-menu'
import { useNavPosts } from './nav/use-nav-posts'
import { SearchDialog } from './search-dialog'
import { ThemeToggle } from './theme-toggle'

/**
 * The header: the logo, the menu in a track in the middle, and the tools. At the top of a page it
 * has no background; once the page scrolls it becomes a floating capsule. Below 1200px the menu
 * folds behind a button; it closes on a new page and on Escape.
 */
export function SiteHeader({ menu }: { menu: NavMenu }) {
  const pathname = usePathname()
  const { locale } = menu
  const header = useRef<HTMLElement>(null)
  const { posts, load } = useNavPosts(locale)
  const [open, setOpen] = useState(false)
  const [shownFor, setShownFor] = useState(pathname)
  if (shownFor !== pathname) {
    setShownFor(pathname)
    setOpen(false)
  }
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open])
  // The capsule: an attribute set from the scroll position, without re-rendering the header.
  useEffect(() => {
    const onScroll = () => header.current?.toggleAttribute('data-stuck', window.scrollY > 8)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  const toggle = () => {
    if (!open) load()
    setOpen((o) => !o)
  }
  const other = locale === 'th' ? 'EN' : 'ไทย'
  const langLink = (
    <Link
      className="hdr-chip hdr-lang"
      href={otherLanguagePath(pathname)}
      hrefLang={locale === 'th' ? 'en' : 'th'}
      aria-label={locale === 'th' ? 'Read in English' : 'อ่านภาษาไทย'}
    >
      <GlobeIcon />
      <span>{other}</span>
    </Link>
  )
  const githubLink = (
    <a className="hdr-chip hdr-gh" href={GITHUB_URL} aria-label="GitHub">
      <GitHubIcon />
      <span>GitHub</span>
    </a>
  )
  return (
    <header className={`site-header${open ? ' open' : ''}`} ref={header}>
      <div className="hdr">
        <Link className="brand" href={locale === 'th' ? '/th' : '/'} aria-label="Easy CMS home">
          <Logo />
          Easy CMS <span className="ver">v{VERSION}</span>
        </Link>
        <MainNav menu={menu} pathname={pathname} posts={posts} loadPosts={load} />
        <div className="header-tools">
          <SearchDialog />
          <ThemeToggle />
          {langLink}
          {githubLink}
          {DEMO_URL && (
            <a className="hdr-cta" href={DEMO_URL} data-umami-event="open-studio" data-umami-event-from="nav">
              {TRY_ONLINE[locale]} <ArrowIcon />
            </a>
          )}
          <button
            type="button"
            className="menu-btn"
            aria-expanded={open}
            aria-controls="nav-drawer"
            aria-label={open ? menu.menu.close : menu.menu.open}
            onClick={toggle}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
              <path className="m1" d="M5 9.5h14" />
              <path className="m2" d="M5 14.5h14" />
            </svg>
          </button>
        </div>
        <MobileMenu menu={menu} pathname={pathname} posts={posts} id="nav-drawer">
          {langLink}
          <ThemeToggle />
          {githubLink}
        </MobileMenu>
      </div>
    </header>
  )
}
