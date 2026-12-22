import { useEffect, useState } from 'react'
import type { Milestone } from './milestones'

// The coin a milestone is shown with (components/CoinMoment.tsx): each once on this device, on Home, one at a time.

const KEY = 'rookahead.coins.v1'
const WINS_KEY = 'rookahead.wins.v1'
/** A total of wins reached before anyone was counting: it was some time ago. */
const BEFORE_MS = 7 * 86400000
const WAIT_MS = 900

function read<T>(key: string, who: string): T | null {
  try {
    const kept = JSON.parse(localStorage.getItem(key) ?? 'null') as (T & { who?: string }) | null
    return kept?.who === who ? kept : null
  } catch {
    return null
  }
}
function write(key: string, value: object) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Storage full: it may be shown again.
  }
}

/** When a total of wins was first seen here: Lichess only says how many there are. */
export function winsSince(who: string, n: number, now = Date.now()): number {
  const kept = read<{ n: number; at: number }>(WINS_KEY, who)
  if (kept && kept.n >= n) return kept.at
  const at = kept ? now : now - BEFORE_MS
  write(WINS_KEY, { who, n, at })
  return at
}

/**
 * The one to show: the newest that hasn't been, nor posted; null when there's none. A week's place isn't settled until the
 * week is.
 */
export function freshCoin(list: readonly Milestone[], told: readonly string[], shared: (key: string) => boolean): Milestone | null {
  return list.filter((m) => m.facts.what !== 'xp' && !told.includes(m.key) && !shared(m.key)).sort((a, b) => b.at - a.at)[0] ?? null
}

/**
 * The coin to show now, and what puts it away. It waits for a new level, or any window, to be over. Whatever else there is
 * counts as shown with it, so they never come one after another; Home's Share your moments still has them.
 */
export function useCoin(who: string | null, list: Milestone[] | null, shared: (key: string) => boolean): [Milestone | null, () => void] {
  const [coin, setCoin] = useState<Milestone | null>(null)
  useEffect(() => {
    if (!who || !list || coin) return
    const told = read<{ told: string[] }>(KEY, who)?.told ?? []
    const fresh = freshCoin(list, told, shared)
    if (!fresh) return
    let timer = 0
    const show = () => {
      if (document.hidden || document.querySelector('dialog[open]') || 'levelUp' in document.documentElement.dataset) {
        timer = window.setTimeout(show, WAIT_MS)
        return
      }
      write(KEY, { who, told: [...new Set([...told, ...list.map((m) => m.key)])] })
      setCoin(fresh)
    }
    timer = window.setTimeout(show, WAIT_MS)
    return () => clearTimeout(timer)
  }, [who, list, coin, shared])
  return [coin, () => setCoin(null)]
}
