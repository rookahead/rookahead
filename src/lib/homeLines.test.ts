import { beforeEach, describe, expect, it } from 'vitest'
import { homeLines, nextLine, type HomeFacts, type Said } from './homeLines'
import type { MyGame } from './myGames'
import { routeFor } from './router'

const NOW = new Date('2026-12-26T15:00').getTime()
const H = 3_600_000
const game = (over: Partial<MyGame> & { how?: string; them?: string; gap?: number; ago?: number } = {}): MyGame => {
  const { how = 'slowrook won by resignation', them = 'slowrook', gap = 0, ago = 2, ...rest } = over
  return { key: `g${ago}`, source: 'chesscom', pgn: `[Termination "${how}"]\n\n1. e4 e5 *`, white: { name: 'me', rating: 1500 }, black: { name: them, rating: 1500 + gap }, color: 'white', result: 'loss', time: '10 min', moves: 30, endedAt: NOW - ago * H, ...rest }
}
const base: HomeFacts = { now: NOW, games: [], accuracy: null, toReview: null, mistakes: 0, streak: 0, solvedToday: true, dailyDone: true, legendary: 0, rating: null, trend: null, weakest: null, year: false }
const about = (f: Partial<HomeFacts>, id: string, turn = 0) => homeLines({ ...base, ...f }, turn).find((l) => l.id.startsWith(id))

