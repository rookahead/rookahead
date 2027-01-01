import { useEffect, useState } from 'react'
import { foundBy, WAIT_MS } from '../lib/hardToFind'

/** How many in a hundred would find each of these moves, by "fen|uci": null when it can't be told, missing while it's worked out. */
export function useFound(moves: { fen: string; uci: string }[]): Record<string, number | null> {
  const [found, setFound] = useState<Record<string, number | null>>({})
  const wanted = moves
    .map((m) => `${m.fen}|${m.uci}`)
    .filter((key) => !(key in found))
    .join(',')

  useEffect(() => {
    if (!wanted) return
    let live = true
    for (const key of wanted.split(',')) {
      const [fen, uci] = key.split('|')
      const late = new Promise<null>((done) => setTimeout(done, WAIT_MS, null))
      void Promise.race([foundBy(fen, uci), late]).then((by) => live && setFound((f) => ({ ...f, [key]: by })))
    }
    return () => {
      live = false
    }
  }, [wanted])

  return found
}
