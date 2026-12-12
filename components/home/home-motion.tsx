'use client'

import { useEffect } from 'react'

/** Groups that rise into view one after another; each item waits a little longer than the last. */
const GROUPS = ['.levels > li', '.faq details', '.vs tbody tr', '.pf-row']

/**
 * The home page's motion, all of it optional: the page is complete without it, and nothing runs
 * under reduced motion. Elements already on screen when the page opens never wait for a reveal.
 */
export function HomeMotion() {
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const cleanups: (() => void)[] = []

    // A soft light follows the pointer across the hero.
    const follow = (el: HTMLElement, x: string, y: string) => {
      const move = (e: PointerEvent) => {
        const r = el.getBoundingClientRect()
        el.style.setProperty(x, `${e.clientX - r.left}px`)
        el.style.setProperty(y, `${e.clientY - r.top}px`)
      }
      el.addEventListener('pointermove', move)
      cleanups.push(() => el.removeEventListener('pointermove', move))
    }
    const heroSection = document.querySelector<HTMLElement>('.hero')
    if (heroSection) follow(heroSection, '--hx', '--hy')

    // Reveal what starts below the fold.
    const io = new IntersectionObserver(
      (entries) => {
        for (const en of entries) {
          if (en.isIntersecting) {
            en.target.classList.add('in')
            io.unobserve(en.target)
          }
        }
      },
      { rootMargin: '0px 0px -8% 0px' },
    )
    for (const sel of GROUPS) {
      document.querySelectorAll<HTMLElement>(sel).forEach((el, i) => {
        if (el.getBoundingClientRect().top < window.innerHeight) return
        el.classList.add('rv')
        el.style.setProperty('--d', `${(i % 6) * 60}ms`)
        io.observe(el)
      })
    }
    cleanups.push(() => io.disconnect())

    // The measured numbers count up once.
    const counts = new IntersectionObserver(
      (entries) => {
        for (const en of entries) {
          if (!en.isIntersecting) continue
          counts.unobserve(en.target)
          const node = en.target.firstChild
          // A number, then anything after it that stays as it is ("1,200+").
          const [, digits = '', rest = ''] = node?.textContent?.match(/^([\d,]+)(.*)$/) ?? []
          const end = Number(digits.replace(/,/g, ''))
          if (!node || !end) continue
          const t0 = performance.now()
          const tick = (t: number) => {
            const k = Math.min(1, (t - t0) / 900)
            node.textContent = Math.round(end * (1 - (1 - k) ** 3)).toLocaleString('en-US') + rest
            if (k < 1) requestAnimationFrame(tick)
          }
          requestAnimationFrame(tick)
        }
      },
      { threshold: 0.6 },
    )
    document.querySelectorAll('.proof dd').forEach((dd) => counts.observe(dd))
    cleanups.push(() => counts.disconnect())

    return () => cleanups.forEach((c) => c())
  }, [])
  return null
}
