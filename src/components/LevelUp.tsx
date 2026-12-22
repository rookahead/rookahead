import { useEffect, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { levelUpLater, levelUpShown, useLevelUp, useMyXp } from '../lib/myXp'
import { Shield } from './Xp'

/** After the points of a puzzle, or the end of a game, have had their moment; Home only has to be there. */
const WAIT_MS = 1400
const HOME_WAIT_MS = 600
const SHOW_MS = 2900

/** The squares that fly out: where to, how big, which way they turn and whose colour, the same every time. */
const SQUARES = Array.from({ length: 22 }, (_, i) => {
  const angle = (i / 22) * 2 * Math.PI + (i % 3) * 0.12
  const far = 125 + ((i * 37) % 70)
  return { '--size': `${8 + ((i * 5) % 9)}px`, '--x': `${Math.round(Math.cos(angle) * far)}px`, '--y': `${Math.round(Math.sin(angle) * far)}px`, '--turn': `${i % 2 ? 160 : -140}deg`, '--tint': ['#fff', 'var(--goal-done)', '#5c97ff'][i % 3] } as CSSProperties
})

/** The board on the page: the largest you can see. */
const boardHere = () => [...document.querySelectorAll<HTMLElement>('.board')].filter((b) => b.offsetWidth > 200).sort((a, b) => b.offsetWidth - a.offsetWidth)[0]

/**
 * A new level: the shield fills, the number turns over and squares fly out, about three seconds in all; a click ends
 * it. After a puzzle or a game it plays on that board. One reached by a review waits until you're on Home (or the
 * next puzzle or game ends), so a review is never interrupted.
 */
export function LevelUp({ home }: { /** Home is the page you're on. */ home: boolean }) {
  // Your XP has to be known before what you do can reach a level, on whichever page you start.
  useMyXp()
  const up = useLevelUp()
  const [shown, setShown] = useState<{ from: number; to: number; on: HTMLElement } | null>(null)
  const now = Boolean(up?.now)
  useEffect(() => {
    if (!up || !(now || home)) return
    const board = home ? null : boardHere()
    if (!home && !board) return
    // A phone's result card would come up over it: it waits (index.css).
    const root = document.documentElement
    if (board) root.dataset.levelUp = ''
    const t = setTimeout(() => {
      // On to something else already.
      if (board && !(board.isConnected && board.offsetWidth)) return levelUpLater()
      setShown({ from: up.from, to: up.to, on: board ?? document.body })
      levelUpShown()
    }, home ? HOME_WAIT_MS : WAIT_MS)
    return () => {
      clearTimeout(t)
      delete root.dataset.levelUp
    }
  }, [up, now, home])
  useEffect(() => {
    if (!shown) return
    const root = document.documentElement
    root.dataset.levelUp = ''
    const t = setTimeout(() => setShown(null), SHOW_MS)
    return () => {
      clearTimeout(t)
      delete root.dataset.levelUp
    }
  }, [shown])
  if (!shown) return null
  return createPortal(
    <div className={`level-up ${shown.on === document.body ? 'whole' : ''}`} role="status" aria-label={`New level: ${shown.to}`} onClick={() => setShown(null)}>
      <div className="level-up-in" aria-hidden>
        <div className="level-up-shield">
          {SQUARES.map((style, i) => (
            <i key={i} style={style} />
          ))}
          <Shield size={170} full />
          <Shield size={170} full />
          <b>{shown.from}</b>
          <b>{shown.to}</b>
        </div>
        <span>New level</span>
      </div>
    </div>,
    shown.on,
  )
}
