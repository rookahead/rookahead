import { Chess } from 'chess.js'
import { useCallback, useEffect, useRef, useState } from 'react'
import { autoThreads, StockfishEngine, type AnalysisResult, type EngineStrength } from '../engine/Engine'
import { backUp, confirmed, type DeepLine } from '../lib/backup'
import { classifyGame } from '../lib/classify'
import { cloudOpening } from '../lib/cloudEval'
import { checkmatedScore, type Color } from '../lib/evaluation'
import { askAhead, withFound } from '../lib/hardToFind'
import type { MoveNode } from '../lib/tree'
import type { Score } from '../lib/uci'

/** Engine verdict for one position at a fixed depth, as used by the game review. */
export interface PositionEval {
  score: Score
  bestMove: string | null
  pv: string[]
  depth: number
  /** Score of the second-best move (the review runs MultiPV 2, for "great move" detection). */
  second?: Score
  /** The second-best move itself. */
  secondMove?: string
  /** From Lichess's cloud evals (cloudEval.ts) rather than the review's own search. */
  cloud?: boolean
  /** How many in a hundred would find the Brilliant move played here (hardToFind.ts). */
  found?: { uci: string; by: number }
}

export interface TerminalState {
  score: Score
  label: 'Checkmate' | 'Stalemate' | 'Draw'
}

/** Game-over positions are decided by the rules, not the engine. */
export function terminalState(fen: string): TerminalState | null {
  const chess = new Chess(fen)
  if (chess.isCheckmate()) return { score: checkmatedScore(chess.turn() === 'w' ? 'white' : 'black'), label: 'Checkmate' }
  if (chess.isStalemate()) return { score: { type: 'cp', value: 0 }, label: 'Stalemate' }
  if (chess.isDraw()) return { score: { type: 'cp', value: 0 }, label: 'Draw' }
  return null
}

function legalMoveCount(fen: string) {
  return new Chess(fen).moves().length
}

/** Calls `fn` at most once per animation frame with the latest value. */
function useFrameThrottle<T>(fn: (value: T) => void) {
  const pending = useRef<{ value: T } | null>(null)
  const frame = useRef<number | null>(null)
  const latestFn = useRef(fn)
  useEffect(() => {
    latestFn.current = fn
  })
  useEffect(() => () => void (frame.current !== null && cancelAnimationFrame(frame.current)), [])
  return useCallback((value: T) => {
    pending.current = { value }
    if (frame.current !== null) return
    frame.current = requestAnimationFrame(() => {
      frame.current = null
      if (pending.current) latestFn.current(pending.current.value)
      pending.current = null
    })
  }, [])
}

interface LiveOptions {
  engine: StockfishEngine | null
  ready: boolean
  fen: string
  enabled: boolean
  multiPv: number
  depth: number
  /** Live analysis pauses while a full review is using the engine. */
  paused: boolean
}

const SEARCH_DELAY_MS = 120

/** Continuous analysis of the position on the board, with a per-position cache. */
export function useLiveAnalysis({ engine, ready, fen, enabled, multiPv, depth, paused }: LiveOptions) {
  const cache = useRef(new Map<string, AnalysisResult>())
  const [result, setResult] = useState<AnalysisResult | null>(null)
  const [searching, setSearching] = useState(false)
  const publish = useFrameThrottle<AnalysisResult>((r) => {
    if (r.fen === fen) setResult(r)
  })

  useEffect(() => {
    const cached = cache.current.get(fen)
    // Show whatever we already know about this position straight away.
    setResult(cached ?? null)

    if (!engine || !ready || !enabled || paused || terminalState(fen)) {
      setSearching(false)
      return
    }
    const wanted = Math.min(multiPv, legalMoveCount(fen))
    if (cached && cached.depth >= depth && cached.lines.length >= wanted) {
      setSearching(false)
      return
    }

    let cancelled = false
    const controller = new AbortController()
    setSearching(true)
    const remember = (r: AnalysisResult) => {
      const prev = cache.current.get(r.fen)
      if (!prev || r.depth >= prev.depth || r.lines.length > prev.lines.length) cache.current.set(r.fen, r)
    }
    // Wait a beat before searching: clicking quickly through a game would otherwise start (and stop) a search
    // on every position, and each one's first lines re-draw the page.
    const start = setTimeout(() => {
      void engine
        .analyze({
          fen,
          multiPv: wanted,
          depth,
          threads: engine.liveThreads,
          signal: controller.signal,
          onUpdate: (r) => {
            if (cancelled) return
            remember(r)
            publish(r)
          },
        })
        .then((r) => {
          if (cancelled) return
          if (r) {
            remember(r)
            setResult(r)
          }
          setSearching(false)
        })
    }, SEARCH_DELAY_MS)
    return () => {
      cancelled = true
      clearTimeout(start)
      controller.abort()
    }
  }, [engine, ready, fen, enabled, multiPv, depth, paused, publish])

  return { result: result?.fen === fen ? result : null, searching }
}

