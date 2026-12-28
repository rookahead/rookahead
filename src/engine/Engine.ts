import { toWhitePov, type Color } from '../lib/evaluation'
import { parseBestMove, parseInfo, type Score } from '../lib/uci'

// A thin, promise-based wrapper around the Stockfish web worker.
//
// The engine can only run one search at a time, so requests go through a
// single "next up" slot: asking for a new analysis while one is running stops
// the current search, and a request still waiting in the slot is dropped
// (resolved with null) when a newer one replaces it. That's exactly what live
// analysis wants when you click through moves quickly, and a sequential caller
// (the game review) that awaits each search never notices.
//
// A watchdog guards against the worker wedging: a search that goes silent is
// stopped, and if the engine doesn't answer the stop, the worker is replaced.
// A hard position can keep a working engine quiet for longer than that, so a
// search with a node cap (which ends by itself) is first asked if it's there.

export type EngineStrength = 'full' | 'lite'

export interface EngineLine {
  multipv: number
  depth: number
  /** Always from White's point of view. */
  score: Score
  /** Win/draw/loss per mille, from White's point of view. */
  wdl?: [number, number, number]
  pv: string[]
}

export interface AnalysisResult {
  fen: string
  depth: number
  lines: EngineLine[]
  bestMove: string | null
  nodes?: number
  nps?: number
  /** The watchdog ended this search: it's only as far as it got, not what its limits would have found. */
  cutShort?: boolean
}

export interface AnalyzeRequest {
  fen: string
  multiPv: number
  depth?: number
  /** Time cap in ms; combined with `depth`, the search ends at whichever is reached first. */
  movetime?: number
  /** Node cap: like `movetime`, but the same on every machine and under any load. */
  nodes?: number
  /**
   * Forget everything from earlier searches first. With one thread and a depth or node
   * limit, the result is then the same every time.
   */
  fresh?: boolean
  /** Threads for this search (default: the engine's full allowance). */
  threads?: number
  /** Hash table size for this search (default: the engine's own). The size changes the result. */
  hashMb?: number
  /**
   * Play weaker (the computer opponent): `elo` uses Stockfish's Elo limiter (≥ 1320), `skill` its
   * Skill Level 0–20. Searches without it run at full strength.
   */
  strength?: { skill?: number; elo?: number }
  onUpdate?: (result: AnalysisResult) => void
  /** Aborting stops this search (or drops it if it hasn't started) without touching others. */
  signal?: AbortSignal
}

export interface EngineStatus {
  state: 'loading' | 'ready' | 'error'
  /** Download progress of the network file, 0–1, while loading. */
  progress?: number
  name?: string
  threads: number
  multiThreaded: boolean
  error?: string
  /** How many times the watchdog had to replace a stuck worker. */
  restarts: number
}

/** A search that prints nothing for this long is considered stuck and is stopped. */
export const SILENCE_TIMEOUT_MS = 20_000
/** A search with a node cap that's quiet this long is asked (`isready`) whether it's still working. */
export const ASK_AFTER_MS = 5_000
/** It's stopped if it hasn't answered by now: as long after it went quiet as any other search. */
const ANSWER_TIMEOUT_MS = SILENCE_TIMEOUT_MS - ASK_AFTER_MS
/** Even one that answers is stopped after this long with nothing else to say. */
export const BUSY_TIMEOUT_MS = 240_000
/** If `stop` isn't answered with `bestmove` within this time, the worker is replaced. */
export const STOP_TIMEOUT_MS = 5_000

interface Job extends AnalyzeRequest {
  resolve: (result: AnalysisResult | null) => void
  result: AnalysisResult
  turn: Color
}

// Set localStorage "rookahead.debug" to log every UCI line to the console.
const DEBUG = (() => {
  try {
    return typeof localStorage !== 'undefined' && Boolean(localStorage.getItem('rookahead.debug'))
  } catch {
    return false
  }
})()

/** The public web build ships only the Lite network: the Full one (~100 MB) is too big for the host. */
export const FULL_ENGINE_AVAILABLE = import.meta.env.VITE_LITE_ONLY !== 'true'

export function engineFile(strength: EngineStrength, multiThreaded: boolean) {
  const base = `${import.meta.env.BASE_URL}engine/stockfish-19`
  return `${base}${strength === 'lite' ? '-lite' : ''}${multiThreaded ? '' : '-single'}.js`
}

