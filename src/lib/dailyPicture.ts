// The picture a daily puzzle is sent with: the position to solve, on the logo's near-black navy. Loaded when it's asked for.
import { FACE_PIECES } from '../components/DefaultFace'
import { ROOK } from '../components/RookLogo'
import WORDMARK from '../wordmark.json'
import { canvasToPng, drawBoard, prepareAssets } from './render'
import type { Color } from './evaluation'

export interface DailyPicture {
  no: number
  /** Of the month, for the page behind the board. */
  date: number
  fen: string
  /** Whose side the board's seen from. */
  turn: Color
  /** "White to mate in 3", under the board. */
  task: string
  /** The puzzle's done, and how, or it isn't. */
  how: 'open' | 'solved' | 'missed'
}

const SAY = { solved: ['I solved it.', 'Can you?'], missed: ['It beat me.', 'Your turn.'], open: ['Can you', 'solve it?'] }
/** The logo's navy, the big shapes on it, and its bright blue; and the tab icon's two blues. */
const NAVY = '#000d33'
const SHAPE = '#03195a'
const BRIGHT = '#2f66ff'
const TILE = '#dbe5ff'
const BLUE = '#1b4ef5'
/** Its board, the same for everyone whatever they play on: our blue, brighter for the dark behind it. */
const BOARD = { light: '#a8c6ff', dark: '#3a6cf5', lastMove: '' }
/** How large the shapes behind are drawn: our name, a piece, a calendar page. */
const NAME = 0.1
const PIECE = 122
const PAGE = 5.2
const DISPLAY = "'Elms Sans Variable', sans-serif"
const UI = "'Cabin Variable', sans-serif"
/** Laid out 360 wide, a phone's story, and drawn this many times as large. */
const WIDTH = 360
const HEIGHT = 640
const SCALE = 3
const PAD = 35

/** Its first line, which goes with the link too. */
export const dailyWords = (how: DailyPicture['how']) => SAY[how].join(' ')

type Ctx = CanvasRenderingContext2D
/** A drawing's own units, its middle (cx, cy) at x, y. */
function placed(ctx: Ctx, x: number, y: number, scale: number, turn: number, [cx, cy]: [number, number], draw: () => void) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate((turn * Math.PI) / 180)
  ctx.scale(scale, scale)
  ctx.translate(-cx, -cy)
  draw()
  ctx.restore()
}

/** Shapes all over, every other row half a step along, each turned its own way. */
const TURNS = [-12, 9, -6, 13, -9, 6, 11]
function scatter(stepX: number, stepY: number, draw: (x: number, y: number, turn: number, n: number) => void) {
  for (let row = 0; (row - 0.5) * stepY < HEIGHT; row++)
    // Two on in each row, so the same one is never next to itself.
    for (let x = row % 2 ? 0 : stepX / 2, n = row * 2; x < WIDTH + stepX / 2; x += stepX, n++) draw(x, row * stepY, TURNS[n % TURNS.length], n)
}

/** Our name, over and over, each line starting somewhere else. */
function names(ctx: Ctx) {
  const [r, o1, o2, k] = WORDMARK.letters.map((l) => l.d)
  const clip = new Path2D(WORDMARK.clip)
  const outline = (d: string) => new Path2D(d.slice(0, d.indexOf('M', 1)))
  const rook = [new Path2D(r), outline(o1), outline(o2), new Path2D(k)]
  const ahead = new Path2D(WORDMARK.ahead)
  const starts = [-1990, -580, -2350, -1510, -240, -2530]
  for (let row = 0; (row * 840 - 300) * NAME < HEIGHT; row++)
    for (let x = starts[row % 6] * NAME; x < WIDTH; x += 6560 * NAME)
      placed(ctx, x, (row * 840 - 300) * NAME, NAME, 0, [0, 0], () => {
        ctx.save()
        ctx.clip(clip)
        for (const p of rook) ctx.fill(p)
        ctx.restore()
        ctx.fill(ahead)
        ctx.fillStyle = NAVY
        for (const eye of [1155, 1895]) {
          ctx.beginPath()
          ctx.ellipse(eye, 350, 156, 200.6, 0, 0, Math.PI * 2)
          ctx.fill()
        }
      })
}