interface ReviewOptions {
  engine: StockfishEngine | null
  ready: boolean
  depth: number
  strength: EngineStrength
  /** Take the opening's evals from Lichess's cloud where it has them. */
  cloud: boolean
}

export interface ReviewState {
  status: 'idle' | 'running' | 'done'
  /** Number of main-line positions analysed so far. */
  progress: number
  total: number
  /** Results keyed by FEN. */
  evals: Record<string, PositionEval>
  /**
   * After the first pass: the positions being searched deeper (backup.ts), so far and in all, when the
   * double-checks began and when the last one finished (ms), for a time-left estimate.
   */
  checking?: { done: number; total: number; since: number; at?: number }
  /** When the engine began, and when the last position came in (ms), for the first pass's time left. */
  began?: number
  at?: number
  /**
   * How far the review has got, 0 to 1, for a progress bar: every move searched takes the first 80%,
   * the double-checks the rest. It never goes back, though a later round of double-checks adds to their total.
   */
  share?: number
}

/** How long the double-checks take next to the first pass: 1.2 and 3.2 times as long in the games timed. */
const CHECKS_PER_SEARCH = 2
/** Fewer positions (or double-checks: the slowest go first) than this say too little about the rest. */
const ENOUGH_SEARCHED = 5
const ENOUGH_CHECKED = 4

/**
 * About when a review will be done (ms). The first pass goes by its own pace with room for the double-checks,
 * which then go by theirs once a few are done. Null before there's enough to go by.
 */
export function reviewDoneAt({ progress, total, began, at, checking }: Omit<ReviewState, 'status' | 'evals'>): number | null {
  if (!began || !at) return null
  if (!checking) return progress < ENOUGH_SEARCHED ? null : began + ((at - began) / progress) * total * (1 + CHECKS_PER_SEARCH)
  if (checking.at && checking.done >= ENOUGH_CHECKED) return checking.at + ((checking.at - checking.since) / checking.done) * (checking.total - checking.done)
  return checking.since + (checking.since - began) * CHECKS_PER_SEARCH
}

/** The time left as the coach says it ("About 40 seconds left."). One double-check can take far longer than the rest. */
export function timeLeft(ms: number): string {
  const seconds = ms / 1000
  if (seconds < -5) return 'Still on a tricky position.'
  if (seconds < 10) return 'Almost done.'
  if (seconds <= 50) return `About ${Math.ceil(seconds / 10) * 10} seconds left.`
  if (seconds < 90) return 'About a minute left.'
  return `About ${Math.round(seconds / 60)} minutes left.`
}

/** How far a new estimate has to be from the one being counted down to before it takes over (ms). */
const ESTIMATE_SLACK = 12_000

/** A running review's time left, in the coach's words, counted down steadily. Null until there's enough to go by. */
export function useTimeLeft(review: ReviewState): string | null {
  const latest = useRef(review)
  useEffect(() => {
    latest.current = review
  }, [review])
  const [words, setWords] = useState<string | null>(null)
  const running = review.status === 'running'
  useEffect(() => {
    if (!running) return
    let doneAt: number | null = null
    const timer = setInterval(() => {
      const estimate = reviewDoneAt(latest.current)
      if (estimate === null) return
      if (doneAt === null || Math.abs(estimate - doneAt) > ESTIMATE_SLACK) doneAt = estimate
      setWords(timeLeft(doneAt - Date.now()))
    }, 1000)
    return () => {
      clearInterval(timer)
      setWords(null)
    }
  }, [running])
  return words
}

