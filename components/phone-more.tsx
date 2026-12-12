'use client'

import { useId, useState } from 'react'

/**
 * A block that phones show in part until asked: the CSS decides what a closed block hides, under
 * `.is-closed`, and shows the button (the block's last child, placed by `order`) only on phones.
 * Wider screens see everything.
 */
export function PhoneMore({
  className,
  more,
  less,
  children,
}: {
  className: string
  more: string
  less: string
  children: React.ReactNode
}) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <div className={`${className}${open ? '' : ' is-closed'}`} id={id}>
      {children}
      <button type="button" className="phone-more" aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)}>
        {open ? less : more}
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="m4 6 4 4 4-4" />
        </svg>
      </button>
    </div>
  )
}
