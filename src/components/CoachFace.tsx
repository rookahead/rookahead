import { useEffect, useRef, useState } from 'react'
import { RESTING, wakeCassie, type Beat, type Cassie } from '../lib/cassie'

// The coach's face on its own: the rook's head (its battlements and its face, no body), with eyes that do the talking
// (lib/cassie.ts moves it). On a puzzle it lives the puzzle with you (`beat`) and watches the piece in your hand;
// elsewhere its eyes follow the pointer, and it smiles at good news. With reduced motion it keeps still and only shows
// its mood.

interface Props {
  /** Good news: the face smiles for a moment (and again whenever `moodKey` changes). */
  happy?: boolean
  moodKey?: string
  /** Something's not right: the eyes stay narrowed. */
  wary?: boolean
  /** On a puzzle: what has just happened there. Each new one (`n`) plays. */
  beat?: { what: Beat; n: number }
  /** No movement (Piece animation off), only its mood. */
  still?: boolean
}

/** The piece in your hand, or the one you've clicked, on the page's board: where it is on the screen. */
function pieceInHand(pointer: { x: number; y: number }) {
  if (document.querySelector('cg-board piece.dragging')) return pointer
  // (The board keeps hidden squares to use again.)
  const box = [...document.querySelectorAll('cg-board square.selected')].map((e) => e.getBoundingClientRect()).find((r) => r.width > 0)
  return box ? { x: box.left + box.width / 2, y: box.top + box.height / 2 } : null
}

export function CoachFace({ happy = false, moodKey = '', wary = false, beat, still: off = false }: Props) {
  const root = useRef<HTMLSpanElement>(null)
  const cassie = useRef<Cassie>(null)
  const [reduced] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  const still = off || reduced
  const solving = Boolean(beat)

  useEffect(() => {
    const c = wakeCassie(root.current!, still)
    cassie.current = c
    return () => c.stop()
  }, [still])

  const what = beat?.what
  useEffect(() => {
    if (what) cassie.current!.beat(what)
  }, [what, beat?.n, still])

  useEffect(() => {
    if (happy && !solving) cassie.current!.cheer()
  }, [happy, moodKey, solving, still])

  useEffect(() => {
    if (!wary) return
    cassie.current!.wary(true)
    return () => cassie.current!.wary(false)
  }, [wary, still])

  // What it watches: a piece on a puzzle's board; elsewhere the pointer, until that has been still for a while.
  useEffect(() => {
    if (still || (!solving && !matchMedia('(hover: hover)').matches)) return
    let frame = 0
    let timer = 0
    let pointer = { x: 0, y: 0 }
    const see = () => cassie.current!.watch(solving ? pieceInHand(pointer) : pointer)
    const move = (e: PointerEvent) => {
      pointer = { x: e.clientX, y: e.clientY }
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(see)
      if (solving) return
      clearTimeout(timer)
      timer = window.setTimeout(() => cassie.current!.watch(null), 2500)
    }
    // The board picks up and puts down in its own time.
    const press = () => {
      clearTimeout(timer)
      timer = window.setTimeout(see, 60)
    }
    window.addEventListener('pointermove', move)
    if (solving) for (const e of ['pointerdown', 'pointerup', 'pointercancel']) window.addEventListener(e, press)
    return () => {
      cancelAnimationFrame(frame)
      clearTimeout(timer)
      window.removeEventListener('pointermove', move)
      for (const e of ['pointerdown', 'pointerup', 'pointercancel']) window.removeEventListener(e, press)
    }
  }, [solving, still])

  const smiling = solving ? what === 'solved' || what === 'after' : happy
  return (
    <span ref={root} className={`coach-face ${still ? '' : 'moving'} ${solving ? 'solving' : ''}`}>
      <i className="coach-face-shade" aria-hidden />
      <i className="coach-face-glow" aria-hidden />
      <span className="coach-face-sway">
        <span className="coach-face-sway">
          <svg viewBox="16 6 88 92" role="img" aria-label={smiling ? 'The coach, smiling' : 'The coach'}>
            <g>
              <path className="coach-face-head" d={RESTING.head} />
              {RESTING.eyes.map((e, i) => (
                <path key={i} className="coach-face-eye" d={e.open} />
              ))}
              {RESTING.eyes.map((_, i) => (
                <path key={i} className="coach-face-line" />
              ))}
            </g>
          </svg>
        </span>
      </span>
    </span>
  )
}
