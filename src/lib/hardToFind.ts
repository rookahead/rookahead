// Whether a Brilliant move is Legendary: how many players rated 1400 would find it, by Maia-3 (src/maia), a model
// of the moves people play. It runs on the device, as the engine does, and loads only for a game with a Brilliant move that was the only good one.
import { Chess } from 'chess.js'
import type { Answer, Ask } from '../maia/worker'
import { classifyGame, type ReviewedPosition } from './classify'
import type { MoveNode } from './tree'

/** The players asked about: the same for everyone, so a move's verdict never depends on who played it. */
const RATING = 1400
/** How long a review waits for it. The first time it has about 14 MB to fetch. */
export const WAIT_MS = 20_000

let worker: Worker | null = null
let asked = 0
const waiting = new Map<number, (share: number | null) => void>()
const known = new Map<string, Promise<number | null>>()

/** It can't run here, or couldn't be fetched: everyone waiting goes on without it, and the next one to ask tries again. */
function giveUp() {
  worker?.terminate()
  worker = null
  for (const done of waiting.values()) done(null)
  waiting.clear()
}

function ask(fen: string, uci: string): Promise<number | null> {
  if (typeof Worker === 'undefined') return Promise.resolve(null)
  if (!worker) {
    worker = new Worker(new URL('../maia/worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = ({ data }: MessageEvent<Answer>) => {
      const done = waiting.get(data.id)
      waiting.delete(data.id)
      done?.(data.share)
      // It didn't load: start afresh next time.
      if (data.share === null) giveUp()
    }
    worker.onerror = giveUp
  }
  const id = ++asked
  const legal = new Chess(fen).moves({ verbose: true }).map((m) => m.lan)
  return new Promise((done) => {
    waiting.set(id, done)
    worker!.postMessage({ id, fen, uci, legal, rating: RATING } satisfies Ask)
  })
}

/** The share of 1400s who'd play this move here, in percent. Null when the model can't say. */
export function foundBy(fen: string, uci: string): Promise<number | null> {
  const key = `${fen}|${uci}`
  let share = known.get(key)
  if (!share) {
    share = ask(fen, uci).then((s) => {
      if (s === null) known.delete(key)
      return s === null ? null : Math.round(s * 1000) / 10
    })
    known.set(key, share)
  }
  return share
}

/** The Brilliant moves of a line that could be Legendary, and nobody has asked about yet. */
function unasked(line: MoveNode[], evals: Record<string, ReviewedPosition>) {
  const { moves } = classifyGame(line, evals)
  return line.slice(1).flatMap((n, i) => (moves[n.id]?.cls === 'brilliant' && moves[n.id].onlyGood && evals[line[i].fen].found?.uci !== n.uci ? [{ fen: line[i].fen, uci: n.uci! }] : []))
}

/** Starts asking about a line's moves before anyone waits for the answers: a slow device needs half a minute to get going. */
export function askAhead(line: MoveNode[], evals: Record<string, ReviewedPosition>) {
  for (const { fen, uci } of unasked(line, evals)) void foundBy(fen, uci)
}

/** Is it still unknown how hard one of the line's moves was to find, so its verdict could change? */
export const unsettled = (line: MoveNode[], evals: Record<string, ReviewedPosition>) => unasked(line, evals).length > 0

/**
 * The evals with how hard each Brilliant move in the line was to find, which is what makes one Legendary
 * (classify.ts). `all` is false when the model couldn't say in time: those stay Brilliant.
 */
export async function withFound<T extends ReviewedPosition>(line: MoveNode[], evals: Record<string, T>, ask = foundBy, wait = WAIT_MS): Promise<{ evals: Record<string, T>; all: boolean }> {
  const moves = unasked(line, evals)
  if (!moves.length) return { evals, all: true }
  let timer: ReturnType<typeof setTimeout> | undefined
  const late = new Promise<null>((done) => (timer = setTimeout(done, wait, null)))
  const shares = await Promise.all(moves.map(({ fen, uci }) => Promise.race([ask(fen, uci), late])))
  clearTimeout(timer)
  const out = { ...evals }
  moves.forEach(({ fen, uci }, i) => {
    const by = shares[i]
    if (by !== null) out[fen] = { ...out[fen], found: { uci, by } }
  })
  return { evals: out, all: shares.every((s) => s !== null) }
}
