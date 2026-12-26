import { useEffect, useRef, type RefObject } from 'react'

/** How long the handle stays after the row stops moving, ms. */
const LINGER_MS = 900
/** The shortest it gets, px, so a long row's handle can still be caught. */
const MIN_W = 32

/**
 * A thin handle under a row that scrolls sideways, in the gap below it: it shows while you point at the row or move
 * it, then fades. Drag it to scroll. It isn't there when the row fits. (ScrollHandle.tsx is the same for a column.)
 * The row and the handle share a parent, which it's placed in.
 */
export function RowHandle({ target }: { target: RefObject<HTMLElement | null> }) {
  const thumb = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = target.current
    const t = thumb.current
    if (!el || !t) return
    let hide = 0
    let held: { x: number; left: number } | null = null
    const place = () => {
      const room = el.scrollWidth - el.clientWidth
      t.hidden = room <= 1
      if (room <= 1) return
      const w = Math.max(MIN_W, (el.clientWidth / el.scrollWidth) * el.clientWidth)
      t.style.width = `${w}px`
      t.style.translate = `${(el.scrollLeft / room) * (el.clientWidth - w)}px 0`
    }
    const moved = () => {
      place()
      t.classList.add('on')
      clearTimeout(hide)
      hide = window.setTimeout(() => !held && t.classList.remove('on'), LINGER_MS)
    }
    const down = (e: PointerEvent) => {
      e.preventDefault()
      held = { x: e.clientX, left: el.scrollLeft }
      t.setPointerCapture(e.pointerId)
      t.classList.add('held')
    }
    const move = (e: PointerEvent) => {
      if (held) el.scrollLeft = held.left + ((e.clientX - held.x) * (el.scrollWidth - el.clientWidth)) / Math.max(1, el.clientWidth - t.offsetWidth)
    }
    const up = () => {
      if (!held) return
      held = null
      t.classList.remove('held')
      moved()
    }
    place()
    const sizes = new ResizeObserver(place)
    sizes.observe(el)
    // Cards come and go.
    const cards = new MutationObserver(place)
    cards.observe(el, { childList: true })
    el.addEventListener('scroll', moved, { passive: true })
    t.addEventListener('pointerdown', down)
    t.addEventListener('pointermove', move)
    t.addEventListener('pointerup', up)
    t.addEventListener('pointercancel', up)
    return () => {
      clearTimeout(hide)
      sizes.disconnect()
      cards.disconnect()
      el.removeEventListener('scroll', moved)
      t.removeEventListener('pointerdown', down)
      t.removeEventListener('pointermove', move)
      t.removeEventListener('pointerup', up)
      t.removeEventListener('pointercancel', up)
    }
  }, [target])
  return <div ref={thumb} className="row-handle" aria-hidden />
}
