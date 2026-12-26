import { createContext, useContext, useId, type ReactNode } from 'react'
import type { Color } from '../lib/evaluation'
import { STICKER_EYES, STICKER_PATH, type StickerPiece } from '../lib/stickerShapes'
import { YEAR, type Clip, type Year } from '../lib/year'
import { CARD_COLOR, type CardId } from '../lib/yearPost'
import { commas, hourName, onBest, onGames, onHour, onOpening, onRating, onWorst, percent, ratingStory, times, totals, worstTitle, type Said } from '../lib/yearWords'
import { Cassie } from './YearCassie'

// The cards of "Your 2026 rewind", each one SVG on a 360×640 grid: the page shows it and the picture that's shared is
// the same drawing (lib/yearPicture.ts). So everything about its look is on the elements; year.css only adds movement.

const DISPLAY = "'Elms Sans Variable', sans-serif"
const UI = "'Cabin Variable', sans-serif"
const NAVY = '#12308f'
const YELLOW = '#ffcf4d'
const RED = '#ff6d5a'

/** The one light card: its words are navy. */
export const isPale = (id: CardId) => id === 'opening'

/** The cards this year has enough games for. */
export const cardsOf = (y: Year): CardId[] => ['games', y.rating && 'rating', y.opening && 'opening', y.hour && 'hour', y.best && 'best', y.worst && 'worst', 'you'].filter((c): c is CardId => Boolean(c))

/** What a card says, for a screen reader. */
export function cardLabel(id: CardId, y: Year): string {
  const story = y.rating && ratingStory(y.rating)
  const worst = y.worst && worstTitle(y.worst)
  const words: Record<CardId, string> = {
    games: `${commas(y.games)} ${y.games === 1 ? 'game' : 'games'} of chess. ${onGames(y).text}`,
    rating: story ? `${story.big} ${story.small}. ${onRating(y).text}` : '',
    opening: y.opening ? `${y.opening.name}, ${times(y.opening.games)} this year. ${onOpening(y).text}` : '',
    hour: y.hour ? `${hourName(y.hour.best)} is when you play best. ${onHour(y).text}` : '',
    best: y.best ? `You beat a ${commas(y.best.theirs!)}. ${onBest(y).text}` : '',
    worst: worst ? `${worst.join(' ')}. ${onWorst(y).text}` : '',
    you: `2026 made you ${y.kind.name}. ${totals(y).map(([k, v]) => `${k}: ${v}`).join(', ')}`,
  }
  return words[id]
}

/** The card being drawn: what its own shapes' ids end with, as there can be several on a page, and whether it's a square. */
const Drawn = createContext({ own: '', square: false })

// ── Words ──

let pen: CanvasRenderingContext2D | null = null
/** How wide words are, their letters `track` and their spaces `space` (of the size) closer together. */
function wide(text: string, size: number, weight: number, family: string, track = 0, space = 0): number {
  pen ??= document.createElement('canvas').getContext('2d')!
  pen.font = `${weight} ${size}px ${family}`
  return pen.measureText(text).width - text.length * track * size - (text.split(' ').length - 1) * space * size
}

function Words({ x, y, size, weight = 600, family = UI, fill = '#fff', anchor = 'start', track = 0, space = 0, max, opacity, className, children }: { x: number; y: number; size: number; weight?: number; family?: string; fill?: string; anchor?: 'start' | 'middle' | 'end'; track?: number; space?: number; max?: number; opacity?: number; className?: string; children: string }) {
  const w = max ? wide(children, size, weight, family, track, space) : 0
  const fit = max && w > max ? (size * max) / w : size
  return (
    <text className={className} x={x} y={y} fill={fill} opacity={opacity} textAnchor={anchor} style={{ font: `${weight} ${fit}px ${family}`, letterSpacing: `${-track * fit}px`, wordSpacing: `${-space * fit}px` }}>
      {children}
    </text>
  )
}

