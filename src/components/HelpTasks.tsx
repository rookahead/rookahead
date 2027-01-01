import type { DrawShape } from '@lichess-org/chessground/draw'
import type { Key } from '@lichess-org/chessground/types'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { useMoveSounds } from '../hooks/useMoveSounds'
import { CLASS_INFO, verdictColor, type MoveClass } from '../lib/classify'
import { favoured, formatScore } from '../lib/evaluation'
import { ANSWER_MAX, moveWords, sendAnswer, toAsk, type HelpTask, type VerdictAnswer } from '../lib/help'
import { COACH_MOVES, helpGame, VERDICT_MOVES, type CoachMove, type HelpLine, type HelpMove, type VerdictMove } from '../lib/helpMoves'
import type { Settings } from '../lib/settings'
import { stepFrom, type GameTree, type MoveNode } from '../lib/tree'
import { Board } from './Board'
import { ClassIcon } from './ClassIcon'
import { CoachFace } from './CoachFace'
import { EvalBar } from './EvalBar'
import { HoldButton } from './HoldButton'
import { NavIcon } from './NavIcons'
import { Sheet } from './Sheet'
import { WindowDialog } from './WindowDialog'

// The two questions of Become a contributor (the page asks the first, for the Analyst's badge), a move at a time in a window (a sheet on a phone): how you'd explain it, and
// whether its verdict is right. The board has the move's whole game to step through, with the engine's score and lines. Each answer goes straight in; a move answered isn't asked again on this device.

/** How long an answer shows before the next move. */
const NEXT_MS = 800

const TITLE: Record<HelpTask, string> = { coach: 'Train the coach', verdict: 'Tune the verdicts' }
const PICKS: { answer: VerdictAnswer; label: string; note: string }[] = [
  { answer: 'harsh', label: 'Too harsh', note: 'It’s better than that' },
  { answer: 'right', label: 'Right', note: 'I’d say the same' },
  { answer: 'generous', label: 'Too generous', note: 'It’s not that good' },
]

/** The verdicts asked about, in a few words (docs/rulebook.md has them in full). */
const MEANS: Partial<Record<MoveClass, string>> = {
  legendary: 'a sacrifice few would find',
  brilliant: 'a sacrifice that works',
  great: 'the only good move',
  inaccuracy: 'it gives a little away',
  mistake: 'it gives a good deal away',
  miss: 'it lets their mistake go',
  blunder: 'it gives a lot away',
}

