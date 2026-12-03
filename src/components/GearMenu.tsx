// A phone's gear on a game: a tap opens a short menu under it, a row for each of the game's tools and Board settings
// last, each its icon and its name.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { Tool } from './ToolFan'
import { Gear } from './UserCard'

export function GearMenu({ tools, onSettings, name = 'Board settings' }: { tools: Tool[]; onSettings: () => void; name?: string }) {
  const button = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const [at, setAt] = useState<{ top: number; right: number } | null>(null)
  const open = Boolean(at)

  // Opened, its first row has the focus.
  useLayoutEffect(() => {
    if (!open) return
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

  // Under the gear, its right edge in line with the gear's.
  const toggle = () => {
    const r = button.current?.getBoundingClientRect()
    setAt(open || !r ? null : { top: Math.round(r.bottom + 6), right: Math.round(window.innerWidth - r.right) })
  }
  const rows: Tool[] = [...tools, { label: name, icon: <Gear />, onClick: onSettings }]
  return (
    <>
      <button ref={button} className="icon-btn rp-round an-nut" onClick={toggle} aria-haspopup="menu" aria-expanded={open} aria-label={name} title={name}>
        <Gear />
      </button>
      {at &&
        createPortal(
          <div ref={menu} className="gear-menu" style={at} role="menu" aria-label={name}>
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
