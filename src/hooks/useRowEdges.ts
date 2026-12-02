import { useEffect, useState, type RefObject } from 'react'

/** Which ends of a row you swipe have more beyond them, as classes: those ends fade (index.css). `count` is how many it holds. */
export function useRowEdges(row: RefObject<HTMLElement | null>, count: number) {
  const [edges, setEdges] = useState({ left: false, right: false })
  useEffect(() => {
    const el = row.current
    if (!el) return
    // Only when an end changes, not on every scroll: the row would draw again each frame of a swipe.
    const update = () => {
      const left = el.scrollLeft > 2
      const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 2
      setEdges((e) => (e.left === left && e.right === right ? e : { left, right }))
    }
    update()
    el.addEventListener('scroll', update, { passive: true })
    const resize = new ResizeObserver(update)
    resize.observe(el)
    return () => {
      el.removeEventListener('scroll', update)
      resize.disconnect()
    }
  }, [row, count])
  return { ...edges, className: `${edges.left ? 'more-left' : ''} ${edges.right ? 'more-right' : ''}` }
}
