import { useEffect, useRef, type ReactNode } from 'react'

/** A small window over the page: its title, a way to close it, and what's in it. Mounted only while open. */
export function WindowDialog({ title, className = '', onClose, children }: { title: string; className?: string; onClose: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    dialog.current?.showModal()
  }, [])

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
        <header className="dialog-header">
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
