// A game with the coach, as a chat. Cassie plays her best move every time, and checks each of yours at full
// strength by the review's own rules. Your moves are your messages; she answers each with a word on it and on what
// her reply does. When one is as bad as the mode stops you for, she holds her reply and says what's wrong: Why?
// plays it out on the board, Continue plays on, and Take back gives you another go.
import type { DrawShape } from '@lichess-org/chessground/draw'
import type { Key } from '@lichess-org/chessground/types'
import { Chess } from 'chess.js'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Board } from '../../components/Board'
import { CoachFace } from '../../components/CoachFace'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { EvalBar } from '../../components/EvalBar'
import { MoveList } from '../../components/MoveList'
import { MoveStrip } from '../../components/MoveStrip'
import { PillTabs } from '../../components/PillTabs'
import { PlayerBar } from '../../components/PlayerBar'
import { ShareDialog } from '../../components/ShareDialog'
import type { Tool } from '../../components/ToolFan'
import { AvatarFace } from '../../components/UserCard'
import type { StockfishEngine } from '../../engine/Engine'
import { reviewSearch, type PositionEval } from '../../hooks/useAnalysis'
import { useMoveSounds } from '../../hooks/useMoveSounds'
import { useAccount } from '../../lib/account'
import { LEFT_ALONE_MS, useAwake } from '../../lib/awake'
import { SACRIFICES, type MoveClass } from '../../lib/classify'
import {
  coachHint,
  coachThreat,
  coachWords,
  herMoveWords,
  HINT_LABELS,
  hintsIn,
  judgeMove,
  modeOf,
  nodWords,
  stopsFor,
  talksIn,
  threatFen,
  VERDICT_POSITIONS,
  whyWords,
  type CoachInput,
  type CoachMode,
} from '../../lib/coachPlay'
import { stakes } from '../../lib/explain'
import type { Color } from '../../lib/evaluation'
import { gameMeta, saveFinished } from '../../lib/finishedGame'
import { endMarks } from '../../lib/gameEnd'
import { materialState } from '../../lib/material'
import { loadOpeningBook, newOpeningAt, openingOf, type OpeningBook } from '../../lib/openings'
import { outcomeOf, playHeaders, type Outcome } from '../../lib/playGame'
import { saveLiveGame, type ChatLine, type CoachGame, type LiveGame } from '../../lib/playStore'
import type { Settings } from '../../lib/settings'
import { encodeShare, toSharedGame } from '../../lib/share'
import { playSound } from '../../lib/sound'
import { addLine, createTree, mainline, pathTo, ROOT_ID, uciToMove } from '../../lib/tree'
import { ChatThread, Chip, Chips, type ChatItem } from './CoachChat'
import { CoachTop, hello } from './CoachSetup'
import { AnalyseButton, BackButton, boardTools, FocusPlayers, MoveSteps, RoundButton, useFocus } from './parts'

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
/** Her reply comes no sooner than this after your move, like a person typing. */
const REPLY_MS = 900
/** In the opening she sometimes plays the book's other good move, so games don't all go the same way. */
const VARIETY_PLIES = 10
const VARIETY_CP = 25

const other = (c: Color): Color => (c === 'white' ? 'black' : 'white')
const turnOf = (fen: string): Color => (fen.split(' ')[1] === 'b' ? 'black' : 'white')
const NO_BOOK: OpeningBook = { isBook: () => false, nameAt: () => undefined, all: () => [] }
const BULB = 'M12 2a7 7 0 0 0-4 12.74V17a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1v-2.26A7 7 0 0 0 12 2Zm-2.5 18h5a.5.5 0 0 1 .5.5 1.5 1.5 0 0 1-1.5 1.5h-3A1.5 1.5 0 0 1 9 20.5a.5.5 0 0 1 .5-.5Z'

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
  return { evals, setEvals, failed }
}

