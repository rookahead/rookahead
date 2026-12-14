import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

interface Props {
  /** The button in the sidebar's row it opened from. */
  anchor: HTMLElement
  title: string
  /** At the head's right end: a round button. */
  action?: ReactNode
  className?: string
  /** Something in it is growing over the page. */
  leaving?: boolean
  onClose: () => void
  children: ReactNode
}

/**
 * A window over the sidebar's row of icons: the bell, Friends, Messages. Drawn over the page, so the sidebar (which
 * scrolls, and so clips) can't cut it off. A click anywhere else, Escape or a resize closes it.
 */
export function SideWindow({ anchor, title, action, className = '', leaving = false, onClose, children }: Props) {
  const root = useRef<HTMLDivElement>(null)
  const close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    root.current?.focus({ preventScroll: true })
    const gone = () => close.current()
    const onDown = (e: PointerEvent) => {
      const target = e.target as Element
      // A window or menu opened from this one isn't somewhere else.
      if (!root.current?.contains(target) && !anchor.contains(target) && !target.closest('dialog, .gear-menu')) gone()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || document.querySelector('dialog[open]')) return
      gone()
      anchor.focus()
    }
    document.addEventListener('pointerdown', onDown)
    window.addEventListener('keydown', onKey)
    window.addEventListener('resize', gone)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', gone)
    }
  }, [anchor])
  // Against the row it opened from, at the sidebar's own edge.
  const row = (anchor.parentElement ?? anchor).getBoundingClientRect()
  const style: CSSProperties = { left: Math.round(row.left), bottom: Math.round(window.innerHeight - row.top + 8), maxHeight: Math.round(row.top - 20) }
  return createPortal(
    <div ref={root} className={`bell-window ${className} ${leaving ? 'leaving' : ''}`} role="dialog" aria-label={title} tabIndex={-1} style={style}>
      <header>
        <h2>{title}</h2>
        {action}
      </header>
      {children}
    </div>,
    document.body,
  )
}