describe('homeLines', () => {
  it('has something to say about how the last game went, and opens it', () => {
    const said = (g: MyGame) => about({ games: [g] }, 'game')?.text
    expect(said(game({ moves: 6 }))).toBe('You lost in 6 moves? Ohh noooo!!')
    expect(said(game({ gap: -180 }))).toBe('You lost to someone 180 points below you. I saw nothing.')
    expect(said(game({ how: 'slowrook won on time' }))).toBe('You lost on time. The clock was right there.')
    expect(said(game({ how: 'slowrook won by checkmate' }))).toBe('Go see how slowrook beat you so badly.')
    expect(said(game({ result: 'win', gap: 214 }))).toBe('You beat someone 214 points above you. Who are you?')
    expect(said(game({ result: 'win', moves: 9 }))).toBe('You won in 9 moves. Did they even wake up?')
    const g = game()
    expect(about({ games: [g] }, 'game')?.game).toBe(g)
  })

  it('leaves alone an abandoned game, an old one, and a name that would not fit', () => {
    expect(about({ games: [game({ how: 'slowrook won - game abandoned' })] }, 'game')).toBeUndefined()
    expect(about({ games: [game({ ago: 80 })] }, 'game')).toBeUndefined()
    expect(about({ games: [game({ how: 'x won by checkmate', them: 'a_very_long_username_here' })] }, 'game')?.text).toBe('Go see how they beat you so badly.')
    expect(about({ games: [game({ source: 'rookahead', how: 'x won by checkmate', them: 'Level 4', gap: -400 })] }, 'game')?.text).toBe('Go see how they beat you so badly.')
  })

  it('notices runs, late nights, long breaks and a rival', () => {
    const lost = [2, 3, 4].map((ago) => game({ ago }))
    expect(about({ games: lost, mistakes: 3 }, 'run')).toMatchObject({ text: '3 losses in a row. Drink some water. Do a puzzle.', to: '/puzzles/mistakes' })
    expect(about({ games: lost }, 'rival')?.text).toBe('slowrook beat you 3 times lately. It’s personal now.')
    expect(about({ games: lost.slice(1) }, 'rival')).toBeUndefined()
    expect(about({ games: [2, 3, 4, 5].map((ago) => game({ ago, result: 'win' })) }, 'run')?.text).toBe('4 wins in a row. Who is this?')
    expect(about({ games: [game({ ago: 12 })] }, 'night')?.text).toBe('A game at 3 am? We need to talk.')
    expect(about({ games: [game({ ago: 24 * 9 })] }, 'away')?.text).toBe('9 days without a game. Was it something I said?')
  })

  it('tells what is new for two weeks, and only offers what is left to do', () => {
    expect(about({}, 'openings')?.to).toBe('/openings')
    expect(about({ now: NOW + 20 * 24 * H }, 'openings')).toBeUndefined()
    expect(about({ now: NOW - 3 * 24 * H }, 'openings')).toBeUndefined()
    expect(about({}, 'daily')).toBeUndefined()
    expect(about({ dailyDone: false }, 'daily')?.to).toBe('/puzzles/daily')
    expect(about({ year: true }, 'year')?.to).toBe('/2026')
  })

  it('goes by turns between you and Rookahead', () => {
    expect(homeLines({ ...base, games: [game()], mistakes: 4, year: true }).map((l) => l.id).slice(0, 4)).toEqual(['game:g2', 'year', 'mistakes', 'friend'])
  })

  it('has no notation, fits on one line, and opens pages that exist, whatever the wording', () => {
    const names = { them: 'sixteen_letters_', ago: 2 }
    const games: MyGame[] = []
    for (const result of ['win', 'loss', 'draw'] as const) for (const how of ['on time', 'by checkmate', 'by resignation', 'by repetition']) for (const moves of [6, 30, 120]) for (const gap of [-1200, 0, 1200]) games.push(game({ ...names, result, how: `x ${result === 'draw' ? 'drawn' : 'won'} ${how}`, moves, gap }))
    const one = game(names)
    const rest: Partial<HomeFacts>[] = [
      ...games.map((g) => ({ games: [g] })),
      { games: Array.from({ length: 30 }, (_, i) => game({ ...names, ago: 1 + i / 4 })), mistakes: 1671, legendary: 12, streak: 365, solvedToday: false, dailyDone: false, trend: 12.4, year: true },
      ...(['opening', 'middlegame', 'endgame'] as const).map((weakest) => ({ weakest, rating: { change: 108, speed: 'classical' }, accuracy: { game: one, value: 96 } })),
      { rating: { change: -108, speed: 'classical' }, accuracy: { game: one, value: 41 }, toReview: { game: one, count: 120 }, games: [game({ ago: 24 * 40 })] },
    ]
    const all = rest.flatMap((f) => [0, 1].flatMap((turn) => homeLines({ ...base, ...f }, turn)))
    expect(all.length).toBeGreaterThan(300)
    for (const l of all) {
      expect(l.text, l.text).not.toMatch(/\b[a-h][1-8]\b|\bO-O|\b[KQRBN]x?[a-h]\d|undefined|NaN|'/)
      expect(l.text.length, l.text).toBeLessThanOrEqual(66)
      if (l.to) expect(routeFor(l.to), l.to).not.toBe('home')
    }
  })
})

describe('nextLine', () => {
  const say = (facts: HomeFacts, said: Said) => nextLine(facts, said)
  let said: Said
  beforeEach(() => {
    said = { ids: [], turn: 0 }
  })

  it('says them all before any comes back, then in other words, never the same one twice running', () => {
    const facts = { ...base, games: [game()], mistakes: 5 }
    const all = homeLines(facts).length
    const heard = Array.from({ length: all * 2 }, () => {
      const next = say(facts, said)
      said = next.said
      return next.line
    })
    expect(new Set(heard.slice(0, all).map((l) => l.id)).size).toBe(all)
    expect(heard[all].id).not.toBe(heard[all - 1].id)
    expect(said.turn).toBe(1)
    expect(heard.slice(all).every((l) => !heard.slice(0, all).some((x) => x.text === l.text))).toBe(true)
  })

  it('talks about a new game as soon as there is one', () => {
    const facts = { ...base, games: [game({ ago: 5 })] }
    for (let i = 0; i < 4; i++) said = say(facts, said).said
    expect(say({ ...facts, games: [game({ ago: 1, moves: 6 }), ...facts.games] }, said).line.text).toBe('You lost in 6 moves? Ohh noooo!!')
  })
})
