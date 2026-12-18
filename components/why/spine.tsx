'use client'

import { useEffect, useRef, useState } from 'react'

type Shape = { d: string; x: number; y0: number; nodes: number[]; height: number }

const WIDE = '(min-width: 1240px)'

/**
 * One circuit trace down the left of /why, branching from the editor and touching each section
 * marked data-spine. It fills to the middle of the screen as the page scrolls, and a node lights
 * once its section is reached. Only where the page has a gutter for it (1240px and wider); decorative.
 */
export function WhySpine() {
  const svg = useRef<SVGSVGElement>(null)
  const fill = useRef<SVGLineElement>(null)
  const [shape, setShape] = useState<Shape | null>(null)

  useEffect(() => {
    const root = svg.current?.parentElement
    if (!root) return
    const wide = matchMedia(WIDE)

    function measure() {
      if (!root || !wide.matches) return setShape(null)
      const top = root.getBoundingClientRect().top
      const editor = root.querySelector('.why3-ide')?.getBoundingClientRect()
      if (!editor) return
      const x = Math.max(10, editor.left - 22)
      const y0 = editor.top - top + 60
      let d = `M${editor.left} ${y0} H ${x}`
      const nodes: number[] = []
      root.querySelectorAll('[data-spine]').forEach((el) => {
        const b = el.getBoundingClientRect()
        const y = b.top - top + b.height / 2
        d += ` V ${y} H ${b.left - 8} M ${x} ${y}`
        nodes.push(y)
      })
      setShape({ d, x, y0, nodes, height: root.scrollHeight })
    }

    measure()
    const resized = new ResizeObserver(measure)
    resized.observe(root)
    wide.addEventListener('change', measure)
    return () => {
      resized.disconnect()
      wide.removeEventListener('change', measure)
    }
  }, [])

  useEffect(() => {
    const el = svg.current
    if (!shape || !el) return
    const s = shape
    const svgEl = el
    let frame = 0
    function progress() {
      frame = 0
      const top = svgEl.getBoundingClientRect().top
      const end = s.nodes.at(-1) ?? s.y0
      const y = Math.max(s.y0, Math.min(end, innerHeight * 0.55 - top))
      fill.current?.setAttribute('y2', String(y))
      svgEl.querySelectorAll('circle').forEach((c, i) => c.classList.toggle('on', s.nodes[i] <= y + 1))
    }
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(progress)
    }
    progress()
    addEventListener('scroll', onScroll, { passive: true })
    return () => {
      removeEventListener('scroll', onScroll)
      cancelAnimationFrame(frame)
    }
  }, [shape])

  return (
    <svg ref={svg} className="why3-spine" aria-hidden="true" height={shape?.height ?? 0} style={shape ? { height: shape.height } : undefined}>
      {shape && (
        <>
          <path className="why3-spine-line" d={shape.d} />
          <line ref={fill} className="why3-spine-fill" x1={shape.x} y1={shape.y0} x2={shape.x} y2={shape.y0} />
          {shape.nodes.map((y) => (
            <circle key={y} cx={shape.x} cy={y} r={4} />
          ))}
        </>
      )}
    </svg>
  )
}
