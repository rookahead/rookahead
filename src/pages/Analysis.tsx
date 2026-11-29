import type { DrawShape } from '@lichess-org/chessground/draw'
import type { Key } from '@lichess-org/chessground/types'
import { Chess, DEFAULT_POSITION } from 'chess.js'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Board } from '../components/Board'
import { ClassIcon } from '../components/ClassIcon'
import { FlipIcon, LoadIcon, NavIcon, NewBoardIcon, ShareIcon, SolidIcon, SoundIcon } from '../components/NavIcons'
import { CoachCard } from '../components/CoachCard'
import { ReviewCoachCard } from '../components/ReviewCoachCard'
import { RookCoach } from '../components/RookCoach'
import { RookMark } from '../components/RookLogo'
import { Segmented, SwitchRow } from '../components/controls'
import { AnalysisSettings } from '../components/AnalysisSettings'
import { EngineLines } from '../components/EngineLines'
import { Explorer } from '../components/Explorer'
import { chipText, EvalBar } from '../components/EvalBar'
import { EvalGraph } from '../components/EvalGraph'
import { MovePreview, type Preview } from '../components/MovePreview'
import { ExplainPanel } from '../components/ExplainPanel'
import { BoardMenu } from '../components/BoardMenu'
import { PuzzleIcon } from '../components/PuzzleIcons'
import { CassieFace } from './puzzles/shared'
import { Gear } from '../components/UserCard'
import { GameInfo } from '../components/GameInfo'
import { LoadGameDialog, loadError, type LoadRequest } from '../components/LoadGameDialog'
import { MoveList } from '../components/MoveList'
import { MoveStrip } from '../components/MoveStrip'
import { PlayerBar } from '../components/PlayerBar'
import { clocksAt, formatClockFace, timeSpent } from '../lib/clocks'
import { canPlayOut, playItOut } from '../lib/practice'
import { ReviewSummary } from '../components/ReviewSummary'
import { San } from '../components/San'
import { ShareBanner } from '../components/ShareBanner'
import { ShareDialog } from '../components/ShareDialog'
import { TAB_ICONS } from '../components/Tabs'
import { PageHeader } from '../components/PageHeader'
import { ReportDialog } from '../components/ReportDialog'
import type { AnalysisResult, EngineStatus, StockfishEngine } from '../engine/Engine'
import { checkingLeft, depthOfReview, terminalState, useGameReview, useLiveAnalysis, useSideLineReview, type PositionEval } from '../hooks/useAnalysis'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { useMoveSounds, useSteppedForward } from '../hooks/useMoveSounds'
import { endMarks } from '../lib/gameEnd'
import { setBoardResizing } from '../lib/pixelGrid'
import { explainMove, lineText, nullMoveFen, playSteps, takeFen, type ExplainInput, type Explanation } from '../lib/explain'
import { openingFromEcoUrl } from '../lib/chesscom'
import { CLASS_INFO, classifyGame, withClasses, type GameReport, type MoveClass, type MoveReview } from '../lib/classify'
import { coachMood, gameQuip, type RookMood } from '../lib/coach'
import { moveDetail, moveHeadline } from '../lib/commentary'
import { formatScore, type Color } from '../lib/evaluation'
import { materialState } from '../lib/material'
import { reviewMedals } from '../lib/medals'
import { loadOpeningBook, newOpeningAt, openingOf, type OpeningBook } from '../lib/openings'
import { finishedReview } from '../lib/regrade'
import { gameKey, saveReview } from '../lib/reviewCache'
import { ACCOUNTS_ENABLED } from '../lib/account'
import { logUse } from '../lib/usage'
import { holdBatch } from '../lib/batchReview'
import { useImmersive } from '../lib/immersive'
import { sendVerdictReport } from '../lib/reports'
import { navigate } from '../lib/router'
import { readSession, writeSession, type Session } from '../lib/session'
import { DEFAULT_SETTINGS, type Settings } from '../lib/settings'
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

type Tab = 'summary' | 'review' | 'analysis'

