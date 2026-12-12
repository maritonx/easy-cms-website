'use client'

import { useCallback, useRef, useState } from 'react'
import type { Locale } from '@/lib/cms'
import type { NavPost } from '@/lib/nav-menu'

/** null while loading (or not asked yet), 'error' when the request failed. */
export type NavPosts = NavPost[] | null | 'error'

/**
 * The Blog panel's posts, fetched once, the first time the menu is pointed at or opened: most
 * visits never open it, and a page built ahead of time still gets today's posts.
 */
export function useNavPosts(locale: Locale) {
  const [posts, setPosts] = useState<NavPosts>(null)
  const asked = useRef(false)
  const load = useCallback(() => {
    if (asked.current) return
    asked.current = true
    fetch(`/api/nav-posts?lang=${locale}`)
      .then((res) => (res.ok ? (res.json() as Promise<NavPost[]>) : Promise.reject(new Error(String(res.status)))))
      .then(setPosts, () => setPosts('error'))
  }, [locale])
  return { posts, load }
}
