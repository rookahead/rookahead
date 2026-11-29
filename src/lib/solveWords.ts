/** What to say about a clean solve, in two words: a long solution first (about one puzzle in seven), mate or not. */
export function solveWords(moves: number, mate: boolean): string {
  if (moves >= 4) return 'Clean sweep'
  return mate ? 'Mate found' : 'Puzzle solved'
}