/** The position after a move. */
function after(fen: string, uci: string): string {
  const chess = new Chess(fen)
  chess.move(uciToMove(uci))
  return chess.fen()
}

/** A move in the way it's written, without its number: "Nf3". */
function sanOf(fen: string, uci: string): string {
  try {
    return new Chess(fen).move(uciToMove(uci)).san
  } catch {
    return uci
  }
}

/** Her move: her best, or now and then in the opening the book's other good one. */
function choose(fen: string, found: PositionEval, ply: number, book: OpeningBook | null): string | null {
  const best = found.pv[0] ?? found.bestMove
  const alt = found.secondMove
  if (!best || !alt || !book || ply >= VARIETY_PLIES || found.score.type !== 'cp' || found.second?.type !== 'cp') return best
  if (Math.abs(found.score.value - found.second.value) > VARIETY_CP || !book.isBook(after(fen, alt))) return best
  return Math.random() < 0.5 ? alt : best
}

interface Props {
  game: LiveGame
  setGame: (update: (g: LiveGame | null) => LiveGame | null) => void
  engine: StockfishEngine | null
  settings: Settings
  active: boolean
  phone: boolean
  /** The gear with the game's tools (Play's `menu`). */
  menu: (tools: Tool[]) => ReactNode
  sharing: boolean
  onShare: () => void
  onCloseShare: () => void
  onNewGame: () => void
  onReview: () => void
  onAnalyse: () => void
}

