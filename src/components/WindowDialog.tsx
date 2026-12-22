import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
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

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** Closes a window once it has gone the way it goes (index.css, data-closing): a closed one is out of sight at once in some browsers. */
export function closeWindow(el: HTMLDialogElement | null) {
  if (!el?.open || 'closing' in el.dataset) return
  if (still()) return el.close()
  el.style.transition = ''
  el.dataset.closing = ''
  const gone = Promise.allSettled(el.getAnimations().map((a) => a.finished))
  void Promise.race([gone, new Promise((r) => setTimeout(r, 400))]).then(() => el.close())
}

const IN = { duration: 240, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }

/** Goes to a window's next step, the last one fading first. Only opacity and transform move, so it's smooth however heavy the page. */
export function turnWindow(el: HTMLDialogElement | null, go: () => void) {
  if (!el?.open || still()) return go()
  if ('turning' in el.dataset || 'closing' in el.dataset) return
  const foot = el.getBoundingClientRect().bottom > innerHeight - 2
  el.dataset.turning = foot ? String(el.offsetHeight) : ''
  const out = (foot ? el.firstElementChild! : el).animate({ opacity: [1, 0] }, { duration: 90, easing: 'ease-in', fill: 'forwards' })
  void out.finished.then(() => {
    flushSync(go)
    out.cancel()
  })
}

/** A small window over the page: its title, a way to close it, and what's in it. Mounted only while open. */
export function WindowDialog({ title, className = '', from, onBack, onClose, children }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const el = dialog.current
    if (!el || el.open) return
    el.showModal()
    if (!from || still()) return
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

  // The next step (turnWindow) comes in as the window did; one at the foot of a phone rises from the last one's height.
  useLayoutEffect(() => {
    const el = dialog.current!
    const was = el.dataset.turning
    if (was === undefined) return
    delete el.dataset.turning
    if (!was) return void el.animate({ opacity: [0, 1], transform: ['scale(0.97)', 'none'] }, IN)
    el.firstElementChild!.animate({ opacity: [0, 1] }, IN)
    const taller = el.offsetHeight - Number(was)
    if (taller > 0) el.animate({ transform: [`translateY(${taller}px)`, 'none'] }, IN)
  })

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
        if (e.target === dialog.current) closeWindow(dialog.current)
      }}
      onCancel={(e) => {
        if (e.target !== dialog.current) return
        e.preventDefault()
        closeWindow(dialog.current)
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
          <button className="icon-btn" onClick={() => closeWindow(dialog.current)} aria-label="Close">
            ✕
          </button>
        </header>
        <div className="window-body">{children}</div>
      </div>
    </dialog>
  )
}