/** `state` with its progress share brought up to date (never lower than before). */
function withShare(state: ReviewState): ReviewState {
  const { checking } = state
  const share = checking ? 0.8 + 0.2 * (checking.done / Math.max(checking.total, 1)) : 0.8 * (state.progress / Math.max(state.total, 1))
  return { ...state, share: Math.max(state.share ?? 0, share) }
}

/**
 * Per-position node cap for a review, so one hard position can't hold up the whole game.
 * Nodes rather than time, so a busy CPU can't cut a search short and change the verdict.
 * At depth 16 positions from real games need ~0.3M nodes (median), a few over 2M.
 */
export function reviewNodeCap(depth: number) {
  return depth <= 12 ? 1_000_000 : depth <= 16 ? 5_000_000 : 20_000_000
}

/** Every review search uses the same hash size, whichever engine runs it: the size changes the result. */
const REVIEW_HASH_MB = 32

/** The most engines a review runs at once: past this, more only fight over the same cores. */
const MOST_REVIEW_ENGINES = 8

/**
 * How many extra engines to start for a review. Fixed-depth searches finish far
 * sooner on several single-threaded engines than on one multi-threaded one
 * (benchmarked: 3×1 thread is ~10× faster than 1×11 threads in WASM), but each
 * full engine costs ~600 MB, so stay modest. Lite engines are small: a desktop
 * reviewing by hand (`strength` given) can run as many as it has threads to spare.
 * Batches leave `strength` out: they run threaded engines, which reserve 2 GB each.
 */
export function extraReviewEngines(strength?: EngineStrength): number {
  const cores = navigator.hardwareConcurrency || 4
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory
  if (memory !== undefined && memory < 4) return 0
  const roomy = memory === undefined || memory >= 8
  if (strength === 'lite' && roomy && !globalThis.matchMedia?.('(pointer: coarse)').matches) return Math.min(autoThreads(), MOST_REVIEW_ENGINES) - 1
  if (cores >= 6 && roomy) return 2
  return cores >= 4 ? 1 : 0
}

/**
 * One position as the review sees it: a fresh single-thread search of a fixed size, to a fixed
 * depth or node count, so the same position gets the same verdict on every run. `movetime` (ms) ends it sooner on a
 * slow device, for a game that's waiting on it: never in a review.
 */
export async function reviewSearch(eng: StockfishEngine, fen: string, depth: number, signal: AbortSignal, live: () => boolean, movetime?: number): Promise<PositionEval | undefined> {
  const terminal = terminalState(fen)
  if (terminal) return { score: terminal.score, bestMove: null, pv: [], depth }
  // A search can be bumped (or its worker restarted); retry a couple of times before skipping.
  for (let attempt = 0; attempt < 3 && live(); attempt++) {
    const result = await eng.analyze({
      fen,
      multiPv: Math.min(2, legalMoveCount(fen)),
      depth,
      nodes: reviewNodeCap(depth),
      movetime,
      threads: 1,
      hashMb: REVIEW_HASH_MB,
      fresh: true,
      signal,
    })
    const [top, second] = result?.lines ?? []
    // A search cut short (a computer that slept, a page the browser paused) would change the verdict.
    if (top && !result!.cutShort) return { score: top.score, bestMove: result!.bestMove, pv: top.pv, depth: top.depth, second: second?.score, secondMove: second?.pv[0] }
  }
  return undefined
}

/** How much deeper than the review a position is searched when the game's continuation disagrees with it. */
export const DEEPER = 4

/** At most this many deeper searches per review, so a game of sacrifices can't hold it up for long. */
const DEEP_BUDGET = 24

/** How far a position is searched before the move played there is called Brilliant, however deep the review: to this depth or this many nodes. */
const SURE_DEPTH = 24
const SURE_NODES = 5_000_000

