import type { MoveClass, MoveReview } from './classify'

/** Each verdict in words: "b5 is a mistake". */
const WORDS: Record<MoveClass, string> = {
  legendary: 'legendary!',
  brilliant: 'brilliant!',
  great: 'clutch!',
  best: 'best',
  excellent: 'strong',
  good: 'solid',
  book: 'theory',
  inaccuracy: 'a slip',
  mistake: 'a mistake',
  miss: 'a miss',
  blunder: 'a blunder',
  forced: 'forced',
}

/** A verdict in words, "a blunder". */
export const verdictWords = (cls: MoveClass): string => WORDS[cls]

/** One-line verdict for a classified move, e.g. "Nxe5 is a blunder". */
export function moveHeadline(san: string, review: MoveReview): string {
  return `${san} is ${verdictWords(review.cls)}`
}

/** A second sentence giving context, when there's something useful to say. */
export function moveDetail(review: MoveReview, bestSan?: string): string | undefined {
  const bad = review.cls === 'inaccuracy' || review.cls === 'mistake' || review.cls === 'miss' || review.cls === 'blunder'
  if (review.missedMate && (bad || review.missedMate <= 3)) {
    const mate = `mate in ${review.missedMate}`
    return bestSan ? `${bestSan} had ${mate}.` : `There was ${mate}.`
  }
  if (review.fasterMate) return bestSan ? `${bestSan} mates in ${review.fasterMate}.` : `There was mate in ${review.fasterMate}.`
  // A missed win: winning before, about level or worse after.
  if (bad && review.winBefore >= 80 && review.winAfter <= 60) {
    return bestSan ? `This lets the win slip. ${bestSan} kept it.` : 'This lets the win slip.'
  }
  switch (review.cls) {
    case 'legendary':
      return 'A sound sacrifice, and few players would find it.'
    case 'brilliant':
      return 'A sound sacrifice — the material comes back with interest.'
    case 'great':
      return 'Nothing else holds the position together.'
    case 'miss':
      return bestSan ? `Your opponent slipped, and ${bestSan} would have punished it.` : 'Your opponent slipped, and this lets them off the hook.'
    case 'inaccuracy':
    case 'mistake':
    case 'blunder':
      return bestSan ? `${bestSan} was best.` : undefined
    case 'excellent':
    case 'good':
      return bestSan ? `${bestSan} was slightly stronger.` : undefined
    case 'best':
      return review.score.type === 'mate' && review.score.value === 0 ? 'Checkmate.' : 'Nothing on the board beats it.'
    case 'book':
      return 'A well-known opening move.'
    case 'forced':
      return 'The only legal move.'
    default:
      return undefined
  }
}
