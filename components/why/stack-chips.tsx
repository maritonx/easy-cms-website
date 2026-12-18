import type { CSSProperties } from 'react'

type Part = readonly [name: string, what: string, key: string, kind: 'bill' | 'build']

/** Each chip's trace: down from the chip, across, and down into its own pin on the connector. */
const traces = (count: number) =>
  Array.from({ length: count }, (_, i) => {
    const x = 100 + 200 * i
    const pin = 560 + 16 * i
    const turn = 26 + Math.abs((count - 1) / 2 - i) * 10
    return `M${x} 0 V ${turn} H ${pin} V 104`
  })

/**
 * The hero's six services as chips, each labelled with the config key that replaces it, wired
 * into one connector on the editor below. Decorative: the lede above says the same in words.
 * Each chip sends one pulse to the connector, twice, then the board is still (CSS only).
 */
export function StackChips({ parts, bill, build }: { parts: readonly Part[]; bill: string; build: string }) {
  const paths = traces(parts.length)
  return (
    <div className="why3-chips" aria-hidden="true">
      <div className="why3-crow">
        {parts.map(([name, , key, kind], i) => (
          <span key={key} className="why3-chip" style={{ '--i': i } as CSSProperties}>
            <code>{key}</code>
            <b>{name}</b>
            <i>{kind === 'bill' ? bill : build}</i>
          </span>
        ))}
      </div>
      <svg viewBox="0 0 1200 104" preserveAspectRatio="none">
        {paths.map((d) => (
          <path key={d} className="why3-trace" d={d} />
        ))}
        {paths.map((d, i) => (
          <path key={`p${d}`} className="why3-pulse" pathLength={100} style={{ '--i': i } as CSSProperties} d={d} />
        ))}
        {paths.map((d, i) => (
          <path key={`v${d}`} className="why3-via" d={`M${100 + 200 * i} 0 h0`} />
        ))}
      </svg>
      <div className="why3-bus">
        <span>easy-cms.config.ts</span>
      </div>
    </div>
  )
}
