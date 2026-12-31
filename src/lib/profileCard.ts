// Draws the card your profile is shared with: a code that opens it, your face in the middle, your name and
// ratings. One picture, shown in the dialog (ShareProfile.tsx) and saved as it is. Loaded when it's asked for.
import QRCode from 'qrcode'
import { chosenPiece, FACE_PIECES, isPhoto, namePiece } from '../components/DefaultFace'

export interface ProfileCard {
  username: string
  avatarUrl: string | null
  /** The address the code opens. */
  url: string
  ratings: { label: string; rating: number }[]
}

/** Laid out 360 wide and drawn three times as large, so the saved picture is sharp. */
export const CARD = { width: 360, height: 456, scale: 3 }

const INK = '#111113'
const MUTED = '#6a6a72'
const LINE = '#e4e4e8'
const DISPLAY = "'Elms Sans Variable', sans-serif"
const UI = "'Cabin Variable', sans-serif"
const MONO = "'DM Mono', monospace"

const CODE = 232
/** Dots left out around the face, from the middle one: the code carries enough spare to be read without them. */
const GAP = 4
/** How long a photo has to arrive before your piece takes its place. */
const PHOTO_WAIT_MS = 4000

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image()
    // Without it a photo from another site would stop the canvas being saved.
    img.crossOrigin = 'anonymous'
    img.referrerPolicy = 'no-referrer'
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = src
    setTimeout(() => resolve(null), PHOTO_WAIT_MS)
  })
}

const box = (ctx: CanvasRenderingContext2D, x: number, y: number, size: number, r: number) => {
  ctx.beginPath()
  ctx.roundRect(x, y, size, size, r)
}

/** Text in the middle of `x`, smaller when it's too long for `max`. */
function centred(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, font: (px: number) => string, max: number) {
  ctx.font = font(size)
  const wide = ctx.measureText(text).width
  if (wide > max) ctx.font = font((size * max) / wide)
  ctx.textAlign = 'center'
  ctx.fillText(text, x, y)
}

/** The code: round dots, three rounded corners, and your face in the middle. */
function drawCode(ctx: CanvasRenderingContext2D, card: ProfileCard, photo: HTMLImageElement | null, left: number, top: number) {
  const { modules } = QRCode.create(card.url, { errorCorrectionLevel: 'H' })
  const n = modules.size
  const corner = (x: number, y: number) => (x < 7 && y < 7) || (x >= n - 7 && y < 7) || (x < 7 && y >= n - 7)
  const mid = (n - 1) / 2
  ctx.save()
  ctx.translate(left, top)
  ctx.scale(CODE / n, CODE / n)
  ctx.fillStyle = ctx.strokeStyle = INK
  ctx.beginPath()
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      if (!modules.get(y, x) || corner(x, y) || (Math.abs(x - mid) <= GAP && Math.abs(y - mid) <= GAP)) continue
      ctx.moveTo(x + 1, y + 0.5)
      ctx.arc(x + 0.5, y + 0.5, 0.5, 0, Math.PI * 2)
    }
  ctx.fill()
  ctx.lineWidth = 1
  for (const [x, y] of [
    [0, 0],
    [n - 7, 0],
    [0, n - 7],
  ]) {
    box(ctx, x + 0.5, y + 0.5, 6, 1.9)
    ctx.stroke()
    box(ctx, x + 2, y + 2, 3, 1)
    ctx.fill()
  }

  const size = 7.8
  const at = n / 2 - size / 2
  box(ctx, at, at, size, size / 2)
  ctx.clip()
  if (photo) {
    // Filling its square, as a photo does everywhere else.
    const side = Math.min(photo.naturalWidth, photo.naturalHeight)
    ctx.drawImage(photo, (photo.naturalWidth - side) / 2, (photo.naturalHeight - side) / 2, side, side, at, at, size, size)
  } else {
    ctx.fillStyle = '#dcdce0'
    ctx.fill()
    ctx.translate(n / 2, n / 2)
    ctx.scale((size / 24) * 0.66, (size / 24) * 0.66)
    ctx.translate(-12, -12)
    ctx.fillStyle = '#56565c'
    ctx.fill(new Path2D(FACE_PIECES[chosenPiece(card.avatarUrl) ?? namePiece(card.username)]), 'evenodd')
  }
  ctx.restore()
}

/** Draws the card, once its fonts and your photo are here. */
export async function drawProfileCard(canvas: HTMLCanvasElement, card: ProfileCard) {
  const [logo, photo] = await Promise.all([
    loadImage('/favicon.svg'),
    isPhoto(card.avatarUrl) ? loadImage(card.avatarUrl) : null,
    ...[`600 24px ${DISPLAY}`, `500 18px ${MONO}`, `400 13px ${UI}`].map((f) => document.fonts.load(f).catch(() => null)),
  ] as [Promise<HTMLImageElement | null>, Promise<HTMLImageElement | null> | null])
  const { width, height, scale } = CARD
  const pad = 24
  canvas.width = width * scale
  canvas.height = height * scale
  const ctx = canvas.getContext('2d')!
  ctx.scale(scale, scale)
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, width, height)

  drawCode(ctx, card, photo, (width - CODE) / 2, 30)

  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = INK
  centred(ctx, card.username, width / 2, 302, 24, (px) => `600 ${px}px ${DISPLAY}`, width - pad * 2)

  ctx.fillStyle = LINE
  ctx.fillRect(pad, 322, width - pad * 2, 1)
  const each = (width - pad * 2) / Math.max(1, card.ratings.length)
  card.ratings.forEach((r, i) => {
    const x = pad + each * (i + 0.5)
    ctx.fillStyle = INK
    centred(ctx, String(r.rating), x, 356, 18, (px) => `500 ${px}px ${MONO}`, each - 8)
    ctx.fillStyle = MUTED
    centred(ctx, r.label, x, 374, 13, (px) => `400 ${px}px ${UI}`, each - 8)
  })

  // Ours: the logo in its colours, and where the code goes.
  const mark = 32
  const foot = height - pad - mark
  if (logo) {
    ctx.save()
    box(ctx, pad, foot, mark, 8)
    ctx.clip()
    ctx.drawImage(logo, pad, foot, mark, mark)
    ctx.restore()
  }
  const address = card.url.replace(/^https?:\/\//, '')
  const room = width - pad * 2 - mark - 12
  ctx.fillStyle = MUTED
  ctx.font = `400 14px ${UI}`
  const wide = ctx.measureText(address).width
  if (wide > room) ctx.font = `400 ${(14 * room) / wide}px ${UI}`
  ctx.textAlign = 'right'
  ctx.textBaseline = 'middle'
  ctx.fillText(address, width - pad, foot + mark / 2)
}
