'use client'

import Link from 'next/link'
import type { NavLink, NavPanel as Panel, NavPost, NavTile } from '@/lib/nav-menu'
import { ArrowIcon, FeatureIcon } from '../icons'
import type { NavPosts } from './use-nav-posts'

/** An icon tile: a title and a line under it. */
export function Tile({ tile }: { tile: NavTile }) {
  return (
    <Link className="nav-tile" href={tile.href}>
      <span className="nav-ico">
        <FeatureIcon name={tile.icon} />
      </span>
      <span className="nav-tile-text">
        <b>
          {tile.title}
          {tile.tag && <em className="nav-tag">{tile.tag}</em>}
        </b>
        <span>{tile.hint}</span>
      </span>
    </Link>
  )
}

/** A post's cover: its image, or the same terminal window as on /blog, its text at the prompt. */
function Cover({ post }: { post: NavPost }) {
  return (
    <span className="nav-cover" aria-hidden="true">
      {post.cover ? (
        // eslint-disable-next-line @next/next/no-img-element -- uploads are served by Easy CMS
        <img src={post.cover} alt="" loading="lazy" />
      ) : (
        <>
          <span className="term-bar">
            <i />
            <i />
            <i />
            <em>{post.coverLabel}</em>
          </span>
          <span className="term-line">{post.coverText}</span>
        </>
      )}
    </span>
  )
}

export function PostRow({ post }: { post: NavPost }) {
  return (
    <Link className="nav-post" href={post.href}>
      <Cover post={post} />
      <span>
        <b>{post.title}</b>
        <span className="nav-meta">{post.date}</span>
      </span>
    </Link>
  )
}

function Foot({ foot }: { foot: { text: NavLink | string; more: NavLink } }) {
  return (
    <div className="nav-foot">
      {typeof foot.text === 'string' ? <span>{foot.text}</span> : <Link href={foot.text.href}>{foot.text.label}</Link>}
      <Link className="nav-more" href={foot.more.href}>
        {foot.more.label} <ArrowIcon />
      </Link>
    </div>
  )
}

/** The newest post large, the next three beside it; placeholders while they load. */
function BlogBody({ panel, posts }: { panel: Extract<Panel, { kind: 'blog' }>; posts: NavPosts }) {
  if (posts === 'error') return null
  if (posts && posts.length === 0) return <p className="nav-empty">{panel.empty}</p>
  if (!posts) {
    return (
      <div className="nav-body nav-cols" aria-busy="true">
        <span className="nav-feature nav-skel" />
        <div>
          {[0, 1, 2].map((i) => (
            <span key={i} className="nav-post nav-skel-row">
              <span className="nav-cover nav-skel" />
              <span className="nav-skel-lines" />
            </span>
          ))}
        </div>
      </div>
    )
  }
  const [first, ...rest] = posts
  return (
    <div className="nav-body nav-cols">
      <Link className="nav-feature" href={first.href}>
        <Cover post={first} />
        <span className="nav-badge">{panel.latest}</span>
        <span className="nav-feature-text">
          <b>{first.title}</b>
          <span className="nav-meta">
            {first.date} · {first.read}
          </span>
        </span>
      </Link>
      <div>
        {rest.map((post) => (
          <PostRow key={post.href} post={post} />
        ))}
      </div>
    </div>
  )
}

/** A panel's contents on wide screens. */
export function PanelBody({ panel, posts }: { panel: Panel; posts: NavPosts }) {
  if (panel.kind === 'tiles') {
    return (
      <>
        <div className="nav-body nav-tiles">
          {panel.tiles.map((tile) => (
            <Tile key={tile.href} tile={tile} />
          ))}
        </div>
        <Foot foot={panel.foot} />
      </>
    )
  }
  if (panel.kind === 'blog') {
    return (
      <>
        <BlogBody panel={panel} posts={posts} />
        <Foot foot={panel.foot} />
      </>
    )
  }
  return (
    <>
      <div className="nav-body nav-cols">
        <div>
          <Link className="nav-lead" href={panel.lead.href}>
            <b>
              {panel.lead.title} <ArrowIcon />
            </b>
            <span>{panel.lead.hint}</span>
          </Link>
          <p className="nav-label">{panel.forTitle}</p>
          <div className="nav-tiles one">
            {panel.personas.map((tile) => (
              <Tile key={tile.href} tile={tile} />
            ))}
          </div>
        </div>
        <div>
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
        </div>
      </div>
      <Foot foot={panel.foot} />
    </>
  )
}
