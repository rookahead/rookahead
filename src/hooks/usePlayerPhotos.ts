import { useEffect, useState } from 'react'
import { playerPhoto } from '../lib/chesscom'

/** What's been found so far, by lowercase name; null for someone without a photo. */
const found = new Map<string, string | null>()
const asking = new Map<string, Promise<void>>()

function ask(name: string): Promise<void> {
  const under = asking.get(name)
  if (under) return under
  const going = playerPhoto(name)
    .then((url) => void found.set(name, url))
    .catch(() => {})
    .finally(() => asking.delete(name))
  asking.set(name, going)
  return going
}

/** Chess.com players' photos, by lowercase name. Missing while they load, and for whoever has none. */
export function usePlayerPhotos(names: string[]): Record<string, string | null> {
  const key = names.map((n) => n.toLowerCase()).join(' ')
  const [, redraw] = useState(0)
  useEffect(() => {
    let live = true
    for (const name of key.split(' ').filter((n) => n && !found.has(n))) void ask(name).then(() => live && redraw((n) => n + 1))
    return () => {
      live = false
    }
  }, [key])
  return Object.fromEntries(key.split(' ').map((n) => [n, found.get(n) ?? null]))
}
