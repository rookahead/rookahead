// Playing a line: you make your side's moves and the coach plays the other. First with the arrow and a word on why, then from
// memory. A wrong move shows for a moment and goes back.
import type { DrawShape } from '@lichess-org/chessground/draw'
import type { Key } from '@lichess-org/chessground/types'
import { Chess } from 'chess.js'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Board } from '../../components/Board'
import { HoldButton } from '../../components/HoldButton'
import { Link } from '../../components/Link'
import { NavIcon } from '../../components/NavIcons'
import { PuzzleIcon } from '../../components/PuzzleIcons'
import { NavItemIcon } from '../../components/Sidebar'
import { TypedLine } from '../../components/TypedLine'
import { useMoveSounds } from '../../hooks/useMoveSounds'
import { LEFT_ALONE_MS, useAwake } from '../../lib/awake'
import { coachWords, lineKey, linesOf, metMoves, nextUnknown, posKey, wrongWords, type Course, type LineState, type Opening, type OpeningProgress, type PlayedLine } from '../../lib/courses'
import { ANALYSE } from '../../lib/nav'
import { playItOut } from '../../lib/practice'
import { navigate } from '../../lib/router'
import { writeSession } from '../../lib/session'
import type { Settings } from '../../lib/settings'
import { playSound } from '../../lib/sound'
import { mainline, mainlineToPgn } from '../../lib/tree'
import { CoachTop } from '../play/CoachSetup'
import { CassieFace, lastMoveOf, PuzzleLayout, SettingsMenu, usePresence, useStepKeys, walk, type Step } from '../puzzles/shared'
import { CoachSays, sideName, START } from './parts'

/** Before the moves you've met are played for you, then between them; before a reply; how long a wrong move stays. */
const MET_FIRST_MS = 900
const MET_MS = 260
const REPLY_MS = 850
const WRONG_MS = 1100
/** Their first move, when they start. */
const OPENS_MS = 600

type Mark = 'done' | 'missed'

interface Run {
  line: string
  memory: boolean
  /** Its moves on the board. */
  played: number
  /** The first of them are played for you: you've met them in another line. */
  met: number
  /** How each of yours went. */
  marks: Mark[]
  misses: number
  /** 1: the piece to move, 2: the move. */
  hint: number
  /** The wrong move on show. */
  wrong: string | null
  /** Looking back at this many moves in. */
  view: number | null
}

interface Props {
  opening: Opening
  course: Course
  lineId: string
  progress: OpeningProgress | undefined
  record: (key: string, state: LineState) => void
  settings: Settings
  phone: boolean
  onOpenAnalysis: () => void
}

/** A line's moves as the board makes them. */
function ucis(line: PlayedLine): string[] {
  const chess = new Chess()
  return line.all.map((san) => {
    const m = chess.move(san)
    return m.from + m.to + (m.promotion ?? '')
  })
}

