import { useEffect, useRef, useState } from 'react'
import { FACE_PIECES, PIECE_NAMES } from '../../components/DefaultFace'
import { DailyIcon } from '../../components/HomeWidgets'
import { SolidIcon } from '../../components/NavIcons'
import { closeWindow, WindowDialog } from '../../components/WindowDialog'
import { dayDate } from '../../lib/puzzles'

/** The mated king has fallen by then. */
const WAIT_MS = 1700

/** The dark squares of the board behind the page: four rows of 52. */
const SQUARES = Array.from({ length: 16 }, (_, i) => `M${(i % 4) * 104 + (i >> 2 & 1 ? 52 : 0)} ${(i >> 2) * 52}h52v52h-52z`).join('')

/** What the board breaks into as the tick lands: each dark square, and with it a bit or a piece. */
const BITS = Array.from({ length: 16 }, (_, i) => {
  const row = i >> 2
  const at = { col: (i % 4) * 2 + (row % 2), row }
  return [
    { ...at, square: true, tint: ['#1b4ef5', '#5c97ff', 'var(--goal-done)'][i % 5 === 0 ? 2 : i % 2], piece: null },
    { ...at, square: false, tint: ['var(--goal-done)', 'var(--bit)', '#5c97ff', '#1b4ef5'][(i + row) % 4], piece: i % 2 ? null : PIECE_NAMES[(i / 2) % PIECE_NAMES.length] },
  ]
}).flat()

const between = (a: number, b: number) => a + Math.random() * (b - a)

/** Throws them up and out from where they were on the board, to fall past the window. Each flight is worked out once and handed to the browser to play. */
function breakUp(art: HTMLElement) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const width = art.offsetWidth
  // (As the board is drawn: 8 squares across, or its middle on a narrow phone.)
  const square = Math.max(52, width / 8)
  const middle = art.offsetHeight / 2
  art.querySelectorAll<HTMLElement>('.dp-bit').forEach((el, i) => {
    const bit = BITS[i]
    let x = width / 2 + (bit.col - 3.5) * square
    let y = (bit.row + 0.5) * square
    const dx = x - width / 2
    const far = Math.hypot(dx, y - middle)
    const size = bit.square ? square * 0.9 : bit.piece ? between(24, 34) : between(8, 15)
    el.style.width = el.style.height = `${size}px`
    el.style.margin = `${-size / 2}px`
    let vx = dx * (bit.square ? between(1.8, 2.9) : between(2, 4.2))
    let vy = -(bit.square ? between(560, 900) : between(500, 1050))
    const spin = bit.square ? between(-5, 5) : between(-7, 7)
    const flip = bit.piece ? 0 : between(3, 8)
    const seconds = bit.square ? 2.4 : 2.2
    const steps = 48
    const dt = seconds / steps
    const slow = Math.exp(-1.4 * dt)
    const frames: Keyframe[] = []
    for (let k = 0; k <= steps; k++) {
      const t = k * dt
      const scale = bit.square ? Math.max(0.25, 1 - t * 0.45) : 1
      const turned = Math.max(0.12, Math.abs(Math.cos(flip * t)))
      frames.push({ opacity: Math.min(1, (seconds - t) / 0.45), transform: `translate(${x}px, ${y}px) rotate(${spin * t}rad) scale(${scale}, ${scale * turned})` })
      vx *= slow
      vy = vy * slow + 1500 * dt
      x += vx * dt
      y += vy * dt
    }
    el.animate(frames, { duration: seconds * 1000, delay: 420 + far / 1.5 })
  })
}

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
    if (!shown) return
    body.current!.focus()
    breakUp(body.current!.querySelector<HTMLElement>('.dp-congrats-art')!)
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
          {BITS.map(({ tint, piece }, i) =>
            piece ? (
              <svg key={i} className="dp-bit" style={{ fill: tint }} viewBox="0 0 24 24" aria-hidden>
                <path d={FACE_PIECES[piece]} />
              </svg>
            ) : (
              <i key={i} className="dp-bit" style={{ background: tint }} />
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
