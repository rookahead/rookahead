import type { DrawShape } from '@lichess-org/chessground/draw'
import { HoldButton } from '../components/HoldButton'
import type { Key } from '@lichess-org/chessground/types'
import { Chess, DEFAULT_POSITION } from 'chess.js'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Board } from '../components/Board'
import { ClassIcon } from '../components/ClassIcon'
import { NavIcon, PencilIcon, PlusIcon, SolidIcon } from '../components/NavIcons'
import { CoachCard } from '../components/CoachCard'
import { CoachFace } from '../components/CoachFace'
import { Dock } from '../components/Dock'
import { EngineChip } from '../components/EngineChip'
import { PostButton } from '../components/PostButton'
import { ReportCards } from '../components/ReportCards'
import { ReviewCoachCard } from '../components/ReviewCoachCard'
import { SwitchRow } from '../components/controls'
import { PillTabs } from '../components/PillTabs'
import { AnalysisSettings } from '../components/AnalysisSettings'
import { EngineLines } from '../components/EngineLines'
import { Explorer } from '../components/Explorer'
import { EvalBar } from '../components/EvalBar'
import { EvalGraph } from '../components/EvalGraph'
import { MovePreview, type Preview } from '../components/MovePreview'
import { ExplainPanel } from '../components/ExplainPanel'
import { CassieFace } from './puzzles/shared'
import { AvatarFace, Gear } from '../components/UserCard'
import { LoadGameDialog, loadError, type LoadRequest } from '../components/LoadGameDialog'
import { MoveList } from '../components/MoveList'
import { MoveStrip } from '../components/MoveStrip'
import { Captured, PlayerBar } from '../components/PlayerBar'
import { LEFT_ALONE_MS, useAwake } from '../lib/awake'
import { clocksAt, formatClockFace, timeSpent } from '../lib/clocks'
import { canPlayOut, playItOut } from '../lib/practice'
import { PhaseAccuracy } from '../components/PhaseAccuracy'
import { ReviewSummary } from '../components/ReviewSummary'
import { San } from '../components/San'
import { ShareBanner } from '../components/ShareBanner'
import { ShareDialog } from '../components/ShareDialog'
import { NavItemIcon } from '../components/Sidebar'
import { ToolFan } from '../components/ToolFan'
import { AddGame, ownBoard, type Adding } from './addGame/AddGame'
import { GamesList } from './addGame/GamesList'
import { across, useTabsAcross } from '../lib/across'
import { nameGames, nextName, onlyNew, sourceOf, type AddResult, type NewGame } from '../lib/newGames'
import { addSaved, GAMES_MAX, packGame, removeSaved, sameGame, savedGames, unpackGame, updateSaved, useSavedGames, type OpenGame } from '../lib/savedGames'
import { ReportDialog } from '../components/ReportDialog'
import type { AnalysisResult, EngineStatus, StockfishEngine } from '../engine/Engine'
import { depthOfReview, terminalState, useGameReview, useLiveAnalysis, useSideLineReview, useTimeLeft, type PositionEval } from '../hooks/useAnalysis'
import { transitionsDone } from '../hooks/useSettled'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { useMoveSounds, useSteppedForward } from '../hooks/useMoveSounds'
import { endMarks } from '../lib/gameEnd'
import { setBoardResizing } from '../lib/pixelGrid'
import { lineText, nullMoveFen, playSteps, takeFen, type ExplainInput, type Explanation } from '../lib/explain'
import { openingFromEcoUrl } from '../lib/chesscom'
import { classifyGame, SACRIFICES, verdictColor, withClasses, type GameReport, type MoveClass, type MoveReview } from '../lib/classify'
import { coachMood, explainFor, gameQuip, splitQuip, type RookMood } from '../lib/coach'
import { moveDetail, moveHeadline } from '../lib/commentary'
import { type Color } from '../lib/evaluation'
import { materialDiff, materialState } from '../lib/material'
import { reviewMedals } from '../lib/medals'
import { ANALYSE } from '../lib/nav'
import { loadOpeningBook, newOpeningAt, openingOf, type OpeningBook } from '../lib/openings'
import { useFound } from '../hooks/useFound'
import { finishedReview } from '../lib/regrade'
import { gameKey, saveReview } from '../lib/reviewCache'
import { ACCOUNTS_ENABLED, useAccount } from '../lib/account'
import { logUse } from '../lib/usage'
import { holdBatch } from '../lib/batchReview'
import { threatsOf } from '../lib/ideas'
import { useImmersive } from '../lib/immersive'
import { sendVerdictReport } from '../lib/reports'
import { goBack as leavePage, navigate } from '../lib/router'
import { PUZZLE_EVENT } from '../lib/puzzleAnalysis'
import { accuracyByPhase } from '../lib/phases'
import { readSession, savedReview, writeSession, type Session } from '../lib/session'
import type { Settings } from '../lib/settings'
import { ownSide, withUsername } from '../lib/ownSide'
import { clampPly, decodeShare, encodeShare, fromSharedGame, parseShareHash, toSharedGame, type ShareError } from '../lib/share'
import {
  addLine,
  addMove,
  createTree,
  deleteNode,
  isMainline,
  mainline,
  mainlineToPgn,
  moveNumberLabel,
  pathTo,
  promoteVariation,
  pvToSan,
  uciToMove,
  ROOT_ID,
  treeFromPgn,
  turnAt,
  type GameTree,
  type MoveInput,
  type PgnHeaders,
} from '../lib/tree'

interface Game {
  tree: GameTree
  headers: PgnHeaders
}

/** Desktop's Analysis, in the tabs' order. */
const VIEWS = ['moves', 'games', 'openings'] as const

/** The id of a clean board that isn't saved yet. */
const DRAFT = ''

type Tab = 'summary' | 'review' | 'analysis'

function restoreSession(): {
  game: Game
  orientation: Color
  watching: boolean
  shared: boolean
  board: boolean
  currentId: string
  evals: Record<string, PositionEval>
  classes: Record<string, MoveClass> | null
  review: boolean
  resumed: boolean
  replay: boolean
  engine: boolean
  seenAt: number
} | null {
  // A share link replaces the saved game, so don't flash the old one first.
  if (parseShareHash(location.pathname, location.hash)) return null
  try {
    const s = readSession()
    if (!s) return null
    const { tree, headers } = treeFromPgn(s.pgn)
    const line = mainline(tree)
    const current = line[Math.min(s.currentPly, line.length - 1)]
    let classes: Record<string, MoveClass> | null = null
    if (s.classes) {
      classes = {}
      line.slice(1).forEach((node, i) => {
        const cls = s.classes![i]
        if (cls) classes![node.id] = cls
      })
    }
    return { game: { tree, headers }, orientation: s.orientation, watching: Boolean(s.watching), shared: Boolean(s.shared), board: Boolean(s.board), currentId: current.id, evals: s.evals ?? {}, classes, review: Boolean(s.review), resumed: Boolean(s.resumed), replay: Boolean(s.replay), engine: Boolean(s.engine), seenAt: s.seenAt ?? 0 }
  } catch {
    return null
  }
}

interface Props {
  settings: Settings
  updateSettings: (patch: Partial<Settings>) => void
  engine: StockfishEngine | null
  status: EngineStatus | null
  /** False while another page is showing: the engine pauses and the keyboard is left alone. */
  active: boolean
  /** Opened as Analyze (/board): starts on a clean board each time it's opened. */
  blank?: boolean
}

