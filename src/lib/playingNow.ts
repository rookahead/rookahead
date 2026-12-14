// Which of your friends are on Lichess, and the game they're playing there, asked for while a list of them is on screen.
import { useEffect, useState } from 'react'
import { activeText } from './friends'
import { SPEED_LABEL, speedOf } from './speed'

export interface OnLichess {
  online: boolean
  game: { id: string; speed: string } | null
}

const ASK_MS = 30_000
/** What was last heard, so opening a list again starts from it. */
let heard: Record<string, OnLichess> = {}

/** The answer, by username in small letters. */
export function readStatus(raw: unknown): Record<string, OnLichess> {
  if (!Array.isArray(raw)) return {}
  return Object.fromEntries(
    (raw as { id?: unknown; online?: unknown; playing?: { id?: unknown; clock?: unknown } }[]).flatMap((u) => {
      if (typeof u?.id !== 'string') return []
      const id = u.playing?.id
      const clock = u.playing?.clock
      return [[u.id.toLowerCase(), { online: u.online === true, game: typeof id === 'string' ? { id, speed: typeof clock === 'string' ? SPEED_LABEL[speedOf(clock, 'lichess')].toLowerCase() : 'a game' } : null }]]
    }),
  )
}

export function useOnLichess(names: (string | null)[]): Record<string, OnLichess> {
  const [now, setNow] = useState(heard)
  // Lichess answers about a hundred at a time.
  const ids = names.filter((n): n is string => Boolean(n)).slice(0, 100).join(',')
  useEffect(() => {
    if (!ids) return
    let live = true
    const ask = async () => {
      if (document.visibilityState !== 'visible') return
      try {
        const res = await fetch(`https://lichess.org/api/users/status?ids=${encodeURIComponent(ids)}&withGameMetas=true`)
        if (!res.ok) return
        heard = { ...heard, ...readStatus(await res.json()) }
        if (live) setNow(heard)
      } catch {
        // Offline: what's shown stays.
      }
    }
    void ask()
    const t = setInterval(() => void ask(), ASK_MS)
    document.addEventListener('visibilitychange', ask)
    return () => {
      live = false
      clearInterval(t)
      document.removeEventListener('visibilitychange', ask)
    }
  }, [ids])
  return now
}

export interface Presence {
  text: string
  here: boolean
  game: OnLichess['game']
}

/** "Playing rapid", "Active now", "Active 2 hours ago". */
export function presenceOf(f: { lichess: string | null; activeAt: number | null }, on: Record<string, OnLichess>): Presence {
  const there = f.lichess ? on[f.lichess.toLowerCase()] : undefined
  if (there?.game) return { text: `Playing ${there.game.speed}`, here: true, game: there.game }
  const text = there?.online ? 'Active now' : activeText(f.activeAt)
  return { text, here: text === 'Active now', game: null }
}
