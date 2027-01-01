// Cassie's face, moving. Her size, her eyes and her glow are springs, each at its own pace, so nothing lands on a beat.
// She stays square: she grows and shrinks, her sides curve a hair, and she never slants. She keeps a mood (awake,
// thinking with you, smiling) until something moves her to another. Between movements nothing runs: she sleeps until
// the next blink. (Her slow sway is the page's: index.css, .coach-face-sway.)
import { COACH_EYE, COACH_EYE_Y, COACH_EYES, COACH_HEAD } from '../components/RookCoach'

/**
 * A moment on a puzzle: a new one, a hint, a right move (`again`: one more, with no miss), a wrong one (`stumped`: on the
 * first move), solved with no miss, solved after one, or `rest`, nothing going on.
 */
export type Beat = 'new' | 'hint' | 'right' | 'again' | 'missed' | 'stumped' | 'solved' | 'after' | 'rest'

/** How long you can look at a puzzle before she starts thinking with you, in seconds. */
const STUCK = 18
/** How long she smiles at good news away from the puzzles, in seconds. */
const SMILE = 2.2
/** Where a hint's piece is, roughly: down and to her right. */
const BOARD = { x: 0.52, y: 0.85 }

// What can move: how stiff, how damped.
const SPRINGS = {
  // (Her eyes glide to what she looks at, in about a third of a second, and trail a little behind what moves.)
  lookX: [100, 19],
  lookY: [100, 19],
  turn: [60, 14],
  tilt: [60, 13],
  size: [170, 20],
  squash: [200, 23],
  pinch: [150, 21],
  raise: [240, 24],
  wide: [240, 25],
  squint: [190, 25],
  lid: [500, 42],
  slant: [300, 32],
  shut: [2600, 100],
  arc: [520, 40],
  wince: [700, 46],
  glow: [30, 11],
} satisfies Record<string, [number, number]>
type Part = keyof typeof SPRINGS
type Pose = Partial<Record<Part, number>>
const PARTS = Object.keys(SPRINGS) as Part[]

const AWAKE: Record<Part, number> = { lookX: 0, lookY: 0, turn: 0, tilt: 0, size: 1, squash: 0, pinch: 0, raise: 0, wide: 1.03, squint: 0, lid: 1, slant: 0, shut: 0, arc: 0, wince: 0, glow: 0 }
const MOODS = {
  awake: {},
  thinking: { squint: 0.7, pinch: -0.34, size: 0.9, glow: 1 },
  smiling: { arc: 1, pinch: 0.12 },
  wary: { squint: 0.5 },
} satisfies Record<string, Pose>
type Mood = keyof typeof MOODS

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
const f = (n: number) => +n.toFixed(2)
const rnd = (a: number, b: number) => a + Math.random() * (b - a)
const gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random())
/** Mostly near `mid`, now and then much longer: how people blink and look. */
const about = (mid: number, spread: number, lo: number, hi: number) => clamp(mid * Math.exp(spread * gauss()), lo, hi)

// Her head's outline, its straight sides in short pieces so that they can curve.
type Point = [number, number]
const OUTLINE = (() => {
  const t = COACH_HEAD.match(/[A-Z]|[\d.]+/g)!
  const out: { via: Point; to: Point; straight: boolean }[] = []
  let [x, y, i] = [0, 0, 0]
  const num = () => +t[i++]
  const line = (X: number, Y: number) => {
    const n = Math.max(1, Math.round(Math.hypot(X - x, Y - y) / 9))
    const at = (k: number): Point => [x + ((X - x) * k) / n, y + ((Y - y) * k) / n]
    for (let k = 1; k <= n; k++) out.push({ via: at(k - 0.5), to: at(k), straight: true })
    ;[x, y] = [X, Y]
  }
  while (i < t.length) {
    const c = t[i++]
    if (c === 'M') [x, y] = [num(), num()]
    else if (c === 'H') line(num(), y)
    else if (c === 'V') line(x, num())
    else if (c === 'Q') {
      const via: Point = [num(), num()]
      const to: Point = [num(), num()]
      out.push({ via, to, straight: false })
      ;[x, y] = to
    }
  }
  return out
})()
const FIRST: Point = [18, 18]
/** Her foot, and the middle of her. */
const FOOT = 94
const MID = 60