export function Learn({ opening, course, lineId, progress, record, settings, phone, onOpenAnalysis }: Props) {
  const lines = useMemo(() => linesOf(opening, course), [opening, course])
  const words = useMemo(() => coachWords(opening, course), [opening, course])
  const fresh = (id: string, memory: boolean): Run => ({
    line: id,
    memory,
    played: 0,
    met: memory ? 0 : metMoves(lines, lines.find((l) => l.id === id)!, opening.side, (other) => Boolean(progress?.[lineKey(course.id, other)])),
    marks: [],
    misses: 0,
    hint: 0,
    wrong: null,
    view: null,
  })
  const [run, setRun] = useState(() => fresh(lineId, false))
  // Another line in the address (the list, Back): it starts from its first move.
  if (run.line !== lineId) setRun(fresh(lineId, false))
  useAwake(true, LEFT_ALONE_MS)

  const line = lines.find((l) => l.id === run.line)!
  const moves = useMemo(() => ucis(line), [line])
  /** Whether the move at `ply` is yours. */
  const yours = (ply: number) => (ply % 2 === 0) === (opening.side === 'white')
  const { played, met, memory, wrong, hint, view } = run
  const over = played >= moves.length
  const meeting = played < met

  // The other side's moves, and yours that you've met, play themselves; a wrong one goes back.
  const theirs = !over && !wrong && (meeting || !yours(played))
  useEffect(() => {
    if (wrong) {
      const t = setTimeout(() => setRun((r) => ({ ...r, wrong: null })), WRONG_MS)
      return () => clearTimeout(t)
    }
    if (!theirs) return
    const t = setTimeout(
      () => setRun((r) => ({ ...r, played: r.played + 1, marks: yoursAt(r.played, opening.side) ? [...r.marks, 'done'] : r.marks })),
      meeting ? (played ? MET_MS : MET_FIRST_MS) : played ? REPLY_MS : OPENS_MS,
    )
    return () => clearTimeout(t)
  }, [wrong, theirs, meeting, played, opening.side])

  const onBoard = useMemo(() => [...moves.slice(0, played), ...(wrong ? [wrong] : [])], [moves, played, wrong])
  const { tree } = useMemo(() => walk(START, onBoard), [onBoard])
  const nodes = mainline(tree)
  const last = nodes.length - 1
  const ply = Math.min(view ?? last, last)
  const node = nodes[ply]
  useMoveSounds(tree, node, settings.soundVolume, false)
  const yourTurn = !over && !wrong && !theirs && view === null

  const step = useCallback(
    (to: Step) =>
      setRun((r) => {
        if (r.wrong) return r
        const now = r.view ?? r.played
        const at = to === 'first' ? 0 : to === 'last' ? r.played : to === 'prev' ? now - 1 : now + 1
        return { ...r, view: at >= r.played ? null : Math.max(0, at) }
      }),
    [],
  )
  const [flipped, setFlipped] = useState(false)
  const flip = useCallback(() => setFlipped((f) => !f), [])
  useStepKeys(step, flip)

  const onMove = (move: { from: string; to: string; promotion?: string }) => {
    if (!yourTurn) return
    const uci = move.from + move.to + (move.promotion ?? '')
    const at = run.marks.length
    if (uci !== moves[played]) {
      playSound('fail', settings.soundVolume)
      const misses = run.misses + 1
      // From memory, a second miss points at the piece.
      return setRun({ ...run, wrong: uci, misses, hint: memory && misses > 1 ? Math.max(hint, 1) : hint })
    }
    const marks: Mark[] = [...run.marks, run.misses || hint ? 'missed' : 'done']
    setRun({ ...run, played: played + 1, marks, misses: 0, hint: 0 })
    if (played + 1 < moves.length) return
    playSound('success', settings.soundVolume)
    record(lineKey(course.id, line.id), memory && at + 1 === marks.filter((m) => m === 'done').length ? 2 : 1)
  }

  /** Off to a line, taught or from memory. */
  const go = (id: string, fromMemory: boolean) => {
    setRun(fresh(id, fromMemory))
    if (id !== lineId) navigate(`/openings/${opening.id}/${id}`, { replace: true })
  }
  // After a line from memory: the next you don't know (this one again when it's the last left, or slipped), or the first of all.
  const after = nextUnknown(progress, course, line.id)
  const next = !memory ? 'Test me' : after === undefined ? 'Start again' : after === line.id ? 'One more go' : 'Next line'
  const onNext = () => (memory ? go(after ?? lines[0].id, after === undefined || after === line.id) : go(line.id, true))

  const clean = run.marks.filter((m) => m === 'done').length
  const mine = moves.filter((_, i) => yours(i)).length
  const say: { label: string; tone?: 'good' | 'bad'; text: string } = wrong
    ? { label: 'Try again', tone: 'bad', text: wrongWords(course, nodes[played].fen, wrong) }
    : over
      ? { label: memory ? 'Line done' : 'That’s the line', tone: 'good', text: !memory ? line.end : clean === mine ? 'All of it from memory. Nice!!!' : `${clean} of ${mine} from memory. One more go?` }
      : meeting
        ? { label: 'Same start', text: 'You know this part. I’ll play it.' }
        : theirs
          ? { label: played ? 'Right' : 'Get ready', tone: played ? 'good' : undefined, text: '' }
          : hint
            ? { label: 'Your move', text: hint > 1 ? 'There. Follow the arrow.' : 'This piece wants to move.' }
            : { label: 'Your move', text: !memory ? (words.get(posKey(nodes[played].fen)) ?? '') : played > 1 ? 'What do you play here?' : 'No arrows now. Show me!' }

  const [from, to] = [moves[played]?.slice(0, 2), moves[played]?.slice(2, 4)] as Key[]
  const shapes: DrawShape[] = !yourTurn ? [] : !memory || hint > 1 ? [{ orig: from, dest: to, brush: 'suggest' }] : hint ? [{ orig: from, brush: 'suggest' }] : []
  const lastIsYours = played > met && yours(played - 1)

  const [listOpen, setListOpen] = useState(false)
  const listShown = usePresence(listOpen, 140)
  const closeList = useCallback(() => setListOpen(false), [])
  const [slot, setSlot] = useState<HTMLElement | null>(null)
  const list = (
    <LineList
      key={line.chapter}
      course={course}
      lines={lines}
      now={line}
      progress={progress}
      onPick={(id) => {
        setListOpen(false)
        go(id, false)
      }}
    />
  )
  const bar = (
    <div className="ot-moves" role="img" aria-label={`${run.marks.length} of ${mine} moves`}>
      {Array.from({ length: mine }, (_, i) => (
        <i key={i} className={run.marks[i] ?? (i === run.marks.length && !over ? 'now' : undefined)} />
      ))}
    </div>
  )
  const morph = (
    <div className="rp-go">
      <button className={`rp-morph ${over ? 'next' : ''} ${hint ? 'wide' : ''}`} onClick={over ? onNext : () => setRun({ ...run, hint: hint + 1 })} disabled={!over && (!memory || !yourTurn || hint > 1)} aria-label={over ? next : 'Hint'}>
        <span className="rp-morph-from" aria-hidden>
          <PuzzleIcon name="hint" />
          {hint ? 'Show the move' : 'Hint'}
        </span>
        <span className="rp-morph-to" aria-hidden>
          {next}
          <NavIcon name="next" />
        </span>
      </button>
      {/* The line's done: its last position, played on against Cassie, where Hint was. */}
      {over && (
        <button className="ot-cassie" onClick={() => playItOut(nodes[last].fen, opening.side)} aria-label="Play with Cassie">
          <CassieFace />
          <span>
            Play<span> with Cassie</span>
          </span>
        </button>
      )}
    </div>
  )
  const arrows = (
    <span className="rp-steps">
      <HoldButton className="icon-btn rp-step" onStep={() => step('prev')} disabled={ply === 0} aria-label="Previous move" title="Previous move (←)">
        <NavIcon name="prev" />
      </HoldButton>
      <HoldButton className="icon-btn rp-step" onStep={() => step('next')} disabled={view === null} aria-label="Next move" title="Next move (→)">
        <NavIcon name="next" />
      </HoldButton>
    </span>
  )
  // On the Analysis board: the line's moves so far, at the one on show. Its Back comes here again.
  const analyse = () => {
    const side = (color: Opening['side']) => (color === opening.side ? `You (${sideName(color)})` : sideName(color))
    const pgn = mainlineToPgn(walk(START, moves.slice(0, played)).tree, { Event: `${opening.name}: ${line.name}`, White: side('white'), Black: side('black') })
    writeSession({ pgn, orientation: opening.side, board: true, currentPly: Math.min(ply, played), evals: {}, engine: true, from: location.pathname })
    onOpenAnalysis()
  }
  const analyseButton = (
    <button className="icon-btn rp-round rp-analyse" onClick={analyse} aria-label="Analysis board" title="Analysis board">
      <NavItemIcon item={ANALYSE} />
    </button>
  )
  const about = `/openings/${opening.id}`

  return (
    <div className="play-page puzzles-page">
      {phone && (
        <CoachTop back={{ to: about, name: opening.name }}>
          <span ref={setSlot} className="page-header-slot" />
        </CoachTop>
      )}
      <PuzzleLayout
        className="puzzle-rated"
        head={null}
        bare
        above={
          <header className="home-top start-coach rp-coach" role="status">
            <CoachSays happy={over} moodKey={`${line.id}:${memory}:${say.text}`}>
              <div className="home-welcome">
                <p className={`rp-turn ${say.tone ?? ''}`}>{say.label}</p>
                <h1 aria-label={say.text}>
                  <TypedLine text={say.text} />
                </h1>
              </div>
            </CoachSays>
          </header>
        }
        board={
          <Board
            fen={node.fen}
            orientation={flipped ? (opening.side === 'white' ? 'black' : 'white') : opening.side}
            lastMove={lastMoveOf(node)}
            shapes={shapes}
            theme={settings.boardTheme}
            coordinates={settings.coordinates}
            onMove={onMove}
            locked={!yourTurn}
            wrong={Boolean(wrong)}
            right={!wrong && view === null && lastIsYours}
          />
        }
      >
        {phone ? (
          <>
            {slot &&
              createPortal(
                <>
                  {analyseButton}
                  <button className="icon-btn rp-round ot-menu-btn" onClick={() => setListOpen(!listOpen)} aria-expanded={listOpen} aria-label="Lines" title="Lines">
                    <svg className="line-icon" viewBox="0 0 24 24" aria-hidden>
                      <path d="M9.5 6.5H20M9.5 12H20M9.5 17.5H20M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01" />
                    </svg>
                  </button>
                  {listShown && (
                    <SettingsMenu open={listOpen} onClose={closeList} label="Lines">
                      {list}
                    </SettingsMenu>
                  )}
                </>,
                slot,
              )}
            <div className="rp-under-board">
              <section className="rp-score ot-card">
                <strong className="puzzle-num">{opening.name}</strong>
                <span className="ot-line-name">{line.name}</span>
                {bar}
              </section>
            </div>
            <div className="rp-bar-foot">
              {morph}
              {arrows}
            </div>
          </>
        ) : (
          <>
            <div className="rp-top" />
            {morph}
            <section className="rp-score ot-card">
              <strong className="puzzle-num">{opening.name}</strong>
              <Link to={about} className="ot-all">
                Read about it
              </Link>
              {bar}
              {list}
            </section>
            <div className="rp-nav">
              {analyseButton}
              <span className="rp-nav-gap" />
              {arrows}
            </div>
          </>
        )}
      </PuzzleLayout>
    </div>
  )
}

