import { useEffect, useRef, type ReactNode } from 'react'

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
}

/** A short list of choices in a small dialog over the page, which goes when you pick or click outside. */
export function Sheet({ title, sub, onClose, children, bottom, action }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    dialog.current?.showModal()
  }, [])

  return (
    <dialog
      ref={dialog}
      className={`dialog sheet ${bottom ? 'bottom' : ''}`}
      aria-label={title}
      onClose={() => {
        // Unmount once the closing fade (0.16s in index.css) has played.
        setTimeout(onClose, 160)
      }}
      onClick={(e) => {
        if (e.target === dialog.current) dialog.current.close()
      }}
    >
      <div className="sheet-inner">
        <header className={`sheet-head ${action ? 'with-action' : ''}`}>
          <h2>{title}</h2>
          {sub && <p className="muted">{sub}</p>}
          {action && <span className="sheet-action">{action}</span>}
        </header>
        {children}
      </div>
    </dialog>
  )
}
