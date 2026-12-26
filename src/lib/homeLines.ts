// What the coach says at the top of Home: banter about your own games, and about what there is to try. Every line is
// true right now, and most of them open the thing they're about.
import { howItEnded } from './homeGames'
import type { MyGame } from './myGames'

const DAY = 86_400_000

export interface HomeLine {
  /** What it's about. The coach doesn't come back to it before the others have had their turn. */
  id: string
  text: string
  /** The page it opens. */
  to?: string
  /** Or the game it opens in review. */
  game?: MyGame
  /** Good news: the coach smiles. */
  glad?: boolean
}

export interface HomeFacts {
  now: number
  /** Your games, newest first. */
  games: MyGame[]
  /** Your accuracy in the game you reviewed last. */
  accuracy: { game: MyGame; value: number } | null
  /** Your latest game this week with no review yet, and how many of those there are. */
  toReview: { game: MyGame; count: number } | null
  mistakes: number
  /** The puzzle streak, whether today already counts, and whether the daily puzzle is done. */
  streak: number
  solvedToday: boolean
  dailyDone: boolean
  /** Legendary moves in the last 7 days. */
  legendary: number
  /** How far your rating has moved this week, and in what ("blitz"). */
  rating: { change: number; speed: string } | null
  /** Accuracy change over the last 10 reviewed games. */
  trend: number | null
  weakest: 'opening' | 'middlegame' | 'endgame' | null
  /** The year's rewind is on. */
  year: boolean
}

/**
 * What's new, for its first two weeks: add a line here with every new feature. The coach tells you about the
 * newest first.
 */
const NEW: { since: string; id: string; to: string; say: string[] }[] = [
  { since: '2026-12-25', id: 'friend', to: '/play/friend', say: ['Beat a friend with just a link. Or lose to one.', 'You can invite a friend by link now. No excuses left.'] },
  { since: '2026-12-25', id: 'openings', to: '/openings', say: ['Learn an opening. Then you can blame the opening.', 'You can learn openings here now. Your rivals won’t like it.'] },
  { since: '2026-12-25', id: 'caro', to: '/openings/caro-kann', say: ['Try the Caro-Kann. It’s for people who own an umbrella.', 'The Caro-Kann is here. Sensible, like good shoes.'] },
  { since: '2026-12-25', id: 'sessions', to: '/play/coach', say: ['Play a game with me. I only stop you when it hurts.', 'Play with me beside you. I’ll try not to sigh.'] },
  { since: '2026-12-22', id: 'feed', to: '/feed', say: ['People are showing off on the feed. Go and judge.', 'Go see the feed. Bring your best poker face.'] },
  { since: '2026-12-22', id: 'leaderboard', to: '/leaderboard', say: ['The leaderboard starts again every Monday. So can you.', 'Someone’s on top of the leaderboard. Go and see who.'] },
]
const NEW_FOR = 14 * DAY

/** Always there to try. */
const ALWAYS: { id: string; to: string; say: string[] }[] = [
  { id: 'sprint', to: '/puzzles/sprint', say: ['Try a Sprint. Panic is half the fun.', 'How many puzzles can you do in a hurry?'] },
  { id: 'bots', to: '/play/computer', say: ['Go beat a bot. They never cry about it.', 'The bots are bored. Pick on one your own size.'] },
  { id: 'bootcamp', to: '/bootcamp', say: ['Try Bootcamp with a friend. No push-ups, I checked.', 'Bootcamp is open. Bring a friend, not a towel.'] },
]

/** A name short enough for the line, or none: a bot's or a guest's says nothing. */
const nameOf = (g: MyGame): string | null => {
  const { name } = g[g.color === 'white' ? 'black' : 'white']
  return (g.source === 'chesscom' || g.source === 'lichess') && name && name.length <= 16 ? name : null
}

/** Points your opponent had over you (under you, below zero). */
const gapOf = (g: MyGame): number | null => {
  const you = g[g.color].rating
  const them = g[g.color === 'white' ? 'black' : 'white'].rating
  return (g.source === 'chesscom' || g.source === 'lichess') && you && them ? them - you : null
}

