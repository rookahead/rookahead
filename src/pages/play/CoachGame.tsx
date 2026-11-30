// A game with the coach: Cassie plays at the strength picked and checks each of your moves at full strength, by the
// review's own rules. When one is as bad as what you asked to be stopped for, she holds her reply and says what's
// wrong. Why? plays it out on the board, Continue plays on, and Take back gives you another go.
import type { DrawShape } from '@lichess-org/chessground/draw'
import type { Key } from '@lichess-org/chessground/types'
import { Chess } from 'chess.js'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Board } from '../../components/Board'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { CoachFace } from '../../components/CoachFace'
import { MoveList } from '../../components/MoveList'
import { MoveStrip } from '../../components/MoveStrip'
import { SolidIcon } from '../../components/NavIcons'
import { PlayerBar } from '../../components/PlayerBar'
import { ShareDialog } from '../../components/ShareDialog'
import { TypedLine } from '../../components/TypedLine'
import { AvatarFace } from '../../components/UserCard'
import type { StockfishEngine } from '../../engine/Engine'
import { reviewSearch, type PositionEval } from '../../hooks/useAnalysis'
import { useMoveSounds } from '../../hooks/useMoveSounds'
import { useAccount } from '../../lib/account'
import { cassieMove } from '../../lib/cassieMove'
import type { MoveClass } from '../../lib/classify'
import { COACH_STOPS, coachHint, coachThreat, coachWords, HINT_LABELS, judgeMove, stopsFor, threatFen, VERDICT_POSITIONS, whyWords, type CoachInput } from '../../lib/coachPlay'
import { stakes } from '../../lib/explain'
import { winPercent, type Color } from '../../lib/evaluation'
import { gameMeta, saveFinished } from '../../lib/finishedGame'
import { endMarks } from '../../lib/gameEnd'
import { levelInfo } from '../../lib/levels'
import { materialState } from '../../lib/material'
import { loadOpeningBook, newOpeningAt, openingOf, type OpeningBook } from '../../lib/openings'
import { acceptsDraw, DRAW_AFTER_PLIES, outcomeOf, playHeaders, type Outcome } from '../../lib/playGame'
import { saveLiveGame, type LiveGame } from '../../lib/playStore'
import type { Settings } from '../../lib/settings'
import { encodeShare, toSharedGame } from '../../lib/share'
import { playSound } from '../../lib/sound'
import { addLine, createTree, mainline, pathTo, ROOT_ID, uciToMove } from '../../lib/tree'
import { AnalyseButton, BackButton, FocusButton, FocusPlayers, MainAction, MoveSteps, OverActions, QuietAction, ResultCard, RoundButton, useFocus } from './parts'

/** How deep she checks a move: the review's own default, so the review of the game says the same. */
const CHECK_DEPTH = 16
/**
 * The longest she looks at one position. A computer is there in a second or two; a slow device stops short of the
 * full depth, the same for the positions before and after your move, rather than keeping you waiting.
 */
const LOOK_MS = 4000
/** With no verdict after this long something's wrong with the engine: the game goes on without one. */
const CHECK_MAX_MS = 30_000
/** A moment before she answers a move you try in Why?, so the two don't run together. */
const ANSWER_MS = 450

const other = (c: Color): Color => (c === 'white' ? 'black' : 'white')
const turnOf = (fen: string): Color => (fen.split(' ')[1] === 'b' ? 'black' : 'white')
const NO_BOOK: OpeningBook = { isBook: () => false, nameAt: () => undefined, all: () => [] }

/**
 * Searches positions as the review does, the first one wanted first. `want` lists them, from what's been found so far
 * (her reply, then what it threatens). One at a time, and never while something else
 * uses the engine (`enabled`): a search another one cuts short looks finished, and its verdict would be wrong. The
 * one under way carries on while it's still wanted, whatever joins the list.
 */
