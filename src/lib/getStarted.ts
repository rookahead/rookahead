// The Get started page: Home for a guest, until they go in. Going in lasts for the visit (this tab), so Home is then
// their games, as it is for anyone with an account. The installed app opens on those at once if there are any.
import { useSyncExternalStore } from 'react'
import { runningInstalled } from './install'

const KEY = 'rookahead.in'
const listeners = new Set<() => void>()

/** Who this browser has been used by: the username their games come by, and whether there are any. */
export function guestHere(): { name?: string; games: boolean } {
  try {
    const settings = JSON.parse(localStorage.getItem('rookahead.settings.v2') ?? '{}') as { chesscomUser?: string; lichessUser?: string }
    const played = JSON.parse(localStorage.getItem('rookahead.games.v1') ?? '[]') as unknown[]
    const name = settings.chesscomUser || settings.lichessUser || undefined
    return { name, games: !!(name || played?.length) }
  } catch {
    return { games: false }
  }
}

/** Whether this browser has a guest's games, or a username to get them by. (index.html asks the same.) */
export const hasGuestGames = () => guestHere().games

function read(): boolean {
  try {
    if (sessionStorage.getItem(KEY)) return true
  } catch {
    // No storage: asked again on a reload.
  }
  return runningInstalled() && hasGuestGames()
}

let inside = typeof window !== 'undefined' && read()

/** In (their games), or back to the Get started page (logged out). */
export function setInside(on: boolean): void {
  if (inside === on) return
  inside = on
  try {
    if (on) sessionStorage.setItem(KEY, '1')
    else sessionStorage.removeItem(KEY)
  } catch {
    // It still holds until the page is loaded again.
  }
  listeners.forEach((l) => l())
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

export const useInside = () => useSyncExternalStore(subscribe, () => inside)
