// The online game you last set up (its time, rated or not, the friend and your side), kept between visits so
// Play and Home's Play card offer the same one, and Home's way of asking Play to look for an opponent.
import { isFriendClock, isOnlineClock, type FriendClock, type OnlineClock, type Side } from './lichessPlay'

export interface OnlineSetup {
  clock: OnlineClock
  rated: boolean
  /** Play a friend: the time (its own, as it can be blitz and a search can't), their Lichess username, and your side. */
  friendClock: FriendClock
  friend: string
  color: Side | 'random'
}

export const DEFAULT_ONLINE: OnlineSetup = { clock: '10+0', rated: true, friendClock: '10+0', friend: '', color: 'random' }

const KEY = 'rookahead.onlineSetup'
const defaultStorage = (): Storage | undefined => (typeof localStorage === 'undefined' ? undefined : localStorage)

export function loadOnlineSetup(storage = defaultStorage()): OnlineSetup {
  try {
    const raw = JSON.parse(storage?.getItem(KEY) ?? 'null')
    const clock = isOnlineClock(raw?.clock) ? raw.clock : DEFAULT_ONLINE.clock
    return {
      clock,
      // A setup from before friends had their own time keeps the one it had.
      friendClock: isFriendClock(raw?.friendClock) ? raw.friendClock : clock,
      rated: raw?.rated !== false,
      friend: typeof raw?.friend === 'string' ? raw.friend : '',
      color: raw?.color === 'white' || raw?.color === 'black' ? raw.color : 'random',
    }
  } catch {
    return DEFAULT_ONLINE
  }
}

export function saveOnlineSetup(s: OnlineSetup, storage = defaultStorage()) {
  try {
    storage?.setItem(KEY, JSON.stringify(s))
  } catch {
    // Not remembered.
  }
}

// Home's Play button saves the setup, asks, and goes to Play online: Play starts the search as it shows.
let asked = false

export const askForSeek = () => {
  asked = true
}

/** Whether a search was asked for, once: asking again takes another press. */
export function takeSeekAsk(): boolean {
  const was = asked
  asked = false
  return was
}

// Someone's profile: Challenge opens Play a friend with their Lichess username filled in.
let friendAsked: string | null = null

export const askForFriend = (lichess: string) => {
  friendAsked = lichess
}

export function takeFriendAsk(): string | null {
  const was = friendAsked
  friendAsked = null
  return was
}
