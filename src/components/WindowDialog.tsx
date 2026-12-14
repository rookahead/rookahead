import { useEffect, useRef, type ReactNode } from 'react'
import { NavIcon } from './NavIcons'

interface Props {
  title: string
  className?: string
  /** Where what opened it is on the screen: the window grows out of there. */
  from?: DOMRect
  /** A window of several steps: back to the one before, or null on the first. Its title is in the middle. */
  onBack?: (() => void) | null
  onClose: () => void
  children: ReactNode
}

/** A small window over the page: its title, a way to close it, and what's in it. Mounted only while open. */
export function WindowDialog({ title, className = '', from, onBack, onClose, children }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const el = dialog.current
    if (!el || el.open) return
    el.showModal()
    if (!from || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    // In place of its own way of coming in (index.css, .dialog); it closes as they all do.
    el.style.transition = 'none'
    const to = el.getBoundingClientRect()
    const start = `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}, ${from.height / to.height})`
    const timing = { duration: 340, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' }
    el.animate({ transformOrigin: ['0 0', '0 0'], transform: [start, 'none'] }, timing).finished.then(
      () => (el.style.transition = ''),
      () => {},
    )
    el.animate({ opacity: [0, 1] }, { duration: 120, easing: 'ease-out' })
    // What's in it comes once it's nearly its own shape, so no text is seen stretched.
    el.firstElementChild?.animate({ opacity: [0, 0, 1], offset: [0, 0.3, 1] }, { duration: 340, easing: 'linear' })
  }, [from])

  return (
    <dialog
      ref={dialog}
      className={`dialog window-dialog ${className}`}
      aria-label={title}
      onClose={(e) => {
        // A dialog opened from inside this one closes by itself.
        if (e.target !== dialog.current) return
        // Unmount once the closing fade (0.16s in index.css) has played.
        setTimeout(onClose, 160)
        requestAnimationFrame(() => (document.activeElement as HTMLElement | null)?.blur())
      }}
      onClick={(e) => {
        if (e.target === dialog.current) dialog.current.close()
      }}
    >
      <div className="dialog-inner">
        <header className={`dialog-header ${onBack === undefined ? '' : 'steps'}`}>
          {onBack ? (
            <button className="icon-btn" onClick={onBack} aria-label="Back">
              <NavIcon name="back" />
            </button>
          ) : (
            onBack === null && <span />
          )}
          <h2>{title}</h2>
          <button className="icon-btn" onClick={() => dialog.current?.close()} aria-label="Close">
            ✕
          </button>
        </header>
        <div className="window-body">{children}</div>
      </div>
    </dialog>
  )
}
