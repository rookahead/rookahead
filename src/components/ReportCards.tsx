import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { ScrollArea } from './ScrollArea'
import { ScrollHandle } from './ScrollHandle'

const MS = 380
const EASE = 'cubic-bezier(0.3, 0.8, 0.2, 1)'
/** What slides to its new place as the report opens and closes: the rows, and the button with the foot. */
const ROWS = '.faceoff-row, .rv-expand'
const ROUND = 16

/**
 * Where the report and its rows are, in window pixels: the rows by their middles. Open and closed they're different
 * heights with their text in the middle, so lined up by their tops the text jumped at the closed end. Closed, only
 * the part scrolled into view counts, its corners round where the column's are.
 */
function measure(sheet: HTMLElement) {
  const rows = [...sheet.querySelectorAll<HTMLElement>(ROWS)]
  const middle = (r: DOMRect) => r.top + r.height / 2
  const box = sheet.getBoundingClientRect()
  const view = sheet.classList.contains('full') ? box : sheet.closest('.rv-scroll')!.getBoundingClientRect()
  const top = Math.max(box.top, view.top)
  return {
    top,
    bottom: Math.max(top, Math.min(box.bottom, view.bottom)),
    corners: `${box.top < view.top ? ROUND : 0}px ${box.top < view.top ? ROUND : 0}px ${ROUND}px ${ROUND}px`,
    rows,
    middles: rows.map((r) => middle(r.getBoundingClientRect())),
  }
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
 * Desktop's finished review: the report (the coach's words, the scores and verdicts) and the phases' card under it
 * scroll together over the graph, which stays.
 * The button in the report's bottom right corner opens the scores and verdicts over all of it, all in view at once
 * (for a screenshot); the same button or Escape closes them, back where you had scrolled to. The sheet is uncovered
 * from where it was to its full size while each row slides to its new place, so nothing stretches.
 */
export function ReportCards({ talk, graph, summary, phases }: { talk: ReactNode; graph: ReactNode; summary: ReactNode; phases: ReactNode }) {
  const scroller = useRef<HTMLDivElement>(null)
  const report = useRef<HTMLElement>(null)
  const sheet = useRef<HTMLDivElement>(null)
  // The report goes on past the column's foot: it fades there.
  const [cut, setCut] = useState(false)
  const [full, setFull] = useState(false)
  // Where everything was as it was opened, to open from; and what's moving.
  const from = useRef<Place | null>(null)
  const moving = useRef<Animation[]>([])

  /** Moves the open sheet between its full size and `small` (the closed layout). */
  const morph = useCallback((el: HTMLElement, small: Place, big: Place, opening: boolean) => {
    const part = `inset(${small.top - big.top}px 0 ${big.bottom - small.bottom}px 0 round ${small.corners})`
    const whole = `inset(0 0 0 0 round ${ROUND}px)`
    setMoving(el, true)
    const play = (target: HTMLElement, closed: Keyframe, open: Keyframe) =>
      target.animate(opening ? [closed, open] : [open, closed], { duration: MS, easing: EASE, fill: opening ? 'none' : 'forwards' })
    moving.current = [
      play(el, { clipPath: part }, { clipPath: whole }),
      ...big.rows.map((row, i) => play(row, { transform: `translateY(${small.middles[i] - big.middles[i]}px)` }, { transform: 'none' })),
    ]
    return moving.current[0].finished
  }, [])

  const toggle = useCallback(() => {
    const el = sheet.current
    const card = report.current
    // While it's moving, let it arrive first.
    if (!el || !card || moving.current.some((a) => a.playState === 'running')) return
    // Open, the sheet is out of the report, which keeps its height: so the column stays where it was scrolled to.
    const hold = () => (card.style.height = `${card.getBoundingClientRect().height}px`)
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!full) {
      if (!still) from.current = measure(el)
      hold()
      return setFull(true)
    }
    if (still) return setFull(false)
    const big = measure(el)
    // The closed layout, measured before anything is drawn.
    el.classList.remove('full')
    card.style.height = ''
    const small = measure(el)
    hold()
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
      if (report.current) report.current.style.height = ''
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

  useEffect(() => {
    const el = scroller.current
    if (!el || full) return
    const look = () => setCut(sheet.current!.getBoundingClientRect().bottom > el.getBoundingClientRect().bottom + 2)
    look()
    const sizes = new ResizeObserver(look)
    for (const part of [el, ...el.children]) sizes.observe(part)
    el.addEventListener('scroll', look, { passive: true })
    return () => {
      sizes.disconnect()
      el.removeEventListener('scroll', look)
    }
  }, [full])

  const label = full ? 'Close the full report' : 'Show the full report'
  return (
    <div className="an-cards rv-cards">
      <div ref={scroller} className={`rv-scroll ${full ? 'held' : ''} ${cut ? 'cut' : ''}`} tabIndex={full ? -1 : 0} role="region" aria-label="Game report">
        <section ref={report} className="an-card rv-report">
          {/* Covered while the report is open: out of the keyboard's way too. */}
          <div inert={full}>{talk}</div>
          <div ref={sheet} className={`rv-sheet ${full ? 'full' : ''}`}>
            <ScrollArea label="Scores and verdicts" still={!full}>
              {summary}
            </ScrollArea>
            <button className="icon-btn rv-expand" onClick={toggle} aria-expanded={full} aria-label={label} title={full ? `${label} (Esc)` : label}>
              {/* The way it grows, up and down. Focus's arrows are for the whole board. */}
              <svg className="line-icon" viewBox="0 0 24 24" aria-hidden>
                <path d={full ? 'M6.5 3.5 12 9l5.5-5.5M6.5 20.5 12 15l5.5 5.5' : 'M6.5 9 12 3.5 17.5 9M6.5 15l5.5 5.5 5.5-5.5'} />
              </svg>
            </button>
          </div>
        </section>
        {phases && (
          <section className="an-card rv-phases" inert={full}>
            {phases}
          </section>
        )}
      </div>
      <ScrollHandle target={scroller} inside whole />
      <section className="an-card" inert={full}>
        {graph}
      </section>
    </div>
  )
}
