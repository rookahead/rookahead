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
  /** With a handle at its top, to pull it down by, its title in the middle and a ✕. */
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

  const onPull = (e: PointerEvent<HTMLElement>) => {
    const el = dialog.current
    if (!el || (e.target as Element).closest('button')) return
    pull.current = { y: e.clientY, by: 0, at: e.timeStamp, h: el.offsetHeight }
    e.currentTarget.setPointerCapture(e.pointerId)
    el.style.transition = 'none'
  }
  const onMove = (e: PointerEvent) => {
    const p = pull.current
    if (!p) return
    const el = dialog.current!
    const up = grows && !('tall' in el.dataset)
    p.by = up ? e.clientY - p.y : Math.max(0, e.clientY - p.y)
    el.style.height = p.by < 0 ? `${p.h - p.by}px` : ''
    el.style.transform = `translateY(${Math.max(0, p.by)}px)`
  }
  const onLetGo = (e: PointerEvent) => {
    const p = pull.current
    const el = dialog.current
    pull.current = null
    if (!p || !el) return
    el.style.transition = ''
    el.style.height = ''
    if (p.by < -RAISED) {
      raise()
      el.style.transform = ''
    } else if (e.type === 'pointerup' && (p.by > PULLED || (p.by > 10 && p.by / (e.timeStamp - p.at) > FLICKED))) {
      // It goes on down from where it was let go.
      el.style.transform = slides ? '' : `translateY(${p.by + 60}px)`
      shut()
    } else el.style.transform = ''
  }

  useEffect(() => {
    dialog.current?.showModal()
  }, [])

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
          <header className="sheet-head with-handle" onPointerDown={onPull} onPointerMove={onMove} onPointerUp={onLetGo} onPointerCancel={onLetGo}>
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
