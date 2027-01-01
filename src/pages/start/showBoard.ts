// The boards on the Get started page, at the pace of a real game. One easing carries every move, a knight rises over
// the others, and a taken piece is pushed by the piece that takes it. A verdict is its badge; only a Brilliant move gets
// its name, and the one effect (lib/legendaryFlight.ts), where only here a queen turns on the way. At mate both kings say
// how it ended.
import { COACH_HEAD } from '../../components/RookCoach'
import { ROOK_CUP } from '../../components/ResultMark'
import { arrowsSvg, type ArrowKind } from '../../lib/boardArrows'
import { CLASS_INFO, DARK_MARKS, MARK_INK, SACRIFICES, type MoveClass } from '../../lib/classify'
import { BUMP, BUMP_MS, CONTACT_MS, FLIGHT, TAKEN, TAKEN_MS, WAVES, flightOf, followFlight, type Spot } from '../../lib/legendaryFlight'
import MARKS from '../../verdictMarks.json'
import type { Line, Shown } from './games'

export interface SayOptions {
  /** The badge's word beside it (a Brilliant move, how the game ended). */
  say?: boolean
  /** At a blitz pace. */
  fast?: boolean
  /** Squares to mark on top: picked up, where it can go, a hint. */
  marks?: [string, 'lit' | 'dot' | 'take' | 'hint'][]
}

/** From and to ("f1c4"), and what it says. */
export type ShowArrow = [string, ArrowKind]

export interface ShowBoard {
  /** This position, at once. */
  set(p: Shown, cls?: MoveClass, options?: SayOptions): void
  /** Anywhere else in the game: every piece goes straight to its place. */
  jump(p: Shown): Promise<void>
  /** The move that leads to this position, played. */
  play(p: Shown, cls?: MoveClass, options?: SayOptions): Promise<void>
  arrows(list: ShowArrow[]): void
  destroy(): void
}

export const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms))
export const holdsStill = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** A square's corner, in per cent of the board. */
export const cornerOf = (s: string): [number, number] => [(s.charCodeAt(0) - 97) * 12.5, (8 - Number(s[1])) * 12.5]

const EASE = [0.4, 0, 0.16, 1]
const GLIDE = `cubic-bezier(${EASE})`

/** When, from 0 to 1, a glide has covered this much of its way. */
function timeFor(covered: number): number {
  const bezier = (a: number, b: number, t: number) => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3
  let low = 0
  let high = 1
  for (let i = 0; i < 24; i++) {
    const mid = (low + high) / 2
    if (bezier(EASE[1], EASE[3], mid) < covered) low = mid
    else high = mid
  }
  return bezier(EASE[0], EASE[2], low)
}

const tile = (color: string, inside: string) =>
  `<svg viewBox="0 0 100 100"><rect width="100" height="100" rx="24" fill="#fff"/><rect x="6.5" y="6.5" width="87" height="87" rx="17.8" fill="${color}"/>${inside}</svg>`

/** A verdict's badge (ClassIcon's), as text. */
export function badgeSvg(cls: MoveClass): string {
  const mark: { d: string; line?: number } = MARKS[cls]
  const ink = DARK_MARKS.has(cls) ? MARK_INK : '#fff'
  return tile(CLASS_INFO[cls].color, `<path d="${mark.d}" ${mark.line ? `fill="none" stroke="${ink}" stroke-width="${mark.line}"` : `fill="${ink}" fill-rule="evenodd"`}/>`)
}

// How it ended, for each king: the coach knocked out, and the rook cup (ResultMark), on a verdict's square badge.
const RED = '#d4433a'
const BLUE = '#1b4ef5'
const IN_TILE = 'transform="translate(50 50) scale(.66) translate(-60 -53)"'
const LOST = tile(
  RED,
  `<path ${IN_TILE} d="${COACH_HEAD}" fill="#fff"/><path ${IN_TILE} d="M37 44L53 60M53 44L37 60M67 44L83 60M83 44L67 60" fill="none" stroke="${RED}" stroke-width="8" stroke-linecap="round"/>`,
)
const WON = tile(BLUE, `<path ${IN_TILE} d="${ROOK_CUP}" fill="#fff"/>`)

