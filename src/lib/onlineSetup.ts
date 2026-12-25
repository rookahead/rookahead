// The online game you last set up (its time, rated or not, the friend and your side), kept between visits so
// Play and Home's Play card offer the same one, and Home's way of asking Play to look for an opponent.
import { isFriendClock, isOnlineClock, type FriendClock, type OnlineClock, type Side } from './lichessPlay'

export interface OnlineSetup {
  clock: OnlineClock
  rated: boolean
  /**
   * Play a friend: the time (its own, as it can be blitz and a search can't), who (`mate`, a friend by their name here, or
   * `friend`, anyone's Lichess username; neither is whoever opens your link), whether a friend's game is a rated one on
   * Lichess, and your side.
   */
  friendClock: FriendClock
  mate: string
  friend: string
  friendRated: boolean
  color: Side | 'random'
}

export const DEFAULT_ONLINE: OnlineSetup = { clock: '10+0', rated: true, friendClock: '10+0', mate: '', friend: '', friendRated: false, color: 'random' }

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
      mate: typeof raw?.mate === 'string' ? raw.mate : '',
      friend: typeof raw?.friend === 'string' ? raw.friend : '',
      friendRated: raw?.friendRated === true,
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

/** Who to play: a friend by their name here, anyone by their Lichess username, or whoever opens your link (neither). */
export type FriendAsk = Pick<OnlineSetup, 'mate' | 'friend'>

// Play beside a name, or Invite by link: Play a friend opens with them picked.
let friendAsked: FriendAsk | null = null

export const askForFriend = (who: Partial<FriendAsk>) => {
  friendAsked = { mate: '', friend: '', ...who }
}

export function takeFriendAsk(): FriendAsk | null {
  const was = friendAsked
  friendAsked = null
  return was
}
