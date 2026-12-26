// Home's row of cards: today's goals, what you could post, and your numbers. A card only shows when there's something
// to do or something new in it, and the row orders itself (rowOf). What you can set (a goal's number, the rating's
// speed) is saved in the settings as [{ id, target?, speed? }], so it follows you between devices.

import { OPENINGS, type Opening, type OpeningProgress } from './courses'
import type { Speed } from './speed'

export type WidgetId = 'daily' | 'reviews' | 'mistakes' | 'played' | 'moments' | 'rating' | 'opening' | 'phase'
export type GoalId = 'reviews' | 'mistakes' | 'played'

export interface HomeWidget {
  id: WidgetId
  /** A goal's target for today (goals only). */
  target?: number
  /** The rating's speed (the rating only); none follows your latest rated game. */
  speed?: Speed
}

/** The goals you set: the number each starts at, and its range. */
export const GOALS: Record<GoalId, { start: number; min: number; max: number }> = {
  reviews: { start: 1, min: 1, max: 10 },
  mistakes: { start: 3, min: 1, max: 10 },
  played: { start: 1, min: 1, max: 10 },
}
export const isGoal = (id: WidgetId): id is GoalId => id in GOALS

/** The cards in their usual order: goals the same way along come in this one. */
const ORDER: WidgetId[] = ['daily', 'reviews', 'mistakes', 'played', 'moments', 'rating', 'opening', 'phase']

const SPEEDS: readonly string[] = ['bullet', 'blitz', 'rapid', 'classical', 'daily', 'untimed']

/** What's saved made safe: known cards only, each once, targets inside their range. */
export function cleanWidgets(saved: unknown): HomeWidget[] {
  const out: HomeWidget[] = []
  for (const w of Array.isArray(saved) ? (saved as (HomeWidget | null)[]) : []) {
    const id = w?.id
    if (!id || !ORDER.includes(id) || out.some((o) => o.id === id)) continue
    const target = Number(w.target)
    if (isGoal(id) && w.target != null && Number.isFinite(target)) out.push({ id, target: Math.min(GOALS[id].max, Math.max(GOALS[id].min, Math.round(target))) })
    else if (id === 'rating' && w.speed && SPEEDS.includes(w.speed)) out.push({ id, speed: w.speed })
    else out.push({ id })
  }
  return out
}

/** What's saved with one card's setting changed. */
export function changeWidget(saved: HomeWidget[], id: WidgetId, change: Omit<HomeWidget, 'id'>): HomeWidget[] {
  return [...saved.filter((w) => w.id !== id), { id, ...change }]
}

/** A goal's target for today, or the number it starts at. */
export const targetOf = (saved: HomeWidget[], id: GoalId): number => saved.find((w) => w.id === id)?.target ?? GOALS[id].start

/** What the row is worked out from. A null isn't known yet: its card stays if it was there last time. */
export interface RowFacts {
  dailyDone: boolean
  /** `waiting`: this week's games not reviewed yet. `justPlayed`: the latest of them ended within the hour. */
  reviews: { count: number; target: number; waiting: number; justPlayed: boolean }
  mistakes: { count: number; target: number; waiting: number | null }
  /** `here`: you've played on Rookahead in the last 7 days. */
  played: { count: number; target: number; here: boolean }
  /** What you could post, from the last 7 days. */
  moments: number | null
  /** You've played a rated game this week. */
  rated: boolean
  /** You're part way through one, you know every line of those you began, or you've begun none. */
  opening: 'going' | 'known' | 'none'
  phase: boolean | null
}

export interface RowCard {
  id: WidgetId
  /** Done for today: it steps back, at the row's end. */
  done: boolean
}

/** With fewer cards than this, someone who has begun no opening is offered one. */
const FEW = 5

/**
 * The cards there are right now, in order: a game you've just played, then what ends today, then the goals not met
 * (the nearest to done first), then what you could post, then your numbers; what's done today goes to the end.
 */