/**
 * Threads for "Auto": two thirds of the cores. Taking all but one starves the browser's own
 * rendering, and the board drops frames while the engine runs (measured on 12 cores: 0 dropped
 * frames at 8 threads, dozens at 11, for ~10% fewer nodes per second).
 */
export function autoThreads() {
  const cores = navigator.hardwareConcurrency || 4
  return Math.max(1, cores - Math.ceil(cores / 3))
}

/**
 * Threads for live analysis on "Auto", on a phone or tablet. Few of their cores are
 * fast, and the page needs one: at two thirds of them, taps took twice as long to show and the page froze for up to
 * a second and a half in eight, for no more depth (measured at 5 threads and 3, on 8 cores and on 4). Reviews run
 * engines of one thread each, so this isn't about them.
 */
const TOUCH_LIVE_THREADS = 3

/** Threads live analysis uses on "Auto". */
export const autoLiveThreads = () => (globalThis.matchMedia?.('(pointer: coarse)').matches ? Math.min(TOUCH_LIVE_THREADS, autoThreads()) : autoThreads())

/**
 * The engine's hash table (MB) when it isn't told a size. An iPhone reloads a page that takes too much memory, so
 * a phone or tablet gets as much as a review uses, and no more: the engine never gives back what it once took.
 */
const autoHashMb = () => (globalThis.matchMedia?.('(pointer: coarse)').matches ? 32 : 128)

export class StockfishEngine {
  ready: Promise<void>
  status: EngineStatus
  /** How many threads live analysis uses; undefined: all of them. */
  readonly liveThreads: number | undefined

  private worker!: Worker
  private current: Job | null = null
  private queued: Job | null = null
  private stopping = false
  private multiPv = 1
  private listeners = new Set<(status: EngineStatus) => void>()
  private waiters: { match: (line: string) => boolean; resolve: () => void }[] = []
  private lastOutputAt = 0
  /** When the search itself last said something: an answer to `isready` is output, but isn't this. */
  private lastInfoAt = 0
  /** When a quiet search was asked if it's there; 0 once anything comes back. */
  private askedAt = 0
  private stopSentAt = 0
  private watchdog: ReturnType<typeof setInterval>
  private readonly strength: EngineStrength
  private readonly hashMb: number
  private activeThreads = 0
  private activeHashMb = 0
  /** Strength options as last sent; a new worker starts at full strength. */
  private activeLimit = false
  private activeElo: number | null = null
  private activeSkill = 20

  /** `singleThreaded` picks the build without shared memory even where threads are available. */
  constructor(strength: EngineStrength, opts: { hashMb?: number; threads?: number; singleThreaded?: boolean } = {}) {
    const multiThreaded = !opts.singleThreaded && typeof crossOriginIsolated !== 'undefined' && crossOriginIsolated
    const threads = multiThreaded ? Math.max(1, Math.min(opts.threads ?? autoThreads(), 32)) : 1
    this.liveThreads = opts.threads === undefined ? autoLiveThreads() : undefined
    this.strength = strength
    this.hashMb = opts.hashMb ?? autoHashMb()
    this.status = { state: 'loading', threads, multiThreaded, progress: 0, restarts: 0 }
    this.ready = this.spawn()
    this.ready.catch(() => {}) // A failure shows in the status.
    this.watchdog = setInterval(() => this.checkHealth(), 1000)
  }

  private spawn(): Promise<void> {
    const worker = new Worker(engineFile(this.strength, this.status.multiThreaded))
    this.worker = worker
    this.multiPv = 1
    this.activeThreads = 0
    this.waiters = []
    // Ignore anything a replaced worker still manages to send.
    worker.onmessage = (e) => this.worker === worker && this.onMessage(e.data)
    return new Promise<void>((resolve, reject) => {
      worker.onerror = (e) => {
        if (this.worker !== worker) return
        // The threaded build reserves 2 GB of shared memory up front, which Safari on phones often
        // refuses ("RangeError: Out of memory"). The single-threaded build grows as it needs.
        if (this.status.state === 'loading' && this.status.multiThreaded) {
          console.warn('[engine] threaded build failed to load; using the single-threaded one', e.message)
          worker.terminate()
          this.setStatus({ multiThreaded: false, threads: 1 })
          this.spawn().then(resolve, reject)
          return
        }
        const error = e.message || 'The engine failed to load.'
        this.setStatus({ state: 'error', error })
        reject(new Error(error))
      }
      this.init().then(resolve, (err) => {
        this.setStatus({ state: 'error', error: String(err) })
        reject(err)
      })
    })
  }