/** The card's few big words, and the line under them. */
const Title = ({ big, small, ink = '#fff', huge }: { big: string; small: string; ink?: string; huge?: boolean }) => (
  <>
    <Words className={huge ? 'year-count' : undefined} x={huge ? 22 : 25} y={huge ? 104 : 68} size={huge ? 84 : 39} weight={800} family={DISPLAY} fill={ink} track={huge ? 0.055 : 0.045} space={0.1} max={312}>
      {big}
    </Words>
    <Words x={26} y={huge ? 150 : 101} size={21} fill={ink} max={308}>
      {small}
    </Words>
  </>
)

/** Words in lines no wider than `max`, without one left alone at the end when it can be helped. */
function lines(text: string, max: number): string[] {
  const fits = (s: string) => wide(s, 18, 700, DISPLAY, 0.03, 0.08) <= max
  const words = text.split(' ')
  const out = ['']
  for (const w of words) {
    const next = `${out.at(-1)} ${w}`.trim()
    if (fits(next)) out[out.length - 1] = next
    else out.push(w)
  }
  const last = out.at(-1)!
  const before = out.at(-2)?.split(' ')
  if (before && before.length > 2 && !last.includes(' ')) {
    const moved = `${before.pop()} ${last}`
    if (fits(moved)) out.splice(-2, 2, before.join(' '), moved)
  }
  return out
}

// ── Cassie ──

/** Cassie at the foot of the card, saying it; on the dial she's in the middle of it, over her words. */
function Says({ mood, text, under }: Said & { under?: boolean }) {
  // Beside a square, not in it.
  if (useContext(Drawn).square) return null
  const said = lines(text, under ? 260 : 190)
  const w = Math.max(...said.map((l) => wide(l, 18, 700, DISPLAY, 0.03, 0.08))) + 32
  const h = said.length * 23 + 23
  const x = under ? 180 - w / 2 : 121
  const y = under ? 549 - h / 2 : 526 - h / 2
  return (
    <g>
      {!under && <Cassie mood={mood} at="translate(22 486) rotate(-4 40 41) scale(.8)" />}
      <path d={under ? `M170 ${y + 1}L180 ${y - 10}L190 ${y + 1}Z` : 'M122 517L110 526L122 535Z'} fill="#fff" />
      <rect x={x} y={y} width={w} height={h} rx="17" fill="#fff" />
      {said.map((l, i) => (
        <Words key={i} x={x + 16} y={y + 28 + i * 23} size={18} weight={700} family={DISPLAY} fill="#111" track={0.03} space={0.08}>
          {l}
        </Words>
      ))}
    </g>
  )
}

/** A piece as a sticker, its middle at `x`,`y` and `size` tall. */
function Piece({ piece, x, y, size, turn = 0, ink = NAVY }: { piece: StickerPiece; x: number; y: number; size: number; turn?: number; ink?: string }) {
  const { own } = useContext(Drawn)
  const [ex, ey, gap, r] = STICKER_EYES[piece]
  return (
    <g transform={`translate(${x} ${y}) rotate(${turn}) scale(${size / 58}) translate(-32 -32)`} fill="#111" strokeLinejoin="round">
      <path d={STICKER_PATH[piece]} fill="#fff" stroke="#fff" strokeWidth="9" filter={`url(#year-shade${own})`} />
      <path d={STICKER_PATH[piece]} fill="#fff" stroke={ink} strokeWidth="2.1" />
      <ellipse className="year-eye" cx={ex - gap} cy={ey} rx={r} ry={r * 1.45} />
      <ellipse className="year-eye" cx={ex + gap} cy={ey} rx={r} ry={r * 1.45} />
    </g>
  )
}

// ── The cards ──

/** What a card needs beyond the year: the pieces' pictures, and how far its board has played (all the way, unless it's playing). */
export interface CardProps {
  y: Year
  pieces: Record<string, string>
  step?: number
}

