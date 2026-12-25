// One choice as a chip that opens a short menu under it: the puzzle history's and rating's stretch of time, the openings' order.
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

/**
 * One choice (a stretch of time, unless `label` says otherwise), as a chip that opens a short menu under it (the gear
 * menu's rows): the one chosen ticked. Its right edge stays in line with the chip's.
 */
export function PeriodMenu<T extends string>({ label = 'When', value, options, onChange }: { label?: string; value: T; options: [T, string][]; onChange: (p: T) => void }) {
  const button = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const [at, setAt] = useState<{ top: number; right: number } | null>(null)
  useEffect(() => {
    if (!at) return
    menu.current?.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus({ preventScroll: true })
    const close = () => setAt(null)
    const onDown = (e: PointerEvent) => !menu.current?.contains(e.target as Node) && !button.current?.contains(e.target as Node) && close()
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      close()
      button.current?.focus()
    }
    document.addEventListener('pointerdown', onDown)
    window.addEventListener('keydown', onKey)
    window.addEventListener('resize', close)
    window.addEventListener('scroll', close, true)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', close)
      window.removeEventListener('scroll', close, true)
    }
  }, [at])
  const toggle = () => {
    const r = button.current?.getBoundingClientRect()
    setAt(at || !r ? null : { top: Math.round(r.bottom + 6), right: Math.round(window.innerWidth - r.right) })
  }
  const name = options.find(([p]) => p === value)?.[1]
  return (
    <>
      <button ref={button} className="filter-chip all period-chip" onClick={toggle} aria-haspopup="menu" aria-expanded={!!at} aria-label={`${label}: ${name}`}>
        {name}
        <svg viewBox="0 0 24 24" aria-hidden>
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
      {at &&
        createPortal(
          <div ref={menu} className="gear-menu period-menu" style={at} role="menu" aria-label={label}>
            {options.map(([p, text]) => (
              <button
                key={p}
                className="gear-menu-row"
                role="menuitemradio"
                aria-checked={p === value}
                onClick={() => {
                  setAt(null)
                  onChange(p)
                }}
              >
                {text}
                {p === value && (
                  <svg className="period-tick" viewBox="0 0 24 24" aria-hidden>
                    <path d="M5 12.5l4.5 4.5L19 7.5" />
                  </svg>
                )}
              </button>
            ))}
          </div>,
          document.body,
        )}
    </>
  )
}
