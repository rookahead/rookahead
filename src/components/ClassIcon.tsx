import type { CSSProperties, ReactNode } from 'react'
import { CLASS_INFO, DARK_MARKS, MARK_INK, type MoveClass } from '../lib/classify'
import MARKS from '../verdictMarks.json'

// Every mark is a shape, not text, so it looks the same everywhere: in the app, and in share images and GIFs,
// where an SVG drawn to a canvas can't use the page's fonts. The shapes are in verdictMarks.json, which the blog
// draws from too: !, ? and X are Saira Extra Condensed Black's (OFL), leaning 10°; each mark is centred by its own
// pixels, and ! and ? are half the badge's height.

/** In the lists (under 24px) the marks are a little bigger, to stay readable. */
const SMALL = 1.15

/** The colour on a badge's white layer (100 grid): the white is 6.5% of the badge, its corners 24%, the colour's 17.8%. */
export const TILE = { x: 6.5, y: 6.5, width: 87, height: 87, rx: 17.8 }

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

interface BadgeProps {
  color: string
  size?: number
  /** What it says; decoration without one. */
  label?: string
  children: ReactNode
}

/** A badge: its colour flat on an even white layer. The white is the element's own (index.css, .badge-tile), in whole screen pixels. */
export function Badge({ color, size = 28, label, children }: BadgeProps) {
  return (
    <svg
      className={`class-icon badge-tile ${size < 24 ? 'small' : ''}`}
      width={size}
      height={size}
      viewBox={`${TILE.x} ${TILE.y} ${TILE.width} ${TILE.height}`}
      style={{ '--s': `${size}px` } as CSSProperties}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <rect {...TILE} fill={color} />
      {children}
    </svg>
  )
}

/** A move's verdict badge, in the verdict's colour. */
export function ClassIcon({ cls, size = 18, title }: { cls: MoveClass; size?: number; title?: string }) {
  const info = CLASS_INFO[cls]
  return (
    <Badge color={info.color} size={size} label={title ?? info.label}>
      <ClassMark cls={cls} small={size < 24} />
    </Badge>
  )
}

/** The same badge with its white drawn in, for images, where the page's styles don't reach. */
export function DrawnBadge({ cls }: { cls: MoveClass }) {
  return (
    <svg width={100} height={100} viewBox="0 0 100 100">
      <rect width={100} height={100} rx={24} fill="#fff" />
      <rect {...TILE} fill={CLASS_INFO[cls].color} />
      <ClassMark cls={cls} />
    </svg>
  )
}
