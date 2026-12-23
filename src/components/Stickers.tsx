// Our pieces as stickers with the coach's eyes, cut out in white; and the same piece still missing, a dashed outline with a
// question mark in it: a friend who could be there.
import { STICKER_BOX as BOX, STICKER_EYES as EYES, STICKER_PATH as PATH, type StickerPiece } from '../lib/stickerShapes'

export function Sticker({ piece }: { piece: StickerPiece }) {
  const [x, y, gap, r] = EYES[piece]
  return (
    <svg className="sticker" viewBox={BOX} aria-hidden>
      <path className="cut" d={PATH[piece]} />
      <path className="body" d={PATH[piece]} />
      <ellipse cx={x - gap} cy={y} rx={r} ry={r * 1.45} />
      <ellipse cx={x + gap} cy={y} rx={r} ry={r * 1.45} />
    </svg>
  )
}

export function StickerGap({ piece }: { piece: StickerPiece }) {
  return (
    <svg className="sticker gap" viewBox={BOX} aria-hidden>
      <path d={PATH[piece]} />
      <text x="32" y="40.5" textAnchor="middle">
        ?
      </text>
    </svg>
  )
}
