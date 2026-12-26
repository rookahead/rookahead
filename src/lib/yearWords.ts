import type { Moment, Year } from './year'
import type { CardId } from './yearPost'

// What Cassie says on each card of the year (components/YearCards.tsx), and how its numbers are put.

export type Mood = 'plain' | 'glad' | 'tired' | 'flat'
export interface Said {
  mood: Mood
  text: string
}

const HOUR = 3_600_000

export const commas = (n: number) => n.toLocaleString('en-US')
export const percent = (n: number) => `${Math.round(n * 100)}%`
export const hourName = (h: number) => (h === 0 ? 'Midnight' : h === 12 ? 'Noon' : `${h % 12} ${h < 12 ? 'am' : 'pm'}`)
export const times = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${commas(n)} times`)

/** Which of a few lines is a player's, the same one each time: six covers a list of two and one of three. */
export function voiceOf(name: string): number {
  let n = 7
  for (const c of name.toLowerCase()) n = (n * 31 + c.charCodeAt(0)) % 9973
  return n % 6
}
const pick = (lines: string[], y: Year) => lines[(y.voice ?? voiceOf(y.name)) % lines.length]

export function onGames(y: Year): Said {
  if (y.games < 20) return { mood: 'plain', text: pick(['That’s it? I barely got to know you.', 'You must be saving yourself for 2027.'], y) }
  const hours = Math.round(y.played / HOUR)
  const days = Math.round(hours / 24)
  if (days >= 5) return { mood: 'plain', text: pick([`That’s ${days} whole days. You could’ve learned French.`, `That’s ${days} whole days. Your chair knows you by now.`, `That’s ${days} whole days. I’m not judging. I was there.`], y) }
  if (hours >= 48) return { mood: 'plain', text: pick([`That’s ${days} whole days. Of sitting down.`, `That’s ${days} whole days. And you’d do it again.`], y) }
  if (hours >= 3) return { mood: 'plain', text: pick([`That’s ${hours} hours. It could be worse. It could be golf.`, `That’s ${hours} hours. We both know you wanted more.`], y) }
  if (y.played > 0) return { mood: 'plain', text: 'All of them in under 3 hours. In a hurry?' }
  return { mood: 'plain', text: 'You take your time. I like that.' }
}

/** How a rating's year is told: how far it went up, or the best it got to, or how far it fell. */
export function ratingStory({ from, to, best, speed }: NonNullable<Year['rating']>): { big: string; count?: number; small: string; way: 'up' | 'best' | 'same' | 'down' } {
  if (to - from >= 10) return { big: `Up ${commas(to - from)}`, count: to - from, small: `in ${speed} this year`, way: 'up' }
  if (best - from >= 25) return { big: commas(best), count: best, small: `your best ${speed} rating this year`, way: 'best' }
  if (from - to < 10) return { big: commas(to), count: to, small: `in ${speed}, all year long`, way: 'same' }
  return { big: `Down ${commas(from - to)}`, count: from - to, small: `in ${speed} this year`, way: 'down' }
}

export function onRating(y: Year): Said {
  const r = y.rating!
  const { way } = ratingStory(r)
  const gain = r.to - r.from
  if (way === 'up' && gain >= 200) return { mood: 'glad', text: pick(['I’m taking the credit for that.', 'Look at you. All grown up.'], y) }
  if (way === 'up' && gain >= 50) return { mood: 'glad', text: pick(['Slow and steady. Mostly slow.', 'I’m taking half the credit.'], y) }
  if (way === 'up') return { mood: 'plain', text: 'It’s not a lot. But it’s not down.' }
  if (way === 'best') return { mood: 'flat', text: pick(['Let’s not talk about what came after.', 'Then you kept playing.'], y) }
  if (way === 'same') return { mood: 'flat', text: 'All those games, and you’re right where you started.' }
  return { mood: 'flat', text: pick(['It’s a loan. You’ll get it back.', 'It’s only a number. A smaller one.'], y) }
}

const ON_OPENING: Record<string, string> = {
  'London System': 'Nobody was surprised. That’s the point, right?',
  "Queen's Gambit": 'You watched the show, didn’t you?',
  "Queen's Gambit Declined": 'No, thank you. Very polite.',
  "Queen's Gambit Accepted": 'A free pawn? You never could say no.',
  'Scandinavian Defense': 'Queen out on move three. Bold.',
  'French Defense': 'And one very sad bishop.',
  'Caro-Kann Defense': 'Sensible. You own an umbrella, don’t you?',
  'Sicilian Defense': 'You just like trouble.',
  "King's Gambit": 'Who needs a safe king anyway?',
  'English Opening': 'Quiet, polite, then rude.',
  'Englund Gambit': 'You’re still hoping they fall for it.',
}

export function onOpening(y: Year): Said {
  const o = y.opening!
  if (ON_OPENING[o.name]) return { mood: 'plain', text: ON_OPENING[o.name] }
  return { mood: 'plain', text: pick(['You know there are others, right?', 'You two are very happy together.'], y) }
}

export function onHour(y: Year): Said {
  const { best, win, late } = y.hour!
  if (best < 5) return { mood: 'tired', text: 'Of course it is. Go to bed.' }
  if (late !== null && win - late >= 0.05) return { mood: 'tired', text: 'Go to bed.' }
  if (best < 9) return { mood: 'tired', text: 'Before breakfast? Show-off.' }
  if (best < 17) return { mood: 'plain', text: 'Shouldn’t you be working?' }
  return { mood: 'plain', text: 'I’ll keep the board warm.' }
}

export function onBest(y: Year): Said {
  const m = y.best!
  if (m.ending === 'left') return { mood: 'flat', text: 'They left. It still counts. Barely.' }
  if (m.ending === 'time') return { mood: 'plain', text: 'On time. It still counts.' }
  if (m.noQueen && m.ending === 'mate') return { mood: 'glad', text: 'And you didn’t even have a queen. Frame this one.' }
  if (m.ending === 'mate') return { mood: 'glad', text: pick(['Checkmate, too. Frame this one.', 'I’d show everyone. I already have.'], y) }
  return { mood: 'glad', text: pick(['They gave up. I would have too.', 'I hope you were nice about it.'], y) }
}

/** "Mated in 7" over "moves, in your favourite opening". */
export function worstTitle({ ending, length, favourite, opponent }: Moment & { favourite: boolean }): [string, string] {
  return [`${ending === 'mate' ? 'Mated in' : 'Gone in'} ${length}`, `moves, ${favourite ? 'in your favourite opening' : `by ${opponent}`}`]
}

export function onWorst(y: Year): Said {
  const m = y.worst!
  if (m.length <= 4) return { mood: 'flat', text: 'It happens to everyone. Once.' }
  if (m.length <= 15) return { mood: 'flat', text: pick(['We never speak of this again.', 'I saw nothing.', 'Short. I’ll give it that.'], y) }
  return { mood: 'plain', text: 'If that’s your worst, I’m almost impressed.' }
}

const ON: Record<CardId, ((y: Year) => Said) | null> = { games: onGames, rating: onRating, opening: onOpening, hour: onHour, best: onBest, worst: onWorst, you: null }
/** What she says on a card; the last one speaks for itself. */
export const onCard = (id: CardId, y: Year): Said | null => ON[id]?.(y) ?? null

/** The last card's six, the best to show first. */
export function totals(y: Year): [string, string][] {
  const r = y.rating
  const speed = r ? r.speed[0].toUpperCase() + r.speed.slice(1) : ''
  const all: ([string, string] | false | undefined)[] = [
    ['Games', commas(y.games)],
    ['Won', commas(y.won)],
    r && (r.to - r.from >= 10 ? [speed, `+${commas(r.to - r.from)}`] : [`Best ${r.speed}`, commas(r.best)]),
    y.best && ['Best win', commas(y.best.theirs!)],
    y.days > 1 && ['Days in a row', commas(y.days)],
    y.hour && ['Best hour', hourName(y.hour.best)],
    y.streak > 1 && ['Wins in a row', commas(y.streak)],
    y.mates > 0 && ['Checkmates', commas(y.mates)],
  ]
  const list = all.filter((x): x is [string, string] => Boolean(x))
  return list.slice(0, list.length >= 6 ? 6 : list.length >= 3 ? 3 : 2)
}

/** While a long year is being read. */
export const WAITING = ['So many pawn moves.', 'Oh. You really played that?', 'I’m reading as fast as I can.', 'This one’s good. This one isn’t.', 'Have you ever tried a hobby?']
