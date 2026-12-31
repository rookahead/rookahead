import { useEffect, useState } from 'react'
import { client, useAccount } from '../lib/account'
import { playerCode } from '../lib/puzzleId'

/** The account's five letters, kept on this device: they never change. */
const KEY = 'rookahead.puzzleCode'

function saved(id: string): string | null {
  try {
    const c = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { id?: string; code?: string } | null
    return c?.id === id && typeof c.code === 'string' ? c.code : null
  } catch {
    return null
  }
}

/** Asked once, however many are waiting for it. */
let asking: { id: string; code: Promise<string | null> } | null = null

async function ask(id: string): Promise<string | null> {
  const { data } = await (await client()).rpc('my_puzzle_code')
  if (typeof data !== 'string') return null
  try {
    localStorage.setItem(KEY, JSON.stringify({ id, code: data }))
  } catch {
    // Not kept: it's asked for again next time.
  }
  return data
}

function codeOf(id: string): Promise<string | null> {
  if (asking?.id !== id) {
    const code = ask(id).catch(() => null)
    asking = { id, code }
    // Couldn't be asked: the next puzzle tries again.
    void code.then((c) => c === null && (asking = null))
  }
  return asking!.code
}

/** The five letters your puzzles' IDs start with; null while the account's are on their way. Guests get theirs from `name`. */
export function usePuzzleCode(name: string): string | null {
  const { account, username } = useAccount()
  const id = account?.id
  const [asked, setAsked] = useState<{ id: string; code: string | null } | null>(null)
  const kept = id ? saved(id) : null
  useEffect(() => {
    if (!id || kept) return
    let live = true
    void codeOf(id).then((code) => live && setAsked({ id, code }))
    return () => {
      live = false
    }
  }, [id, kept])
  if (!id) return playerCode(name)
  if (kept) return kept
  // Couldn't be asked (offline, say): the same letters made here, right but for the rare two alike.
  return asked?.id === id ? (asked.code ?? playerCode(username ?? name)) : null
}
