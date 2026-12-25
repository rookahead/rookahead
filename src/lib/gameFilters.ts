// Searching and filtering My games.
import type { GameSource, MyGame } from './myGames'
import { plain } from './openings'
import type { CachedReview } from './reviewCache'
import { SPEED_LABEL, speedOf, type Speed } from './speed'

export interface Filters {
  result: 'all' | MyGame['result']
  review: 'all' | 'to' | 'done'
  speed: 'all' | Speed
  source: 'all' | GameSource
  when: 'all' | 'week' | 'month'
}

export const ALL: Filters = { result: 'all', review: 'all', speed: 'all', source: 'all', when: 'all' }
/** Where games are from, in your own words for it: online play goes through Lichess, and here you play Cassie. */
export const SOURCE_NAME: Record<GameSource, string> = { lichess: 'Online', chesscom: 'Chess.com', rookahead: 'Cassie', added: 'Added' }

const KEYS = Object.keys(ALL) as (keyof Filters)[]
const NAMES: Record<string, string> = { win: 'Wins', loss: 'Losses', draw: 'Draws', to: 'To review', done: 'Reviewed', week: 'This week', month: 'This month', ...SPEED_LABEL, ...SOURCE_NAME }

export const narrowed = (f: Filters) => KEYS.some((k) => f[k] !== 'all')
/** Each filter that's on, with its name. */
export const chosen = (f: Filters): [keyof Filters, string][] => KEYS.flatMap((k) => (f[k] === 'all' ? [] : [[k, NAMES[f[k]]] as [keyof Filters, string]]))

const SPEEDS = Object.keys(SPEED_LABEL) as Speed[]
const speedIn = (g: MyGame) => speedOf(g.time, g.source)
/** The speeds you've played, fastest first, and the places your games are from. */
export const speedsIn = (games: MyGame[]) => SPEEDS.filter((s) => games.some((g) => speedIn(g) === s))
export const sourcesIn = (games: MyGame[]) => (Object.keys(SOURCE_NAME) as GameSource[]).filter((s) => games.some((g) => g.source === s))

/** When this week (from Monday) or this month began. */
export function since(when: Filters['when'], now = new Date()): number {
  if (when === 'all') return -Infinity
  const day = when === 'month' ? 1 : now.getDate() - ((now.getDay() + 6) % 7)
  return new Date(now.getFullYear(), now.getMonth(), day).getTime()
}

/** The games that fit: every word you typed is in the other player's name, or every one in the opening's. */
export function filterGames(games: MyGame[], f: Filters, search: string, reviews: Record<string, CachedReview>, now = new Date()): MyGame[] {
  const words = plain(search).split(/\s+/).filter(Boolean)
  const from = since(f.when, now)
  return games.filter((g) => {
    if (f.result !== 'all' && g.result !== f.result) return false
    if (f.review !== 'all' && Boolean(reviews[g.key]) !== (f.review === 'done')) return false
    if (f.source !== 'all' && g.source !== f.source) return false
    if (f.speed !== 'all' && speedIn(g) !== f.speed) return false
    if (g.endedAt < from) return false
    if (!words.length) return true
    // With the coach there's no name to look for.
    const name = g.coach ? '' : plain(g[g.color === 'white' ? 'black' : 'white'].name)
    const opening = plain(g.opening ?? '')
    return words.every((w) => name.includes(w)) || words.every((w) => opening.includes(w))
  })
}