const yoursAt = (ply: number, side: Opening['side']) => (ply % 2 === 0) === (side === 'white')

/** The course's lines by chapter, one chapter open at a time: a tick on those you know. */
function LineList({ course, lines, now, progress, onPick }: { course: Course; lines: PlayedLine[]; now: PlayedLine; progress: OpeningProgress | undefined; onPick: (id: string) => void }) {
  const [open, setOpen] = useState(now.chapter)
  const state = (l: PlayedLine) => progress?.[lineKey(course.id, l.id)]
  const list = useRef<HTMLDivElement>(null)
  // In a short window the list scrolls: the line you're on is always in it.
  useLayoutEffect(() => {
    const box = list.current?.getBoundingClientRect()
    const row = list.current?.querySelector('.ot-line.open')?.getBoundingClientRect()
    if (box && row && row.bottom > box.bottom) list.current!.scrollTop += row.bottom - box.bottom
  }, [now.id])
  return (
    <div className="ot-lines" ref={list}>
      {course.chapters.map((c, i) => {
        const its = lines.filter((l) => l.chapter === i)
        return [
          <button key={c.name} className="ot-ch" onClick={() => setOpen(open === i ? -1 : i)} aria-expanded={open === i}>
            <span>{c.name}</span>
            <small>
              {its.filter((l) => state(l) === 2).length}/{its.length}
            </small>
          </button>,
          ...(open === i
            ? its.map((l) => (
                <button key={l.id} className={`ot-line ${l.id === now.id ? 'open' : ''}`} onClick={() => onPick(l.id)} aria-current={l.id === now.id || undefined}>
                  <span>{l.name}</span>
                  {state(l) === 2 ? (
                    <svg className="ot-known" viewBox="0 0 24 24" role="img" aria-label="Known">
                      <path d="M5 12.5l4.5 4.5L19 7.5" />
                    </svg>
                  ) : (
                    state(l) && <small>Learnt</small>
                  )}
                </button>
              ))
            : []),
        ]
      })}
    </div>
  )
}