interface Face {
  head: string
  /** Each eye: filled when open, a line when it's shut, smiling or wincing. */
  eyes: { open: string; line: string }[]
  tip: string
  glow: number
  glowMove: string
}

/** Her drawing with her parts where they are, `up` off the ground. */
function drawn(v: Record<Part, number>, up = 0, speed = 0): Face {
  const squash = clamp(v.squash - clamp(Math.abs(speed) * 0.0004, 0, 0.04), -0.1, 0.1)
  const sy = (1 - squash) * v.size
  const sx = (1 + squash * 0.62) * v.size
  const bend = v.pinch * 5.4
  const lift = v.raise * 4.6 - clamp(speed * 0.013, -2.2, 2.2)
  const at = ([x, y]: Point): Point => {
    if (y < 24) y -= (lift * (24 - y)) / 12
    const u = (x - MID) / 42
    const w = (y - 53) / 41
    const X = x + u * bend * Math.max(0, 1 - w * w)
    const Y = y + w * bend * 0.62 * Math.max(0, 1 - u * u)
    return [MID + (X - MID) * sx, FOOT - (FOOT - Y) * sy]
  }
  const p = ([x, y]: Point) => `${f(x)} ${f(y)}`
  let from = at(FIRST)
  let head = `M${p(from)}`
  for (const { via, to, straight } of OUTLINE) {
    const end = at(to)
    const mid = at(via)
    head += `Q${p(straight ? [2 * mid[0] - (from[0] + end[0]) / 2, 2 * mid[1] - (from[1] + end[1]) / 2] : mid)} ${p(end)}`
    from = end
  }
  const shut = clamp(v.shut, 0, 1)
  const narrow = clamp(v.squint, 0, 1)
  const eyes = COACH_EYES.map((X) => {
    const side = X < MID ? -1 : 1
    // Narrowed they move apart, so they don't run together.
    const [cx, cy] = at([X + side * narrow * 3.4 + v.lookX * 8.5 + v.turn * 2, COACH_EYE_Y + v.lookY * 6])
    const ry = COACH_EYE.ry * v.wide * (1 - narrow * 0.8) * (1 - shut * 0.9)
    const rx = COACH_EYE.rx * (1 + (v.wide - 1) * 0.7) * (1 + shut * 0.18)
    if (v.wince > 0.05) {
      const w = clamp(v.wince, 0, 1.15) * 5.4
      const out = cx + side * 6.4
      return { open: '', line: `M${f(out)} ${f(cy + 1 - w)}L${f(cx - side * 6.4)} ${f(cy + 1)}L${f(out)} ${f(cy + 1 + w)}` }
    }
    if (ry < 2.5 || v.arc > 0.08) {
      const a = clamp(v.arc, 0, 1.15)
      const y = cy + 2 + a * 2
      const w = COACH_EYE.rx * 1.17 - 2.25 + a * 0.6
      return { open: '', line: `M${f(cx - w)} ${f(y)}C${f(cx - w)} ${f(y - 11.5 * a)} ${f(cx + w)} ${f(y - 11.5 * a)} ${f(cx + w)} ${f(y)}` }
    }
    const r = Math.min(rx, ry)
    if (v.lid > 0.985) {
      const arc = `a${f(r)} ${f(r)} 0 0 1 `
      const [w, h] = [f(2 * (rx - r)), f(2 * (ry - r))]
      return { open: `M${f(cx - rx)} ${f(cy - ry + r)}${arc}${f(r)} ${f(-r)}h${w}${arc}${f(r)} ${f(r)}v${h}${arc}${f(-r)} ${f(r)}h${-w}${arc}${f(-r)} ${f(-r)}Z`, line: '' }
    }
    // A lid comes down over it, lower at its outer end (`slant`), or at its inner one (below 0: a glare).
    let open = ''
    for (let n = 0; n < 48; n++) {
      const a = (n / 48) * 2 * Math.PI
      const x = r * Math.cos(a) + (Math.abs(Math.cos(a)) < 1e-6 ? 0 : Math.sign(Math.cos(a))) * (rx - r)
      const y = r * Math.sin(a) + (Math.abs(Math.sin(a)) < 1e-6 ? 0 : Math.sign(Math.sin(a))) * (ry - r)
      const top = -ry + 2 * ry * (1 - v.lid) + side * v.slant * (x / rx) * ry * 0.5
      open += `${n ? 'L' : 'M'}${f(cx + x)} ${f(cy + Math.max(y, top))}`
    }
    return { open: `${open}Z`, line: '' }
  })
  const glow = clamp(v.glow, 0, 1)
  const turn = v.tilt + v.turn * 1.2
  const big = (0.94 + glow * 0.16) * v.size
  return {
    head,
    eyes,
    tip: `translate(0 ${f(-up)}) rotate(${f(turn)} ${f(MID + clamp(turn / 5, -1, 1) * 38)} ${FOOT})`,
    // Faint: about a fifth of her own brightness at her edge.
    glow: f(glow * 0.38),
    glowMove: `translateY(${f((-up / 92) * 100)}%) scale(${f(big)})`,
  }
}

