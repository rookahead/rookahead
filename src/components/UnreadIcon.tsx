import { useEffect, useRef, type ReactNode } from 'react'
import { accountNow } from '../lib/account'
import { keepShaken, lastShaken, shakeIn, type Shaker } from '../lib/shake'

/** Counts still coming in as the app opens are one shake, not several. */
const SETTLE_MS = 1200
/** Due, but not in sight (another tab, the folded sidebar beside a board): looked at again this often. */
const LOOK_MS = 2000

/** Grows a little and swings like a bell, back to where it was. */
const SHAKE_MS = 1100
const SHAKE: Keyframe[] = [
  [0, 1, 0],
  [0.12, 1.3, -16],
  [0.26, 1.34, 15],
  [0.4, 1.34, -13],
  [0.54, 1.3, 10],
  [0.68, 1.22, -6],
  [0.82, 1.1, 3],
  [1, 1, 0],
].map(([offset, scale, turn]) => ({ offset, transform: `scale(${scale}) rotate(${turn}deg)`, easing: 'ease-in-out' }))

/** One at a time: the other starts once this one is still. */
let still = 0

/** On screen, in the page you're looking at, and not beside a board: nothing moves while you play. */
const inSight = (el: HTMLElement) => document.visibilityState === 'visible' && el.offsetParent !== null && !el.closest('.sidebar:is(.rail, .over)')

/**
 * Messages' or the bell's icon with how many are unread, shaking when lib/shake.ts says so. `ids`: what's unread,
 * `count` of them when one stands for several (a chat). `off`: it never shakes. `open`: its window is up, so you've seen it.
 */
export function UnreadIcon({ which, ids, count = ids.length, open = false, off = false, children }: { which: Shaker; ids: string[]; count?: number; open?: boolean; off?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLSpanElement>(null)
  const key = ids.join('\n')
  useEffect(() => {
    const unread = key ? key.split('\n') : []
    if (off || !unread.length) return
    if (open) return keepShaken(which, unread)
    let timer: ReturnType<typeof setTimeout>
    const wait = (ms: number) => {
      timer = setTimeout(look, ms)
    }
    const look = () => {
      // Read each time: another tab may have shaken since.
      const due = shakeIn(unread, lastShaken(which))
      if (due === null) return
      if (due > 0) return wait(due)
      // Back in the app: what you've read elsewhere since is on its way.
      if (accountNow().sync === 'syncing') return wait(SETTLE_MS)
      const el = ref.current
      if (!el || !inSight(el)) return wait(LOOK_MS)
      const now = performance.now()
      if (now < still) return wait(still - now)
      still = now + SHAKE_MS + 300
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) el.animate(SHAKE, SHAKE_MS)
      keepShaken(which, unread)
      wait(SETTLE_MS)
    }
    wait(SETTLE_MS)
    return () => clearTimeout(timer)
  }, [which, key, open, off])
  return (
    <span className="unread-icon" ref={ref}>
      {children}
      <UnreadCount n={count} />
    </span>
  )
}

/** How many are unread, on an icon's corner. Its button's label says it in words. */
export const UnreadCount = ({ n }: { n: number }) =>
  n > 0 ? (
    <b className="unread-count" aria-hidden>
      {n > 9 ? '9+' : n}
    </b>
  ) : null