/** How long a review waits for Lichess's cloud (from its start) when the engine is done first. */
const CLOUD_WAIT_MS = 20_000

/** A deeper look at one position for the back-up: its three best lines, same engine set-up as the review. */
async function deepSearch(eng: StockfishEngine, fen: string, depth: number, signal: AbortSignal, live: () => boolean, nodes = reviewNodeCap(depth)): Promise<DeepLine[] | undefined> {
  for (let attempt = 0; attempt < 3 && live(); attempt++) {
    const result = await eng.analyze({
      fen,
      multiPv: Math.min(3, legalMoveCount(fen)),
      depth,
      nodes,
      threads: 1,
      hashMb: REVIEW_HASH_MB,
      fresh: true,
      signal,
    })
    if (result?.lines.length && !result.cutShort) return result.lines.filter((l) => l.pv.length).map((l) => ({ move: l.pv[0], score: l.score, pv: l.pv }))
  }
  return undefined
}

/** The deepest a review searches. Anything deeper is the cloud's: older saved reviews carry it for every position. */
const MAX_REVIEW_DEPTH = 20

/** The depth a finished review ran at: most positions reach it exactly (the rest hit the node cap first). */
export function depthOfReview(evals: Record<string, PositionEval>): number | null {
  const tally = new Map<number, number>()
  for (const e of Object.values(evals)) if (e.pv.length && !e.cloud && e.depth <= MAX_REVIEW_DEPTH) tally.set(e.depth, (tally.get(e.depth) ?? 0) + 1)
  let best: number | null = null
  for (const [d, n] of tally) if (best === null || n > tally.get(best)! || (n === tally.get(best) && d > best)) best = d
  return best
}

/** A short-lived engine for a review: one thread, the same search as the main engine's. */
export const reviewEngine = (strength: EngineStrength, { singleThreaded = true } = {}) => new StockfishEngine(strength, { threads: 1, hashMb: REVIEW_HASH_MB, singleThreaded })

interface SearchOptions {
  depth: number
  cloud: boolean
  signal: AbortSignal
  /** False once this run has been cancelled or replaced. */
  live: () => boolean
  /** Waited on before each search: a run that shares the device can give way to whatever needs it more. */
  hold?: () => Promise<void> | undefined
}

/**
 * Analyses every main-line position at a fixed depth, then double-checks the ones the game's continuation
 * disagrees with. Positions are handed out in order from one queue to every engine in `engines`. `update`
 * hears the state as it goes. The final evals, or null if the run stopped being live.
 */
