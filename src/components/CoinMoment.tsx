import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { createPortal } from 'react-dom'
import { mileThing } from '../lib/feedThings'
import { quipOf, reachedOf, type Milestone } from '../lib/milestones'
import type { BoardTheme } from '../lib/settings'
import { Coin, CoinEdge } from './Coin'
import { PostWindow } from './PostWindow'
import { closeWindow } from './WindowDialog'

const EDGES = [-8, -6, -4, -2, 0, 2, 4, 6]
/** The squares that fly out as it lands, the same every time. */
const SQUARES = Array.from({ length: 26 }, (_, i) => {
  const angle = (i / 26) * 2 * Math.PI + (i % 3) * 0.12
  const far = 150 + ((i * 37) % 90)
  return { '--size': `${8 + ((i * 5) % 10)}px`, '--x': `${Math.round(Math.cos(angle) * far)}px`, '--y': `${Math.round(Math.sin(angle) * far)}px`, '--turn': `${i % 2 ? 170 : -150}deg`, '--tint': ['#a5c2ff', '#1b4ef5', '#5c97ff'][i % 3] } as CSSProperties
})

interface Props {
  milestone: Milestone
  /** Your profile is public, so it can go on the feed. */
  may: boolean
  theme: BoardTheme
  onClose: () => void
}

/** A milestone, just reached: its coin spins in over the whole page, and can go on the feed from there. */
export function CoinMoment({ milestone, may, theme, onClose }: Props) {
  const { facts } = milestone
  const dialog = useRef<HTMLDialogElement>(null)
  const coin = useRef<HTMLDivElement>(null)
  const [posting, setPosting] = useState(false)
  useEffect(() => {
    const el = dialog.current
    if (!el || el.open) return
    el.showModal()
    // It came by itself: no button is lit until a key is pressed.
    el.focus()
  }, [])
  // It leans toward the pointer.
  const lean = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse' || !coin.current) return
    const box = coin.current.getBoundingClientRect()
    coin.current.style.transform = `rotateY(${((e.clientX - box.left - box.width / 2) / innerWidth) * 50}deg) rotateX(${((box.top + box.height / 2 - e.clientY) / innerHeight) * 36}deg)`
  }
  const close = () => closeWindow(dialog.current)
  return createPortal(
    <>
      <dialog
        ref={dialog}
        className="coin-moment"
        tabIndex={-1}
        aria-label={reachedOf(facts)}
        onPointerMove={lean}
        onClose={onClose}
        onCancel={(e) => {
          e.preventDefault()
          close()
        }}
      >
        <div className="coin-stage" aria-hidden>
          {SQUARES.map((style, i) => (
            <i key={i} style={style} />
          ))}
          <div ref={coin} className="coin-lean">
            <div className="coin-spin">
              {EDGES.map((z) => (
                <CoinEdge key={z} z={z} />
              ))}
              <span>
                <Coin facts={facts} />
              </span>
              <span className="back">
                <Coin facts={facts} />
              </span>
              <b />
            </div>
          </div>
        </div>
        <h2>{reachedOf(facts)}</h2>
        <p>{quipOf(facts)}</p>
        <div className="coin-acts">
          {may && (
            <button className="btn fd-go" onClick={() => setPosting(true)}>
              Post to feed
            </button>
          )}
          <button className="btn line-btn" onClick={close}>
            Close
          </button>
        </div>
      </dialog>
      {posting && <PostWindow start={mileThing(milestone)} things={null} may={may} games={[]} theme={theme} onShared={close} onClose={() => setPosting(false)} />}
    </>,
    document.body,
  )
}
