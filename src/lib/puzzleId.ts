// Every puzzle from your games has its own ID: five letters that are yours and its number, "#MLORD12". Yours start at 1 and
// count up as they come on the board (PuzzleProgress.mistakeIds keeps the order).

/**
 * A player's five letters, out of their name: its first and its last four ("MelonLord-009" is MLORD). An account's come from
 * the server (hooks/usePuzzleCode.ts), which makes them the same way and never gives two accounts the same.
 */
export function playerCode(name: string): string {
  const letters = name
    .normalize('NFD')
    .toUpperCase()
    .replace(/[^A-Z]/g, '')
  const code = letters.length > 5 ? letters[0] + letters.slice(-4) : letters
  if (code.length === 5) return code
  // A short name (or one with no letters) is filled up from the whole of it, always the same way.
  let n = 7
  for (const c of name) n = (n * 31 + c.codePointAt(0)!) >>> 0
  let out = code
  while (out.length < 5) {
    out += 'BCDFGHJKLMNPQRSTVWXZ'[n % 20]
    n = (n * 31 + 11) >>> 0
  }
  return out
}

/** A puzzle's number: its place among yours, or the next one if it's new. */
export const puzzleNumber = (ids: string[] = [], id: string): number => (ids.includes(id) ? ids.indexOf(id) : ids.length) + 1