export function AnalysisPage({ settings, updateSettings, engine, status, active, blank = false }: Props) {
  const ready = status?.state === 'ready'
  // Phones show the board full screen, with the review's parts one at a time under it.
  const phone = useMediaQuery('(max-width: 1140px)')
  // Pointing at a move in a line shows the position after it (only where there's a pointer to point).
  const canHover = useMediaQuery('(hover: hover)')
  const [preview, setPreview] = useState<Preview | null>(null)
  useImmersive(active && phone)
  useAwake(active, LEFT_ALONE_MS)

  const [restored] = useState(restoreSession)
  const [game, setGame] = useState<Game>(() => restored?.game ?? { tree: createTree(), headers: {} })
  const [currentId, setCurrentId] = useState(() => restored?.currentId ?? ROOT_ID)
  const [orientation, setOrientation] = useState<Color>(() => restored?.orientation ?? 'white')
  // A game the player only watched: the coach names the sides instead of saying "you".
  const [watching, setWatching] = useState(() => restored?.watching ?? false)
  // Opened from a share link: its "You" is whoever shared it.
  const [fromLink, setFromLink] = useState(() => restored?.shared ?? false)
  /** Who the coach talks to: the side the board is shown from, or no one. */
  const you = watching ? null : orientation
  // Moves played on a clean board, not a loaded game: Game review from the menu offers Load a game instead.
  const [scratch, setScratch] = useState(() => restored?.board ?? false)
  const [engineOn, setEngineOn] = useState(true)
  // The board's size when dragged by its corner handle (this device only); null fits it to the window.
  const [boardSize, setBoardSize] = useState<number | null>(readBoardSize)
  const [loadOpen, setLoadOpen] = useState(false)
  // One settings dialog for the page (Engine, Display, Board). On phones the chip opens Stockfish's, the nut the rest.
  const [optionsOpen, setOptionsOpen] = useState(false)
  const [optionsPart, setOptionsPart] = useState<'engine' | 'view'>('view')
  const openOptions = (part: 'engine' | 'view') => {
    setOptionsPart(part)
    setOptionsOpen(true)
  }
  // A game picked on the home page arrives with `review` set: review it as soon as the engine is up.
  const [pendingReview, setPendingReview] = useState(() => restored?.review ?? false)
  // Analyze's clean board opens on the engine; Game review on its Summary tab, where a review starts and
  // its report shows (Load game is there when it's empty). A position loaded on another page opens on the engine too.
  const [chosenTab, setTab] = useState<Tab>(() => (restored?.engine ? 'analysis' : (restored && (Object.keys(restored.evals).length || restored.review)) || !blank ? 'summary' : 'analysis'))
  // A phone's Analyze tab is a plain board with the engine: no Summary or Review (a game loaded there opens as a review).
  const plainBoard = phone && blank
  /** Analysis: the engine and the moves, the board's games, or the opening explorer. */
  const [view, goView, setView] = useTabsAcross<(typeof VIEWS)[number]>(VIEWS, 'moves')
  // The Analysis board's games, and which of them is on the board. A clean board is a draft until its first
  // move: in the list from the start, two tabs could be on the same one. Null for anything else (a review, say).
  const listing = blank
  const saved = useSavedGames()
  const [savedId, setSavedId] = useState<string | null>(null)
  const [addingNow, setAdding] = useState<Adding | null>(null)
  const tab: Tab = plainBoard ? 'analysis' : chosenTab
  // Adding is for Analysis, not for a game being reviewed.
  const adding = tab === 'analysis' ? addingNow : null
  /** Phones have both pages in one column (index.css, .phone-board). */
  const phoneAnalysis = phone && tab === 'analysis'
  const phoneReviewing = phone && tab !== 'analysis'
  // The summary's Start review button (or an arrow key) opens the coach; move controls belong to that view.
  const canNavigateMoves = tab !== 'summary'
  const lines = phoneAnalysis ? settings.boardLines : settings.lines
  const [playing, setPlaying] = useState(false)
  const underBoard = useRef<HTMLDivElement>(null)
  const [book, setBook] = useState<OpeningBook | null>(null)
  const [sharedClasses, setSharedClasses] = useState<Record<string, MoveClass> | null>(() => restored?.classes ?? null)
  const [banner, setBanner] = useState<'shared' | ShareError | null>(null)
  const [shareLink] = useState(() => parseShareHash(location.pathname, location.hash))
  const [shareOpen, setShareOpen] = useState(false)
  // "Report this verdict": the move whose verdict is being reported, and those sent this visit.
  const [reporting, setReporting] = useState<string | null>(null)
  const [reported, setReported] = useState<ReadonlySet<string>>(() => new Set())

  useEffect(() => {
    void loadOpeningBook().then(setBook, () => {})
  }, [])

  const { tree, headers } = game
  const node = tree.nodes[currentId] ?? tree.nodes[ROOT_ID]
  const line = useMemo(() => mainline(tree), [tree])
  const path = useMemo(() => pathTo(tree, node.id), [tree, node.id])
  const terminal = useMemo(() => terminalState(node.fen), [node.fen])

  const { review, startReview, cancelReview, resetReview, hydrateReview } = useGameReview({
    engine,
    ready,
    depth: settings.reviewDepth,
    strength: settings.engine,
    cloud: settings.cloudEvals,
  })
  const reviewing = review.status === 'running'
  const timeLeft = useTimeLeft(review)
  // The review running is one the page came back to, until it ends: it isn't started a third time.
  const resumed = useRef(restored?.resumed ?? false)
  useEffect(() => {
    if (reviewing) return () => void (resumed.current = false)
  }, [reviewing])
  // Analysis stays mounted, so this review can still be running on another page: a batch waits for it.
  useEffect(() => {
    holdBatch('review', reviewing)
    return () => holdBatch('review', false)
  }, [reviewing])

  useEffect(() => {
    if (restored && Object.keys(restored.evals).length) hydrateReview(restored.evals)
  }, [restored, hydrateReview])

  // No verdicts while the review runs: a move's grade can still change once the sharp moments are
  // double-checked, so none show until every one is final.
  const report = useMemo(
    () => {
      if (review.status === 'running' || !Object.keys(review.evals).length) return null
      const classified = classifyGame(line, review.evals, book?.isBook)
      return sharedClasses ? withClasses(classified, sharedClasses) : classified
    },
    [review.status, line, review.evals, book, sharedClasses],
  )

  const inVariation = !isMainline(tree, node.id)
  // The Analysis board grades the moves played on it as they're played, until the game is reviewed. Not a phone's
  // plain Analyze board: grading each move held up the engine's lines there (one engine, and a phone's is slow).
  const gradingBoard = blank && review.status === 'idle' && !plainBoard
  // Moves tried in a side line after the review get verdicts too, from the same kind of search.
  const sideLine = useMemo(() => {
    if (!inVariation && !gradingBoard) return []
    const off = gradingBoard ? path : path.filter((n) => !isMainline(tree, n.id))
    // The move on the board first, then the rest of the line from where it leaves the game.
    return [...new Set([node.fen, path[path.length - 2]?.fen, ...off.map((n) => n.fen)])].filter((f): f is string => Boolean(f))
  }, [inVariation, gradingBoard, path, tree, node.fen])
  const reviewDepth = depthOfReview(review.evals) ?? settings.reviewDepth
  const side = useSideLineReview({
    engine,
    ready,
    evals: review.evals,
    fens: sideLine,
    depth: reviewDepth,
    enabled: ((review.status === 'done' && Boolean(report)) || gradingBoard) && active,
  })
  const gradeSide = useCallback((found: Record<string, number | null>) => {
    const moves: Record<string, MoveReview> = {}
    if (!Object.keys(side.evals).length) return moves
    const evals = { ...review.evals, ...side.evals }
    // Each side line is graded as a game of its own, from the start, so book and "miss" work as usual.
    // With no review, every line is one of the board's own, the main line included.
    for (const n of Object.values(tree.nodes)) {
      if (n.children.length || (report && isMainline(tree, n.id))) continue
      const line = pathTo(tree, n.id)
      const known: typeof evals = {}
      line.slice(1).forEach((m, i) => {
        const by = found[`${line[i].fen}|${m.uci}`]
        if (typeof by === 'number') known[line[i].fen] = { ...evals[line[i].fen], found: { uci: m.uci!, by } }
      })
      for (const [id, m] of Object.entries(classifyGame(line, { ...evals, ...known }, book?.isBook).moves)) {
        if (!report || (!report.moves[id] && !isMainline(tree, id))) moves[id] = m
      }
    }
    return moves
  }, [report, review.evals, side.evals, tree, book])
  const gradedSide = useMemo(() => gradeSide({}), [gradeSide])
  // A Brilliant one that could be Legendary waits for how hard it was to find, so its verdict never changes on the board.
  const sideFound = useFound(Object.values(gradedSide).flatMap((m) => (m.cls === 'brilliant' && m.onlyGood ? [{ fen: tree.nodes[tree.nodes[m.nodeId].parentId!].fen, uci: tree.nodes[m.nodeId].uci! }] : [])))
  const sideMoves = useMemo(() => {
    const waiting = Object.values(gradedSide).filter((m) => m.cls === 'brilliant' && m.onlyGood)
    if (!waiting.length) return gradedSide
    const moves = gradeSide(sideFound)
    for (const m of waiting) if (sideFound[`${tree.nodes[tree.nodes[m.nodeId].parentId!].fen}|${tree.nodes[m.nodeId].uci}`] === undefined) delete moves[m.nodeId]
    return moves
  }, [gradedSide, gradeSide, sideFound, tree])
  // The move list's icons: the game's moves and any side-line moves graded since.
  const listReport = useMemo<Pick<GameReport, 'moves'> | null>(
    () => (Object.keys(sideMoves).length ? { ...report, moves: { ...report?.moves, ...sideMoves } } : report),
    [report, sideMoves],
  )
  const currentReview = report?.moves[node.id] ?? sideMoves[node.id]

  // Explain: why the move on the board was good or bad. What it needs that the review didn't keep (what
  // either side threatens, lines the review saved too short) is searched when it opens.
  const [explainId, setExplainId] = useState<string | null>(null)
  const [explainRow, setExplainRow] = useState(0)
  const explaining = Boolean(currentReview) && explainId === node.id && tab === 'review'
  const wrong = Boolean(currentReview && WRONG.includes(currentReview.cls))
  const parentFen = node.parentId ? tree.nodes[node.parentId].fen : null
  const explainFens = useMemo(() => {
    if (!explaining || !parentFen) return []
    const short = (fen: string) => ((review.evals[fen] ?? side.evals[fen])?.pv.length ?? 0) < EXPLAIN_PLIES
    // A good move is also explained by what it threatens: the mover's best if they could go again.
    const own = wrong ? null : nullMoveFen(node.fen)
    return [nullMoveFen(parentFen), own, short(node.fen) && node.fen, short(parentFen) && parentFen].filter((f): f is string => Boolean(f))
  }, [explaining, wrong, parentFen, node.fen, review.evals, side.evals])
  const explainSearch = useSideLineReview({ engine, ready, evals: NO_EVALS, fens: explainFens, depth: reviewDepth, enabled: explaining && !side.pending && active })
  const evalOf = useCallback((fen: string) => explainSearch.evals[fen] ?? review.evals[fen] ?? side.evals[fen], [explainSearch.evals, review.evals, side.evals])
  // A sacrifice the engine's defence declines (the best line's, or the reply's): how it goes if it's taken anyway.
  const takeFens = useMemo(() => {
    if (!explaining || !parentFen || explainSearch.pending) return []
    const replyPv = evalOf(node.fen)?.pv ?? []
    return [
      takeFen(parentFen, evalOf(parentFen)?.pv ?? []),
      takeFen(node.fen, replyPv),
      // A good move that is itself a sacrifice.
      !wrong && node.uci ? takeFen(parentFen, [node.uci, ...replyPv]) : null,
    ].filter((f): f is string => Boolean(f))
  }, [explaining, wrong, parentFen, node.fen, node.uci, explainSearch.pending, evalOf])
  const takeSearch = useSideLineReview({ engine, ready, evals: NO_EVALS, fens: takeFens, depth: reviewDepth, enabled: explaining && !side.pending && active })
  const explanation = useMemo<Explanation | null | undefined>(() => {
    if (!explaining || !currentReview || !parentFen || !node.uci || !node.san) return undefined
    if (explainSearch.pending || takeSearch.pending) return undefined
    const before = evalOf(parentFen)
    const after = evalOf(node.fen)
    if (!before || !after) return null
    const nullFen = nullMoveFen(parentFen)
    const threat = nullFen ? explainSearch.evals[nullFen] : undefined
    const ownFen = nullMoveFen(node.fen)
    const own = ownFen ? explainSearch.evals[ownFen] : undefined
    const reviewed = review.evals[parentFen] ?? side.evals[parentFen]
    const taken = (fen: string, pv: string[]) => {
      const f = takeFen(fen, pv)
      const e = f ? takeSearch.evals[f] : undefined
      return e ? { pv: e.pv, score: e.score } : null
    }
    // The review's own scores, so the numbers match the verdict; the searches only lend their moves.
    return explainFor({
      fenBefore: parentFen,
      uci: node.uci,
      san: node.san,
      cls: currentReview.cls,
      best: { pv: before.pv, score: (reviewed ?? before).score },
      reply: { pv: after.pv, score: currentReview.score },
      threat: threat ? { pv: threat.pv, score: threat.score } : null,
      bestTake: taken(parentFen, before.pv),
      replyTake: taken(node.fen, after.pv),
      playedTake: taken(parentFen, [node.uci, ...after.pv]),
      ownThreat: own ? { pv: own.pv, score: own.score } : null,
      second: reviewed?.secondMove && reviewed.second ? { move: reviewed.secondMove, score: reviewed.second } : null,
      previous: node.parentId && tree.nodes[node.parentId].san?.includes('x') ? tree.nodes[node.parentId].uci : undefined,
    }, you)
  }, [explaining, you, currentReview, parentFen, node.uci, node.san, node.fen, node.parentId, tree.nodes, explainSearch.pending, takeSearch.pending, takeSearch.evals, evalOf, review.evals, side.evals])
  // The opening this move reaches, said only when it's new: the first time a line is named, or when it
  // narrows to a variation (never "This is the Caro-Kann Defense" on every move of it).
  const newOpening = useMemo(() => (book ? newOpeningAt(book, path) : undefined), [book, path])
  // Building the coach's explanation can take several frames. Send only its inputs from render;
  // the worker does the chess calculations without interrupting the board's animation.
  const coachInput = useMemo<ExplainInput | null>(() => {
    if (!active || tab !== 'review' || !currentReview || !parentFen || !node.uci || !node.san) return null
    const before = review.evals[parentFen] ?? side.evals[parentFen]
    const after = review.evals[node.fen] ?? side.evals[node.fen]
    if (!before?.pv.length) return null
    return {
      fenBefore: parentFen,
      uci: node.uci,
      san: node.san,
      cls: currentReview.cls,
      best: { pv: before.pv, score: before.score },
      reply: { pv: after?.pv ?? [], score: currentReview.score },
      previous: node.parentId && tree.nodes[node.parentId].san?.includes('x') ? tree.nodes[node.parentId].uci : undefined,
    }
  }, [active, tab, currentReview, parentFen, node.uci, node.san, node.fen, node.parentId, tree.nodes, review.evals, side.evals])
  // A preview never outlives what it was pointing at.
  useEffect(() => setPreview(null), [node.id, tab, explaining])
  // Clicking a row plays its moves on the board, a move at a time, and holds the last position.
  const [explainPlay, setExplainPlay] = useState<{ steps: ReturnType<typeof playSteps>; at: number } | null>(null)
  useEffect(() => setExplainPlay(null), [node.id, explaining])
  useEffect(() => {
    if (!explainPlay || explainPlay.at >= explainPlay.steps.length - 1) return
    const timer = setTimeout(() => setExplainPlay((p) => p && { ...p, at: p.at + 1 }), explainPlay.at === 0 ? 350 : 800)
    return () => clearTimeout(timer)
  }, [explainPlay])
  const explainView = !explaining ? undefined : explainPlay ? explainPlay.steps[explainPlay.at] : explanation?.rows[explainRow]?.position

  const live = useLiveAnalysis({
    engine,
    ready,
    fen: node.fen,
    enabled: engineOn,
    multiPv: lines,
    depth: settings.liveDepth,
    // Dialogs pause the live engine: it frees the CPU for their animations and they don't need it.
    paused: reviewing || side.pending || explainSearch.pending || takeSearch.pending || loadOpen || shareOpen || ownBoard(adding) || !active,
  })

  // The live engine's lines as soon as they come (tens of milliseconds after a move), deepening in place
  // as Lichess's do. Until then, and while the review has the engine, the review's own line for the position.
  // The bar and the lines always show the same number.
  const reviewEval = review.evals[node.fen] ?? side.evals[node.fen]
  const shown: AnalysisResult | null = useMemo(() => {
    if (live.result?.lines[0]) return live.result
    if (!reviewEval) return null
    return {
      fen: node.fen,
      depth: reviewEval.depth,
      bestMove: reviewEval.bestMove,
      lines: reviewEval.pv.length ? [{ multipv: 1, depth: reviewEval.depth, score: reviewEval.score, pv: reviewEval.pv }] : [],
    }
  }, [live.result, reviewEval, node.fen])

  const score = terminal?.score ?? shown?.lines[0]?.score ?? reviewEval?.score ?? null
  const reviewed = review.status === 'done' && Boolean(report)
  // A reviewed game just picked from your games, on a phone: the moves run up on the board while the graph draws, then
  // comes the report. Which move it has reached; null once it's over. A tap skips it.
  const [replay, setReplay] = useState<number | null>(() => (restored?.replay && phone && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : null))
  const replaying = replay !== null && active && phone && reviewed && tab === 'summary'
  const replayed = useRef(false)
  useEffect(() => {
    if (!replaying) {
      // Left part way through: it isn't started again.
      if (replayed.current) setReplay(null)
      return
    }
    replayed.current = true
    const last = line.length - 1
    const ms = Math.min(REPLAY_MAX, Math.max(REPLAY_MIN, last * REPLAY_MOVE))
    const end = () => across('fade', 'forward', () => setReplay(null))
    let live = true
    let frame = 0
    let timer = 0
    // Once the page has come in.
    void transitionsDone().then(() => {
      if (!live) return
      const began = performance.now()
      const run = (now: number) => {
        const share = Math.min(1, Math.max(0, now - began) / ms)
        setReplay((r) => (r === null ? r : Math.round(share * last)))
        if (share < 1) frame = requestAnimationFrame(run)
        else timer = window.setTimeout(end, REPLAY_HOLD)
      }
      frame = requestAnimationFrame(run)
    })
    // The buttons do what they say.
    const skip = (e: MouseEvent) => {
      if ((e.target as Element).closest('button, a, dialog')) return
      cancelAnimationFrame(frame)
      clearTimeout(timer)
      live = false
      end()
    }
    window.addEventListener('click', skip)
    return () => {
      live = false
      cancelAnimationFrame(frame)
      clearTimeout(timer)
      window.removeEventListener('click', skip)
    }
  }, [replaying, line])
  const replayAt = replaying ? line[replay] : undefined
  /** Step through the game's verdicts, from the first move when the board is at the start. */
  const startStepping = useCallback(() => {
    setReplay(null)
    setTab('review')
    if (!node.parentId && line[1]) setCurrentId(line[1].id)
  }, [node.parentId, line])
  useLayoutEffect(() => {
    if (active && phone) window.scrollTo(0, 0)
  }, [active, phone, tab, reviewed])
  // The page's way through, as on Chess.com: the summary, then the review, with analysing it yourself a
  // click away. Back goes to the summary from the review, and to the review from the analysis (only when
  // there is one: a game just played through on the board has nowhere to go back to).
  const backTo: 'summary' | 'review' | null = plainBoard || blank ? null : tab === 'review' ? 'summary' : tab === 'analysis' && reviewed ? 'review' : null
  const goBack = () => setTab(backTo === 'review' ? 'review' : 'summary')
  // A game just played, reviewed from Play: on the review's first view, the arrow goes back to that game's setup. A
  // puzzle opened here: back the way you came, to that puzzle (useful in full screen, where the browser's Back is hidden).
  const [cameFrom, setCameFrom] = useState(() => readSession()?.from ?? null)
  // Only on the visit it was opened for: left for another page, coming back to Analysis has no arrow.
  const wasActive = useRef(active)
  useEffect(() => {
    if (wasActive.current && !active) setCameFrom(null)
    wasActive.current = active
  }, [active])
  const toPlay = !backTo && /^\/(play|puzzles|daily|openings)/.test(cameFrom ?? '') ? cameFrom : null
  // Stepping through the review: the board shows the review's own arrows, not the live engine's lines.
  const reviewArrows = tab === 'review' && reviewed

  const nextBest = terminal ? undefined : (review.evals[node.fen] ?? side.evals[node.fen])?.pv[0]
  const threats = useMemo(() => (reviewArrows && parentFen && node.uci ? threatsOf(parentFen, node.uci) : []), [reviewArrows, parentFen, node.uci])

  const shapes = useMemo<DrawShape[]>(() => {
    if (reviewArrows) {
      // Explaining: the row being pointed at.
      if (explaining) return explainPlay ? [] : ((explanation?.rows[explainRow]?.shapes ?? []) as DrawShape[])
      if (!settings.showArrows) return []
      // The best move from here, for whoever's turn it is, and what the move just played is after. (What was better
      // than it is the arrow one step back, and the Show button.)
      const best = nextBest ? [{ orig: nextBest.slice(0, 2) as Key, dest: nextBest.slice(2, 4) as Key, brush: 'best' }] : []
      return [...best, ...(threats as DrawShape[])]
    }
    if (phoneReviewing && line.length < 2) return []
    if (!settings.showArrows || !engineOn || !shown || terminal) return []
    const seen = new Set<string>()
    const out: DrawShape[] = []
    shown.lines.slice(0, Math.min(lines, 3)).forEach((l, i) => {
      const uci = l.pv[0]
      if (!uci || seen.has(uci.slice(0, 4))) return
      seen.add(uci.slice(0, 4))
      out.push({ orig: uci.slice(0, 2) as Key, dest: uci.slice(2, 4) as Key, brush: i === 0 ? 'best' : 'alt' })
    })
    return out
  }, [reviewArrows, explaining, explainPlay, explanation, explainRow, nextBest, threats, settings.showArrows, lines, engineOn, shown, terminal])

  // Persist the session so a refresh doesn't lose the game. Writing the PGN replays the game in chess.js:
  // only when the moves change, not on every step through them.
  const sessionPgn = useMemo(() => mainlineToPgn(tree, headers), [tree, headers])
  // Saving writes the whole session (the review's evals too) to storage, so it waits for a pause in the
  // stepping, and is written at once when the page closes.
  const pendingSession = useRef<Session | null>(null)
  const flushSession = useCallback(() => {
    if (pendingSession.current) writeSession(pendingSession.current)
    pendingSession.current = null
  }, [])
  useEffect(() => {
    window.addEventListener('pagehide', flushSession)
    return () => {
      window.removeEventListener('pagehide', flushSession)
      flushSession()
    }
  }, [flushSession])
  useEffect(() => {
    pendingSession.current = {
      pgn: sessionPgn,
      orientation,
      watching: watching || undefined,
      shared: fromLink || undefined,
      board: scratch || undefined,
      currentPly: isMainline(tree, node.id) ? node.ply - line[0].ply : 0,
      ...savedReview(review.status, review.evals, resumed.current),
      classes: sharedClasses ? line.slice(1).map((n) => sharedClasses[n.id] ?? null) : undefined,
      // A puzzle has no game to review: a refresh finds it on the engine again.
      engine: (tab === 'analysis' && headers.Event === PUZZLE_EVENT) || undefined,
      // When the game was last worked on: Game review from the menu reopens it only while it's recent.
      seenAt: Date.now(),
    }
    const timer = setTimeout(flushSession, 400)
    return () => clearTimeout(timer)
  }, [sessionPgn, tree, orientation, watching, fromLink, scratch, node, line, review.status, review.evals, sharedClasses, tab, headers, flushSession])

  // Remember each finished review, so the home page can show its accuracy and reopen it instantly.
  // Not a game the player only watched: its moves aren't theirs to drill as mistakes.
  const reviewRan = useRef(false)
  useEffect(() => {
    if (review.status === 'running' && !reviewRan.current) {
      reviewRan.current = true
      logUse('review_start')
    }
    if (review.status !== 'done' || !reviewRan.current || !report || line.length < 2) return
    reviewRan.current = false
    logUse('review_done')
    if (watching) return
    const key = gameKey(headers, line)
    void finishedReview(line, headers, orientation, review.evals, report, settings.reviewDepth).then((entry) => saveReview(key, entry))
  }, [review.status, review.evals, report, line, headers, orientation, watching, settings.reviewDepth])

  const runReview = useCallback(() => {
    setSharedClasses(null)
    setTab('summary')
    void startReview(line)
  }, [startReview, line])

  // Kick off a queued review once the engine is up.
  useEffect(() => {
    if (pendingReview && ready && line.length > 1) {
      setPendingReview(false)
      runReview()
    }
  }, [pendingReview, ready, line, runReview])

  const playMove = useCallback(
    (move: MoveInput) => {
      const next = addMove(tree, node.id, move)
      if (!next) return
      setGame((g) => ({ ...g, tree: next.tree }))
      setCurrentId(next.nodeId)
    },
    [tree, node.id],
  )

  const playLineFrom = useCallback(
    (fromId: string, pv: string[]) => {
      const next = addLine(tree, fromId, pv)
      setGame((g) => ({ ...g, tree: next.tree }))
      setCurrentId(next.nodeId)
    },
    [tree],
  )

  // Explain's "Show the line": the line goes on the board and plays itself, a move at a time.
  const [showing, setShowing] = useState<string[] | null>(null)
  // A line put on the board while reviewing (Explain's, or the better move), and what to go back to: the move it was
  // about, with Explain open again if that's where it came from.
  const [shownLine, setShownLine] = useState<{ ids: string[]; from: string; explained: boolean } | null>(null)
  const showLineFrom = useCallback(
    (fromId: string, pv: string[]) => {
      let current = { tree, nodeId: fromId }
      const ids: string[] = []
      for (const uci of pv) {
        const next = addMove(current.tree, current.nodeId, uciToMove(uci))
        if (!next) break
        current = next
        ids.push(next.nodeId)
      }
      if (!ids.length) return
      setGame((g) => ({ ...g, tree: current.tree }))
      setCurrentId(ids[0])
      setShowing(ids)
      setShownLine({ ids, from: node.id, explained: true })
    },
    [tree, node.id],
  )
  // Over once the board is back in the game. (Its line can be the game's own moves, so those still count as it.)
  const offLine = Boolean(shownLine) && !inVariation && !shownLine!.ids.includes(node.id)
  useEffect(() => {
    if (offLine) setShownLine(null)
  }, [offLine])
  useEffect(() => {
    if (!showing) return
    const i = showing.indexOf(node.id)
    // Done, or the board was taken somewhere else.
    if (i < 0 || i === showing.length - 1) return setShowing(null)
    const timer = setTimeout(() => setCurrentId(showing[i + 1]), 900)
    return () => clearTimeout(timer)
  }, [showing, node.id])

  const playLine = useCallback((pv: string[], count: number) => playLineFrom(node.id, pv.slice(0, count)), [playLineFrom, node.id])

  // The open game is saved to the list a moment after each change, and at once before another takes its place. What's
  // waiting says which game it is, so one game's moves can't be saved as another's.
  const pendingGame = useRef<{ id: string; game: OpenGame } | null>(null)
  /** The open game's last save as this tab knows it: any other is another tab's. */
  const ourSave = useRef(0)
  const flushGame = useCallback(() => {
    const p = pendingGame.current
    pendingGame.current = null
    const was = p && savedGames().find((g) => g.id === p.id)
    if (!was) return
    const next = packGame(p.game)
    if (sameGame(was, next)) return
    ourSave.current = next.seenAt
    updateSaved(p.id, next)
  }, [])
  useEffect(() => {
    window.addEventListener('pagehide', flushGame)
    return () => {
      window.removeEventListener('pagehide', flushGame)
      flushGame()
    }
  }, [flushGame])
  useEffect(() => {
    if (!blank || !savedId) return
    pendingGame.current = { id: savedId, game: { tree, at: node.id, headers, orientation, watching, board: scratch } }
    const timer = setTimeout(flushGame, 400)
    return () => clearTimeout(timer)
  }, [blank, savedId, tree, node.id, headers, orientation, watching, scratch, flushGame])
  /** Puts the draft in the list (when there's room). */
  const keepDraft = (name = nextName('Board', savedGames().map((g) => g.name))) => {
    const packed = packGame({ tree, at: node.id, headers, orientation, watching, board: scratch })
    const ids = addSaved([{ ...packed, name }])
    if (!ids) return
    ourSave.current = packed.seenAt
    setSavedId(ids[0])
  }
  useEffect(() => {
    if (listing && savedId === DRAFT && tree.nodes[ROOT_ID].children.length) keepDraft()
  }, [listing, savedId, tree])
  /** Whatever comes next on the board isn't the saved game that's on it. */
  const detach = useCallback(() => {
    flushGame()
    setSavedId(null)
  }, [flushGame])

  const loadGame = useCallback(
    (req: LoadRequest): string | null => {
      try {
        let next: Game
        if (req.kind === 'pgn') {
          const imported = treeFromPgn(req.pgn)
          next = { tree: imported.tree, headers: imported.headers }
        } else {
          next = { tree: createTree(req.fen), headers: req.fen === DEFAULT_POSITION ? {} : { SetUp: '1', FEN: req.fen } }
        }
        detach()
        resetReview()
        setSharedClasses(null)
        setBanner(null)
        setGame(next)
        setCurrentId(ROOT_ID)
        setPlaying(false)
        setWatching(req.kind === 'pgn' && Boolean(req.watching))
        setFromLink(false)
        setScratch(false)
        if (req.kind === 'pgn') {
          setOrientation(req.orientation ?? 'white')
          if (settings.autoReview && mainline(next.tree).length > 1) {
            setTab('summary')
            setPendingReview(true)
          }
        } else {
          setTab('analysis')
          setOrientation(req.fen.split(' ')[1] === 'b' ? 'black' : 'white')
        }
        return null
      } catch (err) {
        return loadError(err)
      }
    },
    [detach, resetReview, settings.autoReview],
  )

  /** Opens one of the saved games as it was left. */
  const openSaved = (id: string) => {
    flushGame()
    const found = savedGames().find((g) => g.id === id)
    if (!found) return
    let next: OpenGame
    try {
      next = unpackGame(found)
    } catch {
      return
    }
    resetReview()
    setSharedClasses(null)
    setBanner(null)
    setPlaying(false)
    setGame({ tree: next.tree, headers: next.headers ?? {} })
    setCurrentId(next.at)
    setOrientation(next.orientation)
    setWatching(Boolean(next.watching))
    setFromLink(false)
    setScratch(Boolean(next.board))
    setTab('analysis')
    ourSave.current = found.seenAt
    setSavedId(id)
  }
  // Changed in another tab: shown here too, or the next move here would save over it.
  useEffect(() => {
    const open = blank && saved.find((g) => g.id === savedId)
    if (open && open.seenAt !== ourSave.current && !pendingGame.current) openSaved(open.id)
  }, [blank, saved, savedId])
  const removeGame = (id: string) => {
    const at = id === DRAFT ? saved.length : saved.findIndex((g) => g.id === id)
    if (id === savedId) {
      // Nothing more of it to save; its neighbour opens.
      pendingGame.current = null
      const next = saved[at + 1] ?? saved[at - 1]
      if (next) openSaved(next.id)
    }
    if (id !== DRAFT) removeSaved(id)
  }
  const addGames = (games: NewGame[]): AddResult<string | null> => {
    // A position set up from a game being reviewed replaces it, as loading one does.
    if (!listing) {
      const problem = loadGame({ kind: 'fen', fen: games[0].tree.nodes[ROOT_ID].fen })
      return problem ? { problem } : { first: null, added: 1 }
    }
    flushGame()
    const { fresh, had } = onlyNew(games, savedGames())
    if (!fresh.length && had !== null) return { had }
    const named = nameGames(fresh, saved.map((g) => g.name))
    const ids = addSaved(
      named.map((g) => ({ ...packGame({ tree: g.tree, at: ROOT_ID, headers: g.headers, orientation: g.orientation ?? 'white', watching: g.watching }), name: g.name, from: sourceOf(g) })),
      savedId,
    )
    return ids ? { first: ids[0], added: ids.length } : { problem: `Your list can have ${GAMES_MAX} games. Remove some first.` }
  }

  const emptyBoard = () => {
    detach()
    setPlaying(false)
    setPendingReview(false)
    setWatching(false)
    setFromLink(false)
    setScratch(true)
    resetReview()
    setSharedClasses(null)
    setBanner(null)
    setGame({ tree: createTree(), headers: {} })
    setCurrentId(ROOT_ID)
  }
  const newBoard = () => {
    emptyBoard()
    setSavedId(DRAFT)
    setTab('analysis')
  }
  /** Game review with nothing on it: Load game is its button again. */
  const clearGame = () => {
    emptyBoard()
    setOrientation('white')
    setCameFrom(null)
    setTab('summary')
  }

  // Analyze clears the board each time it's opened (not on every render while it's showing).
  const wasBlank = useRef(false)
  useEffect(() => {
    if (blank && !wasBlank.current) {
      setAdding(null)
      newBoard()
    } else if (!blank) {
      detach()
      // It has no Games.
      if (view === 'games') setView('moves')
      // Game review, opened with a game from the list still on the board: it's there to be reviewed.
      if (wasBlank.current && !phone && !scratch && line.length > 1) setTab('summary')
    }
    wasBlank.current = blank
  }, [blank])

  // Open a share link once on start-up (the ref keeps StrictMode's second run from repeating it).
  const openedShare = useRef(false)
  useEffect(() => {
    if (!shareLink || openedShare.current) return
    openedShare.current = true
    void decodeShare(shareLink.token).then((shared) => {
      // An unknown version keeps its address, so the refresh it asks for (fetching the new app) opens it.
      if (!('error' in shared && shared.error === 'newer-version')) history.replaceState(history.state, '', '/analysis')
      detach()
      resetReview()
      setPlaying(false)
      if ('error' in shared) {
        setGame({ tree: createTree(), headers: {} })
        setCurrentId(ROOT_ID)
        setTab('analysis')
        setBanner(shared.error)
        return
      }
      const opened = fromSharedGame(shared)
      const sharedLine = mainline(opened.tree)
      const index = clampPly(shareLink.ply, sharedLine.length)
      const at = index === null ? null : sharedLine[index]
      setGame({ tree: opened.tree, headers: opened.headers })
      setOrientation(opened.orientation)
      setWatching(false)
      setFromLink(true)
      setScratch(false)
      setSharedClasses(opened.classes)
      setBanner('shared')
      if (opened.classes) {
        hydrateReview(opened.evals)
        setTab(at?.parentId ? 'review' : 'summary')
        setCurrentId(at?.id ?? ROOT_ID)
      } else {
        setCurrentId(at?.id ?? ROOT_ID)
        const review = settings.autoReview && sharedLine.length > 1
        setTab(review ? 'summary' : 'analysis')
        setPendingReview(review)
      }
    })
  }, [shareLink, detach, resetReview, hydrateReview, settings.autoReview])

  /** The share-link token for the main line (and its review, when finished). */
  const makeShareToken = () => {
    const reviewed = review.status === 'done' && report ? { evals: review.evals, report, depth: reviewDepth } : null
    return encodeShare(toSharedGame(line, headers, orientation, reviewed))
  }

  const goto = useCallback((id: string | null | undefined) => id && setCurrentId(id), [])
  const goPrev = useCallback(() => goto(node.parentId), [goto, node.parentId])
  const goNext = useCallback(() => goto(node.children[0]), [goto, node.children])
  const goStart = useCallback(() => goto(ROOT_ID), [goto])
  const goEnd = useCallback(() => {
    let n = node
    while (n.children.length) n = tree.nodes[n.children[0]]
    goto(n.id)
  }, [goto, node, tree])
  const flip = useCallback(() => setOrientation((o) => (o === 'white' ? 'black' : 'white')), [])

  // Autoplay steps forward until the end of the line.
  useEffect(() => {
    if (!playing) return
    if (!canNavigateMoves || !node.children.length) {
      setPlaying(false)
      return
    }
    const timer = setTimeout(() => setCurrentId(node.children[0]), 1100)
    return () => clearTimeout(timer)
  }, [playing, node, canNavigateMoves])

  // Keyboard navigation (only while this page is showing, and not while adding a game to it).
  const keys = active && !adding
  useEffect(() => {
    if (!keys) return
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement
      if (target.closest('input, textarea, select, dialog[open]') || e.metaKey || e.ctrlKey || e.altKey) return
      // On the finished report the arrows are Start review: the next press steps from there. Left needs a
      // move to step back from, so not at the start of the game.
      const starts = !canNavigateMoves && reviewed
      const startKey = e.key === 'ArrowRight' || (e.key === 'ArrowLeft' && Boolean(node.parentId))
      if (!canNavigateMoves && e.key !== 'f' && e.key !== 'l' && !(starts && startKey)) return
      const actions: Record<string, () => void> = {
        ArrowLeft: starts ? startStepping : goPrev,
        ArrowRight: starts ? startStepping : goNext,
        ArrowUp: goStart,
        Home: goStart,
        ArrowDown: goEnd,
        End: goEnd,
        f: flip,
        l: () => setEngineOn((on) => !on),
        ' ': () => setPlaying((p) => !p),
      }
      const action = actions[e.key]
      if (action) {
        e.preventDefault()
        if (e.key !== ' ') setPlaying(false)
        action()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [keys, canNavigateMoves, reviewed, startStepping, node.parentId, goPrev, goNext, goStart, goEnd, flip])

  const material = useMemo(() => materialState(node.fen), [node.fen])
  const turn: Color = node.fen.split(' ')[1] === 'b' ? 'black' : 'white'
  const result = headers.Result && headers.Result !== '*' ? headers.Result : undefined
  const gameOver = Boolean(terminal) || Boolean(result && !node.children.length && isMainline(tree, node.id))
  useMoveSounds(tree, node, settings.soundVolume, gameOver)
  const steppedForward = useSteppedForward(tree, node)
  // Checkmate and stalemate show wherever they happen; resignations, time and draws only on the game's last move.
  const atGameEnd = Boolean(result && !node.children.length && isMainline(tree, node.id))
  const ends = useMemo(() => endMarks(node.fen, atGameEnd ? { result, termination: headers.Termination } : {}), [node.fen, atGameEnd, result, headers.Termination])
  const resultFor = (c: Color) => (result && node.children.length === 0 && isMainline(tree, node.id) ? (c === 'white' ? result.split('-')[0] : result.split('-')[1]) : undefined)
  const clocks = useMemo(() => clocksAt(tree, node.id, headers), [tree, node.id, headers])
  const spent = useMemo(() => {
    const t = timeSpent(tree, headers)
    return Object.keys(t).length ? t : undefined
  }, [tree, headers])
  // You, by your username and picture, as on Play.
  const { account, username } = useAccount()
  const own = ownSide(headers, [settings.chesscomUser, settings.lichessUser], fromLink || watching)
  const shownHeaders = withUsername(headers, own, username)
  const player = (c: Color) => (
    <PlayerBar
      color={c}
      name={shownHeaders[c === 'white' ? 'White' : 'Black'] || (c === 'white' ? 'White' : 'Black')}
      rating={headers[c === 'white' ? 'WhiteElo' : 'BlackElo']}
      // Cassie keeps the face she had on Play (older games have her earlier names).
      face={/^(Cassie|Rookahead|Coach) Level \d/.test(headers[c === 'white' ? 'White' : 'Black'] ?? '') ? <CoachFace happy={false} moodKey="player" /> : undefined}
      avatar={c === own && username ? <AvatarFace account={account} /> : undefined}
      result={resultFor(c)?.replace('1/2', '½')}
      captured={material.captured[c]}
      advantage={material.advantage[c]}
      clock={clocks[c] !== undefined && <span className="player-clock" aria-label={`${c} clock`}>{formatClockFace(clocks[c]!)}</span>}
    />
  )

  const opening = useMemo(() => (book ? openingOf(book, path) : undefined), [book, path])
  const gameOpening = useMemo(() => (book ? openingOf(book, line) : undefined), [book, line])
  const hasGame = Boolean(headers.White || headers.Black)
  const currentIndex = isMainline(tree, node.id) ? node.ply - line[0].ply : null
  const lastMove = node.from && node.to ? ([node.from, node.to] as [typeof node.from, typeof node.to]) : undefined

  // The game's opening for a loaded game (our book names first: they're the best formatted);
  // on a fresh board, wherever the moves have got to.
  const pgnOpening = openingFromEcoUrl(headers.ECOUrl) ?? headers.Opening
  const infoOpening = hasGame
    ? gameOpening ?? (pgnOpening ? { name: pgnOpening } : undefined)
    : opening ?? { name: tree.nodes[ROOT_ID].fen === DEFAULT_POSITION ? 'Starting position' : 'Custom position' }

  // ── Review tab content ──
  const toggleExplain = () => {
    setExplainRow(0)
    setExplainId(explaining ? null : node.id)
    if (!explaining) logUse('explain')
  }
  // Something other than the game is on the board: Explain's moves, its line, or moves tried out.
  const playedOut = explaining && explainPlay !== null
  const offGame = tab === 'review' && reviewed && (playedOut || inVariation || (shownLine !== null && !offLine))
  const backToGame = () => {
    setExplainPlay(null)
    // No row picked: each can have a position of its own.
    setExplainRow(-1)
    if (playedOut) return
    // Shown from a line itself, it's the game that line left.
    const from = shownLine && isMainline(tree, shownLine.from) ? shownLine.from : path.findLast((n) => isMainline(tree, n.id))?.id
    if (!from) return
    setShowing(null)
    setPlaying(false)
    setShownLine(null)
    goto(from)
    if (shownLine?.explained) setExplainId(from)
  }
  const backToGameButton = (className: string) => (
    <button className={className} onClick={backToGame} aria-label="Back to game">
      <svg className="line-icon" viewBox="0 0 24 24" aria-hidden>
        <path d="M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3" />
      </svg>
      <span>
        Back<span className="dock-back-more"> to game</span>
      </span>
    </button>
  )
  /** What was better than the move just played, if anything was; a move worth showing off is shared instead. */
  const betterMove = currentReview?.bestMove && node.parentId && !['best', 'book', 'legendary', 'brilliant', 'great', 'forced'].includes(currentReview.cls) ? currentReview.bestMove : undefined
  const showBetter = () => {
    if (!betterMove || !node.parentId) return
    const next = addMove(tree, node.parentId, uciToMove(betterMove))
    if (!next) return
    setGame((g) => ({ ...g, tree: next.tree }))
    setCurrentId(next.nodeId)
    setShownLine({ ids: [next.nodeId], from: node.id, explained: false })
  }
  const worthSharing = currentReview && (SACRIFICES.has(currentReview.cls) || currentReview.cls === 'great')
  const stepCoach = () => {
    // On phones, what there is to do is in the dock, under the thumb. On desktop Next is at the right end of the coach's
    // buttons on every card, the first one too, so it never moves.
    const next = !phone && (
      <button className="btn coach-next" onClick={goNext} disabled={!node.children.length}>
        Next
        <NavIcon name="next" />
      </button>
    )
    const parent = node.parentId ? tree.nodes[node.parentId] : null
    // The coach's face: the move's moment for a beat, then its normal face. The player's own moves are
    // the ones on the side the board is shown from.
    const mine = !parent ? true : you ? turnAt(parent.fen) === you : null
    const face = (mood: RookMood) => <CoachFace happy={mood === 'proud'} moodKey={node.id} />
    if (!parent || !node.san) {
      return (
        <CoachCard avatar={face('neutral')} textKey={node.id} title="Let’s go through the game" detail="Step through with Next or the arrow keys. The moves that matter are marked." stepping>
          {next}
        </CoachCard>
      )
    }
    if (!currentReview) {
      return (
        <CoachCard
          avatar={face('neutral')}
          textKey={node.id}
          kicker={moveNumberLabel(node.ply)}
          title={<San san={node.san} />}
          detail={inVariation ? (side.pending ? 'Checking this move…' : 'You’re exploring a side line. The Analysis tab has the live engine.') : 'Not reviewed yet.'}
          score={score}
          stepping
        >
          {!phone && offGame && <span className="coach-more">{backToGameButton('btn ghost coach-middle')}</span>}
          {next}
        </CoachCard>
      )
    }
    const bestSan = currentReview.bestMove ? pvToSan(parent.fen, [currentReview.bestMove])[0] : undefined
    // Explain, then Share for a move worth showing off or Show best for one that wasn't. On desktop the two
    // share the room left of Next, so there's never a gap.
    const actions = (
      <>
        <button
          className="btn ghost coach-explain"
          aria-pressed={explaining}
          onClick={toggleExplain}
        >
          <svg viewBox="0 0 24 24" aria-hidden>
            <path d="M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2z" />
          </svg>
          Explain
        </button>
        {/* A move of your own keeps its better move: the list beside it goes back too. */}
        {offGame && (playedOut || shownLine || !betterMove) ? (
          backToGameButton('btn ghost coach-middle')
        ) : worthSharing ? (
          <button className="btn ghost coach-middle" onClick={() => setShareOpen(true)}>
            <SolidIcon name="share" />
            Share
          </button>
        ) : (
          betterMove && (
            <button className="btn ghost coach-middle" onClick={showBetter}>
              Show {bestSan ?? 'best'}
            </button>
          )
        )}
      </>
    )
    return (
      <ReviewCoachCard
        commentary={coachInput ? { input: coachInput, you, opening: newOpening } : null}
        avatar={face(coachMood(currentReview.cls, mine, node.san.includes('#')))}
        textKey={node.id}
        icon={<ClassIcon cls={currentReview.cls} size={26} />}
        kicker={moveNumberLabel(node.ply)}
        title={moveHeadline(node.san, currentReview)}
        detail={moveDetail(currentReview, bestSan)}
        score={currentReview.score}
        // A forced move has nothing to disagree with.
        onReport={ACCOUNTS_ENABLED && currentReview.cls !== 'forced' ? () => setReporting(node.id) : undefined}
        reported={reported.has(`${node.id}:${currentReview.cls}`)}
        stepping
      >
        {!phone && <span className="coach-more">{actions}</span>}
        {next}
      </ReviewCoachCard>
    )
  }

  // Analysing it yourself: the move's verdict on top, and what was best instead (with how it goes on),
  // in two plain lines, so the review's word stays in view while you try things.
  // Desktop keeps room for both lines, so nothing under them moves.
  const verdictLines = (() => {
    const parent = node.parentId ? tree.nodes[node.parentId] : null
    if (!currentReview || !parent || !node.san) return null
    const before = review.evals[parent.fen] ?? side.evals[parent.fen]
    const best = currentReview.bestMove
    const showBest = best && !['best', 'book', 'legendary', 'brilliant', 'great', 'forced'].includes(currentReview.cls)
    let bestSan: string | undefined
    let onward = ''
    if (showBest) {
      const chess = new Chess(parent.fen)
      try {
        bestSan = chess.move(uciToMove(best)).san
        const pv = before?.pv[0] === best ? before.pv.slice(1, 4) : []
        onward = pv.length ? lineText(chess.fen(), pvToSan(chess.fen(), pv)) : ''
      } catch {
        bestSan = undefined
      }
    }
    return (
      <div className="move-verdicts">
        <div className="move-verdict">
          <ClassIcon cls={currentReview.cls} size={20} />
          <span className="move-verdict-text" style={{ color: verdictColor(currentReview.cls) }}>
            {moveHeadline(node.san, currentReview)}
          </span>
        </div>
        {bestSan && before && (
          <div className="move-verdict">
            <ClassIcon cls="best" size={20} />
            <span className="move-verdict-text" style={{ color: verdictColor('best') }}>
              {bestSan} is best
            </span>
            {onward && <span className="move-verdict-line">{onward}</span>}
          </div>
        )}
      </div>
    )
  })()

  // ── Summary tab: start a review, follow it, then its report ──
  // How far the review has got (useGameReview): the search, then the double-checks; never going back.
  const reviewProgress = review.share ?? 0
  // How long it has left, in the coach's words, then what comes after.
  const progressLine = [timeLeft, 'I’ll show you the report when I’m done.'].filter(Boolean).join(' ')
  const reviewSteps = () => {
    const { checking } = review
    return (
      <ol className="review-steps">
        <li className={checking ? 'done' : 'now'}>
          <span className="review-step-mark" aria-hidden />
          {checking ? 'Moves analysed' : 'Analysing moves'}
          <span className="review-step-count">{checking ? `${review.total} of ${review.total}` : `${review.progress} of ${review.total}`}</span>
        </li>
        <li className={checking ? 'now' : 'later'}>
          <span className="review-step-mark" aria-hidden />
          Double-checking the sharp moments
          <span className="review-step-count">{checking ? `${checking.done} of ${checking.total}` : ''}</span>
        </li>
      </ol>
    )
  }
  const reviewOptions = (
    <div className="review-options">
      <div className="setting">
        <div className="setting-label">
          Review depth
          <span className="hint">How hard Stockfish looks at each move. Deeper is more exact, and slower.</span>
        </div>
        <PillTabs
          label="Review depth"
          value={settings.reviewDepth}
          options={[
            [12, 'Fast · 12'],
            [16, 'Standard · 16'],
            [20, 'Deep · 20'],
          ]}
          onChange={(reviewDepth) => updateSettings({ reviewDepth })}
        />
      </div>
      <SwitchRow
        label="Review games automatically"
        hint="Start as soon as a game is loaded."
        checked={settings.autoReview}
        onChange={(autoReview) => updateSettings({ autoReview })}
      />
      <SwitchRow
        label="Lichess cloud evals"
        hint="Deeper evals for openings and famous games, from lichess.org. Sends the positions, never your name."
        checked={settings.cloudEvals}
        onChange={(cloudEvals) => updateSettings({ cloudEvals })}
      />
    </div>
  )
  const phases = useMemo(() => (!report ? [] : accuracyByPhase(line, review.evals)), [report, line, review.evals])
  // The coach's word on the game, with the player's brilliant move.
  const gems = reviewed && report ? Object.values(report.moves).filter((m) => SACRIFICES.has(m.cls) && (!you || m.color === you)) : []
  const gem = gems.find((m) => m.cls === 'legendary') ?? gems[0]
  const gemSan = gem && tree.nodes[gem.nodeId]?.san
  // A game of yours goes up on the feed; one from a link, or somebody else's, isn't yours to post.
  const postKey = useMemo(() => (reviewed && !fromLink && !watching ? gameKey(headers, line) : null), [reviewed, fromLink, watching, headers, line])
  const postButton = postKey && <PostButton gameKey={postKey} users={{ chesscom: settings.chesscomUser, lichess: settings.lichessUser }} theme={settings.boardTheme} />
  const quip = gameQuip(headers.Result, headers.Termination, you, gemSan ? { san: gemSan, cls: gem.cls } : undefined)
  const scores = () => <ReviewSummary report={report!} headers={shownHeaders} medals={reviewMedals(line, report!, headers.Result === '1/2-1/2')} medalSize={20} />
  const explainPanel = () =>
    currentReview &&
    node.san && (
      <ExplainPanel
        bare={phone}
        title={`Why ${moveHeadline(node.san, currentReview)}`}
        explanation={explanation}
        bestText={currentReview.bestMove && parentFen ? lineText(parentFen, pvToSan(parentFen, [currentReview.bestMove])) : undefined}
        active={explainRow}
        onPick={(i) => {
          setExplainRow(i)
          setExplainPlay(null)
        }}
        onPlay={(i) => {
          const row = explanation?.rows[i]
          setExplainRow(i)
          setExplainPlay(row?.play ? { steps: playSteps(row.play), at: 0 } : null)
        }}
        onShowLine={(i) => {
          const shown = explanation?.lines[i]
          if (!shown) return
          const from = shown.from === 'after' ? node.id : node.parentId
          if (from) showLineFrom(from, shown.uci)
        }}
        onClose={() => setExplainId(null)}
        onPreview={canHover ? setPreview : undefined}
      />
    )

  /** Drag the corner handle: the corner keeps as close to the pointer as it can. The board is centred, so
   *  as it grows its corner moves half as far sideways as down: the drag is measured along that path.
   *  The layout's size variable is set directly while dragging, so the page doesn't re-render each frame. */
  const startResize = (e: React.PointerEvent<HTMLElement>) => {
    const board = e.currentTarget.parentElement?.querySelector('.board')
    const layout = e.currentTarget.closest<HTMLElement>('.layout')
    if (!board || !layout) return
    e.preventDefault()
    const handle = e.currentTarget
    handle.setPointerCapture(e.pointerId)
    const start = board.getBoundingClientRect().width
    const max = boardLimit(layout)
    const [x0, y0] = [e.clientX, e.clientY]
    let size = start
    let moved = false
    const onMove = (ev: PointerEvent) => {
      moved = true
      setBoardResizing(true)
      const grow = (0.5 * (ev.clientX - x0) + (ev.clientY - y0)) / 1.25
      size = Math.round(Math.min(Math.max(start + grow, MIN_BOARD), max))
      layout.style.setProperty('--board-user', `${size}px`)
      layout.classList.add('sized')
    }
    const onUp = () => {
      handle.removeEventListener('pointermove', onMove)
      handle.removeEventListener('pointerup', onUp)
      handle.removeEventListener('pointercancel', onUp)
      setBoardResizing(false)
      if (moved) saveBoardSize(setBoardSize, size)
    }
    handle.addEventListener('pointermove', onMove)
    handle.addEventListener('pointerup', onUp)
    handle.addEventListener('pointercancel', onUp)
  }

  const engineLines = (
    <EngineLines
      fen={node.fen}
      status={status}
      enabled={engineOn}
      onToggle={() => setEngineOn((on) => !on)}
      result={engineOn ? shown : null}
      searching={live.searching}
      maxLines={lines}
      terminal={terminal}
      reviewing={reviewing}
      onPlayLine={playLine}
      onPreview={canHover ? setPreview : undefined}
      compact={!phone}
      bare={phone}
    />
  )
  const variationActions = inVariation && (
    <div className="variation-actions">
      <span className="muted small">Side line</span>
      <button className="btn ghost small" onClick={() => setGame((g) => ({ ...g, tree: promoteVariation(g.tree, node.id) }))}>
        Promote
      </button>
      <button
        className="btn ghost small danger"
        onClick={() => {
          const parent = node.parentId!
          setGame((g) => ({ ...g, tree: deleteNode(g.tree, node.id) }))
          setCurrentId(parent)
        }}
      >
        Delete
      </button>
    </div>
  )
  const openingName = (opening ?? infoOpening)?.name ?? ''
  const navButton = (name: 'first' | 'prev' | 'next' | 'last', label: string, key: string, go: () => void, off: boolean) => (
    <HoldButton className="icon-btn rp-step" onStep={go} disabled={off} aria-label={label} title={`${label} (${key})`}>
      <NavIcon name={name} />
    </HoldButton>
  )
  const moveSteps = () => (
    <nav className="rp-steps an-end" aria-label="Move navigation">
      {navButton('first', 'First move', '↑', goStart, !node.parentId)}
      {navButton('prev', 'Previous move', '←', goPrev, !node.parentId)}
      <button className="icon-btn rp-step" onClick={() => setPlaying((p) => !p)} disabled={!playing && !node.children.length} aria-label={playing ? 'Pause' : 'Play'} title="Play through (Space)">
        <NavIcon name={playing ? 'pause' : 'play'} />
      </button>
      {navButton('next', 'Next move', '→', goNext, !node.children.length)}
      {navButton('last', 'Last move', '↓', goEnd, !node.children.length)}
    </nav>
  )
  const backAction = backTo ? { label: `Back to the ${backTo}`, go: goBack } : toPlay ? (toPlay.startsWith('/openings') ? { label: 'Back to the line', go: () => leavePage(toPlay) } : toPlay.startsWith('/puzzles') ? { label: 'Back to the puzzle', go: () => leavePage(toPlay) } : { label: 'Back to Play', go: () => navigate(toPlay) }) : null
  const backButton = backAction && (
    <button className="icon-btn rp-round an-back" onClick={backAction.go} aria-label={backAction.label} title={backAction.label}>
      <NavIcon name="back" />
    </button>
  )
  const settingsButton = (
    <button className="icon-btn rp-round an-nut" onClick={() => setOptionsOpen(true)} aria-label="Settings" title="Settings">
      <Gear />
    </button>
  )
  const playOutButton = (
    <button className="icon-btn rp-round an-cassie" onClick={() => playItOut(node.fen, orientation)} disabled={!canPlayOut(node.fen)} aria-label="Play it out" title="Play it out: play this position on against Cassie, from the side at the bottom">
      <CassieFace />
    </button>
  )
  const boardButtons = (
    <>
      {playOutButton}
      <button className="icon-btn rp-round" onClick={flip} aria-label="Flip board" title="Flip board (F)">
        <SolidIcon name="flip" />
      </button>
    </>
  )
  // Desktop's Analysis: no panel. The tabs and actions are level with the player above the board, the cards with
  // the board, and the move buttons with the player below it.
  const shownView = view === 'games' && !listing ? 'moves' : view
  const viewTabs = (
    <div className="an-tabs" role="tablist" aria-label="Analysis">
      {VIEWS.filter((v) => listing || v !== 'games').map((v) => (
        <button key={v} role="tab" aria-selected={shownView === v} className="an-tab" onMouseDown={(e) => e.preventDefault()} onClick={() => goView(v)}>
          {v === 'moves' ? 'Analysis' : v === 'games' ? 'Games' : 'Openings'}
        </button>
      ))}
    </div>
  )
  const tools = [
    { label: 'Share game', icon: <SolidIcon name="share" />, onClick: () => setShareOpen(true), disabled: line.length < 2 },
    { label: 'New board', icon: <SolidIcon name="newBoard" />, onClick: newBoard },
    { label: 'Board editor', icon: <PencilIcon />, onClick: () => across('panel', 'forward', () => setAdding({ view: 'setup', direct: true })) },
    { label: 'Load game', icon: <SolidIcon name="load" />, onClick: () => setLoadOpen(true) },
  ]
  const addGame = () => across('sheet', 'forward', () => setAdding({ view: 'ways' }))
  const gamesList = (onAdd?: () => void) => (
    <GamesList
      games={savedId === DRAFT ? [...saved, { id: DRAFT, name: nextName('Board', saved.map((g) => g.name)), start: line[0].fen, plies: line.length - 1 }] : saved}
      current={savedId}
      onOpen={(id) => id !== savedId && openSaved(id)}
      onRename={(id, name) => (id === DRAFT ? keepDraft(name) : updateSaved(id, { name }))}
      onRemove={removeGame}
      onAdd={onAdd}
    />
  )
  const verdictOrTurn = verdictLines ?? (
    <div className="move-verdict">
      <span className="move-verdict-text">{node.san && side.pending ? <San san={node.san} /> : terminal ? terminal.label : `${turn === 'white' ? 'White' : 'Black'} to move`}</span>
    </div>
  )
  const movesCard = (
    <>
      <p className="an-opening" title={openingName}>
        {openingName}
      </p>
      <MoveList tree={tree} currentId={node.id} onSelect={setCurrentId} result={result} report={listReport} times={spent} />
      {variationActions}
    </>
  )
  const explorer = <Explorer fen={node.fen} opening={openingName} onPlay={(uci) => playLine([uci], 1)} onPreview={canHover ? setPreview : undefined} />

  // ── Phones: both pages are the same parts as desktop's, in one column, with a dock at the bottom ──
  const phoneBack = (
    <button className="icon-btn rp-round an-back" onClick={backAction?.go ?? (() => leavePage(blank ? '/' : '/profile/games'))} aria-label={backAction?.label ?? 'Back'}>
      <NavIcon name="back" />
    </button>
  )
  const hasMoves = Boolean(tree.nodes[ROOT_ID].children.length)
  // On the report, the arrows are shut, and opening them starts the review (as an arrow key does).
  const arrows = (
    <>
      {navButton('prev', 'Previous move', '←', goPrev, !node.parentId)}
      {navButton('next', 'Next move', '→', goNext, !node.children.length)}
    </>
  )
  const phoneTools = [tools[0], { label: 'Flip board', icon: <SolidIcon name="flip" />, onClick: flip }, ...tools.slice(1)]
  // Phones have no player bars: the material difference sits at the end of the line under the board.
  const diff = materialDiff(replayAt?.fen ?? node.fen)
  const phoneMaterial = (diff.captured.white.length > 0 || diff.captured.black.length > 0) && (
    <span className="pa-material">
      {(['white', 'black'] as Color[]).map(
        (c) =>
          diff.captured[c].length > 0 && (
            <span key={c} className="player-material">
              <Captured pieces={diff.captured[c]} color={c === 'white' ? 'black' : 'white'} />
              {diff.advantage[c] > 0 && <span className="material-lead">+{diff.advantage[c]}</span>}
            </span>
          ),
      )}
    </span>
  )
  const phonePanel = () => (
    <div className="an">
      <div className="an-top">
        {phoneBack}
        <h1 className="sr-only">Analysis</h1>
        {viewTabs}
        <EngineChip on={engineOn} depth={terminal ? undefined : shown?.depth} onOpen={() => openOptions('engine')} />
        <ToolFan tools={phoneTools} onSettings={() => openOptions('view')} touch />
      </div>
      <div ref={underBoard} className="pa-under">
        {shownView === 'moves' && (
          <div className="pa-verdict">
            {verdictOrTurn}
            {phoneMaterial}
          </div>
        )}
        {shownView === 'games' ? gamesList() : <section className={`an-card ${shownView === 'moves' ? 'an-moves' : 'an-openings'}`}>{shownView === 'moves' ? movesCard : explorer}</section>}
      </div>
      <Dock
        list={underBoard}
        view={shownView}
        move={node.id}
        labels={{ left: 'Add game', right: 'Back and forward' }}
        // Back and forward have nothing to do until there are moves; in Games, adding one comes first.
        open={{ left: true, right: hasMoves && shownView !== 'games' }}
        single={shownView === 'games'}
        keepLeft={shownView !== 'games'}
        left={
          shownView === 'games' ? (
            <button className="dock-add" onClick={addGame}>
              <PlusIcon />
              <span>Add game</span>
            </button>
          ) : (
            playOutButton
          )
        }
        right={arrows}
      />
    </div>
  )

  const phoneReview = () => {
    const stepping = tab === 'review' && reviewed
    const said = splitQuip(quip.line)
    const best = betterMove && parentFen ? pvToSan(parentFen, [betterMove])[0] : undefined
    const name = (c: Color) => (c === 'white' ? shownHeaders.White : shownHeaders.Black) || (c === 'white' ? 'White' : 'Black')
    const elo = (c: Color) => (c === 'white' ? headers.WhiteElo : headers.BlackElo)
    const points = (c: Color) => (result === '1/2-1/2' ? '½' : result === (c === 'white' ? '1-0' : '0-1') ? '1' : result === '1-0' || result === '0-1' ? '0' : '')
    // The one thing to do next. Each has its own key, so the focus doesn't carry on to what takes its place.
    const main = (label: string, go: () => void, off = false, quiet = false) => (
      <button key={label} className={`dock-add ${quiet ? 'quiet' : ''}`} onClick={go} disabled={off}>
        <span>{label}</span>
        {!quiet && <NavIcon name="next" />}
      </button>
    )
    return (
      <div className="an rv">
        <div className="an-top">
          {phoneBack}
          <h1 className="rv-title">Game review</h1>
          <span className="an-end" />
          {stepping ? (
            <>
              <button className="icon-btn rp-round rp-analyse" onClick={() => setTab('analysis')} aria-label="Analyse it yourself">
                <NavItemIcon item={ANALYSE} />
              </button>
              {/* No Flip: the board's already from your side. */}
              {playOutButton}
            </>
          ) : (
            <>
              {!reviewed && !reviewing && <EngineChip on depth={settings.reviewDepth} onOpen={() => openOptions('engine')} />}
              {!reviewing && line.length > 1 && (
                <button className="icon-btn rp-round" onClick={clearGame} aria-label="Clear the game">
                  <SolidIcon name="close" />
                </button>
              )}
            </>
          )}
          <button className="icon-btn rp-round an-nut" onClick={() => openOptions('view')} aria-label="Settings">
            <Gear />
          </button>
        </div>
        {stepping ? (
          <>
            <section className={`pr-coach ${explaining ? 'pr-explain' : 'rv-step'}`}>{explaining ? explainPanel() : stepCoach()}</section>
            <div className="pr-under">
              <div className="pr-strip">
                <MoveStrip tree={tree} currentId={node.id} onSelect={setCurrentId} report={listReport} />
              </div>
              <FitGraph>{(height) => <EvalGraph line={line} evals={review.evals} currentIndex={currentIndex} onSelect={setCurrentId} report={report} height={height} />}</FitGraph>
            </div>
          </>
        ) : reviewing ? (
          <>
            <section className="pr-coach rv-progress">
              {talk('Reviewing the game', progressLine)}
              {reviewSteps()}
            </section>
            <div className="pr-under">
              <FitGraph>{(height) => <EvalGraph line={line} evals={review.evals} currentIndex={currentIndex} onSelect={setCurrentId} report={null} height={height} progress={reviewProgress} />}</FitGraph>
            </div>
          </>
        ) : replaying ? (
          <>
            <section className="pr-coach">{talk('Let’s see how it went', '')}</section>
            <div className="pr-under">
              <FitGraph>{(height) => <EvalGraph line={line} evals={review.evals} currentIndex={null} onSelect={NO_SELECT} report={report} height={height} upTo={replay} />}</FitGraph>
            </div>
          </>
        ) : reviewed ? (
          <ReportCards
            talk={
              <>
                {talk(said.title, said.rest, quip.mood === 'proud' || quip.mood === 'pleased')}
                {postButton}
              </>
            }
            graph={<EvalGraph line={line} evals={review.evals} currentIndex={currentIndex} onSelect={setCurrentId} report={report} height={110} />}
            summary={scores()}
            phases={phases.length > 1 && <PhaseAccuracy phases={phases} />}
          />
        ) : (
          <>
            <section className="pr-coach">{line.length > 1 ? talk('Ready when you are', READY_LINE) : talk('Nothing to review yet', EMPTY_LINE)}</section>
            <div className="pr-under">
              {line.length > 1 && (
                <section className="an-card pr-game" aria-label="The game">
                  {(['white', 'black'] as const).map((c) => (
                    <p key={c}>
                      <i className={c} aria-hidden />
                      <b>{name(c)}</b>
                      {elo(c) && <span>({elo(c)})</span>}
                      <em>{points(c)}</em>
                    </p>
                  ))}
                  <small>
                    {[`${Math.ceil((line.length - 1) / 2)} ${line.length < 4 ? 'move' : 'moves'}`, infoOpening?.name].filter(Boolean).join(' · ')}
                  </small>
                </section>
              )}
            </div>
          </>
        )}
        <Dock
          view={stepping ? 'step' : reviewed ? 'report' : 'start'}
          move={node.id}
          labels={{ left: '', right: 'Start review' }}
          open={{ left: true, right: stepping }}
          keepLeft
          onOpen={stepping ? undefined : startStepping}
          left={
            stepping ? (
              <>
                {currentReview && (
                  <button
                    className="icon-btn rp-round dock-why"
                    aria-pressed={explaining}
                    aria-label="Explain"
                    onClick={toggleExplain}
                  >
                    <SolidIcon name="hint" />
                  </button>
                )}
                {offGame ? (
                  backToGameButton('dock-back')
                ) : betterMove && best ? (
                  <button className="dock-best" onClick={showBetter} aria-label={`Show ${best}`}>
                    <ClassIcon cls="best" size={20} />
                    <San san={best} />
                  </button>
                ) : (
                  worthSharing && (
                    <button className="icon-btn rp-round" onClick={() => setShareOpen(true)} aria-label="Share">
                      <SolidIcon name="share" />
                    </button>
                  )
                )}
              </>
            ) : reviewing ? (
              main('Cancel', cancelReview, false, true)
            ) : reviewed ? (
              main('Start review', startStepping)
            ) : line.length > 1 ? (
              main('Review game', runReview, !ready)
            ) : (
              main('Load game', () => setLoadOpen(true))
            )
          }
          right={stepping || reviewed ? arrows : null}
        />
      </div>
    )
  }

  const analysisPanel = () => (
    <div className="an">
      <div className="an-top">
        {backButton}
        <h1 className="sr-only">Analysis</h1>
        {viewTabs}
        <ToolFan
          tools={tools}
          onSettings={() => setOptionsOpen(true)}
        />
      </div>

      {shownView === 'games' ? (
        <div className="an-cards across-cards">
          {gamesList(addGame)}
        </div>
      ) : shownView === 'moves' ? (
        <div className="an-cards across-cards">
          <section className="an-card an-engine" style={{ '--engine-rows': lines } as React.CSSProperties}>
            <div className="an-verdicts">
              {verdictOrTurn}
            </div>
            {engineLines}
          </section>
          <section className="an-card an-moves">
            {movesCard}
          </section>
        </div>
      ) : (
        <div className="an-cards across-cards">
          <section className="an-card an-openings">
            {explorer}
          </section>
        </div>
      )}

      <div className="an-foot">
        {boardButtons}
        {moveSteps()}
      </div>
    </div>
  )

  /** Cassie's face floating beside her words. */
  const talk = (title: string, words: string, happy = false) => (
    <div className="rv-talk" role="status">
      <span className="rv-float">
        <CoachFace happy={happy} moodKey={title} />
      </span>
      <div className="rv-said">
        <strong>{title}</strong>
        {words && <p>{words}</p>}
      </div>
    </div>
  )
  const mainButton = (label: string, go: () => void, disabled = false) => (
    <button className="rv-go" onClick={go} disabled={disabled}>
      {label}
      <NavIcon name="next" />
    </button>
  )
  // Desktop's Game review, laid out as Analysis is. Until you step through it there's only settings, and the one
  // thing to do is level with the board's top, as on the puzzle pages.
  const reviewPanel = () => {
    const post = !reviewing && reviewed && postButton
    if (tab === 'review' && reviewed)
      return (
        <div className="an rv">
          <div className="an-top">
            {backButton}
            <h1 className="rv-title">Game review</h1>
            <button className="icon-btn rp-round rp-analyse an-end" onClick={() => setTab('analysis')} aria-label="Analyse it yourself" title="Analyse it yourself">
              <NavItemIcon item={ANALYSE} />
            </button>
            {boardButtons}
            {settingsButton}
          </div>
          <div className="an-cards">
            <section className="an-card rv-step">{stepCoach()}</section>
            {explaining ? (
              <section className="an-card rv-explain">{explainPanel()}</section>
            ) : (
              <section className="an-card an-moves">
                <MoveList tree={tree} currentId={node.id} onSelect={setCurrentId} result={result} report={listReport} times={spent} />
                <EvalGraph line={line} evals={review.evals} currentIndex={currentIndex} onSelect={setCurrentId} report={report} height={84} />
              </section>
            )}
          </div>
          <div className="an-foot">
            <button className="icon-btn rp-round" onClick={() => setShareOpen(true)} disabled={line.length < 2} aria-label="Share game" title="Share game">
              <SolidIcon name="share" />
            </button>
            {moveSteps()}
          </div>
        </div>
      )
    const said = splitQuip(quip.line)
    return (
      <div className="an rv">
        <div className="an-top">
          {backButton}
          <h1 className="sr-only">Game review</h1>
          <span className="an-end" />
          {!reviewing && line.length > 1 && (
            <button className="icon-btn rp-round" onClick={clearGame} aria-label="Clear the game" title="Clear the game">
              <SolidIcon name="close" />
            </button>
          )}
          {settingsButton}
        </div>
        <div className="rv-start">
          {post}
          {reviewing ? (
            <button className="rv-go quiet" onClick={cancelReview}>
              Cancel
            </button>
          ) : reviewed ? (
            mainButton('Start review', startStepping)
          ) : line.length > 1 ? (
            mainButton('Review game', runReview, !ready)
          ) : (
            mainButton('Load game', () => setLoadOpen(true))
          )}
        </div>
        {reviewing ? (
          <div className="an-cards">
            <section className="an-card rv-progress">
              {talk('Reviewing the game', progressLine)}
              {reviewSteps()}
            </section>
            {/* The graph is the progress bar. */}
            <section className="an-card an-moves">
              <EvalGraph line={line} evals={review.evals} currentIndex={currentIndex} onSelect={setCurrentId} report={null} height={76} progress={reviewProgress} />
              <MoveList tree={tree} currentId={node.id} onSelect={setCurrentId} result={result} report={null} times={spent} />
            </section>
          </div>
        ) : reviewed ? (
          <ReportCards
            talk={talk(said.title, said.rest, quip.mood === 'proud' || quip.mood === 'pleased')}
            graph={<EvalGraph line={line} evals={review.evals} currentIndex={currentIndex} onSelect={setCurrentId} report={report} height={124} />}
            summary={scores()}
            // All one phase, it's the game's accuracy again.
            phases={phases.length > 1 && <PhaseAccuracy phases={phases} />}
          />
        ) : (
          <div className="an-cards">
            <section className="an-card">{line.length > 1 ? talk('Ready when you are', READY_LINE) : talk('Nothing to review yet', EMPTY_LINE)}</section>
            <section className="an-card">{reviewOptions}</section>
          </div>
        )}
        {/* Nothing level with the player below the board, so the cards end where the board does. */}
        <div className="an-foot" />
      </div>
    )
  }

  const reviewStage = tab === 'review' && reviewed ? 'stage-steps' : replaying ? 'stage-ready' : reviewed ? 'stage-report no-board' : line.length > 1 ? 'stage-ready' : 'stage-empty'
  return (
    <div
      className={`analysis-page${phone ? ' phone-board' : ''}${phoneAnalysis ? ' phone-analysis' : ''}${phoneAnalysis && adding && !ownBoard(adding) ? ' no-board' : ''}${phoneReviewing ? ` phone-review ${reviewStage}` : ''}`}
      style={phone ? ({ '--engine-rows': lines } as React.CSSProperties) : undefined}
    >
      <main
        className={`layout ${boardSize ? 'sized' : ''}`}
        style={boardSize ? ({ '--board-user': `${boardSize}px` } as React.CSSProperties) : undefined}
      >
        {!ownBoard(adding) && <section className="board-column">
          {phoneAnalysis && <div className="pa-lines">{engineLines}</div>}
          {!phone && player(orientation === 'white' ? 'black' : 'white')}
          {phone && <EvalBar horizontal score={replayAt ? (review.evals[replayAt.fen]?.score ?? null) : score} orientation={orientation} active={engineOn || Boolean(reviewEval)} theme={settings.boardTheme} />}
          <div className="board-row">
            <span
              className="board-resize"
              role="separator"
              aria-label="Resize the board"
              title="Drag to resize the board · double-click to fit"
              onPointerDown={startResize}
              onDoubleClick={() => saveBoardSize(setBoardSize, null)}
            />
            {!phone && <EvalBar score={score} orientation={orientation} active={engineOn || Boolean(reviewEval)} theme={settings.boardTheme} />}
            <Board
              fen={replayAt?.fen ?? explainView?.fen ?? node.fen}
              orientation={orientation}
              // Its squares would only flash by.
              lastMove={replayAt ? undefined : (explainView?.lastMove ?? lastMove)}
              shapes={replayAt ? NO_SHAPES : shapes}
              theme={settings.boardTheme}
              coordinates={settings.coordinates}
              onMove={playMove}
              annotation={settings.classOnBoard && !explainView && !replayAt ? currentReview?.cls : undefined}
              // Showing an Explain row's own position: look, don't touch.
              locked={Boolean(explainView || replayAt)}
              ends={replayAt ? undefined : ends}
              quick={Boolean(replayAt)}
              legendary={steppedForward}
            />
          </div>
          {!phone && player(orientation)}
        </section>}

        {adding ? (
          <AddGame
            adding={adding}
            onAdding={setAdding}
            settings={settings}
            book={book}
            active={active}
            fen={node.fen}
            orientation={orientation}
            onFlip={flip}
            solo
            onAdd={addGames}
            onAdded={(first) =>
              across(adding.direct ? 'panel' : 'sheet', 'back', () => {
                if (first) openSaved(first)
                setAdding(null)
                setView('moves')
              })
            }
          />
        ) : (
          <aside className="panel">
            {banner && <ShareBanner kind={banner} onLoadGame={() => setLoadOpen(true)} onClose={() => setBanner(null)} />}
            {phoneAnalysis ? phonePanel() : phoneReviewing ? phoneReview() : tab === 'analysis' ? analysisPanel() : reviewPanel()}
          </aside>
        )}
      </main>

      <MovePreview preview={preview} orientation={orientation} theme={settings.boardTheme} />

      {shareOpen && (
        <ShareDialog
          onClose={() => setShareOpen(false)}
          line={line}
          currentNode={node}
          headers={headers}
          orientation={orientation}
          report={review.status === 'done' ? report : null}
          boardTheme={settings.boardTheme}
          getToken={makeShareToken}
        />
      )}

      {reporting && tree.nodes[reporting] && (report?.moves[reporting] ?? sideMoves[reporting]) && (
        <ReportDialog
          moveNumber={moveNumberLabel(tree.nodes[reporting].ply)}
          san={tree.nodes[reporting].san!}
          verdict={(report?.moves[reporting] ?? sideMoves[reporting]).cls}
          onSend={async (opinion, note) => {
            const reportPath = pathTo(tree, reporting)
            const moved = reportPath[reportPath.length - 1]
            const verdict = report?.moves[reporting] ?? sideMoves[reporting]
            const problem = await sendVerdictReport({
              fen: reportPath[reportPath.length - 2].fen,
              move: moved.uci!,
              san: moved.san!,
              verdict: verdict.cls,
              opinion,
              note,
              startFen: reportPath[0].fen,
              moves: reportPath.slice(1).map((n) => n.uci!),
              sideLine: !isMainline(tree, reporting),
              depth: reviewDepth,
              engine: settings.engine,
              review: { winBefore: verdict.winBefore, winAfter: verdict.winAfter, loss: verdict.loss, bestMove: verdict.bestMove, score: verdict.score },
            })
            if (!problem) setReported((r) => new Set(r).add(`${reporting}:${verdict.cls}`))
            return problem
          }}
          onClose={() => setReporting(null)}
        />
      )}

      {optionsOpen && (
        <AnalysisSettings
          settings={settings}
          status={status}
          onChange={updateSettings}
          onClose={() => setOptionsOpen(false)}
          board={phoneAnalysis}
          part={phone ? optionsPart : undefined}
          live={phone ? { on: engineOn, onToggle: () => setEngineOn((on) => !on) } : undefined}
          // Analysing, it opens on Stockfish's settings; reviewing, on how things look.
          initialTab={tab === 'analysis' ? 'engine' : 'display'}
          // Desktop's Analysis has its own buttons for these, and phones the board's menu.
          {...(!phone &&
            tab !== 'analysis' && {
              onLoadGame: () => {
                setOptionsOpen(false)
                setLoadOpen(true)
              },
              onNewBoard: () => {
                setOptionsOpen(false)
                newBoard()
              },
            })}
        />
      )}

      <LoadGameDialog
        open={loadOpen}
        onClose={() => setLoadOpen(false)}
        onLoad={(req) => {
          const err = loadGame(req)
          // A game loaded on Analyze is a game to review: the address (and the menu) follow.
          if (!err && blank && req.kind === 'pgn') navigate('/analysis', { replace: true })
          return err
        }}
        chesscomUser={settings.chesscomUser}
        onChesscomUser={(chesscomUser) => updateSettings({ chesscomUser })}
        lichessUser={settings.lichessUser}
        onLichessUser={(lichessUser) => updateSettings({ lichessUser })}
      />
    </div>
  )
}


/** The coach's words before a review. */
const READY_LINE = 'I’ll mark the moves that matter and work out each side’s accuracy.'
const EMPTY_LINE = 'Load a game or play some moves on the board first.'
/** Verdicts Explain tells by what went wrong (the rest, by what the move does). */
const WRONG: readonly MoveClass[] = ['inaccuracy', 'mistake', 'blunder', 'miss']
/** Lines the review saved shorter than this are searched again for Explain. */
const EXPLAIN_PLIES = 6
const NO_EVALS: Record<string, PositionEval> = {}

const NO_SHAPES: DrawShape[] = []
const NO_SELECT = () => {}
/** Running through a game before its report: for each move, at least and at most in all, and then on the last one (ms). */
const REPLAY_MOVE = 50
const REPLAY_MIN = 1500
const REPLAY_MAX = 3000
const REPLAY_HOLD = 450

/** Less height than this says too little: the graph isn't drawn. */
const MIN_GRAPH = 44

/** A graph as tall as the room there is for it on a phone. */
function FitGraph({ children }: { children: (height: number) => React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  const [height, setHeight] = useState(0)
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const read = () => setHeight(el.clientHeight)
    read()
    const watch = new ResizeObserver(read)
    watch.observe(el)
    return () => watch.disconnect()
  }, [])
  return (
    <div ref={box} className="pr-graph">
      {height >= MIN_GRAPH && children(height)}
    </div>
  )
}

const BOARD_SIZE_KEY = 'rookahead.boardSize'
const MIN_BOARD = 280
const MAX_BOARD = 1400

/** The biggest board the page has room for: the same limits as `.layout.sized` in the CSS, so a drag
 *  past them doesn't store a size the board can't show (and that you'd have to drag back through). */
function boardLimit(layout: HTMLElement): number {
  const css = getComputedStyle(layout)
  const v = (name: string) => parseFloat(css.getPropertyValue(name)) || 0
  const pageWidth = layout.parentElement?.closest('.shell-page')?.clientWidth ?? window.innerWidth
  const byWidth = pageWidth - v('--panel-w') - v('--evalbar-w') - 12 - v('--gap') - 2 * v('--pad-x')
  const byHeight = window.innerHeight - v('--nav-h') - 2 * v('--pad-y') - 2 * v('--player-h') - 20
  return Math.max(MIN_BOARD, Math.min(byWidth, byHeight, MAX_BOARD))
}

function readBoardSize(): number | null {
  try {
    const n = Number(localStorage.getItem(BOARD_SIZE_KEY))
    return n >= MIN_BOARD && n <= MAX_BOARD ? n : null
  } catch {
    return null
  }
}

function saveBoardSize(set: (n: number | null) => void, n: number | null) {
  set(n)
  try {
    if (n) localStorage.setItem(BOARD_SIZE_KEY, String(n))
    else localStorage.removeItem(BOARD_SIZE_KEY)
  } catch {
    // Not remembered; fine.
  }
}