/** What the last game deserves: the most embarrassing thing about it, or the best. */
function onGame(g: MyGame): { say: string[]; glad?: boolean } | null {
  const how = howItEnded(g)
  if (how === 'by abandonment' || g.moves < 2) return null
  const name = nameOf(g)
  const gap = gapOf(g) ?? 0
  const n = g.moves
  if (g.result === 'loss') {
    if (n <= 12) return { say: [`You lost in ${n} moves? Ohh noooo!!`, `${n} moves? I blinked and it was over.`] }
    if (gap <= -150) return { say: [`You lost to someone ${-gap} points below you. I saw nothing.`, `They were ${-gap} points below you. Let’s never speak of it.`] }
    if (how === 'on time') return { say: ['You lost on time. The clock was right there.', 'Lost on time? That clock isn’t a decoration.'] }
    if (how === 'by checkmate') return { say: [`Go see how ${name ?? 'they'} beat you so badly.`, `${name ?? 'They'} checkmated you. Want to see where it went wrong?`] }
    if (how === 'by resignation') return { say: ['You resigned. Was it really that bad? Let’s look.', `You gave up against ${name ?? 'them'}. Let’s see if you had to.`] }
    return { say: [`Go see how ${name ?? 'they'} beat you.`] }
  }
  if (g.result === 'win') {
    if (gap >= 150) return { say: [`You beat someone ${gap} points above you. Who are you?`, `They were ${gap} points above you. Were. I’m so proud.`], glad: true }
    if (n <= 12) return { say: [`You won in ${n} moves. Did they even wake up?`, `${n} moves? They still had their coat on.`], glad: true }
    if (how === 'on time') return { say: ['You won on time. A win is a win. Sort of.', 'You won on time. Thank the clock, not me.'], glad: true }
    if (n >= 80) return { say: [`You won in ${n} moves. Did you pack a lunch?`], glad: true }
    return { say: [`You beat ${name ?? 'them'}. Go on, look at it again.`, 'You won your last game. Try to act surprised.'], glad: true }
  }
  if (n >= 80) return { say: [`${n} moves for a draw? You two need a hobby.`] }
  return { say: ['A draw. So nobody’s happy.', 'A draw? You two could’ve just had tea.'] }
}

/** How many of your latest games in a row went one way. */
function runOf(games: MyGame[]): number {
  const same = games.findIndex((g) => g.result !== games[0].result)
  return same < 0 ? games.length : same
}

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many)

/** Lines about you, the freshest first. `turn` picks the wording, so a line that comes back isn't the same twice. */
function aboutYou(f: HomeFacts, pick: (say: string[]) => string): HomeLine[] {
  const lines: HomeLine[] = []
  const { games, now } = f
  const last = games.at(0)
  const midnight = new Date(now).setHours(0, 0, 0, 0)

  if (f.streak > 1 && !f.solvedToday) lines.push({ id: `streak:${midnight}`, text: pick([`Your ${f.streak}-day puzzle streak ends tonight. No pressure.`, `${f.streak} days of puzzles in a row. Don’t stop on me now.`]), to: '/puzzles/daily' })

  if (last && now - last.endedAt < 3 * DAY) {
    const said = onGame(last)
    if (said) lines.push({ id: `game:${last.key}`, text: pick(said.say), game: last, glad: said.glad })
    const run = runOf(games)
    if (run >= 3 && last.result === 'loss') lines.push({ id: `run:${last.key}`, text: pick([`${run} losses in a row. Drink some water. Do a puzzle.`, `${run} losses in a row. Let’s fix one thing, then go again.`]), to: f.mistakes ? '/puzzles/mistakes' : '/puzzles' })
    if (run >= 3 && last.result === 'win') lines.push({ id: `run:${last.key}`, text: pick([`${run} wins in a row. Who is this?`, `${run} wins in a row. Don’t let it go to your head.`]), glad: true })
    const today = games.filter((g) => g.endedAt >= midnight).length
    if (today >= 8) lines.push({ id: `today:${midnight}`, text: pick([`${today} games today. Have you eaten?`, `${today} games today. Your chair says hi.`]) })
    const hour = new Date(last.endedAt).getHours()
    if (hour >= 1 && hour < 5) lines.push({ id: `night:${last.key}`, text: pick([`A game at ${hour} am? We need to talk.`, `You played at ${hour} am. Did you win any sleep?`]) })
  }
  const away = last ? Math.floor((now - last.endedAt) / DAY) : 0
  if (away >= 7) lines.push({ id: `away:${last!.key}`, text: pick(away < 100 ? [`${away} days without a game. Was it something I said?`, `${away} days without a game. The pieces miss you.`] : ['It’s been a while. I kept your seat warm.']), to: '/play' })

  // Someone who keeps beating you.
  const beaten = new Map<string, MyGame[]>()
  for (const g of games) {
    const name = nameOf(g)
    if (g.result === 'loss' && name && now - g.endedAt < 30 * DAY) beaten.set(name, [...(beaten.get(name) ?? []), g])
  }
  const [rival, lost] = [...beaten].sort((a, b) => b[1].length - a[1].length)[0] ?? []
  if (rival && lost!.length >= 3) lines.push({ id: `rival:${rival}:${lost!.length}`, text: pick([`${rival} beat you ${lost!.length} times lately. It’s personal now.`, `${lost!.length} losses to ${rival}. Let’s find out why.`]), game: lost![0] })

  if (f.accuracy) {
    const { game, value } = f.accuracy
    const a = Math.round(value)
    if (a >= 90) lines.push({ id: `accuracy:${game.key}`, text: pick([`${a} accuracy? Save some for the rest of us.`, `${a} accuracy. I had nothing to add. It hurt.`]), game, glad: true })
    else if (a < 60) lines.push({ id: `accuracy:${game.key}`, text: pick([`${a} accuracy. We don’t have to talk about it.`, `${a} accuracy. I’ve seen worse. Not today, though.`]), game })
  }
  if (f.rating) {
    const { change, speed } = f.rating
    if (change >= 10) lines.push({ id: `rating:${speed}:${change}`, text: pick([`Up ${change} in ${speed} this week. I’m taking half the credit.`, `Up ${change} in ${speed} this week. Who are you?`]), to: '/profile/stats', glad: true })
    if (change <= -20) lines.push({ id: `rating:${speed}:${change}`, text: pick([`Down ${-change} in ${speed} this week. It’s just a loan.`, `Down ${-change} in ${speed} this week. I blame the chair.`]), to: '/profile/stats' })
  }
  if (f.legendary > 0) lines.push({ id: `legendary:${f.legendary}`, text: pick([`${f.legendary} Legendary ${plural(f.legendary, 'move', 'moves')} this week. Go on, show off.`, `${f.legendary} Legendary ${plural(f.legendary, 'move', 'moves')} this week. On purpose, right?`]), to: '/legendary', glad: true })
  if (f.toReview && f.toReview.count > 1) lines.push({ id: `review:${f.toReview.game.key}`, text: pick([`${f.toReview.count} games you haven’t reviewed. What are you hiding?`, `${f.toReview.count} games to review. I brought snacks.`]), game: f.toReview.game })
  if (f.mistakes > 0) lines.push({ id: 'mistakes', text: f.mistakes === 1 ? 'One mistake left to fix. You’re so close.' : pick([`${f.mistakes} mistakes to fix. They won’t fix themselves.`, `${f.mistakes} mistakes to fix. I counted. Twice.`]), to: '/puzzles/mistakes' })
  if (f.weakest) {
    const on = { opening: ['Openings are your weak spot. Everyone starts somewhere.', 'Your openings need some love. Not flowers. Practice.'], middlegame: ['The middlegame is your weak spot. It’s a big middle.', 'You get lost in the middlegame. Bring a map.'], endgame: ['Endgames are your weak spot. So close, every time.', 'Your endgames need work. Try to stay awake for them.'] }
    lines.push({ id: `weakest:${f.weakest}`, text: pick(on[f.weakest]), to: '/profile/stats' })
  }
  if (f.trend != null && f.trend >= 0.5) lines.push({ id: 'trend', text: pick([`Your accuracy is up ${f.trend.toFixed(1)}. Is someone helping you?`, `Your accuracy is up ${f.trend.toFixed(1)}. It’s me. I’m helping.`]), to: '/profile/stats', glad: true })
  if (!last) lines.push({ id: 'none', text: 'No games yet? I’m getting bored here.' })
  return lines
}