const div = (className: string, into: HTMLElement) => {
  const el = document.createElement('div')
  el.className = className
  into.append(el)
  return el
}

/** A canvas of eight by eight pixels, one a square. */
function cells(className: string) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 8
  canvas.className = className
  return { canvas, context: canvas.getContext('2d')! }
}

/** `winner`: the winning king gets its badge at mate too, not only the mated one. */
export function showBoard(el: HTMLElement, { kinds }: Line, { winner = false } = {}): ShowBoard {
  // A whole number of the screen's pixels to a square, or a line of the board shows along a coloured one.
  const fit = () => {
    el.style.width = el.style.left = el.style.top = ''
    const width = el.getBoundingClientRect().width, dpr = devicePixelRatio
    if (!width) return
    el.style.width = `${(Math.floor((width * dpr) / 8 + 0.01) * 8) / dpr}px`
    // Its corner too, as on the app's boards (Board.tsx).
    const r = el.getBoundingClientRect(), off = (v: number) => Math.round(v * dpr) / dpr - v
    el.style.left = `${off(r.left + scrollX)}px`
    el.style.top = `${off(r.top + scrollY)}px`
  }
  fit()
  // It moves when the page around it does: the window, the words beside it, a scrollbar.
  const watch = new ResizeObserver(fit)
  for (let node = el.parentElement; node && node !== document.documentElement; node = node.parentElement) watch.observe(node)

  const still = holdsStill()
  const clip = div('gs-squares', el)
  const under = div('', clip)
  const glow = cells('gs-veil low')
  clip.append(glow.canvas)
  const pieces: Record<string, HTMLElement> = {}
  for (const id in kinds) pieces[id] = div(`gs-piece card-piece ${kinds[id]}`, clip)
  const dark = cells('gs-veil')
  clip.append(dark.canvas)
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('viewBox', '0 0 8 8')
  svg.setAttribute('class', 'gs-arrows')
  el.append(svg)
  const over = div('gs-over', el)

  let now: Shown | null = null
  // Counts what's been asked for, so a move cut short by the next one stops there.
  let turn = 0

  const lit = (s: string, className: string, style = '') => {
    const [x, y] = cornerOf(s)
    return `<i class="${className}" style="left:${x}%;top:${y}%;${style}"></i>`
  }

  const put = (p: Shown) => {
    for (const id in pieces) {
      const s = p.at[id]
      const piece = pieces[id]
      piece.classList.toggle('gone', !s)
      piece.style.zIndex = s && s === p.to ? '4' : '1'
      if (!s) continue
      const [x, y] = cornerOf(s)
      piece.style.left = `${x}%`
      piece.style.top = `${y}%`
    }
  }

  const tint = (p: Shown, cls?: MoveClass, marks: SayOptions['marks'] = []) => {
    // Only a Legendary move's squares take its colour, as on the app's boards.
    const color = cls === 'legendary' ? '#8b5cf6' : null
    under.innerHTML =
      (p.from && p.to ? lit(p.from, 'lit', color ? `background:${color}70` : '') + lit(p.to, 'lit in', color ? `background:${color}cc` : '') : '') +
      marks.map(([s, kind]) => lit(s, kind)).join('')
  }
  const showCheck = (p: Shown) => p.check && under.insertAdjacentHTML('beforeend', lit(p.check, 'check'))

  const stop = () => {
    turn++
    dark.context.clearRect(0, 0, 8, 8)
    glow.context.clearRect(0, 0, 8, 8)
    el.getAnimations({ subtree: true }).forEach((a) => a.cancel())
  }

  /**
   * A badge on a square's corner, popped in, or stamped on when it has a word: that's on a slimmer strip that slides out
   * from behind it, to the right or left.
   */
  const tag = (s: string, badge: string, color: string, word: string, right: boolean) => {
    const [x, y] = cornerOf(s)
    const b = document.createElement('span')
    b.className = `gs-tag ${right ? '' : 'left'}`
    const shift = !right && x > 80 ? '0px' : `calc(var(--size) * ${right ? -0.55 : 0.45})`
    b.style.cssText = `top:${y}%;${right ? `left:${x + 12.5}%` : `right:${87.5 - x}%`};--tone:${color};translate:${shift} calc(var(--size) * ${y === 0 ? -0.12 : -0.45})`
    b.innerHTML = badge + (word && `<em>${word}</em>`)
    over.append(b)
    const strip = b.querySelector('em')
    // As wide as its word, measured again once its font is in.
    const fit = () => {
      if (!strip) return
      strip.style.setProperty('--wide', '0px')
      strip.style.setProperty('--wide', `${Math.ceil(strip.scrollWidth)}px`)
    }
    fit()
    void document.fonts.load('italic 700 16px "Saira Italic"').then(fit)
    if (still) return void b.classList.toggle('open', !!word)
    if (word)
      b.animate(
        [
          { scale: '2.4', rotate: '-14deg', opacity: 0 },
          { scale: '.86', rotate: '2deg', opacity: 1, offset: 0.6 },
          { scale: '1', rotate: '0deg' },
        ],
        { duration: 190, easing: 'ease-out' },
      )
    else b.animate([{ scale: 0.4, opacity: 0 }, {}], { duration: 200, easing: 'cubic-bezier(0.34, 1.56, 0.64, 1)' })
    const mine = turn
    if (word) setTimeout(() => mine === turn && b.classList.add('open'), 110)
  }

  const stamp = (p: Shown, cls?: MoveClass, say = false) => {
    over.innerHTML = ''
    if (p.mate && p.check) {
      const right = (s: string) => cornerOf(s)[0] < 60
      tag(p.check, LOST, RED, say ? 'Checkmate' : '', right(p.check))
      const king = winner && Object.keys(p.at).find((id) => /king/.test(kinds[id]) && p.at[id] !== p.check)
      if (king) tag(p.at[king], WON, BLUE, say ? 'Winner' : '', right(p.at[king]))
    } else if (cls && p.to) tag(p.to, badgeSvg(cls), CLASS_INFO[cls].color, say && SACRIFICES.has(cls) ? CLASS_INFO[cls].label : '', cornerOf(p.to)[0] < 50)
  }

  /** The badges on it go together. */
  const clearTags = () => {
    for (const b of over.children) {
      const gone = () => b.remove()
      b.animate({ opacity: [1, 0], scale: [1, 0.9] }, { duration: 150, easing: 'ease-in', fill: 'forwards' }).finished.then(gone, gone)
    }
  }

  const board: ShowBoard = {
    set(p, cls, { say, marks } = {}) {
      stop()
      now = p
      put(p)
      tint(p, cls, marks)
      showCheck(p)
      stamp(p, cls, say)
    },

    async jump(p) {
      const old = now
      if (still || !old) return this.set(p)
      stop()
      const mine = turn
      now = p
      put(p)
      tint(p)
      clearTags()
      for (const id in pieces) {
        const a = old.at[id]
        const b = p.at[id]
        if (a && b && a !== b) {
          const [x, y] = cornerOf(a)
          const [u, v] = cornerOf(b)
          pieces[id].animate({ translate: [`${(x - u) * 8}% ${(y - v) * 8}%`, '0 0'] }, { duration: 260, easing: GLIDE })
        } else if (b && !a) pieces[id].animate({ opacity: [0, 1] }, 200)
      }
      await wait(220)
      if (mine === turn) showCheck(p)
    },

    async play(p, cls, { say, fast } = {}) {
      const old = now
      const { from, to } = p
      if (still || !old || !from || !to || !Object.values(old.at).includes(from)) return this.set(p, cls, { say })
      stop()
      const mine = turn
      now = p
      over.innerHTML = ''
      const mover = Object.keys(p.at).find((id) => p.at[id] === to)!
      const piece = pieces[mover]
      const taken = Object.keys(old.at).find((id) => old.at[id] === to)
      const [x, y] = cornerOf(from)
      const [u, v] = cornerOf(to)
      const dx = u - x
      const dy = v - y
      const far = Math.hypot(dx, dy) / 12.5
      const knight = /knight/.test(kinds[mover])
      const legendary = cls !== undefined && SACRIFICES.has(cls)
      let ms = fast ? 140 + 9 * far : Math.min(380, 250 + 18 * far)
      // When it reaches the piece it takes, and when it counts as there.
      let touch = taken ? ms * timeFor(1 - (knight ? 0.42 : 0.6) / far) : 0
      let land = ms * 0.84

      put(p)
      under.innerHTML = lit(from, 'lit in')
      if (taken) pieces[taken].classList.remove('gone')
      const start = `${(x - u) * 8}% ${(y - v) * 8}%`
      piece.style.zIndex = '6'

      let landed: Promise<void> | undefined
      if (legendary) {
        const queen = /queen/.test(kinds[mover])
        const way: [Spot, Spot] = [[x / 12.5, y / 12.5], [u / 12.5, v / 12.5]]
        const flight = piece.animate(flightOf(...way, { turns: queen }), FLIGHT.rest)
        land = FLIGHT.land
        touch = land - CONTACT_MS
        landed = followFlight(flight, { dark: dark.context, glow: glow.context, from: way[0], to: way[1], wave: WAVES[cls === 'legendary' ? 'legendary' : 'brilliant'] }, () => mine === turn)
      } else {
        const [size, rise] = knight ? [1.14, 16] : [taken ? 1.09 : 1.05, 3]
        piece.animate({ translate: [start, '0 0'] }, { duration: ms, easing: GLIDE })
        piece.animate(
          [
            { scale: 1, transform: 'none', easing: 'cubic-bezier(.3,0,.5,1)' },
            { scale: size, transform: `translateY(-${rise}%)`, offset: 0.42, easing: 'cubic-bezier(.5,0,.6,1)' },
            { scale: 1, transform: 'none' },
          ],
          ms,
        )
      }

      // Castling: the rook goes with the king.
      for (const id in p.at) {
        if (id === mover || !old.at[id] || old.at[id] === p.at[id]) continue
        const [a, b] = cornerOf(old.at[id])
        const [c, d] = cornerOf(p.at[id])
        pieces[id].animate({ translate: [`${(a - c) * 8}% ${(b - d) * 8}%`, '0 0'] }, { duration: ms + 30, easing: GLIDE })
      }

      if (taken) {
        const hit = pieces[taken]
        const length = Math.hypot(dx, dy)
        const [a, b] = [dx / length, dy / length]
        const lean = (Math.abs(a) < 0.2 ? 1 : Math.sign(a)) * 46
        const time = legendary ? TAKEN_MS : fast ? 220 : 340
        hit.style.zIndex = '3'
        hit.animate(
          legendary
            ? TAKEN
            : [
                { translate: '0 0', rotate: '0deg', scale: 1, opacity: 1 },
                { opacity: 1, offset: 0.3 },
                { translate: `${a * 64}% ${b * 64 + 6}%`, rotate: `${lean}deg`, scale: 0.86, opacity: 0 },
              ],
          { duration: time, delay: touch, easing: 'cubic-bezier(.16,.7,.3,1)', fill: 'both' },
        )
        setTimeout(() => !now?.at[taken] && hit.classList.add('gone'), touch + time)
      }

      await (landed ?? wait(land))
      if (mine !== turn) return
      tint(p, cls)
      if (legendary) {
        clip.animate(BUMP, BUMP_MS)
        // The square is lit as it's hit.
        under.querySelector('.in')?.classList.remove('in')
      }
      showCheck(p)
      if (p.mate) await wait(140)
      if (mine !== turn) return
      stamp(p, cls, say)
      if (!legendary) await wait(ms * 0.16)
    },

    arrows(list) {
      svg.innerHTML = now ? arrowsSvg(list.map(([move, kind]) => ({ from: move.slice(0, 2), to: move.slice(2), kind })), Object.values(now.at)) : ''
    },

    destroy() {
      stop()
      watch.disconnect()
      el.replaceChildren()
      el.style.width = el.style.left = el.style.top = ''
    },
  }
  return board
}
