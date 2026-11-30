import { CLASS_INFO, DARK_MARKS, MARK_INK, type MoveClass } from '../lib/classify'
import MARKS from '../verdictMarks.json'

// Every mark is a shape, not text, so it looks the same everywhere: in the app, and in share images and GIFs,
// where an SVG drawn to a canvas can't use the page's fonts. The shapes are in verdictMarks.json, which the blog
// draws from too: !, ? and X are Saira Extra Condensed Black's (OFL), leaning 10°; each mark is centred by its own
// pixels, and ! and ? are half the badge's height.

/** In the lists (under 24px) the marks are a little bigger, to stay readable. */
const SMALL = 1.15

/** A verdict's mark on a 100×100 square: black on yellow and the reds, white on the rest. */
export function ClassMark({ cls, small = false }: { cls: MoveClass; small?: boolean }) {
  const mark: { d: string; line?: number } = MARKS[cls]
  const ink = DARK_MARKS.has(cls) ? MARK_INK : '#fff'
  return (
    <g transform={small ? `translate(50 50) scale(${SMALL}) translate(-50 -50)` : undefined}>
      {mark.line ? <path d={mark.d} fill="none" stroke={ink} strokeWidth={mark.line} /> : <path d={mark.d} fill={ink} fillRule="evenodd" />}
    </g>
  )
}

/** A move's verdict badge: a rounded square in the verdict's colour with a white edge (bolder when small, so it shows). */
export function ClassIcon({ cls, size = 18, title }: { cls: MoveClass; size?: number; title?: string }) {
  const info = CLASS_INFO[cls]
  const small = size < 24
  const edge = small ? 8 : 6
  const inset = edge / 2 + 1
  return (
    <svg className="class-icon" width={size} height={size} viewBox="0 0 100 100" role="img" aria-label={title ?? info.label}>
      <rect x={inset} y={inset} width={100 - 2 * inset} height={100 - 2 * inset} rx="17" fill={info.color} stroke="#fff" strokeWidth={edge} />
      <ClassMark cls={cls} small={small} />
    </svg>
  )
}