const pose = (mood: Mood) => ({ ...AWAKE, ...MOODS[mood] })
/** Her face at rest, for the first frame. */
export const RESTING = drawn(AWAKE)

export interface Cassie {
  /** Something happened on the puzzle. */
  beat: (b: Beat) => void
  /** Good news: a smile for a moment. */
  cheer: () => void
  wary: (on: boolean) => void
  /** What she watches: a point on the screen, or nothing. `turn`: her head goes a little with her eyes. */
  watch: (at: { x: number; y: number } | null) => void
  stop: () => void
}

/** Brings the face drawn in `root` (CoachFace) to life. `still`: she only changes her face, with no movement. */
export function wakeCassie(root: HTMLElement, still: boolean): Cassie {
  const tip = root.querySelector('g')!
  const head = root.querySelector('.coach-face-head')!
  const eyes = [...root.querySelectorAll('.coach-face-eye')]
  const lines = [...root.querySelectorAll('.coach-face-line')]
  const glow = root.querySelector<HTMLElement>('.coach-face-glow')!

  const seconds = () => performance.now() / 1000
  const parts = Object.fromEntries(PARTS.map((k) => [k, { x: AWAKE[k], v: 0, to: AWAKE[k], pace: 1 }])) as Record<Part, { x: number; v: number; to: number; pace: number }>
  let now = seconds()
  let up = 0
  let speed = 0
  let mood: Mood = 'awake'
  let watching = false
  let frame = 0
  let timer = 0
  let stopped = false
  // What's to come: this moment's steps, the blink under way, and what goes on for as long as the mood does.
  type Kind = 'act' | 'blink' | 'mood'
  let queue: { at: number; kind: Kind; run: () => void }[] = []
  const later = (s: number, run: () => void, kind: Kind = 'act') => queue.push({ at: now + s, kind, run })
  const drop = (...kinds: Kind[]) => (queue = queue.filter((q) => !kinds.includes(q.kind)))

  const draw = () => {
    const d = drawn(Object.fromEntries(PARTS.map((k) => [k, parts[k].x])) as Record<Part, number>, up, speed)
    head.setAttribute('d', d.head)
    tip.setAttribute('transform', d.tip)
    d.eyes.forEach((e, i) => {
      eyes[i].setAttribute('d', e.open)
      lines[i].setAttribute('d', e.line)
    })
    glow.style.opacity = String(d.glow)
    glow.style.transform = d.glowMove
  }

  /** Moves on to `t`. True while anything is still moving. */
  const advance = (t: number) => {
    // Away for a while (asleep, or the tab hidden): pick up from just before now.
    if (t - now > 0.25) now = t - 0.25
    while (now < t) {
      const h = Math.min(0.004, t - now)
      now = t - now <= 0.004 ? t : now + h
      for (const due of queue.filter((q) => q.at <= now)) {
        // (One step can call off another.)
        if (!queue.includes(due)) continue
        queue.splice(queue.indexOf(due), 1)
        due.run()
      }
      for (const k of PARTS) {
        const q = parts[k]
        const [stiff, damp] = SPRINGS[k]
        q.v += ((q.to - q.x) * stiff * q.pace * q.pace - q.v * damp * q.pace) * h
        q.x += q.v * h
      }
      if (up > 0 || speed > 0) {
        speed -= 780 * h
        up += speed * h
        if (up <= 0) {
          parts.squash.v -= speed * 0.008
          up = speed = 0
        }
      }
    }
    return up > 0 || PARTS.some((k) => Math.abs(parts[k].v) > 0.004 || Math.abs(parts[k].to - parts[k].x) > 0.002)
  }
  const tick = () => {
    frame = 0
    const moving = advance(seconds())
    draw()
    if (moving) frame = requestAnimationFrame(tick)
    else sleep()
  }
  const sleep = () => {
    clearTimeout(timer)
    if (!queue.length) return
    timer = window.setTimeout(wake, Math.max(0, Math.min(...queue.map((q) => q.at)) - seconds()) * 1000)
  }
  const wake = () => {
    clearTimeout(timer)
    if (!frame && !stopped) frame = requestAnimationFrame(tick)
  }

  const set = (to: Pose, pace = 1) => {
    for (const k of Object.keys(to) as Part[]) Object.assign(parts[k], { to: to[k]!, pace })
  }
  const after = (s: number, to: Pose, pace?: number) => later(s, () => set(to, pace))
  const hop = (s: number, push: number) => later(s, () => up < 0.5 && (speed = push))
  const look = (s: number, { x, y }: { x: number; y: number }) => later(s, () => !watching && set({ lookX: x, lookY: y }))
  /** All of her but where she looks. */
  const body = (m: Mood, pace: number) => {
    const { lookX: _x, lookY: _y, turn: _t, ...rest } = pose(m)
    set(rest, pace)
  }

  // A blink is her eyelids and nothing else.
  const blink = (s: number) => {
    const shut = s + rnd(0.05, 0.075)
    if (mood === 'smiling') {
      later(s, () => set({ arc: 0.1 }, 2), 'blink')
      later(shut, () => set({ arc: 1 }, 1.5), 'blink')
    } else {
      later(s, () => set({ shut: 1 }), 'blink')
      later(shut, () => set({ shut: 0 }, 0.75), 'blink')
    }
  }
  const blinks = () =>
    later(
      about(4.2, 0.28, 2.4, 9),
      () => {
        blink(0)
        if (Math.random() < 0.15) blink(0.3)
        blinks()
      },
      'mood',
    )
  // Awake she faces you, give or take. Thinking, her eyes go over the board in small steps.
  const wander = () =>
    later(
      mood === 'thinking' ? about(1.1, 0.4, 0.4, 3) : about(3.2, 0.4, 1.5, 7),
      () => {
        if (!watching && mood === 'thinking') set({ lookX: rnd(-0.05, 0.6), lookY: rnd(0.15, 0.6) })
        else if (!watching && mood !== 'smiling') set({ lookX: gauss() * 0.09, lookY: gauss() * 0.07 })
        wander()
      },
      'mood',
    )
  /** Into a mood, `s` from now, and she stays in it. `solving`: looked at long enough, she thinks with you. */
  const settle = (s: number, to: Mood, pace: number, solving = false) =>
    later(s, () => {
      mood = to
      body(to, pace)
      drop('mood')
      if (!watching) set(to === 'thinking' ? { lookX: 0.3, lookY: 0.4, turn: 0.15 } : { lookX: 0, lookY: 0, turn: 0 })
      blinks()
      wander()
      if (solving) later(STUCK, () => settle(0, 'thinking', 0.8), 'mood')
    })

  const BEATS: Record<Beat, () => void> = {
    rest: () => settle(0, 'awake', 0.6),
    new() {
      set({ shut: 1 })
      after(0.08, { shut: 0, wide: 1.11, size: 1.015 })
      settle(0.6, 'awake', 0.7, true)
    },
    // She looks at the piece, at you, and at the piece again.
    hint() {
      set({ wide: 1.1 })
      look(0.3, BOARD)
      after(0.7, { size: 1.02 })
      after(0.95, { size: 1 })
      look(1.6, { x: 0, y: 0 })
      look(2, BOARD)
      settle(2.9, 'awake', 0.7, true)
    },
    right() {
      set({ wide: 1.14, size: 1.03 })
      set({ glow: 1 }, 3)
      after(0.6, { glow: 0 })
      settle(0.95, 'awake', 0.7, true)
    },
    again() {
      set({ squash: 0.03 })
      after(0.1, { squash: 0, wide: 1.19, size: 1.045, raise: 0.25 })
      after(0.1, { glow: 1 }, 3)
      after(0.75, { glow: 0 })
      hop(0.1, 48)
      settle(1.75, 'awake', 0.6, true)
    },
    missed: () => miss('awake'),
    stumped: () => miss('thinking'),
    solved() {
      set({ squash: 0.045, shut: 1 })
      after(0.14, { squash: 0, arc: 1, pinch: 0.24, size: 1.045, raise: 0.2 })
      after(0.14, { glow: 1 }, 3)
      after(0.8, { glow: 0 })
      hop(0.14, 84)
      hop(0.5, 52)
      settle(1.9, 'smiling', 0.6)
    },
    after() {
      set({ shut: 1 })
      after(0.12, { arc: 1, pinch: 0.15, size: 1.015 })
      after(0.12, { glow: 0.7 }, 2)
      after(0.7, { glow: 0 })
      settle(1, 'smiling', 0.5)
    },
  }
  function miss(then: Mood) {
    set({ wince: 1, size: 0.93, pinch: -0.2 })
    ;[-1.3, 1.3, -0.8, 0].forEach((tilt, i) => after(0.04 + i * 0.1, { tilt }, 2))
    // Cross with it: red, and a glare once the wince is over. Then she lets it go.
    cross(true)
    after(0.5, { wince: 0, lid: 0.7, slant: -1, size: 0.97 })
    later(1.6, () => cross(false))
    settle(1.7, then, 0.7, then === 'awake')
  }

  /** Red in the face (index.css), or back to her own colour. */
  const cross = (on: boolean) => root.toggleAttribute('data-cross', on)

  /** With no movement: straight to a face, which stays. */
  const show = (m: Mood, to: Pose = {}) => {
    const p: Record<Part, number> = { ...pose(m), glow: 0, ...to }
    for (const k of PARTS) Object.assign(parts[k], { x: p[k], v: 0, to: p[k] })
    draw()
  }

  const start = (run: () => void) => {
    now = seconds()
    drop('act', 'blink', 'mood')
    cross(false)
    run()
    wake()
  }
  if (!still) start(BEATS.rest)
  let smile = 0
  let calm = 0
  return {
    beat(b) {
      if (still) {
        const wrong = b === 'missed' || b === 'stumped'
        clearTimeout(calm)
        cross(wrong)
        if (wrong) calm = window.setTimeout(() => cross(false), 1600)
        return show(b === 'solved' || b === 'after' ? 'smiling' : wrong ? 'wary' : 'awake', b === 'hint' ? { lookX: BOARD.x, lookY: BOARD.y } : {})
      }
      start(() => {
        mood = 'awake'
        body('awake', 1)
        if (!watching) set({ lookX: 0, lookY: 0, turn: 0 })
        BEATS[b]()
      })
    },
    cheer() {
      clearTimeout(smile)
      if (still) {
        show('smiling')
        smile = window.setTimeout(() => show('awake'), SMILE * 1000)
      } else
        start(() => {
          BEATS.after()
          settle(SMILE, 'awake', 0.6)
        })
    },
    wary(on) {
      if (still) show(on ? 'wary' : 'awake')
      else start(() => settle(0, on ? 'wary' : 'awake', 0.8))
    },
    watch(at) {
      if (still || (!at && !watching)) return
      // Asleep, her clock stood still: bring it up to now, or her eyes would be most of the way there in one frame.
      if (!frame) now = seconds()
      watching = Boolean(at)
      if (at) {
        const box = root.getBoundingClientRect()
        const dx = at.x - (box.left + box.width / 2)
        const dy = at.y - (box.top + box.height / 2)
        // Full turn once it's a couple of hundred pixels away; closer, a little less.
        const reach = Math.min(1, Math.hypot(dx, dy) / 200)
        const angle = Math.atan2(dy, dx)
        const x = Math.cos(angle) * reach
        set({ lookX: x, lookY: Math.sin(angle) * reach })
        set({ turn: x * 0.6 })
      } else {
        set({ lookX: 0, lookY: 0, turn: 0 })
      }
      wake()
    },
    stop() {
      stopped = true
      cancelAnimationFrame(frame)
      clearTimeout(timer)
      clearTimeout(smile)
      clearTimeout(calm)
      queue = []
    },
  }
}
