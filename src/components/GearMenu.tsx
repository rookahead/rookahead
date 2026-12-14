// A button that opens a short menu under it, a row each for what it offers. A phone's gear on a game: the game's tools and
// Board settings last. Someone's profile: its three dots.
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { Tool } from './ToolFan'
import { Gear } from './UserCard'

export function GearMenu({ tools, onSettings, name = 'Board settings' }: { tools: Tool[]; onSettings: () => void; name?: string }) {
  return <MenuButton className="icon-btn rp-round an-nut" name={name} icon={<Gear />} rows={[...tools, { label: name, icon: <Gear />, onClick: onSettings }]} />
}

export function MenuButton({ className, name, icon, rows }: { className: string; name: string; icon: ReactNode; rows: Tool[] }) {
  const button = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const [at, setAt] = useState<{ top: number; right: number } | null>(null)
  const [up, setUp] = useState<number | null>(null)
  const open = Boolean(at)

  // Opened, its first row has the focus.
  useLayoutEffect(() => {
    if (!open) return setUp(null)
    // No room under the button: over it.
    const b = button.current?.getBoundingClientRect()
    if (b && menu.current && b.bottom + 6 + menu.current.offsetHeight > window.innerHeight - 8 && b.top > window.innerHeight / 2) setUp(Math.round(window.innerHeight - b.top + 6))
    menu.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus({ preventScroll: true })
  }, [open])
  useEffect(() => {
    if (!open) return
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
  }, [open])

  // Under the button, its right edge in line with the button's.
  const toggle = () => {
    const r = button.current?.getBoundingClientRect()
    setAt(open || !r ? null : { top: Math.round(r.bottom + 6), right: Math.round(window.innerWidth - r.right) })
  }
  return (
    <>
      <button ref={button} className={className} onClick={toggle} aria-haspopup="menu" aria-expanded={open} aria-label={name} title={name}>
        {icon}
      </button>
      {at &&
        createPortal(
          <div ref={menu} className={`gear-menu ${up === null ? '' : 'up'}`} style={up === null ? at : { bottom: up, right: at.right }} role="menu" aria-label={name}>
            {rows.map((t) => (
              <button
                key={t.label}
                className="gear-menu-row"
                role="menuitem"
                disabled={t.disabled}
                onClick={() => {
                  setAt(null)
                  t.onClick()
                }}
              >
                {t.icon}
                {t.label}
              </button>
            ))}
          </div>,
          document.body,
        )}
    </>
  )
}