function Games({ y }: CardProps) {
  const most = Math.max(...y.months)
  const talk = onGames(y)
  return (
    <>
      <Title huge big={commas(y.games)} small={y.games === 1 ? 'game of chess' : 'games of chess'} />
      <g transform="translate(19 232)">
        {y.months.map((n, i) => {
          const h = n ? Math.max(14, Math.round((n / most) * 172)) : 0
          const tall = n === most && y.months.indexOf(most) === i
          return (
            <g key={i} transform={`translate(${9 + i * 25.4} 0)`}>
              {h > 0 && (
                <g className="year-tower" style={{ animationDelay: `${0.25 + i * 0.045}s` }}>
                  <path d={`M0 ${190 - h}h5v5h3.5v-5h4v5h3.500v-5h5v${h}H0Z`} fill={tall ? '#fff' : '#7ea4fb'} />
                  {tall && h > 40 && (
                    <>
                      <ellipse className="year-eye" cx="7" cy={209 - h} rx="2.3" ry="3.5" fill="#111" />
                      <ellipse className="year-eye" cx="14" cy={209 - h} rx="2.3" ry="3.5" fill="#111" />
                    </>
                  )}
                </g>
              )}
              <Words x={10.5} y={210} size={13} weight={tall ? 700 : 600} anchor="middle" fill={tall ? '#fff' : '#c9d6ff'}>
                {'JFMAMJJASOND'[i]}
              </Words>
            </g>
          )
        })}
      </g>
      <Says {...talk} />
    </>
  )
}

/** What a pawn grows into, by how far the rating went. */
const grown = (gain: number): StickerPiece => (gain >= 200 ? 'queen' : gain >= 100 ? 'rook' : gain >= 50 ? 'bishop' : 'knight')

function Rating({ y }: CardProps) {
  const r = y.rating!
  const story = ratingStory(r)
  const lo = Math.min(...r.line)
  const span = Math.max(60, r.best - lo)
  const px = (i: number) => 50 + (i / (r.line.length - 1)) * 252
  const py = (v: number) => 414 - ((v - lo) / span) * 124
  const path = r.line.map((v, i) => `${px(i).toFixed(1)} ${py(v).toFixed(1)}`).join('L')
  const down = story.way === 'down' || story.way === 'same'
  // The sticker stands where the story is: the best they got to, or where it ended.
  const at = story.way === 'best' ? r.line.indexOf(r.best) : r.line.length - 1
  const x = Math.min(px(at), 298)
  const top = py(r.line[at])
  return (
    <>
      <Title huge big={story.big} small={story.small} />
      <path className="year-area" d={`M${path}V436H50Z`} fill="#fff" fillOpacity=".12" />
      <path className="year-run" pathLength={1} d={`M${path}`} fill="none" stroke="#fff" strokeWidth="5" strokeLinejoin="round" strokeLinecap="round" />
      {at > 2 && (
        <g>
          <Piece piece="pawn" x={50} y={py(r.from) - 62} size={48} />
          <Words x={50} y={py(r.from) - 16} size={19} weight={800} family={DISPLAY} anchor="middle" track={0.03}>
            {commas(r.from)}
          </Words>
        </g>
      )}
      <g className="year-pop" style={{ animationDelay: '1.6s', transformOrigin: `${x}px ${top}px` }}>
        <Piece piece={down ? 'pawn' : grown((story.way === 'best' ? r.best : r.to) - r.from)} x={x} y={top - 66} size={92} turn={6} />
        <g transform={`translate(${x} ${top - 21}) rotate(-4)`}>
          <rect x="-36" y="-16" width="72" height="32" rx="9" fill={YELLOW} stroke="#fff" strokeWidth="3" />
          <Words x={0} y={7.500} size={21} weight={800} family={DISPLAY} fill={NAVY} anchor="middle" track={0.03} max={60}>
            {commas(r.line[at])}
          </Words>
        </g>
      </g>
      <Says {...onRating(y)} />
    </>
  )
}

