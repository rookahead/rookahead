import { useCallback, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { startViewTransition } from '../hooks/useSettled'

export type Way = 'forward' | 'back'

let latest = 0

/**
 * Makes a change beside the board, sliding it across as Play's setup slides in: in from the right going forward, back
 * out to it going back. `panel` is everything there; `cards` only what's under the tabs (.across-cards). The board
 * stays where it is (index.css, :root[data-across]). Out of sight (`shown` false) it's just made.
 */
export function across(part: 'panel' | 'cards', way: Way, update: () => void, shown = true): void {
  if (!shown || !('startViewTransition' in document) || document.visibilityState === 'hidden' || matchMedia('(max-width: 1000px), (prefers-reduced-motion: reduce)').matches) return update()
  const { dataset } = document.documentElement
  const n = ++latest
  dataset.across = part
  dataset.way = way
  // One begun before this is over leaves the page marked for this one.
  void startViewTransition(() => flushSync(update))
    .finished.catch(() => {})
    .finally(() => {
      if (n !== latest) return
      delete dataset.across
      delete dataset.way
    })
}

/**
 * Tabs whose cards slide across, towards the one chosen: the tab shown, `go` to slide to one, and `set` to switch at
 * once. The change comes a moment after the click (the old cards' picture is taken first), so a quick second click is
 * judged by the tab chosen last, not the one still showing.
 */
export function useTabsAcross<T>(order: readonly T[], initial: T) {
  const [tab, setTab] = useState(initial)
  const chosen = useRef(initial)
  const set = useCallback((to: T) => {
    chosen.current = to
    setTab(to)
  }, [])
  const go = useCallback(
    (to: T) => {
      if (to === chosen.current) return
      const way = order.indexOf(to) > order.indexOf(chosen.current) ? 'forward' : 'back'
      chosen.current = to
      across('cards', way, () => setTab(to))
    },
    [order],
  )
  return [tab, go, set] as const
}
