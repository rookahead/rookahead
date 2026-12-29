// The board's pieces take their colours from the board. The drawings (pieces.css) are in the colours of the app's own
// blue board: a greyish navy for black. On any other board, black is a soft black, and White's edge and shade lean to
// the board's dark squares.
import type { BoardColors } from '../components/Board'

/** A side's colours: its body, its shade and the plate's, its edge, and the black knight's eye. */
export type PieceColors = Record<'black' | 'blackShade' | 'blackPlate' | 'blackEdge' | 'blackEye' | 'white' | 'whiteShade' | 'whitePlate' | 'whiteEdge', string>

/** What the drawings are in (scripts/pieces/contour). */
export const DRAWN: PieceColors = {
  black: '#313949',
  blackShade: '#262d3b',
  blackPlate: '#29303f',
  blackEdge: '#11161f',
  blackEye: '#5b626f',
  white: '#f9fbfe',
  whiteShade: '#d7deed',
  whitePlate: '#e2e8f3',
  whiteEdge: '#334770',
}

/** The dark squares the drawings are made for. */
const DRAWN_FOR = '#3c6bd7'

const SOFT_BLACK = { black: '#3e3e3e', blackShade: '#313131', blackPlate: '#353535', blackEdge: '#191919', blackEye: '#6d6d6d' }

/** A colour's strength and hue (OKLCH's chroma and angle). */
function tone(hex: string): [number, number] {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459085 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  const x = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s
  const y = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  return [Math.hypot(x, y), Math.atan2(y, x)]
}

/** A colour from its lightness, strength and hue, as strong as a screen can show it. */
function toned(light: number, strength: number, hue: number): string {
  const x = strength * Math.cos(hue)
  const y = strength * Math.sin(hue)
  const l = (light + 0.3963377774 * x + 0.2158037573 * y) ** 3
  const m = (light - 0.1055613458 * x - 0.0638541728 * y) ** 3
  const s = (light - 0.0894841775 * x - 1.291485548 * y) ** 3
  const rgb = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s]
  if (strength > 0 && rgb.some((v) => v < -0.001 || v > 1.001)) return toned(light, Math.max(0, strength - 0.002), hue)
  const byte = (v: number) => {
    const c = Math.min(1, Math.max(0, v))
    return Math.round((c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055) * 255)
  }
  return `#${rgb.map((v) => byte(v).toString(16).padStart(2, '0')).join('')}`
}

/** The pieces' colours on a board. */
export function pieceColors({ dark }: Pick<BoardColors, 'dark'>): PieceColors {
  if (dark === DRAWN_FOR) return DRAWN
  const [strength, hue] = tone(dark)
  return {
    ...SOFT_BLACK,
    white: toned(0.987, 0.005, hue),
    whiteShade: toned(0.9, 0.011 + 0.06 * strength, hue),
    whitePlate: toned(0.93, 0.008 + 0.045 * strength, hue),
    whiteEdge: toned(0.4, 0.85 * (0.045 + 0.25 * strength), hue),
  }
}

/** A drawing with each of its colours changed. */
export function recolor(svg: string, to: (part: keyof PieceColors) => string): string {
  const parts = Object.fromEntries(Object.entries(DRAWN).map(([part, hex]) => [hex, part as keyof PieceColors]))
  return svg.replace(/#[0-9a-f]{6}\b/g, (hex) => (parts[hex] ? to(parts[hex]) : hex))
}

const NAMES = ['white', 'black'].flatMap((side) => ['pawn', 'knight', 'bishop', 'rook', 'queen', 'king'].map((role) => `--${side}-${role}`))

/** Puts the page's pieces in a board's colours. Contour's and Flat's: Solid and the classic set keep their own. */
export function paintPieces(board: Pick<BoardColors, 'dark'>) {
  const root = document.documentElement
  for (const name of NAMES) root.style.removeProperty(name)
  const colors = pieceColors(board)
  if (colors === DRAWN) return
  const css = getComputedStyle(root)
  const drawn = NAMES.map((name) => /base64,([\w+/=]+)/.exec(css.getPropertyValue(name))?.[1])
  drawn.forEach((data, i) => {
    if (data) root.style.setProperty(NAMES[i], `url('data:image/svg+xml;base64,${btoa(recolor(atob(data), (part) => colors[part]))}')`)
  })
}