export async function searchGame(
  line: MoveNode[],
  engines: StockfishEngine[],
  { depth, cloud, signal, live, hold }: SearchOptions,
  update: (change: (state: ReviewState) => ReviewState) => void,
): Promise<Record<string, PositionEval> | null> {
  const evals: Record<string, PositionEval> = {}
  const deep: Record<string, DeepLine[]> = {}
  // How long each position's own search took. The deeper searches go slowest first, so the last
  // one to finish isn't a long one running alone while the other engines sit idle.
  const took = new Map<string, number>()

  /** Hands `fens` out from one queue to every engine that loaded. */
  const pool = async (fens: string[], each: (eng: StockfishEngine, fen: string) => Promise<void>) => {
    let next = 0
    const work = async (eng: StockfishEngine) => {
      try {
        await eng.ready
      } catch {
        return // A helper that fails to load just doesn't take part.
      }
      while (live() && next < fens.length) {
        await hold?.()
        if (live() && next < fens.length) await each(eng, fens[next++])
      }
    }
    await Promise.all(engines.map(work))
  }

  // Every position is counted once, whichever of the cloud and the engine gets to it first.
  const done = new Set<string>()
  const found = (fen: string, entry: PositionEval | undefined) => {
    const first = !done.has(fen)
    done.add(fen)
    if (entry) evals[fen] = entry
    update((s) => withShare({ ...s, progress: s.progress + (first ? 1 : 0), at: Date.now(), evals: entry ? { ...s.evals, [fen]: entry } : s.evals }))
  }

  // The opening from Lichess's cloud (searched far deeper than a review can) and the engine at the
  // same time: the cloud from the start, the engine from the end, until they meet.
  const started = Date.now()
  const cloudCtrl = new AbortController()
  signal.addEventListener('abort', () => cloudCtrl.abort())
  const fromCloud = cloud
    ? cloudOpening(
        line.map((n) => n.fen),
        cloudCtrl.signal,
        (fen, entry) => live() && found(fen, entry),
      )
    : null
  await pool(
    line.map((n) => n.fen).reverse(),
    async (eng, fen) => {
      if (done.has(fen)) return
      const began = performance.now()
      const entry = await reviewSearch(eng, fen, depth, signal, live)
      took.set(fen, performance.now() - began)
      // The cloud's eval, if it came meanwhile, is the deeper one.
      if (live() && !evals[fen]?.cloud) found(fen, entry)
    },
  )
  // The cloud's evals are deeper: give it a little longer to replace the engine's, then go on without it.
  const left = CLOUD_WAIT_MS - (Date.now() - started)
  if (fromCloud && left > 0) await Promise.race([fromCloud, new Promise((wait) => setTimeout(wait, left))])
  cloudCtrl.abort()
  await fromCloud
  if (!live()) return null
  // Then the back-up: wherever the game's continuation disagrees with a position's own search,
  // that position is searched deeper, until nothing new disagrees or the budget runs out.
  askAhead(line, evals)
  let spent = 0
  while (live() && spent < DEEP_BUDGET) {
    const todo = backUp(line, evals, deep).need.slice(0, DEEP_BUDGET - spent).sort((a, b) => (took.get(b) ?? 0) - (took.get(a) ?? 0))
    if (!todo.length) break
    spent += todo.length
    // One count across the rounds: a later round adds to the total, never starts again from 0.
    update((s) => withShare({ ...s, checking: { done: s.checking?.done ?? 0, total: spent, since: s.checking?.since ?? Date.now(), at: s.checking?.at } }))
    await pool(todo, async (eng, fen) => {
      const lines = await deepSearch(eng, fen, depth + DEEPER, signal, live)
      if (!live()) return
      // A search that failed is asked for again next round, within the budget.
      if (lines) deep[fen] = lines
      update((s) => withShare({ ...s, checking: s.checking && { ...s.checking, done: s.checking.done + 1, at: Date.now() } }))
    })
  }
  if (!live()) return null
  // Then a longer look at each Brilliant move: one that only looks best at this depth shouldn't be. The cloud's evals are deeper already.
  const backed = backUp(line, evals, deep).evals
  askAhead(line, backed)
  const { moves } = classifyGame(line, backed)
  const sacrifices = line.slice(1).flatMap((n, i) => (moves[n.id]?.cls === 'brilliant' && !backed[line[i].fen].cloud ? [{ fen: line[i].fen, uci: n.uci!, color: moves[n.id].color }] : []))
  if (sacrifices.length) {
    update((s) => withShare({ ...s, checking: { done: s.checking?.done ?? 0, total: spent + sacrifices.length, since: s.checking?.since ?? Date.now(), at: s.checking?.at } }))
    await pool(sacrifices.map((s) => s.fen), async (eng, fen) => {
      const lines = await deepSearch(eng, fen, Math.max(SURE_DEPTH, depth + DEEPER), signal, live, Math.max(SURE_NODES, reviewNodeCap(depth)))
      if (!live()) return
      const { uci, color } = sacrifices.find((s) => s.fen === fen)!
      if (lines) backed[fen] = confirmed(backed[fen], uci, lines, color)
      update((s) => withShare({ ...s, checking: s.checking && { ...s.checking, done: s.checking.done + 1, at: Date.now() } }))
    })
  }
  if (!live()) return null
  // Last, how hard they were to find, so a verdict never changes once it's shown.
  const final = await withFound(line, backed)
  return live() ? final.evals : null
}