function restoreSession(): {
  game: Game
  orientation: Color
  watching: boolean
  board: boolean
  currentId: string
  evals: Record<string, PositionEval>
  classes: Record<string, MoveClass> | null
  review: boolean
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
    return { game: { tree, headers }, orientation: s.orientation, watching: Boolean(s.watching), board: Boolean(s.board), currentId: current.id, evals: s.evals ?? {}, classes, review: Boolean(s.review), engine: Boolean(s.engine), seenAt: s.seenAt ?? 0 }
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
  const phone = useMediaQuery('(max-width: 1000px)')
  // Pointing at a move in a line shows the position after it (only where there's a pointer to point).
  const canHover = useMediaQuery('(hover: hover)')
  const [preview, setPreview] = useState<Preview | null>(null)
  useImmersive(active && phone)

  const [restored] = useState(restoreSession)
  const [game, setGame] = useState<Game>(() => restored?.game ?? { tree: createTree(), headers: {} })
  const [currentId, setCurrentId] = useState(() => restored?.currentId ?? ROOT_ID)
  const [orientation, setOrientation] = useState<Color>(() => restored?.orientation ?? 'white')
  // A game the player only watched: the coach names the sides instead of saying "you".
  const [watching, setWatching] = useState(() => restored?.watching ?? false)
  /** Who the coach talks to: the side the board is shown from, or no one. */
  const you = watching ? null : orientation
  // Moves played on a clean board, not a loaded game: Game review from the menu offers Load a game instead.
  const [scratch, setScratch] = useState(() => restored?.board ?? false)
  const [engineOn, setEngineOn] = useState(true)
  // The board's size when dragged by its corner handle (this device only); null fits it to the window.
  const [boardSize, setBoardSize] = useState<number | null>(readBoardSize)
  const [loadOpen, setLoadOpen] = useState(false)
  // One settings dialog for the page (Engine, Display, Board), from the header's gear or the phone's menu.
  const [optionsOpen, setOptionsOpen] = useState(false)
  // A game picked on the home page arrives with `review` set: review it as soon as the engine is up.
  const [pendingReview, setPendingReview] = useState(() => restored?.review ?? false)
  // Analyze's clean board opens on the engine; Game review on its Summary tab, where a review starts and
  // its report shows (Load game is there when it's empty). A position loaded on another page opens on the engine too.
  const [chosenTab, setTab] = useState<Tab>(() => (restored?.engine ? 'analysis' : (restored && (Object.keys(restored.evals).length || restored.review)) || !blank ? 'summary' : 'analysis'))
  // A phone's Analyze tab is a plain board with the engine: no Summary or Review (a game loaded there opens as a review).
  const plainBoard = phone && blank
  /** Desktop's Analysis: the engine and the moves, or the opening explorer. */
  const [view, setView] = useState<'moves' | 'openings'>('moves')
  const tab: Tab = plainBoard ? 'analysis' : chosenTab
  // The summary's Start review button opens the coach; move controls belong to that view.
  const canNavigateMoves = tab !== 'summary'
  const lines = plainBoard ? settings.boardLines : settings.lines
  const [playing, setPlaying] = useState(false)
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
  // A clock for the double-checks' time left, ticking only while they run.
  const [now, setNow] = useState(Date.now)
  const checkingNow = reviewing && Boolean(review.checking)
  useEffect(() => {
    if (!checkingNow) return
    setNow(Date.now())
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [checkingNow])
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
  const sideMoves = useMemo(() => {
    const moves: Record<string, MoveReview> = {}
    if (!Object.keys(side.evals).length) return moves
    const evals = { ...review.evals, ...side.evals }
    // Each side line is graded as a game of its own, from the start, so book and "miss" work as usual.
    // With no review, every line is one of the board's own, the main line included.
    for (const n of Object.values(tree.nodes)) {
      if (n.children.length || (report && isMainline(tree, n.id))) continue
      for (const [id, m] of Object.entries(classifyGame(pathTo(tree, n.id), evals, book?.isBook).moves)) {
        if (!report || (!report.moves[id] && !isMainline(tree, id))) moves[id] = m
      }
    }
    return moves
  }, [report, review.evals, side.evals, tree, book])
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
    return explainMove({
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
    })
  }, [explaining, currentReview, parentFen, node.uci, node.san, node.fen, node.parentId, tree.nodes, explainSearch.pending, takeSearch.pending, takeSearch.evals, evalOf, review.evals, side.evals])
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
    paused: reviewing || side.pending || explainSearch.pending || takeSearch.pending || loadOpen || shareOpen || !active,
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
  /** Step through the game's verdicts, from the first move when the board is at the start. */
  const startStepping = () => {
    setTab('review')
    if (!node.parentId && line[1]) setCurrentId(line[1].id)
  }
  // Stepping and the engine hold the board still on one screen; the finished report gets the page to itself.
  const pinned = phone && tab !== 'summary'
  const reportPage = phone && tab === 'summary' && reviewed
  useLayoutEffect(() => {
    if (active && phone) window.scrollTo(0, 0)
  }, [active, phone, pinned, reportPage])
  // The page's way through, as on Chess.com: the summary, then the review, with analysing it yourself a
  // click away. Back goes to the summary from the review, and to the review from the analysis (only when
  // there is one: a game just played through on the board has nowhere to go back to).
  const backTo: 'summary' | 'review' | null = plainBoard || blank ? null : tab === 'review' ? 'summary' : tab === 'analysis' && reviewed ? 'review' : null
  const goBack = () => setTab(backTo === 'review' ? 'review' : 'summary')
  // A game just played, reviewed from Play: on the review's first view, the arrow goes back to that game's setup.
  const [cameFrom] = useState(() => readSession()?.from ?? null)
  const toPlay = !backTo && cameFrom?.startsWith('/play') ? cameFrom : null
  const canAnalyse = !plainBoard && !blank && tab !== 'analysis'
  const pageTitle = tab === 'analysis' || blank ? 'Analysis' : 'Game review'
  // Stepping through the review: the board shows what was better, not the live engine's lines.
  const reviewArrows = tab === 'review' && reviewed

  const shapes = useMemo<DrawShape[]>(() => {
    // While stepping through a review, show only "this was better" for the move just played.
    if (reviewArrows) {
      // Explaining: the row being pointed at.
      if (explaining) return explainPlay ? [] : ((explanation?.rows[explainRow]?.shapes ?? []) as DrawShape[])
      const best = currentReview?.bestMove
      if (!best || !currentReview || ['best', 'book', 'brilliant', 'great', 'forced'].includes(currentReview.cls)) return []
      return [{ orig: best.slice(0, 2) as Key, dest: best.slice(2, 4) as Key, brush: 'suggest' }]
    }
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
  }, [reviewArrows, explaining, explainPlay, explanation, explainRow, currentReview, settings.showArrows, lines, engineOn, shown, terminal])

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
      board: scratch || undefined,
      currentPly: isMainline(tree, node.id) ? node.ply - line[0].ply : 0,
      evals: review.evals,
      classes: sharedClasses ? line.slice(1).map((n) => sharedClasses[n.id] ?? null) : undefined,
      // When the game was last worked on: Game review from the menu reopens it only while it's recent.
      seenAt: Date.now(),
    }
    const timer = setTimeout(flushSession, 400)
    return () => clearTimeout(timer)
  }, [sessionPgn, tree, orientation, watching, scratch, node, line, review.evals, sharedClasses, flushSession])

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
    },
    [tree],
  )
  useEffect(() => {
    if (!showing) return
    const i = showing.indexOf(node.id)
    // Done, or the board was taken somewhere else.
    if (i < 0 || i === showing.length - 1) return setShowing(null)
    const timer = setTimeout(() => setCurrentId(showing[i + 1]), 900)
    return () => clearTimeout(timer)
  }, [showing, node.id])

  const playLine = useCallback((pv: string[], count: number) => playLineFrom(node.id, pv.slice(0, count)), [playLineFrom, node.id])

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
        resetReview()
        setSharedClasses(null)
        setBanner(null)
        setGame(next)
        setCurrentId(ROOT_ID)
        setPlaying(false)
        setWatching(req.kind === 'pgn' && Boolean(req.watching))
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
    [resetReview, settings.autoReview],
  )

  const newBoard = () => {
    setWatching(false)
    setScratch(true)
    resetReview()
    setSharedClasses(null)
    setBanner(null)
    setGame({ tree: createTree(), headers: {} })
    setCurrentId(ROOT_ID)
    setTab('analysis')
  }

  // Analyze clears the board each time it's opened (not on every render while it's showing).
  const wasBlank = useRef(false)
  useEffect(() => {
    if (blank && !wasBlank.current) newBoard()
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
  }, [shareLink, resetReview, hydrateReview, settings.autoReview])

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

  // Keyboard navigation (only while this page is showing).
  useEffect(() => {
    if (!active) return
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement
      if (target.closest('input, textarea, select, dialog[open]') || e.metaKey || e.ctrlKey || e.altKey) return
      if (!canNavigateMoves && e.key !== 'f' && e.key !== 'l') return
      const actions: Record<string, () => void> = {
        ArrowLeft: goPrev,
        ArrowRight: goNext,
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
  }, [active, canNavigateMoves, goPrev, goNext, goStart, goEnd, flip])

  const muted = settings.soundVolume === 0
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
  const player = (c: Color, eval_?: React.ReactNode) => (
    <PlayerBar
      color={c}
      name={headers[c === 'white' ? 'White' : 'Black'] || (c === 'white' ? 'White' : 'Black')}
      rating={headers[c === 'white' ? 'WhiteElo' : 'BlackElo']}
      // A game against Rookahead's computer keeps the rook it had on Play.
      avatar={/^(Rookahead|Coach) Level \d/.test(headers[c === 'white' ? 'White' : 'Black'] ?? '') ? <RookMark /> : undefined}
      result={resultFor(c)?.replace('1/2', '½')}
      captured={material.captured[c]}
      advantage={material.advantage[c]}
      clock={
        <>
          {clocks[c] !== undefined && <span className="player-clock" aria-label={`${c} clock`}>{formatClockFace(clocks[c]!)}</span>}
          {eval_}
        </>
      }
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
  const stepCoach = () => {
    // Phones have the big Next under the thumb instead. On desktop it's the right half of the coach's
    // actions on every card, the first one too, so it never moves.
    const next = !phone && (
      <button className="btn primary coach-next" onClick={goNext} disabled={!node.children.length}>
        Next move
        <NavIcon name="next" />
      </button>
    )
    const parent = node.parentId ? tree.nodes[node.parentId] : null
    // The coach's face: the move's moment for a beat, then its normal face. The player's own moves are
    // the ones on the side the board is shown from.
    const mine = !parent ? true : you ? turnAt(parent.fen) === you : null
    const face = (mood: RookMood) => <RookCoach mood={mood} moodKey={node.id} />
    if (!parent || !node.san) {
      return (
        <CoachCard avatar={face('neutral')} textKey={node.id} title="Let’s go through the game" detail="Step through with Next or the arrow keys. Every move gets a verdict." stepping={!phone}>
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
          stepping={!phone}
        >
          {next}
        </CoachCard>
      )
    }
    const bestSan = currentReview.bestMove ? pvToSan(parent.fen, [currentReview.bestMove])[0] : undefined
    const showBest = currentReview.bestMove && !['best', 'book', 'brilliant', 'great', 'forced'].includes(currentReview.cls)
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
        stepping={!phone}
      >
        <button
          className="btn ghost coach-explain"
          aria-pressed={explaining}
          onClick={() => {
            setExplainRow(0)
            setExplainId(explaining ? null : node.id)
            if (!explaining) logUse('explain')
          }}
        >
          <svg viewBox="0 0 24 24" aria-hidden>
            <path d="M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2z" />
          </svg>
          Explain
        </button>
        {/* The middle slot: Share for a move worth showing off, Show best for one that wasn't best,
            nothing otherwise. Explain and Next keep their places, so no button ever moves. */}
        {currentReview.cls === 'brilliant' || currentReview.cls === 'great' ? (
          <button className="btn ghost coach-middle" onClick={() => setShareOpen(true)}>
            <ShareIcon />
            Share
          </button>
        ) : (
          showBest && (
            <button className="btn ghost coach-middle" onClick={() => playLineFrom(parent.id, [currentReview.bestMove!])}>
              Show {bestSan ?? 'best'}
            </button>
          )
        )}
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
    const pill = (score: Parameters<typeof formatScore>[0]) => phone && <span className="eval-pill">{formatScore(score)}</span>
    const before = review.evals[parent.fen] ?? side.evals[parent.fen]
    const best = currentReview.bestMove
    const showBest = best && !['best', 'book', 'brilliant', 'great', 'forced'].includes(currentReview.cls)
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
          {pill(currentReview.score)}
          <ClassIcon cls={currentReview.cls} size={20} />
          <span className="move-verdict-text" style={{ color: CLASS_INFO[currentReview.cls].color }}>
            {moveHeadline(node.san, currentReview)}
          </span>
        </div>
        {bestSan && before && (
          <div className="move-verdict">
            {pill(before.score)}
            <ClassIcon cls="best" size={20} />
            <span className="move-verdict-text" style={{ color: CLASS_INFO.best.color }}>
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
  const gameInfo = (
    <GameInfo
      headers={headers}
      hasGame={hasGame}
      opening={line.length > 1 ? (gameOpening ?? infoOpening) : infoOpening}
      positionNote={terminal ? terminal.label : `${turn === 'white' ? 'White' : 'Black'} to move`}
      positionOpening={hasGame && opening && opening.name !== infoOpening?.name ? opening : undefined}
    />
  )
  const readyCard = (
    <CoachCard
      title={line.length > 1 ? 'Ready when you are' : 'Nothing to review yet'}
      detail={
        line.length > 1
          ? `Stockfish 19 will grade every move — Legendary to Blunder — and work out each side’s accuracy.`
          : 'Load a game or play some moves on the board first.'
      }
    >
      {line.length > 1 ? (
        <button className="btn primary" disabled={!ready} onClick={runReview}>
          Review game
        </button>
      ) : (
        <button className="btn primary" onClick={() => setLoadOpen(true)}>
          Load game
        </button>
      )}
    </CoachCard>
  )
  const progressCard = () => {
    const { checking } = review
    const left = checkingLeft(checking, now)
    return (
      <CoachCard title="Reviewing the game" detail="The verdicts show once every move is checked, so none of them change on you.">
        <ol className="review-steps">
          <li className={checking ? 'done' : 'now'}>
            <span className="review-step-mark" aria-hidden />
            {checking ? 'Every move searched' : review.fromCloud ? 'Searching every move, with Lichess’s evals for the opening' : 'Searching every move'}
            <span className="review-step-count">{checking ? `${review.total} of ${review.total}` : `${review.progress} of ${review.total}`}</span>
          </li>
          <li className={checking ? 'now' : 'later'}>
            <span className="review-step-mark" aria-hidden />
            Double-checking the sharp moments
            <span className="review-step-count">{checking ? `${checking.done} of ${checking.total}${left ? ` · ${left}` : ''}` : ''}</span>
          </li>
        </ol>
        <div className="review-progress">
          {/* On desktop the graph below is the progress bar. */}
          {phone ? (
            <div className="progress">
              <div className="progress-fill" style={{ width: `${reviewProgress * 100}%` }} />
            </div>
          ) : (
            <span />
          )}
          <button className="btn ghost small" onClick={cancelReview}>
            Cancel
          </button>
        </div>
      </CoachCard>
    )
  }
  // The costliest real error, one click from stepping through to it.
  const turningPoint = useMemo(() => {
    if (!report) return null
    return Object.values(report.moves)
      .filter((m) => m.cls === 'blunder' || m.cls === 'mistake' || m.cls === 'miss')
      .sort((a, b) => b.loss - a.loss)[0] ?? null
  }, [report])

  let summaryBody: React.ReactNode
  if (review.status === 'running') {
    summaryBody = (
      <>
        {progressCard()}
        {phone ? (
          <MoveStrip tree={tree} currentId={node.id} onSelect={setCurrentId} report={null} />
        ) : (
          <>
            <EvalGraph line={line} evals={review.evals} currentIndex={currentIndex} onSelect={setCurrentId} report={null} height={96} progress={reviewProgress} />
            <MoveList tree={tree} currentId={node.id} onSelect={setCurrentId} result={result} report={null} times={spent} />
          </>
        )}
      </>
    )
  } else if (reviewed) {
    // The coach's word on the game, with its big moment: the player's legendary move, else the turning point.
    const legendary = report && Object.values(report.moves).find((m) => m.cls === 'brilliant' && (!you || m.color === you))
    const quip = gameQuip(headers.Result, headers.Termination, you, {
      legendary: legendary ? tree.nodes[legendary.nodeId]?.san : undefined,
      turning: turningPoint && tree.nodes[turningPoint.nodeId]?.san ? { san: tree.nodes[turningPoint.nodeId].san!, mine: turningPoint.color === orientation } : undefined,
    })
    summaryBody = (
      <>
        <CoachCard avatar={<RookCoach mood={quip.mood} moodKey="summary" />} detail={quip.line} />
        <EvalGraph line={line} evals={review.evals} currentIndex={currentIndex} onSelect={setCurrentId} report={report} height={96} />
        <ReviewSummary report={report!} headers={headers} medals={reviewMedals(line, report!, headers.Result === '1/2-1/2')} />
        {turningPoint && tree.nodes[turningPoint.nodeId] && (
          <button
            className="turning-point"
            onClick={() => {
              setTab('review')
              setCurrentId(turningPoint.nodeId)
            }}
          >
            <ClassIcon cls={turningPoint.cls} size={18} />
            <span className="turning-point-label">Turning point</span>
            <span className="turning-point-move">
              {moveNumberLabel(turningPoint.ply)} {tree.nodes[turningPoint.nodeId].san}, {withArticle(CLASS_INFO[turningPoint.cls].label.toLowerCase())}
            </span>
            <NavIcon name="next" />
          </button>
        )}
        <div className="summary-cta">
          <button className="btn primary big" onClick={startStepping}>
            Start review
          </button>
        </div>
      </>
    )
  } else {
    summaryBody = (
      <>
        {readyCard}
        <div className="review-options">
          <div className="setting">
            <div className="setting-label">
              Review depth
              <span className="hint">How hard Stockfish looks at each move. Deeper is more exact, and slower.</span>
            </div>
            <Segmented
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
        {gameInfo}
      </>
    )
  }

  // ── Review tab: step through the verdicts ──
  let reviewBody: React.ReactNode
  if (reviewed) {
    reviewBody = (
      <>
        {stepCoach()}
        {explaining && currentReview && node.san ? (
          <ExplainPanel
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
        ) : phone ? null : (
          <>
            <MoveList tree={tree} currentId={node.id} onSelect={setCurrentId} result={result} report={listReport} times={spent} />
            <EvalGraph line={line} evals={review.evals} currentIndex={currentIndex} onSelect={setCurrentId} report={report} height={72} />
          </>
        )}
      </>
    )
  } else if (review.status === 'running') {
    reviewBody = progressCard()
  } else {
    reviewBody = readyCard
  }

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

  // Phones read the engine's lines above the board, where they're next to what they describe.
  const engineOnTop = pinned && tab === 'analysis'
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
    <button className="icon-btn rp-step" onClick={go} disabled={off} aria-label={label} title={`${label} (${key})`}>
      <NavIcon name={name} />
    </button>
  )
  const backAction = backTo ? { label: `Back to the ${backTo}`, go: goBack } : toPlay ? { label: 'Back to Play', go: () => navigate(toPlay) } : null
  // Desktop's Analysis: no panel. The tabs and actions are level with the player above the board, the cards with
  // the board, and the move buttons with the player below it.
  const analysisPanel = () => (
    <div className="an">
      <div className="an-top">
        {backAction && (
          <button className="icon-btn rp-round an-back" onClick={backAction.go} aria-label={backAction.label} title={backAction.label}>
            <NavIcon name="back" />
          </button>
        )}
        <h1 className="sr-only">Analysis</h1>
        <div className="an-tabs" role="tablist" aria-label="Analysis">
          {(['moves', 'openings'] as const).map((v) => (
            <button key={v} role="tab" aria-selected={view === v} className="an-tab" onMouseDown={(e) => e.preventDefault()} onClick={() => setView(v)}>
              {v === 'moves' ? 'Analysis' : 'Openings'}
            </button>
          ))}
        </div>
        <button className="icon-btn rp-round an-end" onClick={() => setShareOpen(true)} disabled={line.length < 2} aria-label="Share game" title="Share game">
          <SolidIcon name="share" />
        </button>
        <button className="icon-btn rp-round" onClick={newBoard} aria-label="New board" title="New board">
          <SolidIcon name="newBoard" />
        </button>
        <button className="icon-btn rp-round" onClick={() => setLoadOpen(true)} aria-label="Load game" title="Load game">
          <SolidIcon name="load" />
        </button>
        <button className="icon-btn rp-round an-nut" onClick={() => setOptionsOpen(true)} aria-label="Settings" title="Settings">
          <Gear />
        </button>
      </div>

      {view === 'moves' ? (
        <div className="an-cards">
          <section className="an-card an-engine" style={{ '--engine-rows': lines } as React.CSSProperties}>
            <div className="an-verdicts">
              {verdictLines ?? (
                <div className="move-verdict">
                  <span className="move-verdict-text">{node.san && side.pending ? <San san={node.san} /> : terminal ? terminal.label : `${turn === 'white' ? 'White' : 'Black'} to move`}</span>
                </div>
              )}
            </div>
            {engineLines}
          </section>
          <section className="an-card an-moves">
            <p className="an-opening" title={openingName}>
              {openingName}
            </p>
            <MoveList tree={tree} currentId={node.id} onSelect={setCurrentId} result={result} report={listReport} times={spent} />
            {variationActions}
          </section>
        </div>
      ) : (
        <div className="an-cards">
          <section className="an-card an-openings">
            <Explorer fen={node.fen} opening={openingName} onPlay={(uci) => playLine([uci], 1)} onPreview={canHover ? setPreview : undefined} />
          </section>
        </div>
      )}

      <div className="an-foot">
        <button className="icon-btn rp-round an-cassie" onClick={() => playItOut(node.fen, orientation)} disabled={!canPlayOut(node.fen)} aria-label="Play it out" title="Play it out: play this position on against Cassie, from the side at the bottom">
          <CassieFace />
        </button>
        <button className="icon-btn rp-round" onClick={flip} aria-label="Flip board" title="Flip board (F)">
          <SolidIcon name="flip" />
        </button>
        <nav className="rp-steps an-end" aria-label="Move navigation">
          {navButton('first', 'First move', '↑', goStart, !node.parentId)}
          {navButton('prev', 'Previous move', '←', goPrev, !node.parentId)}
          <button className="icon-btn rp-step" onClick={() => setPlaying((p) => !p)} disabled={!playing && !node.children.length} aria-label={playing ? 'Pause' : 'Play'} title="Play through (Space)">
            <NavIcon name={playing ? 'pause' : 'play'} />
          </button>
          {navButton('next', 'Next move', '→', goNext, !node.children.length)}
          {navButton('last', 'Last move', '↓', goEnd, !node.children.length)}
        </nav>
      </div>
    </div>
  )

  // The number by the board matches the coach's while stepping, not the live engine's first look.
  const rowScore = tab === 'review' && currentReview ? currentReview.score : engineOn || reviewEval ? score : null

  return (
    <div
      className={`analysis-page${pinned ? ' pinned' : ''}${pinned && explaining ? ' explaining' : ''}${reportPage ? ' report' : ''}${engineOnTop ? ' engine-top' : ''}`}
      style={engineOnTop ? ({ '--engine-rows': lines } as React.CSSProperties) : undefined}
    >
      <PageHeader
        // Desktop has the title and actions in the panel's own header, so the board gets the height.
        phoneOnly
        title={blank ? 'Analysis board' : 'Game review'}
        back={blank ? '/' : '/profile/games'}
        phoneTitle={hasGame ? `${headers.White || 'White'} vs ${headers.Black || 'Black'}` : blank ? 'Analysis board' : 'Game review'}
        phoneSub={hasGame ? [blank ? 'Analysis board' : 'Game review', result?.replace('1/2-1/2', '½–½')].filter(Boolean).join(' · ') : undefined}
      >
        {line.length > 1 && (
          <button className="btn ghost small page-header-action" onClick={() => setShareOpen(true)} title="Share game" aria-label="Share game">
            <svg viewBox="0 0 24 24" aria-hidden>
              <path d="M12 15V4M7 9l5-5 5 5M5 14v6h14v-6" />
            </svg>
            <span className="page-header-label">Share</span>
          </button>
        )}
        {phone && <BoardMenu placement="down" onPlayOut={canPlayOut(node.fen) ? () => playItOut(node.fen, orientation) : undefined} onFlip={flip} onNewBoard={newBoard} onLoadGame={() => setLoadOpen(true)} onSettings={() => setOptionsOpen(true)} />}
      </PageHeader>

      <main
        className={`layout ${boardSize ? 'sized' : ''}`}
        style={boardSize ? ({ '--board-user': `${boardSize}px` } as React.CSSProperties) : undefined}
      >
        <section className="board-column">
          {engineOnTop ? engineLines : pinned && <MoveStrip tree={tree} currentId={node.id} onSelect={setCurrentId} report={listReport} />}
          {player(orientation === 'white' ? 'black' : 'white', pinned && rowScore ? <span className="player-eval">{chipText(rowScore)}</span> : undefined)}
          {phone && <EvalBar horizontal score={score} orientation={orientation} active={engineOn || Boolean(reviewEval)} theme={settings.boardTheme} />}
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
              fen={explainView?.fen ?? node.fen}
              orientation={orientation}
              lastMove={explainView?.lastMove ?? lastMove}
              shapes={shapes}
              theme={settings.boardTheme}
              coordinates={settings.coordinates}
              onMove={playMove}
              annotation={settings.classOnBoard && !explainView ? currentReview?.cls : undefined}
              // Showing an Explain row's own position: look, don't touch.
              locked={Boolean(explainView)}
              ends={ends}
              legendary={steppedForward}
            />
          </div>
          {player(orientation)}
        </section>

          <aside className="panel">
            {banner && <ShareBanner kind={banner} onLoadGame={() => setLoadOpen(true)} onClose={() => setBanner(null)} />}
            {!phone && tab === 'analysis' ? analysisPanel() : <div className="panel-card">
              {!phone && (
                <div className="panel-top">
                  <div className="panel-top-side">
                    {backTo ? (
                      <button className="icon-btn" onClick={goBack} aria-label={`Back to the ${backTo}`} title={`Back to the ${backTo}`}>
                        <svg className="line-icon" viewBox="0 0 24 24" aria-hidden>
                          <path d="M19 12H5M11 6l-6 6 6 6" />
                        </svg>
                      </button>
                    ) : (
                      toPlay && (
                        <button className="icon-btn" onClick={() => navigate(toPlay)} aria-label="Back to Play" title="Back to Play">
                          <svg className="line-icon" viewBox="0 0 24 24" aria-hidden>
                            <path d="M19 12H5M11 6l-6 6 6 6" />
                          </svg>
                        </button>
                      )
                    )}
                  </div>
                  <h1 className="panel-title">
                    <svg className="line-icon panel-title-icon" viewBox="0 0 24 24" aria-hidden>
                      {pageTitle === 'Analysis' ? TAB_ICONS.analysis : TAB_ICONS.review}
                    </svg>
                    {pageTitle}
                  </h1>
                  <div className="panel-top-side end">
                    {canAnalyse && (
                      <button className="icon-btn" onClick={() => setTab('analysis')} aria-label="Analyse it yourself" title="Analyse it yourself">
                        <svg className="line-icon" viewBox="0 0 24 24" aria-hidden>
                          {TAB_ICONS.analysis}
                        </svg>
                      </button>
                    )}
                    <button className="icon-btn" onClick={() => setOptionsOpen(true)} aria-label="Settings" title="Settings">
                      <Gear />
                    </button>
                  </div>
                </div>
              )}
              {phone && !plainBoard && (backTo || canAnalyse) && (
                <header className="panel-header">
                  <ViewNav back={backTo ? capitalise(backTo) : undefined} onBack={goBack} onAnalyse={canAnalyse ? () => setTab('analysis') : undefined} />
                </header>
              )}

              <div className={`panel-body ${tab}`}>
                {tab === 'summary' ? (
                  <>
                    {summaryBody}
                    <nav className="site-links phone-only" aria-label="Site">
                      <a href="/about">About</a>
                      <span aria-hidden>·</span>
                      <a href="/privacy">Privacy</a>
                    </nav>
                  </>
                ) : tab === 'analysis' ? (
                  <>
                    {verdictLines}
                    <Explorer fen={node.fen} onPlay={(uci) => playLine([uci], 1)} onPreview={canHover ? setPreview : undefined} />
                    <MoveList tree={tree} currentId={node.id} onSelect={setCurrentId} result={result} report={listReport} times={spent} />
                    {variationActions}
                  </>
                ) : (
                  reviewBody
                )}
              </div>

              {canNavigateMoves && <nav className="panel-nav" aria-label="Move navigation">
                <button className="ctrl" onClick={goStart} disabled={!node.parentId} aria-label="First move" title="First move (↑)">
                  <NavIcon name="first" />
                </button>
                <button className="ctrl" onClick={goPrev} disabled={!node.parentId} aria-label="Previous move" title="Previous move (←)">
                  <NavIcon name="prev" />
                </button>
                <button
                  className={`ctrl ${playing ? 'active' : ''}`}
                  onClick={() => setPlaying((p) => !p)}
                  disabled={!playing && !node.children.length}
                  aria-label={playing ? 'Pause' : 'Play'}
                  title="Play through (Space)"
                >
                  <NavIcon name={playing ? 'pause' : 'play'} />
                </button>
                <button className="ctrl next" onClick={goNext} disabled={!node.children.length} aria-label="Next move" title="Next move (→)">
                  <NavIcon name="next" />
                </button>
                <button className="ctrl" onClick={goEnd} disabled={!node.children.length} aria-label="Last move" title="Last move (↓)">
                  <NavIcon name="last" />
                </button>
              </nav>}
              {/* Desktop: the board's other actions, quiet at the foot, as on Play. Phones keep them in the
                  header's menu: there the board is sized to fill the height above the move controls. */}
              {!phone && (
                <div className="panel-strip">
                  <button className="icon-btn" onClick={() => setShareOpen(true)} disabled={line.length < 2} aria-label="Share game" title="Share game">
                    <ShareIcon />
                  </button>
                  <button className="icon-btn" onClick={newBoard} aria-label="New board" title="New board">
                    <NewBoardIcon />
                  </button>
                  <button className="icon-btn" onClick={() => setLoadOpen(true)} aria-label="Load game" title="Load game">
                    <LoadIcon />
                  </button>
                  <button className="icon-btn strip-label" onClick={() => playItOut(node.fen, orientation)} disabled={!canPlayOut(node.fen)} title="Play this position on against Cassie, from the side at the bottom">
                    <PuzzleIcon name="playout" />
                    Play it out
                  </button>
                  <button
                    className="icon-btn panel-strip-end"
                    onClick={() => updateSettings({ soundVolume: muted ? DEFAULT_SETTINGS.soundVolume : 0 })}
                    aria-label={muted ? 'Sounds on' : 'Sounds off'}
                    title={muted ? 'Sounds on' : 'Sounds off'}
                  >
                    <SoundIcon muted={muted} />
                  </button>
                  <button className="icon-btn" onClick={flip} aria-label="Flip board" title="Flip board (F)">
                    <FlipIcon />
                  </button>
                </div>
              )}
            </div>}
          </aside>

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
          board={plainBoard}
          // Analysing, it opens on Stockfish's settings; reviewing, on how things look.
          initialTab={tab === 'analysis' ? 'engine' : 'display'}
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


/** "a blunder", "an oversight". */
/** Verdicts Explain tells by what went wrong (the rest, by what the move does). */
const WRONG: readonly MoveClass[] = ['inaccuracy', 'mistake', 'blunder', 'miss']
/** Lines the review saved shorter than this are searched again for Explain. */
const EXPLAIN_PLIES = 6
const NO_EVALS: Record<string, PositionEval> = {}

const withArticle = (word: string) => `${/^[aeiou]/i.test(word) ? 'an' : 'a'} ${word}`

/** The review's way through: back to where you came from on the left, and the board to analyse
 *  yourself on the right. */
const capitalise = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

function ViewNav({ back, onBack, onAnalyse }: { back?: string; onBack: () => void; onAnalyse?: () => void }) {
  return (
    <div className="view-nav">
      {back ? (
        <button className="btn ghost small view-back" onClick={onBack}>
          <NavIcon name="prev" />
          {back}
        </button>
      ) : (
        <span />
      )}
      {onAnalyse && (
        <button className="btn ghost small view-analyse" onClick={onAnalyse}>
          <svg className="line-icon" viewBox="0 0 24 24" aria-hidden>
            {TAB_ICONS.analysis}
          </svg>
          Analyse
        </button>
      )}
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
