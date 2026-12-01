import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'

type Side = 'left' | 'right'
type Open = Record<Side, boolean>

interface Props {
  left?: ReactNode
  /** Either can be left out. */
  right?: ReactNode
  /** What opening each one is called, while it's shut. */
  labels: Record<Side, string>
  /** Which are open to begin with, and again whenever that (or `view`) changes. */
  open: Open
  view: string
  /** There's only room for one of them open. */
  single?: boolean
  /** The left one never shuts. */
  keepLeft?: boolean
  /** Does this instead of opening one that's shut: the page opens it, by what comes next. */
  onOpen?: () => void
  /** Holds the list they're over: scrolled down by hand, they shut; scrolled back up, they open as they were. */
  list?: RefObject<HTMLElement | null>
  /** The move on the board: a new one brings them back (and the list following it isn't a scroll by hand). */
  move: string
}

/** Scrolling less than this, in pixels, changes nothing. */
const SCROLLED = 6

/**
 * A phone's buttons, over the bottom of the page: two groups. One that shuts becomes a circle, its icons sliding
 * together (index.css, .dock), and a tap on it opens it.
 */
export function Dock({ left, right, labels, open, view, single = false, keepLeft = false, onOpen, list, move }: Props) {
  const situation = `${view} ${open.left} ${open.right}`
  const [state, setState] = useState({ situation, open })
  if (state.situation !== situation) setState({ situation, open })
  const [tucked, setTucked] = useState(false)
  const place = `${situation} ${move}`
  const [at, setAt] = useState(place)
  if (at !== place) {
    setAt(place)
    setTucked(false)
  }

  const byHand = useRef(false)
  useEffect(() => {
    byHand.current = false
  }, [place])
  useEffect(() => {
    const box = list?.current
    if (!box) return
    let last: { el: Element; top: number } | null = null
    const hand = () => {
      byHand.current = true
    }
    const onScroll = (e: Event) => {
      const el = e.target as Element
      // Past either end (it springs back), it counts as being there.
      const top = Math.max(0, Math.min(el.scrollTop, el.scrollHeight - el.clientHeight))
      const moved = last?.el === el ? top - last.top : top
      if (byHand.current && Math.abs(moved) < SCROLLED && top > 0) return
      last = { el, top }
      if (byHand.current && moved) setTucked(moved > 0)
    }
    // A list's scroll doesn't bubble, but it's heard on its way down.
    box.addEventListener('scroll', onScroll, { capture: true, passive: true })
    box.addEventListener('touchmove', hand, { passive: true })
    box.addEventListener('wheel', hand, { passive: true })
    return () => {
      box.removeEventListener('scroll', onScroll, { capture: true })
      box.removeEventListener('touchmove', hand)
      box.removeEventListener('wheel', hand)
    }
  }, [list])

  const shown = { left: keepLeft || (!tucked && state.open.left), right: !tucked && state.open.right }
  const part = (side: Side, what: ReactNode) => (
    <div className={`dock-part ${side} ${shown[side] ? '' : 'shut'}`}>
      <div className="dock-keys" inert={!shown[side]}>
        {what}
      </div>
      {!shown[side] && (
        <button
          className="dock-open"
          aria-label={labels[side]}
          onClick={() => {
            if (onOpen) return onOpen()
            const other = side === 'left' ? 'right' : 'left'
            setState({ situation, open: { ...shown, [side]: true, [other]: single ? false : shown[other] } as Open })
            setTucked(false)
          }}
        />
      )}
    </div>
  )
  return (
    <div className="dock">
      {left && part('left', left)}
      {right && part('right', right)}
    </div>
  )
}
