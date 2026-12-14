import { useLayoutEffect, useRef, type ReactNode } from 'react'

interface Props<T extends string | number> {
  label: string
  /** One that isn't among the options fills none of them. */
  value: T
  /** Its third part turns a choice off. */
  options: (readonly [T, ReactNode, boolean?])[]
  onChange: (value: T) => void
  /** Taller, for the main choice on a page. */
  large?: boolean
  disabled?: boolean
  className?: string
}

/** A row of choices in one outlined pill; the filled one slides across to the choice made. */
export function PillTabs<T extends string | number>({ label, value, options, onChange, large = false, disabled = false, className = '' }: Props<T>) {
  const box = useRef<HTMLDivElement>(null)
  const placed = useRef(false)

  // Laid over the choice made, whatever its width. It slides only when the choice changes, not as it first shows or
  // as its width does (a resize, the font arriving).
  const place = (slide: boolean) => {
    const on = box.current?.querySelector<HTMLElement>('[aria-checked="true"]')
    const fill = box.current?.firstElementChild as HTMLElement | null
    if (!fill) return
    fill.style.visibility = on?.offsetWidth ? '' : 'hidden'
    if (!on?.offsetWidth) {
      placed.current = false
      return
    }
    fill.style.transitionDuration = slide && placed.current ? '' : '0s'
    fill.style.width = `${on.offsetWidth}px`
    fill.style.translate = `${on.offsetLeft}px 0`
    // A row wider than its place scrolls to the choice made.
    const row = box.current!
    if (row.scrollWidth > row.clientWidth) row.scrollLeft = on.offsetLeft - (row.clientWidth - on.offsetWidth) / 2
    placed.current = true
  }
  useLayoutEffect(() => place(true), [value])
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const sizes = new ResizeObserver(() => place(false))
    for (const part of [el, ...el.querySelectorAll('button')]) sizes.observe(part)
    return () => sizes.disconnect()
  }, [options.length])

  return (
    <div ref={box} className={`pill-tabs ${large ? 'large' : ''} ${className}`} role="radiogroup" aria-label={label}>
      <span className="pill-tabs-on" aria-hidden />
      {options.map(([v, text, off = false]) => (
        <button key={String(v)} type="button" role="radio" aria-checked={v === value} disabled={disabled || off} onClick={() => onChange(v)}>
          {text}
        </button>
      ))}
    </div>
  )
}