  subscribe(fn: (status: EngineStatus) => void) {
    this.listeners.add(fn)
    return () => void this.listeners.delete(fn)
  }

  /** Analyse a position. Resolves with the final result, or null if superseded before starting. */
  analyze(request: AnalyzeRequest): Promise<AnalysisResult | null> {
    return new Promise((resolve) => {
      if (request.signal?.aborted) return resolve(null)
      const turn: Color = request.fen.split(' ')[1] === 'b' ? 'black' : 'white'
      const job: Job = { ...request, resolve, turn, result: { fen: request.fen, depth: 0, lines: [], bestMove: null } }
      request.signal?.addEventListener('abort', () => this.cancel(job), { once: true })
      this.queued?.resolve(null)
      this.queued = job
      if (this.current) this.stopCurrent()
      else void this.ready.then(() => this.startNext(), () => {})
    })
  }

  /** Stop whatever is running and drop anything waiting. */
  stop() {
    this.queued?.resolve(null)
    this.queued = null
    if (this.current) this.stopCurrent()
  }

  private cancel(job: Job) {
    if (this.queued === job) {
      this.queued = null
      job.resolve(null)
    } else if (this.current === job) {
      this.stopCurrent()
    }
  }

  terminate() {
    this.stop()
    clearInterval(this.watchdog)
    this.worker.terminate()
    this.listeners.clear()
  }

  private checkHealth() {
    if (!this.current) return
    const now = Date.now()
    if (this.stopping) {
      if (now - this.stopSentAt > STOP_TIMEOUT_MS) this.restart()
    } else if (this.isStuck(this.current, now)) {
      console.warn('[engine] search went silent; stopping it')
      this.current.result = { ...this.current.result, cutShort: true }
      this.stopCurrent()
    }
  }

  private isStuck(job: Job, now: number): boolean {
    const quiet = now - this.lastOutputAt
    if (!job.nodes) return quiet > SILENCE_TIMEOUT_MS
    if (now - this.lastInfoAt > BUSY_TIMEOUT_MS) return true
    if (quiet <= ASK_AFTER_MS) return false
    // A review would start a cut search again from nothing, to be cut again at the same place. Both builds answer
    // while they search, and it doesn't change what they find. Always asked first, however long it's been: a
    // hidden tab's timers, and so these checks, can be a minute apart.
    if (this.askedAt) return now - this.askedAt > ANSWER_TIMEOUT_MS
    this.askedAt = now
    this.send('isready')
    return false
  }

  /** Replace a wedged worker. The stuck search resolves with whatever it had found. */
  private restart() {
    console.warn('[engine] worker did not respond to stop; restarting it')
    const job = this.current
    this.current = null
    this.stopping = false
    this.worker.terminate()
    this.setStatus({ state: 'loading', restarts: this.status.restarts + 1 })
    job?.resolve(job.result.lines.length ? job.result : null)
    this.ready = this.spawn()
    void this.ready.then(() => this.startNext(), () => {})
  }

  private async init() {
    // One thread to start with; startNext adds the rest with the first search that wants them. Started on all of
    // them, the engine froze for good if its first search took them away again (grading a move uses one) before
    // their workers had loaded over the network. Once a search has run on them, going back to one is fine.
    this.activeThreads = 1
    // The worker can stream download progress of its ~100MB network file.
    this.send('setoption name CanOutputEngineDownloadProgress')
    this.send('uci')
    await this.waitFor((l) => l === 'uciok')
    this.send('setoption name Threads value 1')
    this.send(`setoption name Hash value ${this.hashMb}`)
    this.activeHashMb = this.hashMb
    this.activeLimit = false
    this.activeElo = null
    this.activeSkill = 20
    this.send('setoption name UCI_ShowWDL value true')
    this.send('isready')
    await this.waitFor((l) => l === 'readyok')
    this.setStatus({ state: 'ready', progress: 1 })
  }

