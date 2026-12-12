'use client'

import Link from 'next/link'
import type { NavMenu } from '@/lib/nav-menu'
import { ArrowIcon } from '../icons'
import { currentItem } from './main-nav'
import { PostRow, Tile } from './nav-panel'
import type { NavPosts } from './use-nav-posts'

/**
 * The menu below 1200px: the same items, each panel folded into a section that opens in place.
 * The section of the current page starts open.
 */
export function MobileMenu({
  menu,
  pathname,
  posts,
  id,
  children,
}: {
  menu: NavMenu
  pathname: string
  posts: NavPosts
  id: string
  /** The language, theme and GitHub buttons, which the header hides on phones. */
  children: React.ReactNode
}) {
  const current = currentItem(menu.items, pathname)
  return (
    <div className="nav-drawer" id={id}>
      <nav aria-label={menu.label}>
        {menu.items.map((item) => {
          const panel = item.panel
          if (!panel) {
            return (
              <Link key={item.key} className="nav-drawer-link" href={item.href} aria-current={current === item.key ? 'page' : undefined}>
                {item.label}
              </Link>
            )
          }
          return (
            <details key={item.key} open={current === item.key || undefined}>
              <summary data-current={current === item.key || undefined}>
                {item.label}
                <svg viewBox="0 0 12 12" aria-hidden="true">
                  <path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </summary>
              <div className="nav-drawer-body">
                {panel.kind === 'why' && (
                  <>
                    <Tile tile={{ href: panel.lead.href, title: panel.lead.title, hint: panel.lead.hint, icon: 'spark' }} />
                    {panel.personas.map((tile) => (
                      <Tile key={tile.href} tile={tile} />
                    ))}
                    <p className="nav-label">{panel.compareTitle}</p>
                    <ul className="nav-rows">
                      {panel.compare.map((c) => (
                        <li key={c.href}>
                          <Link href={c.href}>
                            <span>
                              <span className="nav-vs">{panel.vs}</span> {c.label}
                            </span>
                            <ArrowIcon />
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
                {panel.kind === 'tiles' && panel.tiles.map((tile) => <Tile key={tile.href} tile={tile} />)}
                {panel.kind === 'blog' && Array.isArray(posts) && posts.map((post) => <PostRow key={post.href} post={post} />)}
                <Link className="nav-drawer-more" href={panel.foot.more.href}>
                  {panel.foot.more.label} <ArrowIcon />
                </Link>
              </div>
            </details>
          )
        })}
      </nav>
      <div className="nav-drawer-foot">{children}</div>
    </div>
  )
}