export function CoachGameView({ game, setGame, engine, settings, active, phone, menu, sharing, onShare, onCloseShare, onNewGame, onReview, onAnalyse }: Props) {
  const coach = game.coach!
  const mode = modeOf(coach)
  const talks = talksIn(mode)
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
  const [confirming, setConfirming] = useState<'abort' | 'resign' | null>(null)
  const [tab, setTab] = useState<'chat' | 'moves'>('chat')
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
  const { evals, setEvals, failed } = usePositions(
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
    const next = said?.vague && stopsFor(mode, input!.cls) && reply.pv[0] ? threatFen(mine.fen, reply.pv[0]) : null
    return { cls: review?.cls as MoveClass | undefined, input, said, next }
  }, [mine, minePly, line, book, evals, failed, mode])
  const nextEval = verdict?.next ? evals[verdict.next] : undefined
  const judged = useMemo(() => {
    if (!verdict?.next || !verdict.input) return verdict
    if (nextEval) return { ...verdict, said: coachWords(verdict.input, coachThreat(verdict.next, nextEval)) }
    return checking && !failed.has(verdict.next) ? null : verdict
  }, [verdict, nextEval, checking, failed])
  const stopped = checking && Boolean(judged?.said && judged.cls && stopsFor(mode, judged.cls))
  const stopLine: ChatLine | null = stopped && judged?.said ? { who: 'her', title: judged.said.title, text: judged.said.words } : null

  // An opening that starts with your move gets named.
  const named = useMemo(() => (book && mine ? newOpeningAt(book, line.slice(0, minePly + 1)) : undefined), [book, line, mine, minePly])

  /** Adds to the chat, and changes the rest of the coach's part as `change` says. */
  const update = useCallback(
    (change: (c: CoachGame, g: LiveGame) => Partial<CoachGame>, lines: ChatLine[] = []) =>
      setGame((g) => {
        if (!g?.coach) return g
        const c = g.coach
        return { ...g, coach: { ...c, ...change(c, g), chat: [...(c.chat ?? []), ...lines] } }
      }),
    [setGame],
  )

  /** Plays on from your move: Cassie may answer it. `react` is her word on it, said with her reply. */
  const pass = useCallback(
    (cls?: MoveClass, react: CoachGame['react'] = null, lines: ChatLine[] = []) =>
      update((c, g) => {
        if (c.passed === g.moves.length) return {}
        const key = `${g.moves.length}:${g.moves[g.moves.length - 1]}:${cls}`
        const found = cls && (cls === 'great' || SACRIFICES.has(cls)) && !c.found.includes(key) ? [...c.found, key] : c.found
        return { passed: g.moves.length, found, react }
      }, lines),
    [update],
  )
  useEffect(() => {
    if (!checking || !judged) return
    if (!stopped) {
      // Her word on it: what a special move did, what an unstopped slip lets her do, or a nod.
      const said = judged.said
      const react = !talks ? null : said ? { title: said.title, text: said.words, alone: true } : { title: nodWords(judged.cls, game.moves.length, named), text: '' }
      return pass(judged.cls, react)
    }
    setGame((g) => {
      if (!g?.coach) return g
      const key = `${g.moves.length}:${g.moves[g.moves.length - 1]}`
      return g.coach.stopped.includes(key) ? g : { ...g, coach: { ...g.coach, stopped: [...g.coach.stopped, key] } }
    })
    // Said once, as the verdict arrives.
  }, [checking, judged, stopped, pass, setGame])
  useEffect(() => {
    if (!checking || stopped || !engine) return
    const timer = setTimeout(() => pass(), CHECK_MAX_MS)
    return () => clearTimeout(timer)
  }, [checking, stopped, engine, node.id, pass])

  // Your move: on the board, and in the chat.
  const playYours = (uci: string) =>
    setGame((g) => {
      if (!g?.coach || g.outcome) return g
      const moves = [...g.moves, uci]
      return { ...g, moves, outcome: outcomeOf(g.startFen, moves), coach: { ...g.coach, react: null, chat: [...(g.coach.chat ?? []), { who: 'you', text: sanOf(node.fen, uci), move: true }] } }
    })
  const end = (outcome: Outcome) => setGame((g) => (!g || g.outcome ? g : { ...g, outcome }))

  // Her move, after a pause like a person's: what she found while checking yours, or a search of its own. With it,
  // her word on your move and on what hers does.
  const known = useRef(evals)
  known.current = evals
  useEffect(() => {
    if (!engine || !cassieToMove) return
    const ctrl = new AbortController()
    const began = Date.now()
    let timer: ReturnType<typeof setTimeout> | undefined
    const fen = node.fen
    const have = known.current[fen]
    const search = have ? Promise.resolve(have) : reviewSearch(engine, fen, CHECK_DEPTH, ctrl.signal, () => !ctrl.signal.aborted, LOOK_MS)
    void search.then((found) => {
      if (ctrl.signal.aborted || !found) return
      if (!have) setEvals((all) => ({ ...all, [fen]: found }))
      const uci = choose(fen, found, game.moves.length, book)
      if (!uci) return
      timer = setTimeout(
        () =>
          setGame((g) => {
            if (!g?.coach || g.outcome || g.moves.length !== game.moves.length) return g
            const moves = [...g.moves, uci]
            const react = g.coach.react
            const does = react?.alone ? '' : herMoveWords(fen, uci, found.pv[0] === uci ? found.pv.slice(1) : [], modeOf(g.coach))
            const said: ChatLine[] = talksIn(modeOf(g.coach)) ? [{ who: 'her', title: react?.title, text: [react?.text, does].filter(Boolean).join(' ') }] : []
            return { ...g, moves, outcome: outcomeOf(g.startFen, moves), coach: { ...g.coach, react: null, chat: [...(g.coach.chat ?? []), ...said] } }
          }),
        Math.max(0, REPLY_MS - (Date.now() - began)),
      )
    })
    return () => {
      ctrl.abort()
      clearTimeout(timer)
    }
  }, [engine, cassieToMove, node.fen, game.moves.length, book, setGame, setEvals])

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

  // Save the game after every change; once it ends, put it in Coach sessions.
  const saved = useRef(game.saved)
  useEffect(() => {
    if (game.outcome && !saved.current) {
      saved.current = true
      saveFinished(game, book ? openingOf(book, line)?.name : undefined)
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
    return { arrows: told?.arrows ?? [], target: told?.target, words: evals[tryEnd.fen]?.pv.length ? `${first} The white arrow is your best try.` : first }
  }, [tryHers, tryEnd, tryYours, tryThreat, tried, evals, failed, verdict])
  // What she says in Why?, as it goes.
  const whyLine = ((): ChatLine | null => {
    if (!tried || !tryEnd) return null
    if (new Chess(tryEnd.fen).isCheckmate()) return { who: 'her', title: 'Checkmate.', text: tryYours ? 'That’s what it could lead to.' : 'You found a way out of it. Go back when you’re ready.' }
    if (!tryYours) return { who: 'her', text: 'Let me answer that.' }
    return why ? { who: 'her', title: 'Here’s why.', text: why.words } : null
  })()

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
  useAwake(active && !game.outcome, LEFT_ALONE_MS)
  const gear = menu(boardTools({ onShare, canShare: game.moves.length > 0, focused, onFocus: toggleFocus, onFlip: () => setFlipped((f) => !f), phone }))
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
    playYours(uci)
  }

  // At a stop: what she said goes into the chat, then your answer.
  const said = (you: string): ChatLine[] => [...(whyLine ? [whyLine] : stopLine && !tried ? [stopLine] : []), { who: 'you', text: you }]
  const takeBack = () => {
    update(() => ({ react: null }), [...said('Take back'), { who: 'her', text: 'Have another look.' }])
    setGame((g) => (g ? { ...g, moves: g.moves.slice(0, -1), takebacks: g.takebacks + 1 } : g))
  }
  const playOn = () => pass(judged?.cls, null, said('Continue'))
  const askWhy = () => {
    const reply = evals[node.fen]?.pv[0]
    if (!reply) return
    update(() => ({}), said('Why?'))
    setViewPly(null)
    setTries([reply])
    setTriesShown(null)
  }
  const backToGame = () => {
    update(() => ({}), [...said('Back to the game'), { who: 'her', text: 'Take it back, or play on?' }])
    setTries(null)
    setTriesShown(null)
  }

  // Hints come from the search she has already made of your position, a step at a time, each a message.
  const here = yourTurn ? evals[node.fen] : undefined
  const hintStep = yourTurn && hint.ply === lastPly ? hint.step : 0
  const hinted = hintStep && here ? coachHint(node.fen, here, hintStep) : null
  const askHint = () => {
    const next = here && coachHint(node.fen, here, hintStep + 1)
    if (!next) return
    setHint({ ply: lastPly, step: hintStep + 1 })
    setGame((g) => (g ? { ...g, hints: g.hints + 1 } : g))
    update(() => ({}), [
      { who: 'you', text: HINT_LABELS[hintStep] },
      { who: 'her', title: next.title, text: next.words },
    ])
  }

  const won = game.outcome && game.outcome.result === (game.color === 'white' ? '1-0' : '0-1')
  const items: ChatItem[] = [...hello(mode), { who: 'you', text: game.color === 'white' ? 'White' : 'Black' }, ...(coach.chat ?? [])]
  if (game.outcome) items.push(...summary(game, mode, Boolean(won)))
  else if (whyLine) items.push(whyLine)
  else if (stopLine) {
    const last = coach.chat?.[coach.chat.length - 1]
    // Back from Why?, she has asked already.
    if (!(last?.who === 'her' && last.text === 'Take it back, or play on?')) items.push(stopLine)
  } else if (talks && (!engine || checking || cassieToMove)) items.push({ who: 'typing' })

  const hintChip = hintsIn(mode) && yourTurn && !tried && (
    <Chip onClick={askHint} disabled={!here?.pv.length || hintStep >= HINT_LABELS.length || viewPly !== null}>
      <svg viewBox="0 0 24 24" aria-hidden>
        <path d={BULB} />
      </svg>
      {HINT_LABELS[hintStep] ?? HINT_LABELS[0]}
    </Chip>
  )
  const chips = game.outcome ? (
    <>
      <Chip left onClick={onNewGame}>
        New game
      </Chip>
      <Chip main onClick={onReview} disabled={game.moves.length < 2}>
        Review the game
      </Chip>
    </>
  ) : tried ? (
    <>
      <Chip left onClick={backToGame}>
        Back to the game
      </Chip>
      <Chip main onClick={takeBack}>
        Take back
      </Chip>
    </>
  ) : stopped ? (
    <>
      <Chip left onClick={askWhy} disabled={!evals[node.fen]?.pv.length}>
        Why?
      </Chip>
      <Chip onClick={playOn}>Continue</Chip>
      <Chip main onClick={takeBack}>
        Take back
      </Chip>
    </>
  ) : (
    hintChip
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
  const bar = (c: Color) => (
    <PlayerBar
      // Hers is always white, with her C.
      color={c === game.color ? c : 'white'}
      name={c === game.color ? (username ?? 'You') : 'Cassie'}
      avatar={c === game.color && username ? <AvatarFace account={account} /> : undefined}
      captured={material.captured[c]}
      capturedColor={other(c)}
      advantage={material.advantage[c]}
    />
  )
  // The eval bar: the position on show, as she's searched it. Not in Hardcore, nor with it switched off.
  const evalBar = talks && settings.coachEvalBar && <EvalBar score={evals[shown.fen]?.score ?? null} orientation={orientation} active horizontal={phone} />
  const ends = game.outcome && live ? endMarks(shown.fen, { result: game.outcome.result, termination: game.outcome.reason }) : undefined
  const headers = playHeaders(gameMeta(game))
  const canAbort = !game.outcome && game.moves.length < 2
  const onBoard = !tried && mine && shown.id === mine.id && judged?.said && stopped && !game.outcome ? judged.cls : undefined
  const opening = useMemo(() => (book ? openingOf(book, line.slice(0, Math.min(shownPly, lastPly) + 1)) : undefined), [book, line, shownPly, lastPly])
  const openingText = shownPly === 0 ? 'Starting position' : (opening?.name ?? ' ')
  const gameButton = game.outcome ? (
    <AnalyseButton onClick={onAnalyse} disabled={game.moves.length === 0} />
  ) : canAbort ? (
    <RoundButton icon="abort" label="Abort" title="Abort: call the game off, so it isn’t saved or counted" onClick={() => setConfirming('abort')} />
  ) : (
    <RoundButton icon="resign" label="Resign" onClick={() => setConfirming('resign')} />
  )
  const moveSteps = <MoveSteps ply={tried ? triesAt : shownPly} last={tried ? tried.path.length - 1 : lastPly} live={live} onShow={(ply) => show(tried ? lastPly + ply : ply)} />
  const select = (id: string) => {
    const at = tried ? tried.path.findIndex((n) => n.id === id) : -1
    if (at >= 0) show(lastPly + at)
    else if (!tried) showPly(line.findIndex((n) => n.id === id))
  }
  const proud = judged?.cls === 'great' || (judged?.cls !== undefined && SACRIFICES.has(judged.cls))
  const face = <CoachFace happy={Boolean(game.outcome ? won : !tried && proud)} moodKey={`${game.outcome ? 'over' : mine?.id}`} wary={stopped && !tried} />
  const board = (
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
  )

  return (
    <>
      {phone && (
        <CoachTop>
          {game.outcome && <AnalyseButton onClick={onAnalyse} disabled={game.moves.length === 0} />}
          {gear}
        </CoachTop>
      )}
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
              setTries(null)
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
        {phone ? (
          // A phone's: her face and the chat over the board, no player bars.
          <section className="play-board">
            <div className="cc-talk">
              <div className="cc-talk-face">
                <span className="rv-float">{face}</span>
              </div>
              <div className="cc-talk-chat">
                <ChatThread items={items} face={false} />
                <Chips>{chips}</Chips>
              </div>
            </div>
            {evalBar}
            <div className="cassie-board">{board}</div>
          </section>
        ) : (
          <section className="play-board">
            {!focused && bar(other(orientation))}
            <div className="cc-board">
              {evalBar}
              {board}
            </div>
            {!focused && bar(orientation)}
          </section>
        )}

        <aside className="panel play-panel">
          {phone ? (
            <div className="an coach-phone cassie-phone">
              <div className="an-foot">
                {/* Once it's over, Analyse is at the top. */}
                {!game.outcome && gameButton}
                <div className="cassie-strip">
                  <MoveStrip tree={tried?.tree ?? tree} currentId={shown.id} onSelect={select} />
                </div>
                {moveSteps}
              </div>
            </div>
          ) : (
            <div className="an">
              <div className="an-top">
                {game.outcome && <BackButton onClick={onNewGame} />}
                <h1 className="sr-only">Coach</h1>
                <span className="an-end" />
                {gear}
              </div>
              <div className="an-cards">
                <section className="an-card cc-chat">
                  <div className="cc-head">
                    <PillTabs
                      label="Chat or moves"
                      value={tab}
                      options={[
                        ['chat', 'Chat'],
                        ['moves', 'Moves'],
                      ]}
                      onChange={setTab}
                    />
                  </div>
                  {tab === 'chat' ? (
                    <>
                      <ChatThread items={items} />
                      <Chips>{chips}</Chips>
                    </>
                  ) : (
                    <div className="cc-moves">
                      <p className="an-opening play-opening-line" title={opening ? `${opening.eco} ${opening.name}` : undefined}>
                        <span>{openingText}</span>
                      </p>
                      <MoveList tree={tree} currentId={shown.id} onSelect={select} report={null} tried={tried ? { tree: tried.tree, startId: tried.path[1].id } : undefined} emptyText="Your moves and Cassie’s appear here." />
                    </div>
                  )}
                </section>
              </div>
              <div className="an-foot">
                {gameButton}
                {moveSteps}
              </div>
            </div>
          )}
        </aside>
      </main>
    </>
  )
}