function usePositions(engine: StockfishEngine | null, want: (evals: Record<string, PositionEval>) => (string | null | undefined)[], enabled: boolean) {
  const [evals, setEvals] = useState<Record<string, PositionEval>>({})
  const [failed, setFailed] = useState<ReadonlySet<string>>(() => new Set())
  const [running, setRunning] = useState<string | null>(null)
  const wanted = enabled ? want(evals).filter((f): f is string => Boolean(f) && !evals[f!] && !failed.has(f!)) : []
  const target = running && wanted.includes(running) ? running : (wanted[0] ?? null)
  if (target !== running) setRunning(target)
  useEffect(() => {
    if (!engine || !target) return
    let live = true
    const ctrl = new AbortController()
    void reviewSearch(engine, target, CHECK_DEPTH, ctrl.signal, () => live, LOOK_MS).then((found) => {
      if (!live) return
      if (found) setEvals((all) => ({ ...all, [target]: found }))
      else setFailed((all) => new Set(all).add(target))
    })
    return () => {
      live = false
      ctrl.abort()
    }
  }, [engine, target])
  return { evals, failed }
}

/** The position after a move. */
function after(fen: string, uci: string): string {
  const chess = new Chess(fen)
  chess.move(uciToMove(uci))
  return chess.fen()
}

/** Her words: three lines of room. Longer ones scroll on their own, with a fade while there's more below. */
function CoachText({ text }: { text: string }) {
  const box = useRef<HTMLDivElement>(null)
  const [more, setMore] = useState(false)
  const check = useCallback(() => {
    const el = box.current
    if (el) setMore(el.scrollHeight - el.clientHeight - el.scrollTop > 2)
  }, [])
  useEffect(() => {
    if (!box.current) return
    box.current.scrollTop = 0
    check()
    const sizes = new ResizeObserver(check)
    sizes.observe(box.current)
    return () => sizes.disconnect()
  }, [text, check])
  return (
    <div ref={box} className={`coach-words ${more ? 'more' : ''}`} tabIndex={more ? 0 : undefined} onScroll={check}>
      <p>
        <span className="sr-only">{text}</span>
        <TypedLine text={text} />
      </p>
    </div>
  )
}

interface Props {
  game: LiveGame
  setGame: (update: (g: LiveGame | null) => LiveGame | null) => void
  engine: StockfishEngine | null
  settings: Settings
  active: boolean
  phone: boolean
  /** Board settings, as a round button. */
  gear: ReactNode
  sharing: boolean
  onShare: () => void
  onCloseShare: () => void
  onRematch: () => void
  onNewGame: () => void
  /** Back to the ways to play. */
  onLeave: () => void
  onReview: () => void
  onAnalyse: () => void
}

