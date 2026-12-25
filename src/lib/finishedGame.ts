import { modeOf } from './coachPlay'
import { saveGame } from './games'
import { playPgn } from './playGame'
import type { LiveGame } from './playStore'
import { logUse } from './usage'

/** What a game's PGN says about it. */
export const gameMeta = (g: LiveGame) => ({ color: g.color, level: g.setup.level, clock: g.setup.clock, outcome: g.outcome, startFen: g.startFen, date: new Date(g.startedAt) })

/** Puts a game against Cassie that has ended in My games (one with the coach in Coach sessions, with its opening), and counts it. */
export function saveFinished(game: LiveGame, opening?: string) {
  if (!game.outcome) return
  const result = game.outcome.result === '1/2-1/2' ? 'draw' : (game.outcome.result === '1-0') === (game.color === 'white') ? 'win' : 'loss'
  saveGame({
    id: game.id,
    pgn: playPgn(game.moves, gameMeta(game), game.clocks),
    result,
    reason: game.outcome.reason,
    color: game.color,
    level: game.setup.level,
    clock: game.setup.clock,
    takebacks: game.takebacks,
    hints: game.hints,
    endedAt: Date.now(),
    ...(game.coach && { coach: { mode: modeOf(game.coach), stops: game.coach.stopped.length, opening } }),
  })
  logUse('bot_game', game.coach ? `coach-${result}` : result)
}