const SIDE = 262
const SQ = SIDE / 8

/** A board and its pieces, after `step` of the clip's moves. */
function Board({ clip, color, pieces, step = clip.moves.length }: { clip: Clip; color: Color; pieces: Record<string, string>; step?: number }) {
  const { own } = useContext(Drawn)
  const spot = (square: string) => {
    const f = square.charCodeAt(0) - 97
    const r = 8 - Number(square[1])
    return color === 'white' ? [f * SQ, r * SQ] : [(7 - f) * SQ, (7 - r) * SQ]
  }
  const mark = (square: string, fill: string, key: string) => <rect key={key} x={spot(square)[0]} y={spot(square)[1]} width={SQ} height={SQ} fill={fill} />
  const last = step > 0 ? clip.moves[step - 1] : null
  return (
    <g transform="translate(49 166)">
      <rect x="-5" y="-5" width={SIDE + 10} height={SIDE + 10} rx="12" fill="#fff" filter={`url(#year-shade${own})`} />
      <g clipPath={`url(#year-board${own})`}>
        <rect width={SIDE} height={SIDE} fill="#a5b9e8" />
        <path d={Array.from({ length: 64 }, (_, i) => [i % 8, Math.floor(i / 8)]).filter(([f, r]) => (f + r) % 2).map(([f, r]) => `M${f * SQ} ${r * SQ}h${SQ}v${SQ}h${-SQ}Z`).join('')} fill="#3c6bd7" />
        {last && last.map((s, i) => mark(s, '#12aedb', `${step}${i}`))}
        {clip.mated && step === clip.moves.length && <g className="year-mate">{mark(clip.mated, '#cb3026', 'mate')}</g>}
        {clip.pieces.map((p) => {
          const now = p.at[step]
          // A piece that's been taken stays where it was, and goes as the other one arrives.
          const [x, y] = spot(now ?? p.at.slice(0, step).findLast((s) => s !== null)!)
          return <image key={p.id} className="year-piece" href={pieces[p.as[step]]} width={SQ} height={SQ} opacity={now ? 1 : 0} style={{ transform: `translate(${x}px, ${y}px)` }} />
        })}
      </g>
    </g>
  )
}

function Opening({ y, pieces, step }: CardProps) {
  const o = y.opening!
  return (
    <>
      <Title big={o.name} small={`${times(o.games)} this year`} ink={NAVY} />
      <Board clip={o.clip} color={o.color} pieces={pieces} step={step} />
      <Says {...onOpening(y)} />
    </>
  )
}

