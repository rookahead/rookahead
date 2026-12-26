import { pieceUrls } from '../lib/render'
import type { Card } from '../lib/yearPost'
import { YearCard } from './YearCards'
import '../year.css'

// A card of the year in the board's place on the feed: the same drawing, cut to a square. Loaded with the first one there
// is to show; until then it's the card's own colour (RewindBoard, FeedPost.tsx).

let pieces: Record<string, string> = {}

/** The pieces, and the fonts the words are measured in. */
export async function ready() {
  const [urls] = await Promise.all([pieceUrls(), document.fonts.load("800 40px 'Elms Sans Variable'"), document.fonts.load("600 20px 'Cabin Variable'")])
  pieces = urls
}

export const YearSquare = ({ card }: { card: Card }) => <YearCard id={card.id} y={card.year} pieces={pieces} square />
