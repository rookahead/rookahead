// The blog's background (the blog's own pages and the app's Blog tab): a faint board behind the posts, with a knight on
// it that goes where you point or tap, only by real knight moves, and takes the pawns it lands on. Left alone, it hunts
// them. It lands only on squares nothing covers. Nothing may be imported here: scripts/build-blog.mjs turns this one
// file into the blog's script. The styles are src/boardKnight.css.

interface Options {
  /** What a piece can't stand under: cards and words. */
  solid: string
  /** A piece's markup. */
  knight: string
  pawn: string
}

/** How long it follows where you pointed before it goes back to the pawns. */
const FOLLOW_MS = 2600

/** Puts the board and the knight behind what's in `host`; the function returned takes them away. */
export function startKnight(host: HTMLElement, { solid, knight: knightHtml, pawn: pawnHtml }: Options): () => void {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  const layer = document.createElement('div')
  layer.className = 'knight-board'
  layer.setAttribute('aria-hidden', 'true')
  host.prepend(layer)

  let stopGame: (() => void) | undefined
  let pointer: [number, number] | null = null
  let pointedAt = -Infinity
  let onMove: (() => void) | undefined
  let onPress: (() => void) | undefined

  function game() {
    const box = host.getBoundingClientRect()
    const S = box.width < 700 ? 48 : 64
    // A whole square is centred on the page's middle line, so both edges cut the board alike.
    const left = ((box.width / 2) % S) - S
    const cols = Math.ceil((box.width - left) / S)
    const rows = Math.floor(box.height / S)
    layer.style.setProperty('--s', `${S}px`)
    layer.style.setProperty('--left', `${left}px`)

    const covers = [...host.querySelectorAll(solid)].map((e) => {
      const b = e.getBoundingClientRect()
      return { l: b.left - box.left, t: b.top - box.top, r: b.right - box.left, b: b.bottom - box.top }
    })
    const at = (q: number): [number, number] => [left + (q % cols) * S, Math.floor(q / cols) * S]
    const spare = S * 0.12
    const free = new Set<number>()
    for (let q = 0; q < rows * cols; q++) {
      const [x, y] = at(q)
      if (x < -S * 0.06 || x + S > box.width + S * 0.06) continue
      if (!covers.some((c) => x + S - spare > c.l && x + spare < c.r && y + S - spare > c.t && y + spare < c.b)) free.add(q)
    }

    const jumps = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]]
    const next = (q: number) =>
      jumps
        .map(([dx, dy]) => [(q % cols) + dx, Math.floor(q / cols) + dy])
        .filter(([x, y]) => x >= 0 && x < cols && y >= 0)
        .map(([x, y]) => y * cols + x)
        .filter((n) => free.has(n))
    /** Every square it can get to, each with the one before it on the shortest way. */
    const reach = (from: number) => {
      const before = new Map<number, number>([[from, -1]])
      for (const q of before.keys()) for (const n of next(q)) if (!before.has(n)) before.set(n, q)
      return before
    }
    const onScreen = (q: number, pad = 0) => {
      const top = host.getBoundingClientRect().top + at(q)[1] + S / 2
      return top > -pad && top < innerHeight + pad
    }
    const pick = <T,>(list: T[]): T | undefined => list[Math.floor(Math.random() * list.length)]
    const inSight = () => [...free].filter((q) => onScreen(q, -S * 0.4) && next(q).length)

    const add = (className: string, html = '') => {
      const e = document.createElement('div')
      e.className = className
      e.innerHTML = html
      layer.append(e)
      return e
    }
    const put = (e: HTMLElement, q: number) => {
      const [x, y] = at(q)
      e.style.transform = `translate(${x}px, ${y}px)`
    }

    const ready = inSight()
    const first = ready.length ? ready[Math.floor(ready.length * 0.6)] : [...free][0]
    if (first === undefined) return () => {}
    let here = first
    let busy = false
    const timers = new Set<ReturnType<typeof setTimeout>>()
    const spot = add('knight-square hover')
    const knight = add('knight-piece knight', knightHtml)
    const pawns = new Map<number, HTMLElement>()
    put(knight, here)

    const addPawn = () => {
      const apart = (a: number, b: number) => Math.abs((a % cols) - (b % cols)) + Math.abs(Math.floor(a / cols) - Math.floor(b / cols))
      const open = [...free].filter((q) => q !== here && next(q).length && [...pawns.keys()].every((p) => apart(p, q) >= 3))
      const near = open.filter((q) => onScreen(q, S))
      const q = pick(near.length && Math.random() < 0.6 ? near : open)
      if (q === undefined) return
      const pawn = add('knight-piece', pawnHtml)
      put(pawn, q)
      pawns.set(q, pawn)
      if (!still) pawn.firstElementChild?.animate([{ transform: 'scale(0)' }, { transform: 'scale(1)' }], { duration: 260, easing: 'cubic-bezier(0.2, 1.4, 0.4, 1)' })
    }
    for (let i = Math.min(14, Math.max(3, Math.round(free.size / 14))); i > 0; i--) addPawn()

    const mark = (q: number) => {
      const square = add('knight-square last')
      put(square, q)
      square.animate([{ opacity: 1 }, { opacity: 1, offset: 0.35 }, { opacity: 0 }], { duration: 2200 }).onfinish = () => square.remove()
    }
    const take = (q: number) => {
      const pawn = pawns.get(q)
      if (!pawn) return
      pawns.delete(q)
      const side = Math.random() < 0.5 ? 1 : -1
      const gone = pawn.firstElementChild
      if (still || !gone) pawn.remove()
      else
        gone.animate(
          [
            { transform: 'none', opacity: 1 },
            { transform: `translate(${side * S * 0.9}px, ${-S * 0.8}px) rotate(${side * 160}deg)`, opacity: 1, offset: 0.5 },
            { transform: `translate(${side * S * 1.5}px, ${S * 0.5}px) rotate(${side * 320}deg)`, opacity: 0 },
          ],
          { duration: 620 },
        ).onfinish = () => pawn.remove()
      const timer = setTimeout(() => (timers.delete(timer), addPawn()), 2600)
      timers.add(timer)
    }
    const hop = (q: number) => {
      const [ax, ay] = at(here)
      const [bx, by] = at(q)
      mark(here)
      here = q
      put(knight, q)
      knight.classList.toggle('right', bx > ax)
      if (still) {
        mark(q)
        take(q)
        return
      }
      busy = true
      knight.animate(
        [
          { transform: `translate(${ax}px, ${ay}px)` },
          { transform: `translate(${(ax + bx) / 2}px, ${(ay + by) / 2 - S * 0.55}px) scale(1.16)` },
          { transform: `translate(${bx}px, ${by}px)` },
        ],
        { duration: 300, easing: 'cubic-bezier(0.4, 0, 0.5, 1)' },
      ).onfinish = () => {
        busy = false
        mark(q)
        take(q)
      }
    }
    /** Onto a square it can't hop to, from above. */
    const drop = (q: number | undefined) => {
      if (q === undefined) return
      here = q
      put(knight, q)
      if (!still) knight.firstElementChild?.animate([{ transform: `translateY(${-S * 1.6}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 340, easing: 'cubic-bezier(0.3, 0, 0.6, 1.2)' })
      mark(q)
      take(q)
    }
    const nearest = (list: number[], [px, py]: [number, number]) => {
      const far = (q: number) => Math.hypot(at(q)[0] + S / 2 - px, at(q)[1] + S / 2 - py)
      return list.reduce<number | undefined>((a, q) => (a === undefined || far(q) < far(a) ? q : a), undefined)
    }
    const following = () => pointer && performance.now() - pointedAt < FOLLOW_MS

    const step = () => {
      if (busy) return
      const seen = inSight()
      const led = following() ? pointer : null
      // You scrolled away from it: it comes along.
      if (!onScreen(here, S * 0.3)) return drop(led ? nearest(seen, led) : pick(seen))
      const ways = reach(here)
      let to: number | undefined
      if (led) {
        to = nearest(seen, led)
        if (to !== undefined && !ways.has(to)) {
          if (Math.hypot(at(to)[0] - led[0], at(to)[1] - led[1]) < S * 2.2) return drop(to)
          to = nearest(seen.filter((q) => ways.has(q)), led)
        }
      } else {
        if (still) return
        const hunted = [...pawns.keys()].filter((q) => onScreen(q))
        // The ways come nearest first.
        to = [...ways.keys()].find((q) => hunted.includes(q))
        if (to === undefined) return drop(pick(seen.filter((q) => !pawns.has(q) && next(q).some((n) => hunted.includes(n)))))
      }
      if (to === undefined || to === here) return
      while (ways.get(to) !== here) to = ways.get(to)!
      hop(to)
    }
    const led = setInterval(() => !document.hidden && following() && step(), 460)
    const idle = setInterval(() => !document.hidden && !following() && step(), 1250)

    onMove = () => {
      const q = pointer ? Math.floor(pointer[1] / S) * cols + Math.floor((pointer[0] - left) / S) : -1
      spot.style.opacity = free.has(q) ? '1' : '0'
      if (free.has(q)) put(spot, q)
    }
    onPress = step
    return () => {
      clearInterval(led)
      clearInterval(idle)
      timers.forEach(clearTimeout)
    }
  }

  const start = () => {
    stopGame?.()
    layer.replaceChildren()
    onMove = onPress = undefined
    stopGame = game()
  }
  const point = (e: PointerEvent) => {
    const box = host.getBoundingClientRect()
    pointer = [e.clientX - box.left, e.clientY - box.top]
    pointedAt = performance.now()
    onMove?.()
  }
  const press = (e: PointerEvent) => {
    point(e)
    if (!(e.target as Element).closest('a, button, summary')) onPress?.()
  }
  addEventListener('pointermove', point, { passive: true })
  addEventListener('pointerdown', press, { passive: true })
  // It tells of the first size too, which starts the game; a new size (a turned phone, the posts arriving) starts it again.
  const sizes = new ResizeObserver(start)
  sizes.observe(host)
  return () => {
    stopGame?.()
    sizes.disconnect()
    removeEventListener('pointermove', point)
    removeEventListener('pointerdown', press)
    layer.remove()
  }
}