function Hour({ y }: CardProps) {
  const h = y.hour!
  const talk = onHour(y)
  const rates = h.rates.filter((r) => r !== null)
  const lo = Math.min(...rates)
  const hi = Math.max(...rates, lo + 0.1)
  const key: [string, string, string][] = [[YELLOW, hourName(h.best), percent(h.win)]]
  if (h.late !== null && h.best >= 5) key.push([RED, 'After midnight', percent(h.late)])
  const widths = key.map(([, a, b]) => 17 + wide(`${a} `, 15.5, 400, UI) + wide(b, 15.5, 700, UI))
  let x = 180 - (widths.reduce((a, b) => a + b, 0) + (key.length - 1) * 20) / 2
  return (
    <>
      <Title huge big={hourName(h.best)} small="is when you play best" />
      <g transform="translate(180 316)">
        {h.rates.map((rate, i) => {
          const a = ((i + 0.5) / 24) * 2 * Math.PI - Math.PI / 2
          const to = rate === null ? 64 : 72 + ((rate - lo) / (hi - lo)) * 42
          const at = (r: number) => ({ x: (Math.cos(a) * r).toFixed(1), y: (Math.sin(a) * r).toFixed(1) })
          return (
            <line
              key={i}
              className="year-hour"
              style={{ animationDelay: `${0.25 + i * 0.028}s` }}
              x1={at(59).x}
              y1={at(59).y}
              x2={at(to).x}
              y2={at(to).y}
              stroke={i === h.best ? YELLOW : i < 5 && h.late !== null && rate !== null ? RED : '#7079b8'}
              strokeOpacity={rate === null ? 0.4 : 1}
              strokeWidth="9.5"
              strokeLinecap="round"
            />
          )
        })}
        <Words x={0} y={-125} size={13} fill="#aab0dc" anchor="middle">
          Midnight
        </Words>
        <Words x={0} y={135} size={13} fill="#aab0dc" anchor="middle">
          Noon
        </Words>
        <Cassie mood={talk.mood} at="translate(-36 -37) scale(.72)" />
      </g>
      {key.map(([color, name, won], i) => {
        const from = x
        x += widths[i] + 20
        return (
          <g key={name}>
            <circle cx={from + 5.5} cy="472" r="5.5" fill={color} />
            <text x={from + 17} y="477.5" fill="#c6caea" style={{ font: `400 15.5px ${UI}` }}>
              {name}{' '}
              <tspan fill="#fff" style={{ fontWeight: 700 }}>
                {won}
              </tspan>
            </text>
          </g>
        )
      })}
      <Says {...talk} under />
    </>
  )
}

function Best({ y, pieces, step }: CardProps) {
  const m = y.best!
  return (
    <>
      <Title big={`You beat a ${commas(m.theirs!)}`} small={m.above && m.above > 0 ? `${commas(m.above)} points above you` : 'your best win this year'} />
      <Board clip={m.clip} color={m.color} pieces={pieces} step={step} />
      <Says {...onBest(y)} />
    </>
  )
}

function Worst({ y, pieces, step }: CardProps) {
  const [big, small] = worstTitle(y.worst!)
  return (
    <>
      <Title big={big} small={small} />
      <Board clip={y.worst!.clip} color={y.worst!.color} pieces={pieces} step={step} />
      <Says {...onWorst(y)} />
    </>
  )
}

function You({ y }: CardProps) {
  const list = totals(y)
  const across = list.length >= 3 ? 3 : list.length
  return (
    <>
      <Words x={180} y={52} size={19} anchor="middle" opacity={0.9}>
        2026 made you
      </Words>
      <Words x={180} y={98} size={43} weight={800} family={DISPLAY} anchor="middle" track={0.045} space={0.1} max={316}>
        {y.kind.name}
      </Words>
      <circle cx="180" cy="238" r="102" fill={YELLOW} />
      <g className="year-pop" style={{ animationDelay: '.25s', transformOrigin: '180px 238px' }}>
        <Piece piece={y.kind.piece} x={180} y={240} size={206} turn={-5} ink="#2c1470" />
      </g>
      {list.map(([name, value], i) => {
        const x = 26 + ((i % across) + 0.5) * (308 / across)
        const top = 418 + Math.floor(i / across) * 70 + (list.length <= 3 ? 34 : 0)
        return (
          <g key={name}>
            <Words x={x} y={top} size={14.5} weight={400} anchor="middle" opacity={0.85}>
              {name}
            </Words>
            <Words x={x} y={top + 28} size={27} weight={800} family={DISPLAY} anchor="middle" track={0.04} space={0.1} max={98}>
              {value}
            </Words>
          </g>
        )
      })}
    </>
  )
}

const BODY: Record<CardId, (p: CardProps) => ReactNode> = { games: Games, rating: Rating, opening: Opening, hour: Hour, best: Best, worst: Worst, you: You }

/** What a square shows of each card: from how far down, and how much. Under it there's room for what it is. */
const CUT: Record<CardId, [top: number, size: number]> = { games: [15, 500], rating: [10, 496], opening: [8, 495], hour: [13, 542], best: [8, 495], worst: [8, 495], you: [7, 589] }