export function HelpTaskWindow({ task, settings, onClose }: { task: HelpTask; settings: Settings; onClose: () => void }) {
  const phone = useMediaQuery('(max-width: 1140px)')
  const body = task === 'coach' ? <CoachTask settings={settings} /> : <VerdictTask settings={settings} />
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

const ignore = () => {}
const arrow = ({ from, to }: MoveNode, brush: string): DrawShape => ({ orig: from as Key, dest: to as Key, brush })

/** One of the engine's lines, each move a button that puts it on the board. */
function Line({ name, line, tree, at, onShow }: { name: string; line: HelpLine; tree: GameTree; at: string; onShow: (id: string) => void }) {
  return (
    <div className="help-line">
      <span>{name}</span>
      <div className="engine-line">
        <span className={`score-badge ${favoured(line.score) ?? 'even'}`}>{formatScore(line.score)}</span>
        <div className="engine-pv">
          {line.ids.map((id, i) => {
            const { ply, san } = tree.nodes[id]
            const no = Math.ceil(ply / 2)
            return (
              <button key={id} className={`pv-move ${id === at ? 'on' : ''}`} onClick={() => onShow(id)}>
                {(ply % 2 === 1 || !i) && <span className="pv-num">{ply % 2 ? `${no}.` : `${no}…`}</span>}
                {san}
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}

/**
 * A move in its whole game, opened at the move, with the engine's score and lines; the button between the arrows goes
 * back to it. `said` is what's been said about the move, `children` what we ask.
 */
function Task({ move, settings, verdict, said, children }: { move: HelpMove; settings: Settings; verdict?: VerdictMove['verdict']; said: ReactNode; children: ReactNode }) {
  const phone = useMediaQuery('(max-width: 1140px)')
  const { tree, asked, scores, next, better } = useMemo(() => helpGame(move), [move])
  const [shown, setShown] = useState({ move, at: asked })
  // The next question opens at its own move.
  const at = shown.move === move ? shown.at : asked
  const show = (id: string) => setShown({ move, at: id })
  const node = tree.nodes[at]
  const there = at === asked
  const { ply, parentId } = tree.nodes[asked]
  const side = ply % 2 ? 'white' : 'black'
  type StepTo = Parameters<typeof stepFrom>[2]
  const step = (to: StepTo) => show(stepFrom(tree, at, to))
  useMoveSounds(tree, node, settings.soundVolume, false)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, textarea, select') || e.metaKey || e.ctrlKey || e.altKey) return
      const to = ({ ArrowLeft: 'prev', ArrowRight: 'next', ArrowUp: 'first', Home: 'first', ArrowDown: 'last', End: 'last' } as const)[e.key]
      if (!to) return
      step(to)
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
  // The move asked about has its arrow, on its own position and the one before it (there with the engine's own move,
  // if that was another); in the engine's lines each move has one.
  const own = arrow(tree.nodes[asked], CLASS_INFO[verdict ?? 'best'].color)
  const shapes = there ? [own] : at === parentId ? [...(better ? [arrow(tree.nodes[better.ids[0]], 'best')] : []), own] : [next, better].some((l) => l?.ids.includes(at)) ? [arrow(node, 'best')] : []
  const button = (to: StepTo, label: string, off: boolean) => (
    <HoldButton className="btn line-btn round" onStep={() => step(to)} disabled={off} aria-label={label} title={label}>
      <NavIcon name={to} />
    </HoldButton>
  )
  return (
    <div className="help-task">
      <div className="help-game">
        <div className="help-board">
          <EvalBar key={`bar ${move.id}`} score={scores[at]} orientation={side} active horizontal={phone} />
          {/* From the side of whoever made the move. */}
          <Board
            key={move.id}
            fen={node.fen}
            orientation={side}
            lastMove={node.from && node.to ? [node.from, node.to] : undefined}
            shapes={shapes}
            theme={settings.boardTheme}
            coordinates={settings.coordinates}
            onMove={ignore}
            viewOnly
            annotation={there ? verdict : undefined}
          />
        </div>
        <nav className="add-game-steps" aria-label="Moves">
          {button('first', 'First move', !node.parentId)}
          {button('prev', 'Previous move', !node.parentId)}
          <button className={`btn line-btn help-there ${there ? 'on' : ''}`} onClick={() => show(asked)} aria-current={there || undefined}>
            {`${there ? 'Move' : 'Back to move'} ${Math.ceil(ply / 2)}`}
          </button>
          {button('next', 'Next move', !node.children.length)}
          {button('last', 'Last move', !node.children.length)}
        </nav>
      </div>
      <div className="help-ask">
        {said}
        <div className="help-lines">
          {better && <Line name="Better was" line={better} tree={tree} at={at} onShow={show} />}
          <Line name="What could follow" line={next} tree={tree} at={at} onShow={show} />
        </div>
        {children}
      </div>
    </div>
  )
}

/** What we want from you, and what it's for. */
const Want = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className="help-want">
    <h3>{title}</h3>
    <p>{children}</p>
  </div>
)

const DONE = <p className="help-all-done">That’s all of them. Thank you!</p>

const Problem = ({ error }: { error: string | null }) =>
  error && (
    <p className="help-problem" role="alert">
      {error}
    </p>
  )

function CoachTask({ settings }: { settings: Settings }) {
  const { move, state, error, next, send } = useMoves<CoachMove>('coach', COACH_MOVES)
  const [text, setText] = useState('')
  useEffect(() => setText(''), [move])
  if (!move) return DONE
  const why = 'Why would you play it?'
  return (
    <Task
      move={move}
      settings={settings}
      said={
        <div className="help-said">
          <span className="help-face">
            <CoachFace happy={state === 'sent'} moodKey={state} />
          </span>
          <div>
            <strong>{moveWords(move.san)}</strong>
            <p>I only said “{move.says}”</p>
          </div>
        </div>
      }
    >
      <Want title={why}>What does it attack, guard or get ready? One sentence is enough. Good answers teach me what to say in everyone’s reviews.</Want>
      <textarea
        className="input"
        value={text}
        maxLength={ANSWER_MAX}
        readOnly={state !== 'asking'}
        onChange={(e) => setText(e.target.value)}
        placeholder="Like: it guards the knight and makes room for the rook"
        aria-label={why}
      />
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

function VerdictTask({ settings }: { settings: Settings }) {
  const { move, state, error, next, send } = useMoves<VerdictMove>('verdict', VERDICT_MOVES)
  const [picked, setPicked] = useState<VerdictAnswer | null>(null)
  useEffect(() => setPicked(null), [move, error])
  if (!move) return DONE
  return (
    <Task
      move={move}
      settings={settings}
      verdict={move.verdict}
      said={
        <div className="help-said verdict">
          <ClassIcon cls={move.verdict} size={40} />
          <div>
            <strong>{moveWords(move.san)}</strong>
            <p>
              <b style={{ color: verdictColor(move.verdict) }}>{CLASS_INFO[move.verdict].label}:</b> {MEANS[move.verdict]}
            </p>
          </div>
        </div>
      }
    >
      <Want title={`Is ${CLASS_INFO[move.verdict].label} the right verdict?`}>Look at the game and the engine’s lines, then pick one. Your answers show us which rules to fix.</Want>
      <div className="help-picks" role="group" aria-label="Is the verdict right?">
        {PICKS.map(({ answer, label, note }) => (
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
            <small>{note}</small>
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
