import { useEffect, useRef, type PointerEvent, type ReactNode } from 'react'

/** Mounted only while open, so every opening starts fresh. */
interface Props {
  title: string
  /** A quiet line under the title. */
  sub?: string
  onClose: () => void
  children: ReactNode
  /** Rises from the screen's foot, most of its height, for something to read or type in (a game's chat). */
  bottom?: boolean
  /** A button at the head's right, beside the title (Report, on a game's chat). */
  action?: ReactNode
  /** With a handle at its top, its title in the middle and a ✕. A finger pulls it down from anywhere on it, a mouse by its head. */
  handle?: boolean
  /** (With a handle.) It opens part of the way, and goes on up to the top as you pull it, read down it or write in it. */
  grows?: boolean
  /** The whole of it slides up from under the screen, and back down (one that grows does too). */
  slides?: boolean
}

/** Pulled down this far, px, or let go this fast, px/ms, a sheet shuts; otherwise it goes back up. */
const PULLED = 70
/** Pulled up this far, one that grows goes to the top. */
const RAISED = 30
const FLICKED = 0.3

/** A short list of choices in a small dialog over the page, which goes when you pick or click outside. */
export function Sheet({ title, sub, onClose, children, bottom, action, handle, grows, slides = grows }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const pull = useRef<{ y: number; by: number; at: number; h: number } | null>(null)
  const raise = () => {
    if (grows && dialog.current) dialog.current.dataset.tall = ''
  }

  /** Shut, once one that slides has gone down: a closed one is out of sight at once in some browsers. */
  const shut = () => {
    const el = dialog.current
    if (!el?.open || 'closing' in el.dataset) return
    if (!slides || matchMedia('(prefers-reduced-motion: reduce)').matches) return el.close()
    el.dataset.closing = ''
    setTimeout(() => el.close(), 260)
  }

  const take = (y: number, at: number) => {
    const el = dialog.current!
    pull.current = { y, by: 0, at, h: el.offsetHeight }
    el.style.transition = 'none'
  }
  const move = (y: number) => {
    const p = pull.current
    if (!p) return
    const el = dialog.current!
    const up = grows && !('tall' in el.dataset)
    p.by = up ? y - p.y : Math.max(0, y - p.y)
    el.style.height = p.by < 0 ? `${Math.min(p.h - p.by, innerHeight - 10)}px` : ''
    el.style.transform = `translateY(${Math.max(0, p.by)}px)`
  }
  const letGo = (at: number, cancelled: boolean) => {
    const p = pull.current
    const el = dialog.current
    pull.current = null
    if (!p || !el) return
    el.style.transition = ''
    el.style.height = ''
    if (p.by < -RAISED) {
      raise()
      el.style.transform = ''
    } else if (!cancelled && (p.by > PULLED || (p.by > 10 && p.by / (at - p.at) > FLICKED))) {
      // It goes on down from where it was let go.
      el.style.transform = slides ? '' : `translateY(${p.by + 60}px)`
      shut()
    } else el.style.transform = ''
  }

  const onPull = (e: PointerEvent<HTMLElement>) => {
    if (e.pointerType === 'touch' || (e.target as Element).closest('button')) return
    e.currentTarget.setPointerCapture(e.pointerId)
    take(e.clientY, e.timeStamp)
  }

  useEffect(() => {
    dialog.current?.showModal()
  }, [])

  // A finger has all of it to pull by, its buttons and its list too: the list scrolls only once the sheet is up, and
  // at its top it's the sheet that comes down.
  const touch = useRef({ take, move, letGo })
  touch.current = { take, move, letGo }
  useEffect(() => {
    const el = dialog.current
    if (!el || !handle) return
    let from: { x: number; y: number; on: Element } | null = null
    const start = (e: TouchEvent) => {
      const on = e.target as Element
      const { clientX: x, clientY: y } = e.touches[0]
      from = e.touches.length > 1 || on === el || on.closest('input, textarea') ? null : { x, y, on }
    }
    const moved = (e: TouchEvent) => {
      const { clientX: x, clientY: y } = e.touches[0]
      if (from && !pull.current) {
        const by = y - from.y
        if (Math.hypot(x - from.x, by) < 4) return
        let top = true
        for (let on: Element | null = from.on; on && on !== el; on = on.parentElement) if (on.scrollTop > 0) top = false
        const ours = Math.abs(by) > Math.abs(x - from.x) && (by > 0 ? top : grows && !('tall' in el.dataset))
        if (!ours || !e.cancelable) return void (from = null)
        touch.current.take(from.y, e.timeStamp)
      }
      if (!from) return
      e.preventDefault()
      touch.current.move(y)
    }
    const end = (e: TouchEvent) => {
      if (from) touch.current.letGo(e.timeStamp, e.type === 'touchcancel')
      from = null
    }
    el.addEventListener('touchstart', start, { passive: true })
    el.addEventListener('touchmove', moved, { passive: false })
    el.addEventListener('touchend', end)
    el.addEventListener('touchcancel', end)
    return () => {
      el.removeEventListener('touchstart', start)
      el.removeEventListener('touchmove', moved)
      el.removeEventListener('touchend', end)
      el.removeEventListener('touchcancel', end)
    }
  }, [handle, grows])

  return (
    <dialog
      ref={dialog}
      className={`dialog sheet ${bottom ? 'bottom' : ''} ${grows ? 'grows' : ''} ${slides ? 'slides' : ''}`}
      aria-label={title}
      onClose={(e) => {
        // A dialog opened from inside this one closes by itself.
        if (e.target !== dialog.current) return
        // Unmount once the closing fade (0.16s in index.css) has played.
        setTimeout(onClose, slides ? 0 : 160)
      }}
      onCancel={(e) => {
        if (e.target !== dialog.current || !slides) return
        e.preventDefault()
        shut()
      }}
      onScrollCapture={(e) => (e.target as Element).scrollTop > 4 && raise()}
      onFocusCapture={(e) => (e.target as Element).matches('input, textarea') && raise()}
      onClick={(e) => {
        if (e.target === dialog.current) shut()
      }}
    >
      <div className="sheet-inner">
        {handle ? (
          <header className="sheet-head with-handle" onPointerDown={onPull} onPointerMove={(e) => e.pointerType !== 'touch' && move(e.clientY)} onPointerUp={(e) => e.pointerType !== 'touch' && letGo(e.timeStamp, false)} onPointerCancel={(e) => e.pointerType !== 'touch' && letGo(e.timeStamp, true)}>
            <i aria-hidden />
            <h2>{title}</h2>
            {action && <span className="sheet-action">{action}</span>}
            <button className="icon-btn" onClick={shut} aria-label="Close">
              <svg viewBox="0 0 24 24" aria-hidden>
                <path d="M5 5l14 14M19 5L5 19" />
              </svg>
            </button>
          </header>
        ) : (
          <header className={`sheet-head ${action ? 'with-action' : ''}`}>
            <h2>{title}</h2>
            {sub && <p className="muted">{sub}</p>}
            {action && <span className="sheet-action">{action}</span>}
          </header>
        )}
        {children}
      </div>
    </dialog>
  )
}
