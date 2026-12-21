import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { CLASS_INFO, verdictColor } from '../lib/classify'
import { ANSWER_MAX, moveWords, sendAnswer, toAsk, type HelpTask, type VerdictAnswer } from '../lib/help'
import { COACH_MOVES, VERDICT_MOVES, type CoachMove, type HelpMove, type VerdictMove } from '../lib/helpMoves'
import type { BoardTheme } from '../lib/settings'
import { ClassIcon } from './ClassIcon'
import { CoachFace } from './CoachFace'
import { MiniBoard } from './MiniBoard'
import { Sheet } from './Sheet'
import { WindowDialog } from './WindowDialog'

// Help us get better's two questions, a move at a time in a window (a sheet on a phone): how you'd explain it, and
// whether its verdict is right. Each answer goes straight in; a move answered isn't asked again on this device.

/** How long an answer shows before the next move. */
const NEXT_MS = 800

const TITLE: Record<HelpTask, string> = { coach: 'Train the coach', verdict: 'Tune the verdicts' }
const PICKS: { answer: VerdictAnswer; label: string }[] = [
  { answer: 'harsh', label: 'Too harsh' },
  { answer: 'right', label: 'Right' },
  { answer: 'generous', label: 'Too generous' },
]

export function HelpTaskWindow({ task, theme, onClose }: { task: HelpTask; theme: BoardTheme; onClose: () => void }) {
  const phone = useMediaQuery('(max-width: 1140px)')
  const body = task === 'coach' ? <CoachTask theme={theme} /> : <VerdictTask theme={theme} />
  return phone ? (
    <Sheet bottom title={TITLE[task]} onClose={onClose}>
      <div className="help-task-sheet">{body}</div>
    </Sheet>
  ) : (
    <WindowDialog title={TITLE[task]} className="help-dialog" onClose={onClose}>
      {body}
    </WindowDialog>
  )
}

/** The moves left to ask about, the one shown, and sending an answer to it. */
function useMoves<T extends HelpMove>(task: HelpTask, moves: T[]) {
  const [left] = useState(() => toAsk(task, moves))
  const [i, setI] = useState(0)
  const [state, setState] = useState<'asking' | 'sending' | 'sent'>('asking')
  const [error, setError] = useState<string | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  const next = () => {
    setI((n) => n + 1)
    setState('asking')
    setError(null)
  }
  const send = async (answer: string) => {
    setState('sending')
    setError(null)
    const failed = await sendAnswer(task, left[i].id, answer)
    setError(failed)
    setState(failed ? 'asking' : 'sent')
    if (!failed) timer.current = setTimeout(next, NEXT_MS)
  }
  return { move: left[i] as T | undefined, state, error, next, send }
}

function Task({ move, theme, grade, children }: { move: HelpMove; theme: BoardTheme; grade?: VerdictMove['verdict']; children: ReactNode }) {
  // From the side of whoever made the move.
  const orientation = move.fen.split(' ')[1] === 'w' ? 'black' : 'white'
  return (
    <div className="help-task">
      <div className="help-board-box">
        <MiniBoard fen={move.fen} orientation={orientation} theme={theme} lastMove={[move.uci.slice(0, 2), move.uci.slice(2, 4)]} grade={grade} label={moveWords(move.san)} />
      </div>
      <div className="help-ask">{children}</div>
    </div>
  )
}

const DONE = <p className="help-all-done">That’s all of them. Thank you!</p>

const Problem = ({ error }: { error: string | null }) =>
  error && (
    <p className="help-problem" role="alert">
      {error}
    </p>
  )

function CoachTask({ theme }: { theme: BoardTheme }) {
  const { move, state, error, next, send } = useMoves<CoachMove>('coach', COACH_MOVES)
  const [text, setText] = useState('')
  useEffect(() => setText(''), [move])
  if (!move) return DONE
  const label = 'How would you explain it?'
  return (
    <Task move={move} theme={theme}>
      <div className="help-said">
        <span className="help-face">
          <CoachFace happy={state === 'sent'} moodKey={state} />
        </span>
        <div>
          <strong>{moveWords(move.san)}</strong>
          <p>{move.says}</p>
        </div>
      </div>
      <textarea className="input" value={text} maxLength={ANSWER_MAX} readOnly={state !== 'asking'} onChange={(e) => setText(e.target.value)} placeholder={label} aria-label={label} />
      <Problem error={error} />
      <div className="help-foot">
        <button className="btn ghost" onClick={next} disabled={state !== 'asking'}>
          Skip
        </button>
        <button className="btn accent-btn" onClick={() => void send(text)} disabled={state === 'sending' || (state === 'asking' && !text.trim())}>
          {state === 'sent' ? 'Thank you!' : 'Send'}
        </button>
      </div>
    </Task>
  )
}

function VerdictTask({ theme }: { theme: BoardTheme }) {
  const { move, state, error, next, send } = useMoves<VerdictMove>('verdict', VERDICT_MOVES)
  const [picked, setPicked] = useState<VerdictAnswer | null>(null)
  useEffect(() => setPicked(null), [move, error])
  if (!move) return DONE
  return (
    <Task move={move} theme={theme} grade={move.verdict}>
      <div className="help-said verdict">
        <ClassIcon cls={move.verdict} size={40} />
        <div>
          <strong>{moveWords(move.san)}</strong>
          <p style={{ color: verdictColor(move.verdict) }}>{CLASS_INFO[move.verdict].label}</p>
        </div>
      </div>
      <div className="help-picks" role="group" aria-label="Is the verdict right?">
        {PICKS.map(({ answer, label }) => (
          <button
            key={answer}
            className={`btn line-btn ${picked === answer ? 'on' : ''}`}
            aria-pressed={picked === answer}
            disabled={state !== 'asking' && picked !== answer}
            onClick={() => {
              if (state !== 'asking') return
              setPicked(answer)
              void send(answer)
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <Problem error={error} />
      <div className="help-foot">
        <button className="btn ghost" onClick={next} disabled={state !== 'asking'}>
          Skip
        </button>
      </div>
    </Task>
  )
}
