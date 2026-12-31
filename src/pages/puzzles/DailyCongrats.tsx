import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { FACE_PIECES, PIECE_NAMES } from '../../components/DefaultFace'
import { DailyIcon } from '../../components/HomeWidgets'
import { SolidIcon } from '../../components/NavIcons'
import { closeWindow, WindowDialog } from '../../components/WindowDialog'
import { dayDate } from '../../lib/puzzles'

/** The mated king has fallen by then. */
const WAIT_MS = 1700

/** The dark squares of the board behind the page: four rows of 52. */
const SQUARES = Array.from({ length: 16 }, (_, i) => `M${(i % 4) * 104 + (i >> 2 & 1 ? 52 : 0)} ${(i >> 2) * 52}h52v52h-52z`).join('')

/** What bursts out of the page as its tick lands: the board's squares, and a piece for every third. The same each time. */
const BITS = Array.from({ length: 42 }, (_, i) => {
  const side = i % 2 ? 1 : -1
  const far = 40 + ((i * 53) % 250)
  const style = {
    '--x': `${side * far}px`,
    '--up': `${-(70 + ((i * 71) % 150))}px`,
    '--down': `${190 + ((i * 47) % 170)}px`,
    '--turn': `${side * (200 + ((i * 83) % 420))}deg`,
    '--size': `${i % 3 ? 8 + ((i * 5) % 7) : 24 + ((i * 7) % 8)}px`,
    '--tint': ['var(--goal-done)', 'var(--gold)', 'var(--bit)', '#5c97ff'][(i >> 1) % 4],
    animationDelay: `${430 + ((i * 29) % 110)}ms`,
    animationDuration: `${1500 + ((i * 97) % 700)}ms`,
  } as CSSProperties
  return { style, piece: i % 3 ? null : PIECE_NAMES[(i / 3) % PIECE_NAMES.length] }
})

/**
 * Once you've solved it, when the board has had its moment: well done, and the way to send it to a friend. A new level
 * shows first (LevelUp.tsx), and it doesn't come over something you've opened meanwhile.
 */
export function DailyCongrats({ day, onShare, onClose }: { day: number; onShare: () => void; onClose: () => void }) {
  const [shown, setShown] = useState(false)
  const body = useRef<HTMLDivElement>(null)
  const share = useRef(false)
  useEffect(() => {
    if (shown) return
    let t: ReturnType<typeof setTimeout>
    const look = () => {
      if ('levelUp' in document.documentElement.dataset) t = setTimeout(look, 300)
      else if (document.querySelector('dialog[open], .dt-over')) onClose()
      else setShown(true)
    }
    t = setTimeout(look, WAIT_MS)
    return () => clearTimeout(t)
  }, [shown, onClose])
  // (Not on its ✕, where a window puts it.)
  useEffect(() => {
    if (shown) body.current?.focus()
  }, [shown])
  if (!shown) return null
  const close = () => closeWindow(body.current!.closest('dialog'))
  return (
    <WindowDialog
      title="Well done!"
      className="dp-congrats"
      onClose={() => {
        onClose()
        if (share.current) onShare()
      }}
    >
      <div ref={body} tabIndex={-1}>
        <div className="dp-congrats-art">
          <svg className="dp-congrats-board" viewBox="0 0 416 208" preserveAspectRatio="xMidYMin slice" shapeRendering="crispEdges" aria-hidden>
            <path d={SQUARES} />
          </svg>
          <DailyIcon done date={dayDate(day).getUTCDate()} />
          {BITS.map(({ style, piece }, i) =>
            piece ? (
              <svg key={i} className="dp-bit" style={style} viewBox="0 0 24 24" aria-hidden>
                <path d={FACE_PIECES[piece]} />
              </svg>
            ) : (
              <i key={i} className="dp-bit" style={style} />
            ),
          )}
        </div>
        <h3>Well done!</h3>
        <p>Think your friends can solve it too?</p>
        <div className="dp-congrats-acts">
          <button className="btn line-btn" onClick={close}>
            Close
          </button>
          <button
            className="btn accent-btn"
            onClick={() => {
              share.current = true
              close()
            }}
          >
            <SolidIcon name="share" />
            Share
          </button>
        </div>
      </div>
    </WindowDialog>
  )
}