/** The game review on the page: the main engine plus a few short-lived helpers shut down when the review ends. */
export function useGameReview({ engine, ready, depth, strength, cloud }: ReviewOptions) {
  const [state, setState] = useState<ReviewState>({ status: 'idle', progress: 0, total: 0, evals: {} })
  const runId = useRef(0)
  const controller = useRef<AbortController | null>(null)

  const abortRun = () => {
    runId.current++
    controller.current?.abort()
    controller.current = null
  }

  const cancel = useCallback(() => {
    abortRun()
    setState((s) => (s.status === 'running' ? { ...s, status: 'idle' } : s))
  }, [])

  const reset = useCallback(() => {
    abortRun()
    setState({ status: 'idle', progress: 0, total: 0, evals: {} })
  }, [])

  // A new engine (strength changed) can't continue a half-finished run.
  useEffect(() => cancel, [engine, cancel])

  /** Restore results saved from an earlier session. */
  const hydrate = useCallback((evals: Record<string, PositionEval>) => {
    const total = Object.keys(evals).length
    setState({ status: 'done', progress: total, total, evals })
  }, [])

  const start = useCallback(
    async (line: MoveNode[]) => {
      if (!engine || !ready) return
      abortRun()
      const id = runId.current
      const ctrl = new AbortController()
      controller.current = ctrl
      setState({ status: 'running', progress: 0, total: line.length, evals: {}, began: Date.now() })

      // Helpers search on one thread anyway, so they use the build without shared memory: the threaded
      // one reserves 2 GB apiece up front, more than phones will give a page.
      const helpers = Array.from({ length: Math.min(extraReviewEngines(strength), line.length - 1) }, () => reviewEngine(strength))
      const live = () => runId.current === id
      try {
        const evals = await searchGame(line, [engine, ...helpers], { depth, cloud, signal: ctrl.signal, live }, setState)
        if (evals) setState((s) => ({ ...s, status: 'done', progress: line.length, checking: undefined, evals }))
      } finally {
        helpers.forEach((h) => h.terminate())
      }
    },
    [engine, ready, depth, strength, cloud],
  )

  return { review: state, startReview: start, cancelReview: cancel, resetReview: reset, hydrateReview: hydrate }
}

export type { Color }

interface SideLineOptions {
  engine: StockfishEngine | null
  ready: boolean
  /** The positions the review already has. */
  evals: Record<string, PositionEval>
  /** Positions to grade moves into: the side line on the board, from where it leaves the game. */
  fens: string[]
  depth: number
  enabled: boolean
}

/**
 * Moves tried off the main line get the same verdicts as the game's own: their positions are
 * searched exactly as the review searches, one at a time on the main engine (live analysis
 * pauses meanwhile). Results are kept, keyed by FEN, until the review is reset.
 */
export function useSideLineReview({ engine, ready, evals, fens, depth, enabled }: SideLineOptions) {
  const [extra, setExtra] = useState<Record<string, PositionEval>>({})
  const [pending, setPending] = useState(false)
  // Positions the engine couldn't finish: without them what's waiting would wait for ever.
  const [gaveUp, setGaveUp] = useState<ReadonlySet<string>>(() => new Set())
  const missing = enabled ? fens.filter((f) => !evals[f] && !extra[f] && !gaveUp.has(f)) : []
  const wanted = missing.join(',')

  // A new game or review starts over (positions repeat between games, but the depth may not).
  useEffect(() => {
    setExtra({})
    setGaveUp(new Set())
  }, [evals, depth])

  useEffect(() => {
    if (!engine || !ready || !wanted) {
      setPending(false)
      return
    }
    let cancelled = false
    const controller = new AbortController()
    setPending(true)
    void (async () => {
      for (const fen of wanted.split(',')) {
        const entry = await reviewSearch(engine, fen, depth, controller.signal, () => !cancelled)
        if (cancelled) return
        if (entry) setExtra((x) => ({ ...x, [fen]: entry }))
        else setGaveUp((g) => new Set(g).add(fen))
      }
      if (!cancelled) setPending(false)
    })()
    return () => {
      cancelled = true
      controller.abort()
    }
  }, [engine, ready, wanted, depth])

  return { evals: extra, pending: pending || missing.length > 0 }
}