const Logo = ({ pale, size }: { pale: boolean; size: number }) => (
  <svg width={size} height={size} viewBox="0 0 32 32">
    <rect width="32" height="32" rx="8" fill={pale ? '#fff' : '#a5b9e8'} />
    <path transform="translate(4 4)" fill="#3c6bd7" d="M5 3H8V5H10.5V3H13.5V5H16V3H19V11H15.5C15.5 15 16.5 17 19.5 18V21H4.5V18C7.5 17 8.5 15 8.5 11H5ZM10.01 6.5L9.09 9.7H11.19L12.11 6.5ZM14.51 6.5L13.59 9.7H15.69L16.61 6.5Z" />
  </svg>
)

/** Along the foot of a square, whatever its post is called: whose it is, what it is, and where to get one. The same size on
 * each, however much of its card shows. */
function Foot({ id, ink }: { id: CardId; ink: string }) {
  const [top, size] = CUT[id]
  const k = size / 495
  return (
    <g transform={`translate(${180 - 218 * k} ${top + size - 49 * k}) scale(${k})`}>
      <Logo pale={isPale(id)} size={28} />
      <Words x={38} y={21} size={20} weight={800} family={DISPLAY} fill={ink} track={0.03} space={0.08}>
        {`${YEAR} rewind`}
      </Words>
      <Words x={436} y={20.5} size={17} weight={650} fill={ink} anchor="end">
        {`rookahead.com/${YEAR}`}
      </Words>
    </g>
  )
}

/** One card. `bare`: without its colour, for a phone, where the page behind is that colour from edge to edge. `square`: a
 * post's picture, with what it is at the foot, and without Cassie's line and the name. */
export function YearCard({ id, bare, square = false, ...props }: CardProps & { id: CardId; bare?: boolean; square?: boolean }) {
  const own = useId()
  const Body = BODY[id]
  const [top, size] = CUT[id]
  // A square is wider than the card, so its colour goes on past the edges.
  const all = square ? { x: -400, y: -400, width: 1200, height: 1500 } : { width: 360, height: 640 }
  const ink = isPale(id) ? NAVY : '#fff'
  return (
    <svg className="year-svg" xmlns="http://www.w3.org/2000/svg" viewBox={square ? `${180 - size / 2} ${top} ${size} ${size}` : '0 0 360 640'} role="img" aria-label={cardLabel(id, props.y)}>
      <defs>
        <pattern id={`year-squares${own}`} width="200" height="200" patternUnits="userSpaceOnUse" patternTransform="rotate(-12)">
          <path d="M0 0H100V200H200V100H0Z" fill="#fff" fillOpacity={isPale(id) ? 0.25 : 0.055} />
        </pattern>
        <filter id={`year-shade${own}`} x="-20%" y="-20%" width="140%" height="150%">
          <feDropShadow dx="0" dy="3" stdDeviation="3" floodColor="#000" floodOpacity=".3" />
        </filter>
        <clipPath id={`year-board${own}`}>
          <rect width={SIDE} height={SIDE} rx="8" />
        </clipPath>
      </defs>
      {!bare && (
        <>
          <rect {...all} fill={CARD_COLOR[id]} />
          <rect {...all} fill={`url(#year-squares${own})`} />
        </>
      )}
      <Drawn value={{ own, square }}>
        <Body {...props} />
      </Drawn>
      {square ? (
        <Foot id={id} ink={ink} />
      ) : (
        <g transform="translate(26 592)">
          <Logo pale={isPale(id)} size={24} />
          <Words x={33} y={17} size={15} weight={650} fill={ink}>
            rookahead.com/2026
          </Words>
          <Words x={308} y={17} size={15} weight={400} fill={ink} anchor="end" opacity={0.75} max={124}>
            {props.y.name}
          </Words>
        </g>
      )}
    </svg>
  )
}
