import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { SolidIcon } from './NavIcons'
import { Gear } from './UserCard'

export interface Tool {
  label: string
  icon: ReactNode
  onClick: () => void
  disabled?: boolean
  className?: string
}

/** Pointing at the nut opens them after a moment; leaving closes them after a longer one. */
const OPEN_MS = 90
const CLOSE_MS = 280

/**
 * A header's round buttons, the settings nut last. When the header has room they're all there. When it hasn't, the
 * others go behind the nut, and fan out to its left over the rest of the header as you point at it or click it (out,
 * the nut is Settings); Escape, a click elsewhere or leaving takes them back in.
 *
 * By touch (`touch`) there's no pointing: a tap opens them, Settings is one of them, and the nut is an X that closes them.
 *
 * `always`: they're behind the nut whatever the room, and come out as you point at it; a click on it is Settings.
 */
export function ToolFan({ tools: own, onSettings, touch = false, always = false, name = 'Settings' }: { tools: Tool[]; onSettings: () => void; touch?: boolean; always?: boolean; name?: string }) {
  const box = useRef<HTMLSpanElement>(null)
  const [fits, setFolded] = useState(false)
  const folded = always ? own.length > 0 : fits
  const [open, setOpen] = useState(false)
  const timer = useRef(0)
  const out = folded && open
  const tools: Tool[] = touch && folded ? [...own, { label: 'Settings', icon: <Gear />, onClick: onSettings, className: 'an-nut' }] : own

  // Whether they fit: what they'd take in a row, and what the header's other parts leave.
  useLayoutEffect(() => {
    if (always) return
    const el = box.current
    const header = el?.parentElement
    const nut = el?.lastElementChild as HTMLElement | null
    if (!el || !header || !nut) return
    const check = () => {
      const gap = parseFloat(getComputedStyle(header).columnGap) || 0
      const others = [...header.children].filter((c): c is HTMLElement => c !== el && c instanceof HTMLElement && c.offsetWidth > 1)
      const taken = others.reduce((sum, c) => sum + c.offsetWidth + gap, 0)
      const row = nut.offsetWidth * (own.length + 1) + gap * own.length
      // Hidden (another page is showing), nothing has a width.
      if (header.clientWidth) setFolded(taken + row > header.clientWidth)
    }
    check()
    const sizes = new ResizeObserver(check)
    for (const part of [header, ...header.children]) if (part !== el) sizes.observe(part)
    // The tabs change width when the font arrives.
    void document.fonts?.ready.then(check)
    return () => sizes.disconnect()
  }, [own.length, always])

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

  const label = !folded || always ? name : !open ? 'Tools and settings' : touch ? 'Close' : name
  return (
    <span
      ref={box}
      className={`tool-fan an-end ${folded ? 'folded' : ''} ${out ? 'out' : ''}`}
      style={{ '--count': tools.length } as React.CSSProperties}
      onMouseEnter={() => folded && !touch && soon(true, OPEN_MS)}
      onMouseLeave={() => !touch && soon(false, CLOSE_MS)}
      // From the keyboard, reaching the nut brings them out, and leaving them all takes them in.
      onFocus={(e) => always && e.target.matches(':focus-visible') && setOpen(true)}
      onBlur={(e) => always && !box.current?.contains(e.relatedTarget) && setOpen(false)}
    >
      {tools.map((t, i) => (
        <span key={t.label} className="tool-fan-item" style={{ '--n': tools.length - i } as React.CSSProperties} inert={folded && !open}>
          <button
            className={`icon-btn rp-round ${t.className ?? ''}`}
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
          if (folded && !open && !always) return setOpen(true)
          setOpen(false)
          if (!out || !touch) onSettings()
        }}
        aria-expanded={folded ? open : undefined}
        aria-label={label}
        title={label}
      >
        {out && touch ? <SolidIcon name="close" /> : <Gear />}
      </button>
    </span>
  )
}
