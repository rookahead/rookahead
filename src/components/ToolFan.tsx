import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Gear } from './UserCard'

export interface Tool {
  label: string
  icon: ReactNode
  onClick: () => void
  disabled?: boolean
}

/** Pointing at the nut opens them after a moment; leaving closes them after a longer one. */
const OPEN_MS = 90
const CLOSE_MS = 280

/**
 * A header's round buttons, the settings nut last. When the header has room they're all there. When it hasn't, the
 * others go behind the nut, and fan out to its left over the rest of the header as you point at it or click it (out,
 * the nut is Settings); Escape, a click elsewhere or leaving takes them back in.
 */
export function ToolFan({ tools, onSettings }: { tools: Tool[]; onSettings: () => void }) {
  const box = useRef<HTMLSpanElement>(null)
  const [folded, setFolded] = useState(false)
  const [open, setOpen] = useState(false)
  const timer = useRef(0)
  const out = folded && open

  // Whether they fit: what they'd take in a row, and what the header's other parts leave.
  useLayoutEffect(() => {
    const el = box.current
    const header = el?.parentElement
    const nut = el?.lastElementChild as HTMLElement | null
    if (!el || !header || !nut) return
    const check = () => {
      const gap = parseFloat(getComputedStyle(header).columnGap) || 0
      const others = [...header.children].filter((c): c is HTMLElement => c !== el && c instanceof HTMLElement && c.offsetWidth > 1)
      const taken = others.reduce((sum, c) => sum + c.offsetWidth + gap, 0)
      const row = nut.offsetWidth * (tools.length + 1) + gap * tools.length
      // Hidden (another page is showing), nothing has a width.
      if (header.clientWidth) setFolded(taken + row > header.clientWidth)
    }
    check()
    const sizes = new ResizeObserver(check)
    for (const part of [header, ...header.children]) if (part !== el) sizes.observe(part)
    // The tabs change width when the font arrives.
    void document.fonts?.ready.then(check)
    return () => sizes.disconnect()
  }, [tools.length])

  useEffect(() => {
    if (!out) return
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false)
    window.addEventListener('keydown', esc)
    document.addEventListener('pointerdown', away)
    return () => {
      window.removeEventListener('keydown', esc)
      document.removeEventListener('pointerdown', away)
    }
  }, [out])
  useEffect(() => () => clearTimeout(timer.current), [])
  const soon = (to: boolean, ms: number) => {
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setOpen(to), ms)
  }

  return (
    <span
      ref={box}
      className={`tool-fan an-end ${folded ? 'folded' : ''} ${out ? 'out' : ''}`}
      style={{ '--count': tools.length } as React.CSSProperties}
      onMouseEnter={() => folded && soon(true, OPEN_MS)}
      onMouseLeave={() => soon(false, CLOSE_MS)}
    >
      {tools.map((t, i) => (
        <span key={t.label} className="tool-fan-item" style={{ '--n': tools.length - i } as React.CSSProperties} inert={folded && !open}>
          <button
            className="icon-btn rp-round"
            onClick={() => {
              setOpen(false)
              t.onClick()
            }}
            disabled={t.disabled}
            aria-label={t.label}
            title={t.label}
          >
            {t.icon}
          </button>
        </span>
      ))}
      <button
        className="icon-btn rp-round an-nut"
        onClick={() => {
          clearTimeout(timer.current)
          if (folded && !open) return setOpen(true)
          setOpen(false)
          onSettings()
        }}
        aria-expanded={folded ? open : undefined}
        aria-label={folded && !open ? 'Tools and settings' : 'Settings'}
        title={folded && !open ? 'Tools and settings' : 'Settings'}
      >
        <Gear />
      </button>
    </span>
  )
}
