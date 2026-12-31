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
}

/** Pulled down this far, px, or let go this fast, px/ms, a sheet shuts; otherwise it goes back up. */
const PULLED = 70
const FLICKED = 0.3

/** A short list of choices in a small dialog over the page, which goes when you pick or click outside. */
export function Sheet({ title, sub, onClose, children, bottom, action, handle }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const pull = useRef<{ y: number; by: number; at: number } | null>(null)

  const onPull = (e: PointerEvent<HTMLElement>) => {
    const el = dialog.current
    if (!el || (e.target as Element).closest('button')) return
    pull.current = { y: e.clientY, by: 0, at: e.timeStamp }
    e.currentTarget.setPointerCapture(e.pointerId)
    el.style.transition = 'none'
  }
  const onMove = (e: PointerEvent) => {
    const p = pull.current
    if (!p) return
    p.by = Math.max(0, e.clientY - p.y)
    dialog.current!.style.transform = `translateY(${p.by}px)`
  }
  const onLetGo = (e: PointerEvent) => {
    const p = pull.current
    const el = dialog.current
    pull.current = null
    if (!p || !el) return
    el.style.transition = ''
    if (e.type === 'pointerup' && (p.by > PULLED || (p.by > 10 && p.by / (e.timeStamp - p.at) > FLICKED))) {
      // It goes on down from where it was let go.
      el.style.transform = `translateY(${p.by + 60}px)`
      el.close()
    } else el.style.transform = ''
  }

  useEffect(() => {
    dialog.current?.showModal()
  }, [])

  return (
    <dialog
      ref={dialog}
      className={`dialog sheet ${bottom ? 'bottom' : ''}`}
      aria-label={title}
      onClose={(e) => {
        // A dialog opened from inside this one closes by itself.
        if (e.target !== dialog.current) return
        // Unmount once the closing fade (0.16s in index.css) has played.
        setTimeout(onClose, 160)
      }}
      onClick={(e) => {
        if (e.target === dialog.current) dialog.current.close()
      }}
    >
      <div className="sheet-inner">
        {handle ? (
          <header className="sheet-head with-handle" onPointerDown={onPull} onPointerMove={onMove} onPointerUp={onLetGo} onPointerCancel={onLetGo}>
            <i aria-hidden />
            <h2>{title}</h2>
            <button className="icon-btn" onClick={() => dialog.current?.close()} aria-label="Close">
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
