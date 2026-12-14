import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react'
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

/** The buttons that open one. */
const OPENERS = '.bell-btn, .friends-btn, .msg-btn'
/** Gone once it has slid back, or by now if that was never heard. */
const CLOSE_MS = 600
/** The one that's open, or closing. */
let showing: { closing: boolean; toggle: () => void; gone: () => void } | null = null

/** For a button that opens one: what it's open from, the click, and closing it at once, as for a page that opens from it. */
export function useSideWindow() {
  const [at, setAt] = useState<HTMLElement | null>(null)
  // Shut, it slides back in first.
  const onClick = (e: MouseEvent<HTMLElement>) => (at ? showing?.toggle() : setAt(e.currentTarget))
  return { at, onClick, onClose: () => setAt(null) }
}

/**
 * A panel out of the sidebar, beside it and as tall as the window, whatever is in it: the bell, Friends, Messages. Drawn
 * over the page, so the sidebar (which scrolls, and so clips) can't cut it off. Its ✕, a click anywhere else or Escape
 * closes it; another of the three takes its place.
 */
export function SideWindow({ anchor, title, action, className = '', leaving = false, onClose, children }: Props) {
  const root = useRef<HTMLDivElement>(null)
  const close = useRef(onClose)
  close.current = onClose
  // In another's place: it's there already, and doesn't slide out again.
  const [instead] = useState(() => showing !== null && !showing.closing)
  const [closing, setClosing] = useState(false)
  useLayoutEffect(() => {
    const me = { closing: false, toggle: () => setClosing((c) => !c), gone: () => close.current() }
    showing?.gone()
    showing = me
    return () => {
      if (showing === me) showing = null
    }
  }, [])
  useLayoutEffect(() => {
    if (showing) showing.closing = closing
    if (!closing) return
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    const t = setTimeout(() => close.current(), still ? 0 : CLOSE_MS)
    return () => clearTimeout(t)
  }, [closing])
  useEffect(() => {
    root.current?.focus({ preventScroll: true })
    const shut = () => setClosing(true)
    const onDown = (e: PointerEvent) => {
      const target = e.target as Element
      // A window or menu opened from this one isn't somewhere else.
      if (!root.current?.contains(target) && !target.closest(`dialog, .gear-menu, ${OPENERS}`)) shut()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || document.querySelector('dialog[open]')) return
      shut()
      anchor.focus({ preventScroll: true })
    }
    // Too narrow for the sidebar now.
    const onResize = () => {
      if (!anchor.getClientRects().length) close.current()
    }
    document.addEventListener('pointerdown', onDown)
    window.addEventListener('keydown', onKey)
    window.addEventListener('resize', onResize)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', onResize)
    }
  }, [anchor])
  const left = Math.round((anchor.closest('.sidebar') ?? anchor).getBoundingClientRect().right)
  return createPortal(
    <div className="side-window" style={{ left }}>
      <div ref={root} className={`bell-window ${instead ? 'instead' : ''} ${closing ? 'closing' : ''} ${className} ${leaving ? 'leaving' : ''}`} role="dialog" aria-label={title} tabIndex={-1} onTransitionEnd={(e) => closing && e.target === root.current && e.propertyName === 'transform' && onClose()}>
        <header>
          <h2>{title}</h2>
          {action}
          <button
            className="icon-btn"
            onClick={() => {
              setClosing(true)
              anchor.focus({ preventScroll: true })
            }}
            aria-label="Close"
            title="Close"
          >
            <svg viewBox="0 0 24 24" aria-hidden>
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </header>
        {children}
      </div>
    </div>,
    document.body,
  )
}