function pieces(ctx: Ctx) {
  const set = (['queen', 'knight', 'rook', 'bishop', 'king', 'pawn'] as const).map((p) => new Path2D(FACE_PIECES[p]))
  scatter(PIECE * 0.86, PIECE * 0.98, (x, y, turn, n) => placed(ctx, x, y, PIECE / 24, turn, [12, 12], () => ctx.fill(set[n % 6], 'evenodd')))
}

/** The daily puzzle's own mark (DailyIcon): a calendar page that's a puzzle piece, with the day on it. */
function days(ctx: Ctx, date: number) {
  scatter(PAGE * 25, PAGE * 23.5, (x, y, turn) =>
    placed(ctx, x, y, PAGE, turn, [12, 12], () => {
      ctx.fillStyle = SHAPE
      ctx.beginPath()
      ctx.roundRect(2, 4.5, 17.6, 17, 3.2)
      ctx.fill()
      ctx.fillStyle = NAVY
      ctx.fillRect(1.9, 8.4, 17.8, 1.3)
      ctx.beginPath()
      ctx.arc(10.8, 21.8, 2.6, 0, Math.PI * 2)
      ctx.fill()
      ctx.font = `800 7.6px ${DISPLAY}`
      ctx.textAlign = 'center'
      ctx.fillText(String(date), 10.8, 17.6)
      ctx.fillStyle = SHAPE
      ctx.beginPath()
      ctx.arc(20.6, 14.6, 2.7, 0, Math.PI * 2)
      ctx.roundRect(6.4, 2.4, 2.3, 4.6, 1.15)
      ctx.roundRect(13.9, 2.4, 2.3, 4.6, 1.15)
      ctx.fill()
    }),
  )
}

export async function dailyPicture({ no, date, fen, turn, task, how }: DailyPicture): Promise<File> {
  const [assets] = await Promise.all([prepareAssets(), ...[`800 23px ${DISPLAY}`, `600 16px ${UI}`, `700 15px ${UI}`, `500 13px ${UI}`].map((f) => document.fonts.load(f).catch(() => null))])
  const canvas = document.createElement('canvas')
  canvas.width = WIDTH * SCALE
  canvas.height = HEIGHT * SCALE
  const ctx = canvas.getContext('2d')!
  ctx.scale(SCALE, SCALE)
  ctx.fillStyle = NAVY
  ctx.fillRect(0, 0, WIDTH, HEIGHT)
  ctx.fillStyle = SHAPE
  // One a day, in turn: the same for everyone.
  ;[names, pieces, days][(no - 1) % 3](ctx, date)

  const write = (text: string, x: number, y: number, font: string, color: string) => {
    ctx.font = font
    ctx.fillStyle = color
    ctx.fillText(text, x, y)
  }
  write(SAY[how][0], PAD, 84, `800 23px ${DISPLAY}`, '#fff')
  write(SAY[how][1], PAD, 111, `800 23px ${DISPLAY}`, BRIGHT)
  ctx.fillStyle = BRIGHT
  // Its right edge on the board's.
  placed(ctx, WIDTH - PAD, 66, 2.25, 0, [19.5, 3], () => ctx.fill(new Path2D(ROOK)))

  // Whole pixels, so its squares meet cleanly.
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  const square = Math.round(((WIDTH - PAD * 2) * SCALE) / 8)
  drawBoard(ctx, { fen, orientation: turn, theme: BOARD }, (canvas.width - square * 8) / 2, 154 * SCALE, square, assets.pieces)
  ctx.restore()
  write(task, PAD, 477, `600 16px ${UI}`, '#fff')

  ctx.fillStyle = TILE
  ctx.beginPath()
  ctx.arc(PAD + 18, 575, 18, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = BLUE
  placed(ctx, PAD + 18, 575, 0.98, 0, [12, 12], () => ctx.fill(new Path2D(ROOK)))
  write(`Daily puzzle #${no}`, PAD + 46, 572, `700 15px ${UI}`, '#fff')
  write(`rookahead.com/daily/${no}`, PAD + 46, 590, `500 13px ${UI}`, '#c3cfff')
  return new File([await canvasToPng(canvas)], `rookahead-daily-${no}.png`, { type: 'image/png' })
}
