import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ScrollHandle } from './ScrollHandle'

/** A part of a card that scrolls by itself: its foot fades while there's more below, with a handle that stays. */
export function ScrollArea({ label, children }: { label: string; children: ReactNode }) {
  const area = useRef<HTMLDivElement>(null)
  const [more, setMore] = useState(false)
  useEffect(() => {
    const el = area.current
    if (!el) return
    const check = () => setMore(el.scrollHeight - el.clientHeight - el.scrollTop > 2)
    const sizes = new ResizeObserver(check)
    for (const part of [el, ...el.children]) sizes.observe(part)
    el.addEventListener('scroll', check, { passive: true })
    return () => {
      sizes.disconnect()
      el.removeEventListener('scroll', check)
    }
  }, [])
  return (
    <>
      <div ref={area} className={`scroll-area ${more ? 'more' : ''}`} tabIndex={0} role="region" aria-label={label}>
        {children}
      </div>
      <ScrollHandle target={area} inside />
    </>
  )
}