export function CoachGameView({ game, setGame, engine, settings, active, phone, gear, sharing, onShare, onCloseShare, onRematch, onNewGame, onLeave, onReview, onAnalyse }: Props) {
  const coach = game.coach!
  const level = levelInfo(game.setup.level)
  const { tree, line } = useMemo(() => {
    const t = addLine(createTree(game.startFen), ROOT_ID, game.moves).tree
    return { tree: t, line: mainline(t) }
  }, [game.startFen, game.moves])
  const lastPly = line.length - 1
  const node = line[lastPly]
  const turn = turnOf(node.fen)
  const yourTurn = !game.outcome && turn === game.color
  // Your last move is on the board and she hasn't let it through yet.
  const checking = !game.outcome && turn !== game.color && game.moves.length > 0 && coach.passed !== game.moves.length

  const [book, setBook] = useState<OpeningBook | null>(null)
  useEffect(() => {
    loadOpeningBook().then(setBook, () => setBook(NO_BOOK))
  }, [])

  // Why?: the moves after the one she stopped, her best reply first. Null when it isn't open. `triesShown` is how
  // many of them are on the board (null: all).
  const [allTries, setTries] = useState<string[] | null>(null)
  const [triesShown, setTriesShown] = useState<number | null>(null)
  const [hint, setHint] = useState({ ply: -1, step: 0 })
  // Said for a moment, or until you move: after a takeback, and her answer to a draw offer.
  const [note, setNote] = useState<{ ply: number; title: string } | null>(null)
  const [confirming, setConfirming] = useState<'abort' | 'resign' | null>(null)
  // Looking back through the game: the ply on show, or null for the latest.
  const [viewPly, setViewPly] = useState<number | null>(null)
  const [seenMoves, setSeenMoves] = useState(game.moves)
  if (seenMoves !== game.moves) {
    setSeenMoves(game.moves)
    setViewPly(null)
    setTries(null)
    setTriesShown(null)
  }
  // They're moves from the stopped one: as it's taken back, this render still has them, with nothing to follow.
  const tries = seenMoves === game.moves ? allTries : null
  const showPly = useCallback((ply: number) => setViewPly(ply >= lastPly ? null : Math.max(0, ply)), [lastPly])

  const tried = useMemo(() => {
    if (!tries) return null
    const end = addLine(tree, node.id, tries)
    return { tree: end.tree, path: pathTo(end.tree, end.nodeId).slice(lastPly) }
  }, [tries, tree, node.id, lastPly])
  const tryEnd = tried?.path[tried.path.length - 1]

  // What to look at, the most wanted first. Not while Cassie is choosing her move: she needs the engine then.
  const cassieToMove = !game.outcome && turn !== game.color && !checking
  const recent = useMemo(() => line.slice(-VERDICT_POSITIONS).map((n) => n.fen).reverse(), [line])
  // The move before the last one tried, when the last is hers: what it threatens is part of why.
  const tryHers = tried && tried.path.length % 2 === 0 ? tried.path[tried.path.length - 2] : null
  const tryThreat = useMemo(() => (tryHers && tryEnd?.uci ? threatFen(tryHers.fen, tryEnd.uci) : null), [tryHers, tryEnd])
  // While you wait on a check, the two positions it needs: before your move, and after it. If she stops you, what her
  // reply threatens may be the reason, and it's what Why? opens on. The older ones (a game a reload came back to
  // hasn't got them) are looked at while you think.
  const { evals, failed } = usePositions(
    engine,
    (found) => {
      if (tryEnd) return [tryThreat, tryEnd.fen]
      if (!checking) return recent
      const reply = found[node.fen]?.pv[0]
      return [recent[1], recent[0], ...(reply ? [threatFen(node.fen, reply), after(node.fen, reply)] : [])]
    },
    !cassieToMove && !game.outcome,
  )

  // Your last move, its verdict, and what she has to say about it.
  const minePly = turn === game.color ? lastPly - 1 : lastPly
  const mine = minePly >= 1 ? line[minePly] : null
  const verdict = useMemo(() => {
    if (!mine || !book) return null
    const upTo = line.slice(0, minePly + 1)
    if (!upTo.slice(-2).every((n) => evals[n.fen] || failed.has(n.fen))) return null
    const review = judgeMove(upTo, evals, book.isBook)
    const [best, reply] = [evals[line[minePly - 1].fen], evals[mine.fen]]
    const input: CoachInput | null = review && best?.pv.length && reply ? { fenBefore: line[minePly - 1].fen, uci: mine.uci!, cls: review.cls, best, reply } : null
    // Nothing plain is wrong with it: what her reply threatens may be. Only worth the wait when she's stopping you.
    const said = input && coachWords(input)
    const next = said?.vague && stopsFor(coach.stop, input!.cls) && reply.pv[0] ? threatFen(mine.fen, reply.pv[0]) : null
    return { cls: review?.cls as MoveClass | undefined, input, said, next }
  }, [mine, minePly, line, book, evals, failed, coach.stop])
  const nextEval = verdict?.next ? evals[verdict.next] : undefined
  const judged = useMemo(() => {
    if (!verdict?.next || !verdict.input) return verdict
    if (nextEval) return { ...verdict, said: coachWords(verdict.input, coachThreat(verdict.next, nextEval)) }
    return checking && !failed.has(verdict.next) ? null : verdict
  }, [verdict, nextEval, checking, failed])
  const stopped = checking && Boolean(judged?.said && judged.cls && stopsFor(coach.stop, judged.cls))

  /** Plays on from your move: Cassie may answer it. */
  const pass = useCallback(
    (cls?: MoveClass) =>
      setGame((g) => {
        if (!g?.coach || g.coach.passed === g.moves.length) return g
        const key = `${g.moves.length}:${g.moves[g.moves.length - 1]}:${cls}`
        const found = (cls === 'great' || cls === 'brilliant') && !g.coach.found.includes(key) ? [...g.coach.found, key] : g.coach.found
        return { ...g, coach: { ...g.coach, passed: g.moves.length, found } }
      }),
    [setGame],
  )
  useEffect(() => {
    if (!checking || !judged) return
    if (!stopped) return pass(judged.cls)
    setGame((g) => {
      if (!g?.coach) return g
      const key = `${g.moves.length}:${g.moves[g.moves.length - 1]}`
      return g.coach.stopped.includes(key) ? g : { ...g, coach: { ...g.coach, stopped: [...g.coach.stopped, key] } }
    })
  }, [checking, judged, stopped, pass, setGame])
  useEffect(() => {
    if (!checking || stopped || !engine) return
    const timer = setTimeout(() => pass(), CHECK_MAX_MS)
    return () => clearTimeout(timer)
  }, [checking, stopped, engine, node.id, pass])

  const play = useCallback(
    (uci: string) =>
      setGame((g) => {
        if (!g || g.outcome) return g
        const moves = [...g.moves, uci]
        return { ...g, moves, outcome: outcomeOf(g.startFen, moves) }
      }),
    [setGame],
  )
  const end = (outcome: Outcome) => setGame((g) => (!g || g.outcome ? g : { ...g, outcome }))

  // Cassie's move, after a pause like a person's.
  useEffect(() => {
    if (!engine || !cassieToMove) return
    const ctrl = new AbortController()
    const began = Date.now()
    let timer: ReturnType<typeof setTimeout> | undefined
    void cassieMove(engine, { fen: node.fen, ply: game.moves.length, level, book, clockMs: null, signal: ctrl.signal }).then((uci) => {
      if (!uci || ctrl.signal.aborted) return
      // Checking your move has been part of her thinking.
      const wait = (level.delay[0] + Math.random() * (level.delay[1] - level.delay[0])) / 2
      timer = setTimeout(() => play(uci), Math.max(0, wait - (Date.now() - began)))
    })
    return () => {
      ctrl.abort()
      clearTimeout(timer)
    }
  }, [engine, cassieToMove, node.fen, game.moves.length, level, book, play])

  // In Why?, she answers what you try with her best move.
  const tryEval = tryEnd && evals[tryEnd.fen]
  const tryYours = Boolean(tryEnd) && turnOf(tryEnd!.fen) === game.color
  const answer = tryEnd && !tryYours ? tryEval?.pv[0] : undefined
  useEffect(() => {
    if (!answer) return
    const timer = setTimeout(() => {
      setTries((t) => t && [...t, answer])
      setTriesShown(null)
    }, ANSWER_MS)
    return () => clearTimeout(timer)
  }, [answer, tryEnd?.id])

  // Save the game after every change; once it ends, put it in My games.
  const saved = useRef(game.saved)
  useEffect(() => {
    if (game.outcome && !saved.current) {
      saved.current = true
      saveFinished(game)
    }
    saveLiveGame({ ...game, saved: saved.current })
  }, [game])

  // A new game, and its end.
  const opened = useRef(game.moves.length === 0)
  useEffect(() => {
    if (opened.current) playSound('start', settings.soundVolume)
    opened.current = false
    // Only as it opens.
  }, [])
  const hadOutcome = useRef(Boolean(game.outcome))
  useEffect(() => {
    if (game.outcome && !hadOutcome.current) playSound('gameover', settings.soundVolume)
    hadOutcome.current = Boolean(game.outcome)
    // Only the outcome arriving plays it.
  }, [game.outcome])

  // In Why?, what her last move does: what it forks or threatens, shown on the board. Said once it's known, with
  // the arrow to your best move, so the words don't change under you.
  const why = useMemo(() => {
    if (!tryHers || !tryEnd?.uci || !tryYours) return null
    if ((tryThreat && !evals[tryThreat] && !failed.has(tryThreat)) || (!evals[tryEnd.fen] && !failed.has(tryEnd.fen))) return null
    const threat = tryThreat && evals[tryThreat] ? coachThreat(tryThreat, evals[tryThreat]) : null
    const loses = tried?.path.length === 2 && verdict?.input ? stakes(verdict.input).loses : undefined
    const told = whyWords(tryHers.fen, tryEnd.uci, evals[tryEnd.fen]?.pv ?? [], threat, loses)
    const first = told?.words ?? (new Chess(tryEnd.fen).inCheck() ? 'You’re in check.' : 'That’s my best move here.')
    return { arrows: told?.arrows ?? [], target: told?.target, words: evals[tryEnd.fen]?.pv.length ? `${first} The green arrow is your best try.` : first }
  }, [tryHers, tryEnd, tryYours, tryThreat, tried, evals, failed, verdict])

  // What's on the board: the game, or the moves tried in Why? (from the stopped move on).
  const triesAt = tried ? Math.min(triesShown ?? tried.path.length - 1, tried.path.length - 1) : 0
  const shownPly = tried ? lastPly + triesAt : (viewPly ?? lastPly)
  const shown = tried ? tried.path[triesAt] : line[shownPly]
  const steps = tried ? lastPly + tried.path.length - 1 : lastPly
  const live = shownPly === steps
  const show = useCallback(
    (ply: number) => {
      if (!tried) return showPly(ply)
      const at = Math.max(0, ply - lastPly)
      setTriesShown(at >= tried.path.length - 1 ? null : at)
    },
    [tried, lastPly, showPly],
  )
  useMoveSounds(tried?.tree ?? tree, shown, settings.soundVolume, false)

  const [flipped, setFlipped] = useState(false)
  const orientation = flipped ? other(game.color) : game.color
  const { focused, toggleFocus } = useFocus(active, phone)
  useEffect(() => {
    if (!active) return
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, textarea, select, dialog[open]') || e.metaKey || e.ctrlKey || e.altKey) return
      const first = tried ? lastPly : 0
      const actions: Record<string, () => void> = {
        ArrowLeft: () => show(shownPly - 1),
        ArrowRight: () => show(shownPly + 1),
        ArrowUp: () => show(first),
        Home: () => show(first),
        ArrowDown: () => show(steps),
        End: () => show(steps),
        f: () => setFlipped((f) => !f),
        Escape: () => focused && toggleFocus(),
      }
      const action = actions[e.key]
      if (!action) return
      e.preventDefault()
      action()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [active, show, shownPly, steps, tried, lastPly, focused, toggleFocus])

  const legal = (fen: string, uci: string) => new Chess(fen).moves({ verbose: true }).some((m) => m.lan === uci)
  const onMove = (move: { from: string; to: string; promotion?: string }) => {
    const uci = move.from + move.to + (move.promotion ?? '')
    if (!legal(shown.fen, uci)) return
    if (tries) {
      // From an earlier one, what was tried after it goes.
      if (turnOf(shown.fen) !== game.color) return
      setTries([...tries.slice(0, triesAt), uci])
      setTriesShown(null)
      return
    }
    if (!yourTurn || viewPly !== null) return
    setNote(null)
    play(uci)
  }

  const takeBack = () => {
    setNote({ ply: game.moves.length - 1, title: 'Have another look.' })
    setGame((g) => (g ? { ...g, moves: g.moves.slice(0, -1), takebacks: g.takebacks + 1 } : g))
  }
  const askWhy = () => {
    const reply = evals[node.fen]?.pv[0]
    if (!reply) return
    setViewPly(null)
    setTries([reply])
    setTriesShown(null)
  }
  const backToGame = () => {
    setTries(null)
    setTriesShown(null)
  }

  // Hints come from the search she has already made of your position.
  const here = yourTurn ? evals[node.fen] : undefined
  const hintStep = yourTurn && hint.ply === lastPly ? hint.step : 0
  const hinted = hintStep && here ? coachHint(node.fen, here, hintStep) : null
  const askHint = () => {
    setHint({ ply: lastPly, step: hintStep + 1 })
    setGame((g) => (g ? { ...g, hints: g.hints + 1 } : g))
  }

  const offerDraw = () => {
    if (!here) return
    const decline = (title: string) => setNote({ ply: lastPly, title })
    if (game.moves.length < DRAW_AFTER_PLIES) return decline('It’s early for a draw. Let’s play on.')
    const botWin = game.color === 'white' ? 100 - winPercent(here.score) : winPercent(here.score)
    if (acceptsDraw(botWin, game.moves.length, game.setup.level)) end({ result: '1/2-1/2', reason: 'agreement' })
    else decline('No draw. I’ll play on.')
  }

  // What she says now.
  const opening = useMemo(() => (book ? openingOf(book, line.slice(0, Math.min(shownPly, lastPly) + 1)) : undefined), [book, line, shownPly, lastPly])
  const named = useMemo(() => (book ? (newOpeningAt(book, line) ?? newOpeningAt(book, line.slice(0, -1))) : undefined), [book, line])
  const speech = ((): { title: string; words?: string } => {
    if (game.outcome) return { title: 'Good game!', words: summary(game) }
    if (tried) {
      if (new Chess(tryEnd!.fen).isCheckmate()) return { title: 'Checkmate.', words: tryYours ? 'That’s what it could lead to.' : 'You found a way out of it. Go back when you’re ready.' }
      if (!tryYours) return { title: 'Here’s why.', words: 'Let me answer that.' }
      return { title: 'Here’s why.', words: why?.words }
    }
    if (stopped) return judged!.said!
    if (hinted) return hinted
    if (note && note.ply === lastPly) return { title: note.title }
    if (!checking && judged?.said) return judged.said
    const words = named && `This is the ${named}.`
    if (!engine) return { title: 'Getting ready…' }
    return yourTurn ? { title: 'Your move.', words } : { title: 'Thinking…', words }
  })()

  const proud = judged?.cls === 'great' || judged?.cls === 'brilliant'
  const won = game.outcome && game.outcome.result === (game.color === 'white' ? '1-0' : '0-1')
  const talk = (
    <div className="rv-talk" role="status">
      <span className="rv-float">
        <CoachFace happy={Boolean(game.outcome ? won : !tried && !checking && proud && judged?.said)} moodKey={`${game.outcome ? 'over' : mine?.id}`} wary={stopped && !tried} />
      </span>
      <div className="rv-said">
        <strong>{speech.title}</strong>
        {speech.words && <CoachText text={speech.words} />}
      </div>
    </div>
  )
  const actions = tried ? (
    <>
      <button className="coach-act" onClick={backToGame}>
        Back to the game
      </button>
      <button className="coach-act main" onClick={takeBack}>
        Take back
      </button>
    </>
  ) : stopped ? (
    <>
      <button className="coach-act" onClick={askWhy} disabled={!evals[node.fen]?.pv.length}>
        Why?
      </button>
      <button className="coach-act" onClick={() => pass(judged?.cls)}>
        Continue
      </button>
      <button className="coach-act main" onClick={takeBack}>
        Take back
      </button>
    </>
  ) : (
    <button className="coach-act" onClick={askHint} disabled={!here?.pv.length || hintStep >= HINT_LABELS.length || viewPly !== null}>
      <SolidIcon name="hint" />
      {HINT_LABELS[hintStep] ?? HINT_LABELS[0]}
    </button>
  )
  const card = (
    <section className={`an-card coach-card ${game.outcome ? 'over' : ''}`}>
      {talk}
      {!game.outcome && <div className="coach-acts">{actions}</div>}
    </section>
  )

  // Her threat while she's stopped you, a hint's piece or move, and in Why? the move that's best for you.
  const arrow = (orig: string, dest: string, brush: string): DrawShape => ({ orig: orig as Key, dest: dest as Key, brush })
  const shapes: DrawShape[] = []
  if (tried) {
    const best = live && tryYours ? tryEval?.pv[0] : undefined
    if (live && why) shapes.push(...why.arrows.map(([from, to]) => arrow(from, to, 'red')), ...(why.target ? [{ orig: why.target as Key, brush: 'red' }] : []))
    if (best) shapes.push(arrow(best.slice(0, 2), best.slice(2, 4), 'suggest'))
  } else if (live && stopped && judged?.said?.threat) shapes.push(arrow(...judged.said.threat, 'red'), ...(judged.said.ring ? [{ orig: judged.said.ring as Key, brush: 'red' }] : []))
  else if (live && hinted?.arrow) shapes.push(arrow(...hinted.arrow, 'suggest'))
  else if (live && hinted?.ring) shapes.push({ orig: hinted.ring as Key, brush: 'suggest' })

  const material = materialState(shown.fen)
  const { account, username } = useAccount()
  const yourName = username ?? 'You'
  const bar = (c: Color) => (
    <PlayerBar
      // Hers is always white, with her C: only the Cassie in the card moves.
      color={c === game.color ? c : 'white'}
      name={c === game.color ? yourName : 'Cassie'}
      rating={c === game.color ? undefined : String(level.rating)}
      avatar={c === game.color && username ? <AvatarFace account={account} /> : undefined}
      captured={material.captured[c]}
      capturedColor={other(c)}
      advantage={material.advantage[c]}
    />
  )
  const ends = game.outcome && live ? endMarks(shown.fen, { result: game.outcome.result, termination: game.outcome.reason }) : undefined
  const headers = playHeaders(gameMeta(game))
  const canAbort = !game.outcome && game.moves.length < 2
  const onBoard = !tried && mine && shown.id === mine.id && judged?.said && (stopped || !checking) && !game.outcome ? judged.cls : undefined
  const openingText = shownPly === 0 ? 'Starting position' : (opening?.name ?? ' ')
  const counts = [game.takebacks && `${game.takebacks} ${game.takebacks === 1 ? 'takeback' : 'takebacks'}`, game.hints && `${game.hints} ${game.hints === 1 ? 'hint' : 'hints'}`].filter(Boolean)
  const result = game.outcome && (
    <ResultCard
      result={game.outcome.result === '1/2-1/2' ? 'draw' : won ? 'win' : 'loss'}
      title={game.outcome.result === '1/2-1/2' ? 'Draw' : won ? 'You won' : 'Cassie won'}
      detail={[REASONS[game.outcome.reason], ...counts].join(' · ')}
    />
  )
  const overActions = (
    <OverActions>
      <QuietAction label="New game" onClick={onNewGame} />
      <QuietAction label="Rematch" onClick={onRematch} />
      <MainAction label="Review game" onClick={onReview} disabled={game.moves.length < 2} />
    </OverActions>
  )
  const gameButtons = (
    <>
      <RoundButton icon="draw" label="Offer a draw" onClick={offerDraw} disabled={!here} />
      {canAbort ? (
        <RoundButton icon="abort" label="Abort" title="Abort: call the game off, so it isn’t saved or counted" onClick={() => setConfirming('abort')} />
      ) : (
        <RoundButton icon="resign" label="Resign" onClick={() => setConfirming('resign')} />
      )}
    </>
  )
  const moveSteps = <MoveSteps ply={tried ? triesAt : shownPly} last={tried ? tried.path.length - 1 : lastPly} live={live} onShow={(ply) => show(tried ? lastPly + ply : ply)} />
  const select = (id: string) => {
    const at = tried ? tried.path.findIndex((n) => n.id === id) : -1
    if (at >= 0) show(lastPly + at)
    else if (!tried) showPly(line.findIndex((n) => n.id === id))
  }

  return (
    <main className="play-layout play-game play-coach">
      {confirming === 'abort' && (
        <ConfirmDialog title="Abort this game?" confirm="Abort game" cancel="Keep playing" onConfirm={onNewGame} onClose={() => setConfirming(null)}>
          It’s called off: not saved to My games and not counted as a loss.
        </ConfirmDialog>
      )}
      {confirming === 'resign' && (
        <ConfirmDialog
          title="Resign this game?"
          confirm="Resign"
          cancel="Keep playing"
          danger
          onConfirm={() => {
            setConfirming(null)
            backToGame()
            end({ result: game.color === 'white' ? '0-1' : '1-0', reason: 'resignation' })
          }}
          onClose={() => setConfirming(null)}
        >
          Cassie wins. The game is saved to My games, where you can review it.
        </ConfirmDialog>
      )}
      {sharing && (
        <ShareDialog
          onClose={onCloseShare}
          line={line}
          currentNode={tried ? node : shown}
          headers={headers}
          orientation={orientation}
          report={null}
          boardTheme={settings.boardTheme}
          getToken={() => encodeShare(toSharedGame(line, headers, orientation, null))}
        />
      )}
      {focused && (
        <FocusPlayers onLeave={toggleFocus}>
          {bar(other(orientation))}
          {bar(orientation)}
        </FocusPlayers>
      )}
      <section className="play-board">
        {!focused && bar(other(orientation))}
        <Board
          fen={shown.fen}
          orientation={orientation}
          lastMove={shown.from && shown.to ? [shown.from, shown.to] : undefined}
          shapes={shapes}
          theme={settings.boardTheme}
          coordinates={settings.coordinates}
          annotation={onBoard}
          onMove={onMove}
          locked={Boolean(game.outcome) || (tried ? turnOf(shown.fen) !== game.color : stopped || viewPly !== null || (!settings.premoves && !yourTurn))}
          premove={settings.premoves && !tried && !stopped ? game.color : undefined}
          autoQueen={settings.autoQueen}
          ends={ends}
        />
        {!focused && bar(orientation)}
      </section>

      <aside className="panel play-panel">
        {phone ? (
          <div className="an coach-phone">
            {game.outcome && overActions}
            <div className="an-cards">
              {result}
              {card}
            </div>
            <MoveStrip tree={tried?.tree ?? tree} currentId={shown.id} onSelect={select} />
            <div className="an-foot">
              {game.outcome ? <AnalyseButton onClick={onAnalyse} disabled={game.moves.length === 0} /> : gameButtons}
              {moveSteps}
            </div>
          </div>
        ) : (
          <div className="an">
            <div className="an-top">
              {game.outcome && <BackButton onClick={onLeave} />}
              <h1 className="sr-only">Coach</h1>
              <span className="an-end" />
              <RoundButton icon="share" label="Share game" onClick={onShare} disabled={game.moves.length === 0} />
              <FocusButton on={focused} onClick={toggleFocus} />
              <RoundButton icon="flip" label="Flip board" title="Flip board (F)" onClick={() => setFlipped((f) => !f)} />
              {gear}
            </div>
            {game.outcome && overActions}
            <div className="an-cards">
              {result}
              {card}
              <section className="an-card an-moves">
                <p className="an-opening play-opening-line" title={opening ? `${opening.eco} ${opening.name}` : undefined}>
                  <span>{openingText}</span>
                </p>
                <MoveList tree={tree} currentId={shown.id} onSelect={select} report={null} tried={tried ? { tree: tried.tree, startId: tried.path[1].id } : undefined} emptyText="Your moves and Cassie’s appear here." />
              </section>
            </div>
            <div className="an-foot">
              {game.outcome ? <AnalyseButton onClick={onAnalyse} disabled={game.moves.length === 0} /> : gameButtons}
              {moveSteps}
            </div>
          </div>
        )}
      </aside>
    </main>
  )
}

const NUMBERS = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine']
const count = (n: number) => NUMBERS[n] ?? String(n)

/** Her word on the game: the special moves you found, and how often she stopped you. */
function summary(game: LiveGame): string {
  const { stop, stopped, found } = game.coach!
  const legendary = found.filter((k) => k.endsWith(':brilliant')).length
  const clutch = found.length - legendary
  const moves = (n: number, name: string) => `${n === 1 ? 'a' : count(n)} ${name} ${n === 1 ? 'move' : 'moves'}`
  const special = [legendary && moves(legendary, 'Legendary'), clutch && moves(clutch, 'Clutch')].filter(Boolean).join(' and ')
  const times = stopped.length === 1 ? 'once: go over it' : stopped.length === 2 ? 'twice: go over those' : `${count(stopped.length)} times: go over those`
  const stops = stopped.length ? `I stopped you ${times} in the review.` : `I never had to stop you${stop === COACH_STOPS[2].value ? '. Very well played!' : '. Nicely played!'}`
  return [special && `You found ${special}.`, game.moves.length > 1 && stops].filter(Boolean).join(' ')
}

const REASONS: Record<Outcome['reason'], string> = {
  checkmate: 'by checkmate',
  stalemate: 'by stalemate',
  'insufficient material': 'by insufficient material',
  'threefold repetition': 'by threefold repetition',
  'fifty-move rule': 'by the fifty-move rule',
  timeout: 'on time',
  resignation: 'by resignation',
  agreement: 'by agreement',
}
