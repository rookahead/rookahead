import { expect, it } from 'vitest'
import type { MyGame } from './myGames'
import { activity } from './profile'
import { localDayNumber } from './puzzles'
import { loadProgress, recordVisit } from './puzzleStore'
import { timesHere } from './visits'

it('Activity on a new account is today, however many games Chess.com has', () => {
  const now = new Date(2026, 11, 25, 15)
  const day = localDayNumber(now)
  const games = Array.from({ length: 20 }, (_, i) => ({ source: 'chesscom', endedAt: now.getTime() - i * 86_400_000 }) as MyGame)
  const progress = recordVisit(loadProgress({ getItem: () => null, setItem: () => {}, removeItem: () => {} } as unknown as Storage), day)
  expect(activity(timesHere(progress, games, {}, day), 12, now).days).toBe(1)
  const here = { source: 'rookahead', endedAt: now.getTime() - 3 * 86_400_000 } as MyGame
  expect(activity(timesHere(progress, [...games, here], {}, day), 12, now).days).toBe(2)
})
