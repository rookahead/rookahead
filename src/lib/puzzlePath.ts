// Levels, climbed with XP (lib/xp.ts). XP is apart from your rating, which says how strong you
// are, while XP says how much you've done. A guest has no account to count it: theirs comes from the rated puzzles
// solved on this device (`XP`).

/** What earns a guest's. */
export const XP = {
  /** A rated or theme puzzle solved without a slip, and more for one rated above you. */
  solve: 10,
  harder: 5,
  /** A puzzle missed still taught you something. */
  miss: 2,
}

/** The XP a level (from 0) takes to finish: 100 for the first, 25 more each one after. */
export const chapterNeed = (index: number) => 100 + 25 * index

/** Where `xp` puts you: the level you're on (from 0), the XP you have in it, and what it takes. */
export function chapterAt(xp: number): { index: number; into: number; need: number } {
  let index = 0
  let left = Math.max(0, xp)
  while (left >= chapterNeed(index)) left -= chapterNeed(index++)
  return { index, into: left, need: chapterNeed(index) }
}

/** XP for progress from before there was XP: a fair start from the puzzles already solved and played. */
export const xpFromHistory = (solved: number, played: number) => solved * 8 + Math.max(0, played - solved) * XP.miss
