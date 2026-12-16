import { useEffect, useState, type CSSProperties } from 'react'
import { COACH_BLINK_MS, blinkGap, COACH_EYE_Y, COACH_EYES, COACH_HEAD } from '../../components/RookCoach'
import { TypedLine } from '../../components/TypedLine'
import { guestHere } from '../../lib/getStarted'
import { afterSignIn } from '../../lib/router'
import { LATER, linesFor, type Moment, type Visit } from './lines'

/** Looking out at you, at what you're filling in, with her eyes shut (a password), or pleased. */
export type GreeterMood = 'out' | 'form' | 'shut' | 'happy'

/** How long she's pleased after a tap. */
const PLEASED_MS = 1600

const thisVisit = (): Visit => ({ hour: new Date().getHours(), next: afterSignIn(location.pathname + location.search), ...guestHere() })

interface Props {
  /** What's going on: she has something to say about each. */
  moment: Moment
  /** How many times it has gone wrong on this step: another line each time. */
  tries: number
  /** A request is on its way: she waits for how it ends before saying anything else. */
  busy: boolean
  mood: GreeterMood
}

/**
 * Cassie beside the form: she says what each step wants (lines.ts), and shuts her eyes while you type a password. Tap
 * her and she says something else.
 */
export function Greeter({ moment: now, tries, busy, mood }: Props) {
  const [visit] = useState(thisVisit)
  const [seed] = useState(() => Math.floor(Math.random() * 1000))
  const [said, setSaid] = useState({ moment: now, tries, taps: 0, late: false })
  if (!busy && (said.moment !== now || said.tries !== tries)) setSaid({ moment: now, tries, taps: 0, late: false })
  const { moment, taps, late } = said
  const lines = linesFor(moment, visit, seed)
  const text = late ? LATER[moment]![0] : lines[(Math.max(0, said.tries - 1) + taps) % lines.length]

  // A while on the same step: a word about that, once.
  useEffect(() => {
    const later = LATER[moment]
    if (!later) return
    const timer = setTimeout(() => setSaid((s) => ({ ...s, late: true })), later[1])
    return () => clearTimeout(timer)
  }, [moment])

  const [pleased, setPleased] = useState(0)
  useEffect(() => {
    if (!pleased) return
    const timer = setTimeout(() => setPleased(0), PLEASED_MS)
    return () => clearTimeout(timer)
  }, [pleased])
  const tap = () => {
    setSaid((s) => ({ ...s, late: false, taps: s.taps + 1 }))
    setPleased(Date.now())
  }
  const face = mood !== 'shut' && pleased ? 'happy' : mood

  const [blink, setBlink] = useState(false)
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let timer = 0
    const next = () => {
      timer = window.setTimeout(() => {
        setBlink(true)
        timer = window.setTimeout(() => {
          setBlink(false)
          next()
        }, COACH_BLINK_MS)
      }, blinkGap())
    }
    next()
    return () => clearTimeout(timer)
  }, [])
  return (
    // Pressing her keeps you in the box you're filling in.
    <button type="button" className="cassie-tap auth-talk" onMouseDown={(e) => e.preventDefault()} onClick={tap} aria-label="Talk to Cassie">
      {/* Her drawing as CassieStage's: 124 units tall, her foot 110 down, her head starting at --top. */}
      <span className="cassie-float auth-cassie" style={{ '--top': 28 / 124 } as CSSProperties}>
        <span className="cassie-shadow" aria-hidden />
        <span className="cassie-bob">
          <span className="cassie-says">
            <span className="sr-only" aria-live="polite">
              {text}
            </span>
            <TypedLine text={text} />
          </span>
          <svg className={`cassie-stage auth-face ${face} ${blink ? 'blink' : ''}`} viewBox="0 -16 120 124" aria-hidden>
            <g className="cassie-in">
              <path className="coach-face-head" d={COACH_HEAD} />
              <g className="auth-look">
                <g className="cassie-eyes" style={{ transformOrigin: `60px ${COACH_EYE_Y}px` }}>
                  {COACH_EYES.map((x) => (
                    <ellipse key={x} className="cassie-eye" cx={x} cy={COACH_EYE_Y} rx="6" ry="8.5" />
                  ))}
                </g>
              </g>
              <path className="cassie-line auth-shut" d="M38 54H52M68 54H82" />
              <path className="cassie-line auth-happy" d="M38 55Q45 44 52 55M68 55Q75 44 82 55" />
            </g>
          </svg>
        </span>
      </span>
    </button>
  )
}