  private startNext() {
    if (this.current || !this.queued || this.status.state !== 'ready') return
    const job = this.queued
    this.queued = null
    this.current = job
    this.stopping = false
    this.lastOutputAt = this.lastInfoAt = Date.now()
    this.askedAt = 0
    const threads = Math.min(job.threads ?? this.status.threads, this.status.threads)
    if (threads !== this.activeThreads) {
      this.activeThreads = threads
      this.send(`setoption name Threads value ${threads}`)
    }
    const hashMb = job.hashMb ?? this.hashMb
    if (hashMb !== this.activeHashMb) {
      this.activeHashMb = hashMb
      this.send(`setoption name Hash value ${hashMb}`)
    }
    if (job.multiPv !== this.multiPv) {
      this.multiPv = job.multiPv
      this.send(`setoption name MultiPV value ${job.multiPv}`)
    }
    const limit = job.strength?.elo !== undefined
    if (limit !== this.activeLimit) {
      this.activeLimit = limit
      this.send(`setoption name UCI_LimitStrength value ${limit}`)
    }
    if (limit && job.strength!.elo !== this.activeElo) {
      this.activeElo = job.strength!.elo!
      this.send(`setoption name UCI_Elo value ${this.activeElo}`)
    }
    const skill = job.strength?.skill ?? 20
    if (skill !== this.activeSkill) {
      this.activeSkill = skill
      this.send(`setoption name Skill Level value ${skill}`)
    }
    if (job.fresh) this.send('ucinewgame')
    this.send(`position fen ${job.fen}`)
    // With several limits set, Stockfish stops at whichever comes first.
    const limits = [job.depth && `depth ${job.depth}`, job.nodes && `nodes ${job.nodes}`, job.movetime && `movetime ${job.movetime}`].filter(Boolean)
    this.send(`go ${limits.join(' ') || 'infinite'}`)
  }

  private stopCurrent() {
    if (this.stopping) return
    this.stopping = true
    this.stopSentAt = Date.now()
    this.send('stop')
  }

  private onMessage(data: unknown) {
    if (typeof data !== 'string') return
    if (DEBUG) console.debug('[engine <]', data)
    this.lastOutputAt = Date.now()
    this.askedAt = 0
    for (const raw of data.split('\n')) {
      const line = raw.trim()
      if (line) this.handleLine(line)
    }
  }

  private handleLine(line: string) {
    if (line === 'info WillOutputEngineDownloadProgress') {
      const channel = new MessageChannel()
      channel.port1.onmessage = (e) => {
        const percent = Number(e.data?.percent)
        if (Number.isFinite(percent) && this.status.state === 'loading') this.setStatus({ progress: percent })
      }
      this.worker.postMessage({ progressPort: channel.port2 }, [channel.port2])
      return
    }
    if (line.startsWith('id name ')) this.setStatus({ name: line.slice(8) })

    const waiter = this.waiters.find((w) => w.match(line))
    if (waiter) {
      this.waiters = this.waiters.filter((w) => w !== waiter)
      waiter.resolve()
    }

    const job = this.current
    if (!job) return
    if (line.startsWith('info ')) this.lastInfoAt = Date.now()

    const info = parseInfo(line)
    if (info) {
      // Aspiration-window bounds are provisional; only use them if we have nothing better.
      const existing = job.result.lines.find((l) => l.multipv === info.multipv)
      if (info.bound && existing) return
      const score = toWhitePov(info.score, job.turn)
      const wdl = info.wdl && (job.turn === 'white' ? info.wdl : ([info.wdl[2], info.wdl[1], info.wdl[0]] as [number, number, number]))
      const entry: EngineLine = { multipv: info.multipv, depth: info.depth, score, wdl, pv: info.pv }
      const lines = job.result.lines.filter((l) => l.multipv !== info.multipv)
      lines.push(entry)
      lines.sort((a, b) => a.multipv - b.multipv)
      job.result = {
        ...job.result,
        lines,
        depth: info.multipv === 1 ? info.depth : job.result.depth,
        nodes: info.nodes ?? job.result.nodes,
        nps: info.nps ?? job.result.nps,
      }
      job.onUpdate?.(job.result)
      return
    }

    const best = parseBestMove(line)
    if (best !== undefined) {
      job.result = { ...job.result, bestMove: best ?? null }
      this.current = null
      this.stopping = false
      job.resolve(job.result)
      this.startNext()
    }
  }

  private waitFor(match: (line: string) => boolean) {
    return new Promise<void>((resolve) => this.waiters.push({ match, resolve }))
  }

  private send(cmd: string) {
    if (DEBUG) console.debug('[engine >]', cmd)
    this.worker.postMessage(cmd)
  }

  private setStatus(patch: Partial<EngineStatus>) {
    this.status = { ...this.status, ...patch }
    for (const fn of this.listeners) fn(this.status)
  }
}