const NUMBERS = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine']
const count = (n: number) => NUMBERS[n] ?? String(n)

/** Her word on the game: how it ended, the special moves you found, and how often she stopped you. */
function summary(game: LiveGame, mode: CoachMode, won: boolean): ChatLine[] {
  const { stopped, found } = game.coach!
  const outcome = game.outcome!
  const draw = outcome.result === '1/2-1/2'
  const how = REASONS[outcome.reason]
  const ended = draw ? `A draw ${how}.` : won ? `You won ${how}.` : outcome.reason === 'resignation' ? 'You resigned.' : `I won ${how}.`
  const of = (cls: MoveClass) => found.filter((k) => k.endsWith(`:${cls}`)).length
  const [legendary, brilliant, clutch] = [of('legendary'), of('brilliant'), of('great')]
  const moves = (n: number, name: string) => `${n === 1 ? 'a' : count(n)} ${name} ${n === 1 ? 'move' : 'moves'}`
  const special = [legendary && moves(legendary, 'Legendary'), brilliant && moves(brilliant, 'Brilliant'), clutch && moves(clutch, 'Clutch')].filter(Boolean).join(', ').replace(/, ([^,]*)$/, ' and $1')
  const times = stopped.length === 1 ? 'once: go over it' : stopped.length === 2 ? 'twice: go over those' : `${count(stopped.length)} times: go over those`
  const stops = mode === 'hardcore' ? 'Let’s go over it in the review.' : stopped.length ? `I stopped you ${times} in the review.` : `I never had to stop you. ${mode === 'easy' ? 'Nicely played!' : 'Very well played!'}`
  return [
    { who: 'her', title: 'Good game!', text: ended },
    ...(game.moves.length > 1 ? [{ who: 'her' as const, text: [special && `You found ${special}.`, stops].filter(Boolean).join(' ') }] : []),
  ]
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