/** Lines about what there is to do here, the newest first. */
function aboutRookahead(f: HomeFacts, pick: (say: string[]) => string): HomeLine[] {
  const fresh = NEW.filter((n) => {
    const age = f.now - new Date(`${n.since}T00:00`).getTime()
    return age >= 0 && age < NEW_FOR
  })
  return [
    ...(f.year ? [{ id: 'year', to: '/2026', say: ['Try your 2026 rewind. I have opinions.', 'Your 2026 rewind is ready. I kept the receipts.'] }] : []),
    ...(f.dailyDone ? [] : [{ id: 'daily', to: '/puzzles/daily', say: ['Today’s puzzle is waiting. It’s judging you.', 'You haven’t done today’s puzzle. It noticed.'] }]),
    ...fresh,
    ...ALWAYS,
  ].map(({ id, to, say }) => ({ id, to, text: pick(say) }))
}

/** Everything the coach could say, one about you and one about Rookahead by turns. */
export function homeLines(facts: HomeFacts, turn = 0): HomeLine[] {
  const pick = (say: string[]) => say[turn % say.length]
  const you = aboutYou(facts, pick)
  const here = aboutRookahead(facts, pick)
  return Array.from({ length: Math.max(you.length, here.length) }, (_, i) => [you[i], here[i]]).flat().filter(Boolean)
}

/** What the coach has said since it last ran out of lines, and how many times it has. */
export interface Said {
  ids: string[]
  turn: number
}

/** The first line not said yet, so news comes first; once they all have been, round again in other words. */
export function nextLine(facts: HomeFacts, said: Said): { line: HomeLine; said: Said } {
  const left = homeLines(facts, said.turn).find((l) => !said.ids.includes(l.id))
  if (left) return { line: left, said: { ids: [...said.ids, left.id], turn: said.turn } }
  const turn = said.turn + 1
  const all = homeLines(facts, turn)
  // Not the one it has just said.
  const line = all.find((l) => l.id !== said.ids.at(-1)) ?? all[0]
  return { line, said: { ids: [line.id], turn } }
}

const KEY = 'rookahead.homeSaid'

export function loadSaid(): Said {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Said> | null
    if (s && Array.isArray(s.ids) && Number.isInteger(s.turn)) return { ids: s.ids.filter((id) => typeof id === 'string'), turn: s.turn! }
  } catch {
    // Start over; harmless.
  }
  return { ids: [], turn: 0 }
}

export function keepSaid(said: Said): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(said))
  } catch {
    // It says something twice; harmless.
  }
}
