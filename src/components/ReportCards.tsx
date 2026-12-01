import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { ScrollArea } from './ScrollArea'

const MS = 380
const EASE = 'cubic-bezier(0.3, 0.8, 0.2, 1)'
/** What slides to its new place as the report opens and closes: the rows, and the button with the foot. */
const ROWS = '.faceoff-row, .rv-expand'
const ROUND = 16

/**
 * Where the report and its rows are, in window pixels: the rows by their middles. Open and closed they're different
 * heights with their text in the middle, so lined up by their tops the text jumped at the closed end.
 */
function measure(sheet: HTMLElement) {
  const rows = [...sheet.querySelectorAll<HTMLElement>(ROWS)]
  const middle = (r: DOMRect) => r.top + r.height / 2
  return { box: sheet.getBoundingClientRect(), rows, middles: rows.map((r) => middle(r.getBoundingClientRect())) }
}
type Place = ReturnType<typeof measure>

/**
 * Sliding rows reach past the list's end, which then looks as if it scrolls: its handle and fade are off meanwhile
 * (index.css), and it looks again (as after a scroll) once they've stopped.
 */
function setMoving(sheet: HTMLElement, moving: boolean) {
  sheet.toggleAttribute('data-moving', moving)
  if (!moving) sheet.querySelector('.scroll-area')?.dispatchEvent(new Event('scroll'))
}

/**
 * Desktop's finished review: the coach's words, the scores and verdicts, and the graph. The button in their bottom right corner opens them
 * over the words and the graph, all in view at once (for a screenshot); the same button or Escape closes them. The
 * sheet is uncovered from where it was to its full size while each row slides to its new place, so nothing stretches.
 */
export function ReportCards({ talk, graph, summary }: { talk: ReactNode; graph: ReactNode; summary: ReactNode }) {
  const sheet = useRef<HTMLDivElement>(null)
  const [full, setFull] = useState(false)
  // Where everything was as it was opened, to open from; and what's moving.
  const from = useRef<Place | null>(null)
  const moving = useRef<Animation[]>([])

  /** Moves the open sheet between its full size and `small` (the closed layout). */
  const morph = useCallback((el: HTMLElement, small: Place, big: Place, opening: boolean) => {
    const cut = `inset(${small.box.top - big.box.top}px 0 ${big.box.bottom - small.box.bottom}px 0 round 0)`
    const whole = `inset(0 0 0 0 round ${ROUND}px)`
    setMoving(el, true)
    const play = (target: HTMLElement, closed: Keyframe, open: Keyframe) =>
      target.animate(opening ? [closed, open] : [open, closed], { duration: MS, easing: EASE, fill: opening ? 'none' : 'forwards' })
    moving.current = [
      play(el, { clipPath: cut }, { clipPath: whole }),
      ...big.rows.map((row, i) => play(row, { transform: `translateY(${small.middles[i] - big.middles[i]}px)` }, { transform: 'none' })),
    ]
    return moving.current[0].finished
  }, [])

  const toggle = useCallback(() => {
    const el = sheet.current
    // While it's moving, let it arrive first.
    if (!el || moving.current.some((a) => a.playState === 'running')) return
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return setFull((f) => !f)
    if (!full) {
      from.current = measure(el)
      return setFull(true)
    }
    const big = measure(el)
    // The closed layout, measured before anything is drawn.
    el.classList.remove('full')
    const small = measure(el)
    el.classList.add('full')
    void morph(el, small, big, false).then(
      () => setFull(false),
      () => {},
    )
  }, [full, morph])

  useLayoutEffect(() => {
    const el = sheet.current
    const small = from.current
    from.current = null
    if (!el) return
    if (full && small)
      void morph(el, small, measure(el), true).then(
        () => setMoving(el, false),
        () => {},
      )
    // Closed: what held it there as it closed lets go, now that its own layout is the same.
    if (!full) {
      moving.current.forEach((a) => a.cancel())
      moving.current = []
      setMoving(el, false)
    }
  }, [full, morph])

  useEffect(() => {
    if (!full) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.querySelector('dialog[open]')) toggle()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [full, toggle])

  const label = full ? 'Close the full report' : 'Show the full report'
  return (
    <div className="an-cards rv-cards">
      <section className="an-card rv-report">
        {/* Covered while the report is open: out of the keyboard's way too. */}
        <div inert={full}>{talk}</div>
        <div ref={sheet} className={`rv-sheet ${full ? 'full' : ''}`}>
          <ScrollArea label="Scores and verdicts">{summary}</ScrollArea>
          <button className="icon-btn rv-expand" onClick={toggle} aria-expanded={full} aria-label={label} title={full ? `${label} (Esc)` : label}>
            {/* The way it grows, up and down. Focus's arrows are for the whole board. */}
            <svg className="line-icon" viewBox="0 0 24 24" aria-hidden>
              <path d={full ? 'M6.5 3.5 12 9l5.5-5.5M6.5 20.5 12 15l5.5 5.5' : 'M6.5 9 12 3.5 17.5 9M6.5 15l5.5 5.5 5.5-5.5'} />
            </svg>
          </button>
        </div>
      </section>
      <section className="an-card" inert={full}>
        {graph}
      </section>
    </div>
  )
}
