// The game in progress against the computer (so a refresh continues it) and the last setup.
import { isClockSetting, type ClockSetting, type ClockState } from './clock'
import type { CoachMode } from './coachPlay'
import type { Color } from './evaluation'
import type { Outcome } from './playGame'

export interface PlaySetup {
  level: number
  color: Color | 'random'
  clock: ClockSetting
}

export interface LiveGame {
  id: string
  startFen: string
  /** Your colour. */
  color: Color
  setup: PlaySetup
  /** UCI moves from the start. */
  moves: string[]
  /** Seconds on the mover's clock after each move (one per move), for the time each took. Timed games only. */
  clocks?: number[]
  clock: ClockState | null
  takebacks: number
  hints: number
  outcome: Outcome | null
  startedAt: number
  /** Already written to the games list. */
  saved: boolean
  /** Played out from a position (a puzzle, a mistake, the analysis board): not saved or counted; Back returns to `from`. */
  practice?: { from: string }
  /** A game with the coach (see CoachGame). */
  coach?: CoachGame
}

/** A message in the chat with the coach: yours (a move, or a button you pressed) or hers (a bold start, then words). */
export interface ChatLine {
  who: 'you' | 'her'
  text: string
  title?: string
  /** Yours: a move. */
  move?: boolean
}

/**
 * A game with the coach: the mode (`stop` in games from before the modes), and how many moves have been checked and
 * played on from. Then what she stopped you for and the special moves you found, each as its ply and move, so checking
 * one again (after a reload, or once it's taken back and replayed) doesn't count it twice. The chat so far, and her
 * word on your last move, said with her reply once she's made it.
 */
export interface CoachGame {
  mode?: CoachMode
  stop?: string
  passed: number
  stopped: string[]
  found: string[]
  chat?: ChatLine[]
  /** `alone`: it's about her reply already, so the reply needs no words of its own. */
  react?: { title?: string; text: string; alone?: boolean } | null
}

export const DEFAULT_SETUP: PlaySetup = { level: 3, color: 'random', clock: 'none' }

const GAME_KEY = 'rookahead.play.v1'
const SETUP_KEY = 'rookahead.playSetup.v1'
const defaultStorage = (): Storage | undefined => (typeof localStorage === 'undefined' ? undefined : localStorage)

function read(key: string, storage?: Storage): unknown {
  try {
    return JSON.parse(storage?.getItem(key) ?? 'null')
  } catch {
    return null
  }
}

function write(key: string, value: unknown, storage?: Storage) {
  try {
    if (value === null) storage?.removeItem(key)
    else storage?.setItem(key, JSON.stringify(value))
  } catch {
    // Storage unavailable: not remembered.
  }
}

export function loadSetup(storage = defaultStorage()): PlaySetup {
  const s = read(SETUP_KEY, storage) as Partial<PlaySetup> | null
  const valid = s && Number.isInteger(s.level) && s.level! >= 1 && s.level! <= 8 && ['white', 'black', 'random'].includes(s.color as string) && isClockSetting(s.clock)
  return valid ? (s as PlaySetup) : DEFAULT_SETUP
}

export const saveSetup = (setup: PlaySetup, storage = defaultStorage()) => write(SETUP_KEY, setup, storage)

/** The game in progress, if any. A finished game is already in the games list, so it never comes back. */
export function loadLiveGame(storage = defaultStorage()): LiveGame | null {
  const g = read(GAME_KEY, storage) as LiveGame | null
  return g && typeof g.id === 'string' && Array.isArray(g.moves) && !g.outcome ? g : null
}

export const saveLiveGame = (game: LiveGame, storage = defaultStorage()) => write(GAME_KEY, game, storage)
export const clearLiveGame = (storage = defaultStorage()) => write(GAME_KEY, null, storage)

/** A position to play out against the computer, handed to Play as it opens (once). */
export interface PracticeAsk {
  fen: string
  /** The side you play. */
  color: Color
  /** Where it came from, for Back. */
  from: string
}

let practiceAsk: PracticeAsk | null = null

export const askPractice = (ask: PracticeAsk) => {
  practiceAsk = ask
}

let levelAsk: number | null = null

/** Play Cassie at this level, from a post on the feed: her setup opens on it. */
export const askLevel = (level: number) => {
  levelAsk = level
}

export function takeLevelAsk(): number | null {
  const ask = levelAsk
  levelAsk = null
  return ask
}

export function takePracticeAsk(): PracticeAsk | null {
  const ask = practiceAsk
  practiceAsk = null
  return ask
}
