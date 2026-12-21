// Our pieces as stickers with the coach's eyes, cut out in white; and the same piece still missing, a dashed outline with a
// question mark in it: a friend who could be there. The shapes are the board's pieces (scripts/pieces/contour), on their 64 grid.

export type StickerPiece = 'pawn' | 'knight' | 'bishop' | 'king'

const PATH: Record<StickerPiece, string> = {
  pawn:
    'M32 10.95C37.1 10.95 41.06 15.2 41.06 20.85C41.06 24.71 39.04 27.98 36.81 29.86L39.72 32.63Q40.82 33.92 39.11 35.01L37.81 35.9C38.91 40.78 40.35 44.01 42.97 46.63L45.51 49.16Q45.65 49.18 45.8 49.2C47.1 49.3 48 50.2 48 52.4V56.4H16V52.4C16 50.2 16.9 49.3 18.2 49.2Q18.35 49.18 18.49 49.16L21.03 46.63C23.65 44.01 25.09 40.78 26.19 35.9L24.89 35.01Q23.18 33.92 24.28 32.63L27.19 29.86C24.96 27.98 22.94 24.71 22.94 20.85C22.94 15.2 26.9 10.95 32 10.95Z',
  knight:
    'M32.91 8.88Q33.81 7.88 35.08 8.88C44.69 14.82 49.67 24.89 46.59 37.07C45.5 41.3 44.78 44.92 46.32 47.94C46.32 47.94 46.32 47.94 46.32 47.94L46.94 49.16Q47.12 49.18 47.3 49.2C48.6 49.3 49.5 50.2 49.5 52.4V56.4H14.5V52.4C14.5 50.2 15.4 49.3 16.7 49.2Q18.62 48.97 20.55 48.8L26.31 43.04C28.71 40.64 30.46 38 30.46 34.55Q30.37 32.54 28.19 33.85L21.94 37.27Q20.49 38.08 19.13 37.17L15.32 33.95Q13.69 32.54 14.87 30.53L25.38 18.35L24.93 12.21Q24.84 10.9 26.11 11.3L31.46 13.72Z',
  bishop:
    'M29.18 10.97A3 3.32 0 1 1 34.82 10.97C34.59 11.66 35.68 13.15 36.28 13.79C38.81 16.46 41.04 19.42 42.67 23.02L33.5 33.16Q32.83 33.9 33.58 34.82L35.5 36.85L44.5 27.45C46.33 34.92 44 41.55 39.33 45.06C38.64 45.64 38.02 46.61 37.6 48.45Q41.7 48.67 45.8 49.2C47.1 49.3 48 50.2 48 52.4V56.4H16V52.4C16 50.2 16.9 49.3 18.2 49.2Q22.3 48.67 26.4 48.45C25.98 46.61 25.36 45.64 24.67 45.06C18.67 41.09 17.42 33.99 20.17 27.17C21.9 22.38 24.38 18.18 27.69 14.08C28.32 13.15 29.41 11.66 29.18 10.97Z',
  king:
    'M28.86 5.76H35.14V11.88H40.54V17.82H35.14V22.82H45.59Q48.03 22.82 47.5 25.42C46.28 31.45 40.27 36.55 38.62 41.65C38.1 43.51 37.75 45.27 37.66 46.75Q37.66 46.75 37.66 46.75L37.56 48.45Q41.68 48.66 45.8 49.2C47.1 49.3 48 50.2 48 52.4V56.4H16V52.4C16 50.2 16.9 49.3 18.2 49.2Q22.32 48.66 26.44 48.45L26.34 46.75Q26.34 46.75 26.34 46.75C26.25 45.27 25.9 43.51 25.38 41.65C23.73 36.55 17.72 31.45 16.5 25.42Q15.97 22.82 18.41 22.82H28.86V17.82H23.46V11.88H28.86Z',
}
/** Between the eyes, how far each is from there, and how wide. */
const EYES: Record<StickerPiece, [x: number, y: number, gap: number, r: number]> = {
  pawn: [32, 19.2, 3.3, 1.65],
  knight: [28.4, 24.2, 3.3, 1.65],
  bishop: [32, 27, 3.4, 1.7],
  king: [32, 32.7, 4.1, 2],
}
const BOX = '8.5 1.4 47 61.2'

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
