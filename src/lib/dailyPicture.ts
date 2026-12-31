// The picture a daily puzzle is sent with: the position to solve, Cassie, and where it is. Loaded when it's asked for.
import { canvasToPng, drawBoard, prepareAssets } from './render'
import type { Color } from './evaluation'
import type { FrameSpec } from './frame'

export interface DailyPicture {
  no: number
  fen: string
  /** Whose move it is, at the foot of the board. */
  turn: Color
  /** The puzzle's done, and how, or it isn't. */
  how: 'open' | 'solved' | 'missed'
  theme: FrameSpec['theme']
}

const SAY = { solved: ['I solved it.', 'Can you?'], missed: ['It beat me.', 'Your turn.'], open: ['Can you', 'solve it?'] }
const PAPER = '#e9b8fb'
const INK = '#1c1424'
const DISPLAY = "'Elms Sans Variable', sans-serif"
const UI = "'Cabin Variable', sans-serif"
/** Laid out 292 wide, and drawn this many times as large. */
const SCALE = 1080 / 292
const PAD = 20
const SQUARE = 252 / 8
const CASSIE = 'M4 4H22V15H39V4H61V15H78V4H96V100H4Z'

/** Its first line, which goes with the link too. */
export const dailyWords = (how: DailyPicture['how']) => SAY[how].join(' ')

export async function dailyPicture({ no, fen, turn, how, theme }: DailyPicture): Promise<File> {
  const [{ pieces }] = await Promise.all([prepareAssets(), ...[`800 27px ${DISPLAY}`, `700 15px ${UI}`, `500 13px ${UI}`].map((f) => document.fonts.load(f).catch(() => null))])
  const canvas = document.createElement('canvas')
  canvas.width = 1080
  canvas.height = 1536
  const ctx = canvas.getContext('2d')!
  const px = (n: number) => Math.round(n * SCALE)
  ctx.fillStyle = PAPER
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.fillStyle = INK
  ctx.textBaseline = 'alphabetic'
  const write = (text: string, y: number, font: string, size: number) => {
    ctx.font = `${font.split(' ')[0]} ${px(size)}px ${font.slice(font.indexOf(' ') + 1)}`
    ctx.fillText(text, px(PAD), px(y))
  }
  write(SAY[how][0], 44, `800 ${DISPLAY}`, 27)
  write(SAY[how][1], 74, `800 ${DISPLAY}`, 27)

  // Cassie, at the right.
  ctx.save()
  ctx.translate(px(292 - PAD - 50), px(26))
  ctx.scale(px(50) / 100, px(50) / 100)
  ctx.fillStyle = '#fff'
  ctx.fill(new Path2D(CASSIE))
  ctx.fillStyle = ctx.strokeStyle = INK
  if (how === 'open') ctx.fill(new Path2D('M29.5 42a7.5 11 0 1 0 15 0a7.5 11 0 1 0-15 0zM63.5 42a7.5 11 0 1 0 15 0a7.5 11 0 1 0-15 0z'))
  else {
    ctx.lineWidth = 6.5
    ctx.lineCap = 'round'
    ctx.stroke(new Path2D(how === 'solved' ? 'M28 46q9-13 18 0M62 46q9-13 18 0' : 'M28 42h18M62 42h18'))
  }
  ctx.restore()

  const top = px(90)
  const square = px(SQUARE)
  ctx.save()
  ctx.beginPath()
  ctx.roundRect(px(PAD), top, square * 8, square * 8, px(6))
  ctx.clip()
  drawBoard(ctx, { fen, orientation: turn, theme }, px(PAD), top, square, pieces)
  ctx.restore()

  write(`${turn === 'white' ? 'White' : 'Black'} to move`, 365, `700 ${UI}`, 15)
  write(`Daily puzzle #${no}`, 394, `500 ${UI}`, 13)
  ctx.textAlign = 'right'
  ctx.fillText(`rookahead.com/daily/${no}`, px(292 - PAD), px(394))
  return new File([await canvasToPng(canvas)], `rookahead-daily-${no}.png`, { type: 'image/png' })
}