export function rowOf(f: RowFacts, last: WidgetId[] = []): RowCard[] {
  const goal = (id: GoalId, { count, target }: { count: number; target: number }, left: boolean) => ({ id, done: count >= target || !left, near: count / target })
  const kept = (known: boolean | null, id: WidgetId) => known ?? last.includes(id)
  const cards: (RowCard & { near?: number })[] = []
  cards.push({ id: 'daily', done: f.dailyDone })
  if (f.reviews.waiting > 0 || f.reviews.count > 0) cards.push(goal('reviews', f.reviews, f.reviews.waiting > 0))
  if (f.mistakes.count > 0 || kept(f.mistakes.waiting == null ? null : f.mistakes.waiting > 0, 'mistakes')) cards.push(goal('mistakes', f.mistakes, f.mistakes.waiting !== 0))
  if (f.played.here || f.played.count > 0) cards.push(goal('played', f.played, true))
  if (kept(f.moments == null ? null : f.moments > 0, 'moments')) cards.push({ id: 'moments', done: false })
  if (f.rated) cards.push({ id: 'rating', done: false })
  if (f.opening === 'going') cards.push({ id: 'opening', done: false })
  if (kept(f.phase, 'phase')) cards.push({ id: 'phase', done: false })
  if (f.opening === 'none' && cards.length < FEW) cards.push({ id: 'opening', done: false })
  const place = (c: RowCard) => (c.done ? 4 : c.id === 'reviews' && f.reviews.justPlayed ? 0 : c.id === 'daily' ? 1 : isGoal(c.id) ? 2 : 3)
  return cards
    .sort((a, b) => place(a) - place(b) || (place(a) === 2 ? b.near! - a.near! : 0) || ORDER.indexOf(a.id) - ORDER.indexOf(b.id))
    .map(({ id, done }) => ({ id, done }))
}

/** The order you're looking at, kept: what has gone leaves, what's new comes in after the card it follows in `next`. */
export function keepOrder(shown: WidgetId[], next: WidgetId[]): WidgetId[] {
  const out = shown.filter((id) => next.includes(id))
  next.forEach((id, i) => {
    if (!out.includes(id)) out.splice(i ? out.indexOf(next[i - 1]) + 1 : 0, 0, id)
  })
  return out
}

export interface StudyCard {
  opening: Opening
  known: number
}

/** The opening you're part way through (the last you began), and whether there's one at all. */
export function studying(progress: OpeningProgress | undefined): { state: RowFacts['opening']; card: StudyCard | null } {
  const begun = [...new Set(Object.keys(progress ?? {}).map((k) => k.split('/')[0]))].reverse()
  const cards = begun.flatMap((id): StudyCard[] => {
    const opening = OPENINGS.find((o) => o.id === id)
    return opening ? [{ opening, known: Object.entries(progress!).filter(([k, at]) => k.startsWith(`${id}/`) && at === 2).length }] : []
  })
  const card = cards.find((c) => c.known < c.opening.lines) ?? null
  return { state: card ? 'going' : cards.length ? 'known' : 'none', card }
}

/** How long is left of today: "15h left", "40m left". */
export function leftToday(now = new Date()): string {
  const minutes = Math.max(1, Math.ceil((new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime() - now.getTime()) / 60_000))
  return minutes >= 60 ? `${Math.floor(minutes / 60)}h left` : `${minutes}m left`
}

// The row as it was last time, on this device: the loading screen has as many cards (index.html reads it too), and a
// card whose facts are still on their way keeps its place.
const ROW_KEY = 'rookahead.homeCards'

export function lastRow(): WidgetId[] {
  try {
    const ids: unknown = JSON.parse(localStorage.getItem(ROW_KEY) ?? 'null')
    return Array.isArray(ids) ? ORDER.filter((id) => ids.includes(id)) : []
  } catch {
    return []
  }
}

export function keepRow(ids: WidgetId[]): void {
  try {
    localStorage.setItem(ROW_KEY, JSON.stringify(ids))
  } catch {
    // The loading screen shows five; harmless.
  }
}
