// A game being played on Lichess, followed from outside it: both players, every position so far, and each move as it's
// made (Lichess sends them to anyone, a few moves late in some games so nobody can be helped from it).
import { Chess } from 'chess.js'
import { useEffect, useState } from 'react'
import type { Color } from './evaluation'

export interface WatchedPlayer {
  name: string
  title: string | null
  rating: number | null
}

export interface WatchedGame {
  players: Record<Color, WatchedPlayer> | null
  /** "rapid". */
  speed: string
  rated: boolean
  fen: string
  lastMove: [string, string] | null
  /** The last move as it's written, for its sound. */
  san: string | null
  moves: number
  /** Where it started, and its moves from there. */
  start: string
  line: string[]
  /** Each side's clock, seconds, as of `at`; none in a game without one. */
  clock: Record<Color, number> | null
  at: number
  /** Once it's over: how ("mate", "resign"), and who won. */
  end: { status: string; winner: Color | null } | null
}

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
export const NO_GAME: WatchedGame = { players: null, speed: '', rated: false, fen: START, lastMove: null, san: null, moves: 0, start: START, line: [], clock: null, at: 0, end: null }

type Json = Record<string, unknown>
const obj = (v: unknown): Json => (v && typeof v === 'object' ? (v as Json) : {})

function player(v: unknown): WatchedPlayer {
  const p = obj(v)
  const user = obj(p.user)
  return {
    name: typeof user.name === 'string' ? user.name : typeof p.aiLevel === 'number' ? `Stockfish level ${p.aiLevel}` : 'Anonymous',
    title: typeof user.title === 'string' ? user.title : null,
    rating: typeof p.rating === 'number' ? p.rating : null,
  }
}

/** The game after a line of the stream: who's playing (first, and again as it ends), or a position. */
export function follow(g: WatchedGame, line: Json, now: number): WatchedGame {
  if (line.players) {
    const status = obj(line.status).name
    const over = typeof status === 'string' && status !== 'started' && status !== 'created'
    const { white, black } = obj(line.players)
    return {
      ...g,
      players: { white: player(white), black: player(black) },
      speed: typeof line.speed === 'string' ? line.speed : g.speed,
      rated: line.rated === true,
      end: over ? { status, winner: line.winner === 'white' || line.winner === 'black' ? line.winner : null } : g.end,
    }
  }
  if (typeof line.fen !== 'string') return g
  const lm = typeof line.lm === 'string' ? line.lm : null
  let san: string | null = null
  if (lm)
    try {
      san = new Chess(g.fen).move({ from: lm.slice(0, 2), to: lm.slice(2, 4), promotion: lm[4] }).san
    } catch {
      // Not from the position before it (one was missed): no sound, the board is right all the same.
    }
  return {
    ...g,
    fen: line.fen,
    lastMove: lm ? [lm.slice(0, 2), lm.slice(2, 4)] : null,
    san,
    moves: lm ? g.moves + 1 : 0,
    start: lm ? g.start : line.fen,
    line: lm ? [...g.line, lm] : [],
    clock: typeof line.wc === 'number' && typeof line.bc === 'number' ? { white: line.wc, black: line.bc } : null,
    at: now,
  }
}

const RETRY_MS = 3000

/** Follows a game while it's on screen; `missing` when there's none by that id. */
export function useWatchedGame(id: string): { game: WatchedGame; missing: boolean } {
  const [game, setGame] = useState(NO_GAME)
  const [missing, setMissing] = useState(false)
  useEffect(() => {
    const ctrl = new AbortController()
    setGame(NO_GAME)
    setMissing(false)
    void (async () => {
      while (!ctrl.signal.aborted) {
        // Each time from the beginning, which Lichess sends at once; shown when the whole of a piece is read.
        let g = NO_GAME
        try {
          const res = await fetch(`https://lichess.org/api/stream/game/${id}`, { signal: ctrl.signal })
          if (res.status === 404) return setMissing(true)
          const reader = res.ok ? res.body?.getReader() : undefined
          const decoder = new TextDecoder()
          let buffer = ''
          while (reader) {
            const { value, done } = await reader.read()
            if (done) break
            buffer += decoder.decode(value, { stream: true })
            const lines = buffer.split('\n')
            buffer = lines.pop()!
            for (const line of lines) if (line.trim()) g = follow(g, JSON.parse(line), Date.now())
            setGame(g)
          }
        } catch {
          // The connection went: asked for again.
        }
        if (g.end) return
        await new Promise((r) => setTimeout(r, RETRY_MS))
      }
    })()
    return () => ctrl.abort()
  }, [id])
  return { game, missing }
}

/** Seconds left on each clock: the side to move loses the time since the last move, once both have moved. */
export function clocksNow(g: WatchedGame, now: number): Record<Color, number> | null {
  if (!g.clock) return null
  const running = !g.end && g.moves >= 2 ? (g.fen.split(' ')[1] === 'w' ? 'white' : 'black') : null
  const spent = Math.max(0, now - g.at) / 1000
  return { white: Math.max(0, g.clock.white - (running === 'white' ? spent : 0)), black: Math.max(0, g.clock.black - (running === 'black' ? spent : 0)) }
}

const HOW: Record<string, string> = { mate: 'by checkmate', resign: 'by resignation', outoftime: 'on time', timeout: 'by timeout', stalemate: 'by stalemate' }

/** "anna won" and "by checkmate", "Draw" and "". `name`: what a player goes by here. */
export function endWords(g: WatchedGame, name = (c: Color) => g.players![c].name): { title: string; detail: string } {
  if (!g.end || !g.players) return { title: '', detail: '' }
  const { status, winner } = g.end
  if (status === 'aborted' || status === 'noStart') return { title: 'Game aborted', detail: '' }
  return { title: winner ? `${name(winner)} won` : 'Draw', detail: (winner ? status !== 'stalemate' : status === 'stalemate') ? (HOW[status] ?? '') : '' }
}
