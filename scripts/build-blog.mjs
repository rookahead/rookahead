// Builds the blog (rookahead.com/blog) from the Markdown posts in blog/: one plain page per post,
// the list of posts, an Atom feed, the search box's index and the sitemap. About and Privacy come from
// pages/ the same way, in the blog's look. Runs before dev and build; the output lands in
// public/ (git-ignored), where it's served like About and Privacy.
//
// A post is blog/<slug>.md with a front block:
//   ---
//   title: How Rookahead grades a move
//   description: One sentence for search results and link previews.
//   date: 2026-10-22
//   announce: Explain is here             (optional: the bar over the header while it's the newest post)
//   bell: 2026-11-30 Play coach | …       (What's new only: the dates the app's bell tells people about, and what it calls each)
//   ---
// Its picture is blog/covers/<slug>.webp, 2:1 and 1600px wide, in blog.css's blues with the subject in the middle. While
// it's the newest post it's the big one: <slug>-wide.webp, if it has one, has room for the words on its left. The app's
// Blog tab shows a square from the middle, or <slug>-small.webp.
// A ```board block draws a position (see boardSvg below). A picture of the app, ![what it shows](messages), is
// blog/img/messages-dark.webp and messages-light.webp, and the page shows the one for your theme. Pictures in a row
// stand side by side where they fit.
// The bell can tell of a date more than once: list the newest first, and leave the ones already told as they are.
// The app's bell (src/lib/news.ts) has those dates, and the announcements in announcements/<id>.md, which open in a
// window: a title and a date in the front block, `link: Privacy settings | /settings/privacy` if it has one, then plain
// paragraphs.
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { Chess } from 'chess.js'
import { Marked } from 'marked'
import QRCode from 'qrcode'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { runnerImport, transformWithOxc } from 'vite'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const SITE = 'https://rookahead.com'
const POSTS = path.join(root, 'blog')
const PAGES = path.join(root, 'pages')
const ANNOUNCEMENTS = path.join(root, 'announcements')
const PUBLIC = path.join(root, 'public')

// The verdict colours (src/lib/classify.ts). The boards' own colours come from the app (themeCss below).
const VERDICTS = {
  brilliant: ['Legendary', '#8b5cf6'],
  great: ['Clutch', '#3c6bd7'],
  best: ['Best', '#4f9a3c'],
  excellent: ['Strong', '#4f9a3c'],
  good: ['Solid', '#7a9a68'],
  book: ['Theory', '#a98a62'],
  inaccuracy: ['Slip', '#f5ac1d'],
  mistake: ['Mistake', '#f48b7c'],
  miss: ['Miss', '#e4574a'],
  blunder: ['Blunder', '#cb3026'],
  forced: ['Forced', '#5b5f68'],
}

const hash = (data) => crypto.createHash('sha256').update(data).digest('hex').slice(0, 10)
const escape = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

// The pieces' colours on each board, from the app's own code.
const { DRAWN, pieceColors, recolor } = (await runnerImport(path.join(root, 'src/lib/pieceColors.ts'), { root, configFile: false, logLevel: 'error' })).module

// ── Pieces: the app's own set (src/pieces.css), as one <symbol> per piece ───────────────────────

const PIECE_NAMES = { pawn: 'p', knight: 'n', bishop: 'b', rook: 'r', queen: 'q', king: 'k' }
const PIECES = (() => {
  const css = fs.readFileSync(path.join(root, 'src/pieces.css'), 'utf8')
  const out = {}
  for (const [, color, role, b64] of css.matchAll(/--(white|black)-(\w+): url\('data:image\/svg\+xml;base64,([^']+)'\)/g)) {
    // Each colour can follow the board (themeCss).
    const svg = recolor(Buffer.from(b64, 'base64').toString('utf8'), (part) => `var(--pc-${part}, ${DRAWN[part]})`)
    const id = (color === 'white' ? 'w' : 'b') + PIECE_NAMES[role]
    // On one page together, the names inside each drawing have to be its own.
    const inside = svg.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '').replace(/(\bid="|href="#|url\(#)/g, `$1pc-${id}-`)
    out[id] = { box: /viewBox="([^"]+)"/.exec(svg)[1], inside }
  }
  return out
})()

const pieceDefs = (used) =>
  `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${[...used]
    .sort()
    .map((id) => `<symbol id="pc-${id}" viewBox="${PIECES[id].box}">${PIECES[id].inside}</symbol>`)
    .join('')}</defs></svg>`

// ── Verdict badges: the app's (src/components/ClassIcon.tsx), from the same shapes ──────────────

const MARKS = JSON.parse(fs.readFileSync(path.join(root, 'src/verdictMarks.json'), 'utf8'))
const DARK_MARKS = new Set(['inaccuracy', 'mistake', 'miss', 'blunder'])

/** A badge's square and its mark, on 100×100; `small` (under 24px): a bolder edge and a bigger mark. */
function badgeShapes(cls, small) {
  const ink = DARK_MARKS.has(cls) ? '#140c0a' : '#fff'
  const { d, line } = MARKS[cls]
  const edge = small ? 8 : 6
  const inset = edge / 2 + 1
  const mark = line ? `<path d="${d}" fill="none" stroke="${ink}" stroke-width="${line}"/>` : `<path d="${d}" fill="${ink}" fill-rule="evenodd"/>`
  return `<rect x="${inset}" y="${inset}" width="${100 - 2 * inset}" height="${100 - 2 * inset}" rx="17" fill="${VERDICTS[cls][1]}" stroke="#fff" stroke-width="${edge}"/>${small ? `<g transform="translate(50 50) scale(1.15) translate(-50 -50)">${mark}</g>` : mark}`
}

/** An inline badge for prose: [[brilliant]] in a post becomes the Legendary mark. */
const badge = (cls, size = 18) =>
  `<svg class="badge" width="${size}" height="${size}" viewBox="0 0 100 100" role="img" aria-label="${VERDICTS[cls][0]}">${badgeShapes(cls, size < 24)}</svg>`

// The app's arrows, from its own code.
const { arrowsSvg } = (await runnerImport(path.join(root, 'src/lib/boardArrows.ts'), { root, configFile: false, logLevel: 'error' })).module

// ── Board diagrams ──────────────────────────────────────────────────────────────────────────────

/**
 * A ```board block, one setting per line:
 *   fen <FEN>              the position (or `moves` instead)
 *   moves <SAN …>          play these from the start; the last one is marked as the last move
 *   last e2e4              highlight a move's two squares
 *   badge e4 brilliant     a verdict badge on a square
 *   arrow d1d8             the app's arrow (src/lib/boardArrows.ts) for the move to play; `arrow d1d8 threat` for
 *                          what a piece is after, `arrow d1d8 mate` when that's mate
 *   flip                   Black at the bottom
 *   caption <text>         Markdown, shown under the board
 */
function boardSvg(spec, used, inline) {
  const opts = { arrows: [], badges: [] }
  for (const raw of spec.split('\n')) {
    const line = raw.trim()
    if (!line) continue
    const [key, ...rest] = line.split(/\s+/)
    const value = line.slice(key.length).trim()
    if (key === 'fen') opts.fen = value
    else if (key === 'moves') opts.moves = value
    else if (key === 'last') opts.last = value
    else if (key === 'badge') opts.badges.push({ sq: rest[0], cls: rest[1] })
    else if (key === 'arrow') opts.arrows.push({ from: rest[0].slice(0, 2), to: rest[0].slice(2, 4), kind: rest[1] ?? 'best' })
    else if (key === 'flip') opts.flip = true
    else if (key === 'caption') opts.caption = value
    else throw new Error(`board: unknown setting "${key}"`)
  }

  const chess = new Chess(opts.fen)
  if (opts.moves) {
    let move
    for (const san of opts.moves.replace(/\d+\.(\.\.)?/g, ' ').split(/\s+/).filter(Boolean)) move = chess.move(san)
    if (move && !opts.last) opts.last = move.from + move.to
  }
  for (const a of opts.arrows) if (!['best', 'threat', 'mate'].includes(a.kind)) throw new Error(`board: unknown arrow "${a.kind}"`)
  for (const b of opts.badges) if (!VERDICTS[b.cls]) throw new Error(`board: unknown verdict "${b.cls}"`)

  const S = 100
  const xy = (sq) => {
    const f = sq.charCodeAt(0) - 97
    const r = Number(sq[1]) - 1
    return opts.flip ? [(7 - f) * S, r * S] : [f * S, (7 - r) * S]
  }
  const parts = []
  for (let r = 0; r < 8; r++)
    for (let f = 0; f < 8; f++) if ((r + f) % 2 === 1) parts.push(`<rect class="sq-d" x="${f * S}" y="${r * S}" width="${S}" height="${S}"/>`)
  if (opts.last)
    for (const sq of [opts.last.slice(0, 2), opts.last.slice(2, 4)]) {
      const [x, y] = xy(sq)
      parts.push(`<rect class="sq-last" x="${x}" y="${y}" width="${S}" height="${S}"/>`)
    }
  // Coordinates inside the edge squares, in the other square colour, as the app draws them.
  for (let i = 0; i < 8; i++) {
    const file = String.fromCharCode(97 + (opts.flip ? 7 - i : i))
    const rank = opts.flip ? i + 1 : 8 - i
    parts.push(`<text x="${i * S + S - 6}" y="${8 * S - 7}" text-anchor="end" class="coord ${i % 2 === 0 ? 'on-d' : 'on-l'}">${file}</text>`)
    parts.push(`<text x="6" y="${i * S + 22}" class="coord ${i % 2 === 0 ? 'on-l' : 'on-d'}">${rank}</text>`)
  }
  for (const row of chess.board())
    for (const p of row) {
      if (!p) continue
      const id = p.color + p.type
      used.add(id)
      const [x, y] = xy(p.square)
      parts.push(`<use href="#pc-${id}" x="${x}" y="${y}" width="${S}" height="${S}"/>`)
    }
  if (opts.arrows.length) {
    const taken = chess.board().flat().flatMap((p) => (p ? [p.square] : []))
    parts.push(`<g transform="scale(${S})">${arrowsSvg(opts.arrows, taken, opts.flip ? 'black' : 'white')}</g>`)
  }
  // Badges sit on the square's top-right corner, tucked inside on the board's edges like the app's.
  for (const b of opts.badges) {
    const [x, y] = xy(b.sq)
    const size = 50
    const bx = Math.min(x + S - size / 2, 8 * S - size)
    const by = Math.max(y - size / 2, 0)
    parts.push(
      `<svg x="${bx}" y="${by}" width="${size}" height="${size}" viewBox="0 0 100 100">${badgeShapes(b.cls, false)}</svg>`,
    )
  }

  const toMove = chess.turn() === 'w' ? 'White' : 'Black'
  const label = opts.caption ? opts.caption.replace(/[*_`]/g, '') : `${toMove} to move`
  const svg = `<svg class="board" viewBox="0 0 800 800" role="img" aria-label="${escape(label)}"><rect class="sq-l" width="800" height="800"/>${parts.join('')}</svg>`
  return `<figure class="diagram">${svg}${opts.caption ? `<figcaption>${inline(opts.caption)}</figcaption>` : ''}</figure>`
}

// ── Markdown ────────────────────────────────────────────────────────────────────────────────────

/** Curly quotes and dashes in prose (never in code). */
const smarten = (s) =>
  s
    .replace(/(^|[\s([{“—-])"/g, '$1“')
    .replace(/"/g, '”')
    .replace(/(^|[\s([{“—-])'/g, '$1‘')
    .replace(/'/g, '’')
    .replace(/ -- /g, ' – ')
    .replace(/\.\.\./g, '…')

/** A WebP's size in pixels, from its header. */
function webpSize(data) {
  const kind = data.toString('latin1', 12, 16)
  if (kind === 'VP8X') return [1 + data.readUIntLE(24, 3), 1 + data.readUIntLE(27, 3)]
  if (kind === 'VP8 ') return [data.readUInt16LE(26) & 0x3fff, data.readUInt16LE(28) & 0x3fff]
  throw new Error(`can't read a ${kind} WebP's size`)
}

/** A picture of the app in both themes, taken at 2x: at its real size, or smaller to be at most 520px tall. Only the one on show is fetched, as it nears the screen. */
function appShot(name, alt) {
  return ['dark', 'light']
    .map((theme) => {
      const data = fs.readFileSync(path.join(POSTS, 'img', `${name}-${theme}.webp`))
      const [w, h] = webpSize(data)
      const scale = Math.min(0.5, 520 / h)
      return `<img class="app-shot on-${theme}" src="/blog/img/${name}-${theme}.webp?v=${hash(data)}" width="${Math.round(w * scale)}" height="${Math.round(h * scale)}" alt="${escape(alt)}" loading="lazy" decoding="async" />`
    })
    .join('')
}

const slugify = (s) =>
  s
    .toLowerCase()
    .replace(/<[^>]+>/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

function renderPost(markdown, used) {
  const toc = []
  const marked = new Marked({
    gfm: true,
    walkTokens(token) {
      if (token.type === 'text' && !token.tokens) token.text = smarten(token.text)
    },
    renderer: {
      code({ text, lang }) {
        if (lang === 'board') return boardSvg(text, used, (md) => marked.parseInline(md))
        return false
      },
      // Sections get an id, for the table of contents.
      heading({ tokens, depth }) {
        const text = this.parser.parseInline(tokens)
        if (depth !== 2) return `<h${depth}>${text}</h${depth}>\n`
        const id = slugify(text)
        toc.push({ id, text })
        return `<h2 id="${id}">${text}</h2>\n`
      },
      image: ({ href, text }) => appShot(href, text),
      // External links open in a new tab; links inside Rookahead don't.
      link({ href, title, tokens }) {
        const external = /^https?:\/\//.test(href) && !href.startsWith(SITE)
        return `<a href="${escape(href)}"${title ? ` title="${escape(title)}"` : ''}${external ? ' rel="noopener"' : ''}>${this.parser.parseInline(tokens)}</a>`
      },
    },
  })
  // [[brilliant]] → the Legendary badge, before Markdown sees the brackets.
  const html = marked
    .parse(markdown.replace(/\[\[(\w+)\]\]/g, (m, cls) => (VERDICTS[cls] ? badge(cls) : m)))
    .replace(/(?:<img class="app-shot[^>]*>\s*)+/g, (shots) => `<span class="app-shots">${shots.trim()}</span>`)
  return { html, toc }
}

/** A Markdown file's front block and the text after it. */
function readFront(dir, file, required) {
  const source = fs.readFileSync(path.join(dir, file), 'utf8')
  const m = /^---\n([\s\S]*?)\n---\n/.exec(source)
  if (!m) throw new Error(`${file}: no front block`)
  const meta = Object.fromEntries(
    m[1].split('\n').map((l) => {
      const i = l.indexOf(':')
      return [l.slice(0, i).trim(), l.slice(i + 1).trim()]
    }),
  )
  for (const key of required) if (!meta[key]) throw new Error(`${file}: no ${key}`)
  meta.title = smarten(meta.title)
  if (meta.description) meta.description = smarten(meta.description)
  return { meta, body: source.slice(m[0].length) }
}

/** A post's pictures (blog/covers/<slug>.webp, -wide and -small) as addresses that change with the picture. */
function pictures(slug) {
  const src = (name) => {
    const file = path.join(POSTS, 'covers', `${name}.webp`)
    return fs.existsSync(file) ? `/blog/covers/${name}.webp?v=${hash(fs.readFileSync(file))}` : undefined
  }
  const full = src(slug)
  if (!full) throw new Error(`${slug}: no picture in blog/covers/${slug}.webp`)
  return { full, wide: src(`${slug}-wide`) ?? full, small: src(`${slug}-small`) ?? full }
}

function readPost(file) {
  const { meta, body } = readFront(POSTS, file, ['title', 'description', 'date'])
  const words = body.replace(/```[\s\S]*?```/g, '').split(/\s+/).filter(Boolean).length
  return { ...meta, slug: file.replace(/\.md$/, ''), href: `/blog/${file.replace(/\.md$/, '')}`, body, picture: pictures(file.replace(/\.md$/, '')), minutes: Math.max(1, Math.round(words / 220)) }
}

/** A page of the site (pages/about.md is rookahead.com/about): a title, a `lede` under it, an `updated` date and a shorter `tab` title if it has them. */
function readPage(file) {
  const { meta, body } = readFront(PAGES, file, ['title', 'description'])
  const slug = file.replace(/\.md$/, '')
  return { ...meta, lede: meta.lede && smarten(meta.lede), slug, href: `/${slug}`, body }
}

// ── Pages ───────────────────────────────────────────────────────────────────────────────────────

const longDate = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
const meta = (p) => `<span class="meta"><time datetime="${p.date}">${longDate(p.date)}</time><span>${p.minutes} min read</span></span>`

// The app's rook (src/components/RookLogo.tsx) and the Simple Icons logos the sidebar uses (CC0).
const ROOK_PATH = 'M5 3H8V5H10.5V3H13.5V5H16V3H19V11H15.5C15.5 15 16.5 17 19.5 18V21H4.5V18C7.5 17 8.5 15 8.5 11H5ZM10.01 6.5L9.09 9.7H11.19L12.11 6.5ZM14.51 6.5L13.59 9.7H15.69L16.61 6.5Z'
const ROOK = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ROOK_PATH}"/></svg>`
// The name in two lines, as the app draws it (StackedWordmark in src/components/Wordmark.tsx): ROOK, its O's the coach's
// eyes, over AHEAD.
const WM = JSON.parse(fs.readFileSync(path.join(root, 'src/wordmark.json'), 'utf8'))
const WORDMARK = (() => {
  const [r, o1, o2, k] = WM.letters
  const eye = (o, x) => `<path class="wm-eye" d="${o.d.slice(0, o.d.indexOf('M', 1))}"/><ellipse class="wm-pupil" cx="${x}" cy="350" rx="156" ry="200.6"/>`
  return `<span class="wordmark-stack"><svg viewBox="60 0 2826 700" aria-hidden="true"><path class="wm-dim" d="${r.d}"/>${eye(o1, 1155)}${eye(o2, 1895)}<path class="wm-dim" d="${k.d}"/></svg><svg class="wm-ahead" viewBox="2776 0 3664 700" aria-hidden="true"><path d="${WM.ahead}"/></svg></span>`
})()
const DISCORD =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.317 4.3698a19.7913 19.7913 0 00-4.8851-1.5152.0741.0741 0 00-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 00-.0785-.037 19.7363 19.7363 0 00-4.8852 1.515.0699.0699 0 00-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 00.0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 00.0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 00-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 01-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 01.0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 01.0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 01-.0066.1276 12.2986 12.2986 0 01-1.873.8914.0766.0766 0 00-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 00.0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 00.0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 00-.0312-.0286zM8.02 15.3312c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9555-2.4189 2.157-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.9555 2.4189-2.1569 2.4189zm7.9748 0c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9554-2.4189 2.1569-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.946 2.4189-2.1568 2.4189Z"/></svg>'
const GITHUB =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"/></svg>'
const YOUTUBE =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/></svg>'
const YOUTUBE_URL = 'https://www.youtube.com/channel/UCBgLOKhkiQKsYYEhi7mW-1A'
const DISCORD_URL = 'https://discord.gg/ebm3NZNHZH'
const HEART = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7.5-4.6-9.6-9.3C.9 8.3 3 4.5 6.7 4.5c2.2 0 3.7 1.2 5.3 3 1.6-1.8 3.1-3 5.3-3 3.7 0 5.8 3.8 4.3 7.2C19.5 16.4 12 21 12 21z"/></svg>'
const CHEVRON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>'
const SEARCH_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>'

// The look you picked in the app (Settings → Appearance and Board), before the first paint: light, dark or
// black (else the device's), your colour and your board. Settings read as the app reads them (src/lib/settings.ts):
// a Graphite board from before the Theme board and a Gold that was only the default for a day are the defaults.
const THEME = `<script>try{var s=JSON.parse(localStorage.getItem('rookahead.settings.v2')||'{}'),a=s.appearance,r=document.documentElement,v=s.themes||0;r.dataset.theme=a==='light'?'light':a==='dark'||a==='black'||a==='dim'?'dark':matchMedia('(prefers-color-scheme: light)').matches?'light':'dark';r.dataset.palette='cobalt';if(s.boardTheme&&!(s.boardTheme==='graphite'&&v<2))r.dataset.board=s.boardTheme}catch(e){}</script>`

// After the stylesheets, so these are the page's resolved colours, including the light/dark palette.

// Inside the app's Blog tab (a frame on a phone, src/pages/Blog.tsx): just the post, in the app's look, and a link asks
// the app to open it.
const FRAMED = `if(window!==top){r.setAttribute('data-framed','');var p=parent.document.documentElement;r.dataset.theme=p.dataset.theme;if(p.dataset.palette)r.dataset.palette=p.dataset.palette;document.addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('a[href]');if(!a||(a.hash&&a.pathname===location.pathname))return;e.preventDefault();parent.postMessage({rookaheadOpen:a.href},location.origin)})}`

// Before the first paint too: ⌘ for the search shortcut on a Mac, the announcement gone if you closed it, and
// the page fading in if the app's bell grew into it (src/lib/growInto.ts).
const headScript = (announce) =>
  `<script>try{var r=document.documentElement;if(/Mac|iPhone|iPad/.test(navigator.userAgent))r.setAttribute('data-mac','');${FRAMED}if(localStorage.getItem('rookahead.blog.announce')===${JSON.stringify(announce?.slug ?? '')})r.setAttribute('data-announce-closed','');if(sessionStorage.getItem('rookahead.blog.arriving')){sessionStorage.removeItem('rookahead.blog.arriving');r.setAttribute('data-arriving','')}}catch(e){}</script>`

// Copy link, closing the announcement, the sidebar's highlight, and the table of contents following the section you're reading.
const SCRIPT = `<script>
// The phone's menu closes when you tap outside it or press Escape.
var menu = document.querySelector('.site-menu')
if (menu) {
  document.addEventListener('click', function (e) { if (menu.open && !menu.contains(e.target)) menu.open = false })
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && menu.open) { menu.open = false; menu.querySelector('summary').focus() } })
  menu.querySelector('[data-search-open]').addEventListener('click', function () { menu.open = false })
}
var announce = document.querySelector('[data-announce]')
if (announce) announce.querySelector('button').addEventListener('click', function () {
  document.documentElement.setAttribute('data-announce-closed', '')
  try { localStorage.setItem('rookahead.blog.announce', announce.dataset.announce) } catch (e) {}
})
document.querySelectorAll('[data-copy]').forEach(function (b) {
  b.addEventListener('click', function () {
    navigator.clipboard.writeText(location.origin + location.pathname).then(function () {
      b.textContent = 'Link copied'
      setTimeout(function () { b.textContent = 'Copy link' }, 1600)
    })
  })
})
// The sidebar's highlight slides to the post under the mouse: it fades in where you first point, then follows.
var sideList = document.querySelector('.side-list')
if (sideList) {
  var pill = sideList.querySelector('.pill')
  sideList.querySelectorAll('a').forEach(function (a) {
    a.addEventListener('pointerenter', function () {
      pill.classList.toggle('slide', pill.classList.contains('on'))
      pill.style.translate = '0 ' + a.offsetTop + 'px'
      pill.style.height = a.offsetHeight + 'px'
      pill.classList.add('on')
    })
  })
  sideList.addEventListener('pointerleave', function () { pill.classList.remove('on') })
}
var heads = [].slice.call(document.querySelectorAll('.prose h2[id]'))
var links = [].slice.call(document.querySelectorAll('.toc a'))
function mark() {
  var current = null
  heads.forEach(function (h) { if (h.getBoundingClientRect().top < innerHeight * 0.35) current = h.id })
  links.forEach(function (l) { l.toggleAttribute('aria-current', l.getAttribute('href') === '#' + current) })
}
if (heads.length) { addEventListener('scroll', mark, { passive: true }); mark() }
</script>`

/** What the app's bell tells people (src/lib/news.ts), newest first: What's new by its dates, and the announcements. */
function news(whatsNew) {
  const updates = (whatsNew.bell ?? '').split('|').filter((s) => s.trim()).map((entry, i, all) => {
    const [, date, title] = /^(\d{4}-\d\d-\d\d) (.+)$/.exec(entry.trim()) ?? []
    if (!date) throw new Error(`whats-new.md: bell entry "${entry.trim()}" isn't "YYYY-MM-DD Title"`)
    const heading = new Date(`${date}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
    // Nobody is told before there's something to read.
    if (!whatsNew.body.includes(`## ${heading}\n`)) throw new Error(`whats-new.md: the bell lists ${heading}, which has no section`)
    // A day can have several, the newest listed first: the first one told keeps the plain id, as people have read it.
    const before = all.slice(i + 1).filter((e) => e.trim().startsWith(`${date} `)).length
    return { id: `new-${date}${before ? `-${before + 1}` : ''}`, kind: 'new', title: smarten(title), date, href: `${whatsNew.href}#${slugify(heading)}` }
  })
  const files = fs.existsSync(ANNOUNCEMENTS) ? fs.readdirSync(ANNOUNCEMENTS).filter((f) => f.endsWith('.md')) : []
  const announcements = files.map((file) => {
    const { meta, body } = readFront(ANNOUNCEMENTS, file, ['title', 'date'])
    const [label, to] = (meta.link ?? '').split('|').map((s) => s.trim())
    return { id: file.replace(/\.md$/, ''), kind: 'announcement', title: meta.title, date: meta.date, text: body.trim().split(/\n\s*\n/).map((p) => smarten(p.replace(/\s+/g, ' '))), ...(to ? { link: { label, to } } : {}) }
  })
  return [...updates, ...announcements].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 8)
}

/** Opening What's new is reading all of it: told to the app's bell (src/lib/news.ts). */
const readScript = (whatsNew) =>
  `\n    <script>try{localStorage.setItem('rookahead.news.read.v1',${JSON.stringify(JSON.stringify(news(whatsNew).filter((n) => n.kind === 'new').map((n) => n.id)))})}catch(e){}</script>`

/** The bar over the header: the newest post, its `announce` line if it has one. Not on that post itself. */
const announceBar = (post) =>
  post
    ? `<div class="announce" data-announce="${post.slug}">
      <a href="/blog/${post.slug}">${escape(post.announce ?? `New post: ${post.title}`)}. Read the post <span aria-hidden="true">→</span></a>
      <button type="button" aria-label="Close">×</button>
    </div>`
    : ''

function page({ title, description, canonical, type = 'website', head = '', body, defs = '', current = '', announce = null, kind = '' }) {
  // Posts opens the newest post with every post listed beside it, as What's new has its own tab.
  const firstPost = posts.find((p) => p.slug !== 'whats-new') ?? posts[0]
  const nav = [
    ['posts', firstPost.href, 'Posts'],
    ['whats-new', '/blog/whats-new', 'What’s new'],
    ['about', '/about', 'About'],
    ['donate', '/donate', `${HEART}Donate`],
  ]
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    ${THEME}
    ${headScript(announce)}
    <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
    <link rel="preload" href="/blog/fonts/elms.woff2" as="font" type="font/woff2" crossorigin />
    <link rel="preload" href="/blog/fonts/dm-sans.woff2" as="font" type="font/woff2" crossorigin />
    <link rel="stylesheet" href="${ASSETS.theme}" />
    <link rel="stylesheet" href="${ASSETS.css}" />
    <link rel="canonical" href="${canonical}" />
    <link rel="alternate" type="application/atom+xml" title="Rookahead blog" href="/blog/feed.xml" />
    <title>${escape(title)}</title>
    <meta name="description" content="${escape(description)}" />
    <meta property="og:site_name" content="Rookahead" />
    <meta property="og:type" content="${type}" />
    <meta property="og:title" content="${escape(title)}" />
    <meta property="og:description" content="${escape(description)}" />
    <meta property="og:url" content="${canonical}" />
    <meta property="og:image" content="${SITE}/og.png" />
    <meta name="twitter:card" content="summary_large_image" />${head}
  </head>
  <body${kind ? ` class="${kind}"` : ''}>
    ${defs}
    <div class="head">
    ${announceBar(announce)}
    <header class="top">
      <div class="top-in">
        <a class="brand" href="/blog" aria-label="Rookahead blog">${ROOK}${WORDMARK}</a>
        <nav class="top-nav" aria-label="Site">${nav.map(([tab, href, label]) => `<a href="${href}"${tab === 'donate' ? ' class="nav-donate"' : ''}${tab === current ? ' aria-current="page"' : ''}>${label}</a>`).join('')}</nav>
        <div class="top-end">
          <button class="search-btn" type="button" data-search-open aria-label="Search the blog">${SEARCH_ICON}<span class="search-label">Search</span><span class="keys" aria-hidden="true"><kbd class="mod"></kbd><kbd>K</kbd></span></button>
          <a class="icon-link" href="${DISCORD_URL}" rel="noopener" aria-label="Discord" title="Discord">${DISCORD}</a>
          <a class="icon-link" href="https://github.com/rookahead/rookahead" rel="noopener" aria-label="GitHub" title="GitHub">${GITHUB}</a>
          <a class="app-btn" href="/">Open the app</a>
          <details class="site-menu">
            <summary aria-label="Menu" title="Menu">${CHEVRON}</summary>
            <div class="site-menu-panel">
              <nav aria-label="Menu"><button class="site-menu-search" type="button" data-search-open>Search</button>${nav.map(([tab, href, label]) => `<a href="${href}"${tab === 'donate' ? ' class="nav-donate"' : ''}${tab === current ? ' aria-current="page"' : ''}>${label}</a>`).join('')}</nav>
              <div class="site-menu-social"><a href="${DISCORD_URL}" rel="noopener" aria-label="Discord" title="Discord">${DISCORD}</a><a href="${YOUTUBE_URL}" rel="noopener" aria-label="YouTube" title="YouTube">${YOUTUBE}</a><a href="https://github.com/rookahead/rookahead" rel="noopener" aria-label="GitHub" title="GitHub">${GITHUB}</a></div>
            </div>
          </details>
        </div>
      </div>
    </header>
    </div>
${body}
    <footer class="foot">
      <span>Rookahead reviews your chess games for free</span>
      <nav aria-label="More"><a href="/blog">Blog</a><a href="/about">About</a><a href="/privacy">Privacy</a><a href="/donate">Donate</a></nav>
    </footer>
    <dialog class="search" aria-label="Search the blog">
      <form class="search-field" method="dialog">
        ${SEARCH_ICON}<input type="search" placeholder="Search the blog" aria-label="Search the blog" autocomplete="off" spellcheck="false" /><button type="submit" class="esc">Esc</button>
      </form>
      <ul class="results" role="listbox" aria-label="Results"></ul>
    </dialog>
    ${SCRIPT}
    <script src="${ASSETS.search}" defer></script>
  </body>
</html>
`
}

function indexPage(posts) {
  const [latest, ...rest] = posts
  const cards = rest
    .map(
      (p) => `        <li>
          <a class="card" href="/blog/${p.slug}">
            <img src="${p.picture.full}" width="1600" height="800" alt="" loading="lazy" decoding="async" />
            <span class="card-text">
              <h3>${escape(p.title)}</h3>
              <span class="card-desc">${escape(p.description)}</span>
              ${meta(p)}
            </span>
          </a>
        </li>`,
    )
    .join('\n')
  const body = `    <main class="index knight-host" data-knight>
      <h1><span class="solid">Blog</span></h1>
      <a class="hero" href="/blog/${latest.slug}">
        <picture><source media="(max-width: 900px)" srcset="${latest.picture.full}" /><img src="${latest.picture.wide}" alt="" fetchpriority="high" /></picture>
        <span class="hero-text">
          <span class="hero-tag">${ROOK}Latest post</span>
          <h2>${escape(latest.title)}</h2>
          <span class="hero-desc">${escape(latest.description)}</span>
          ${meta(latest)}
          <span class="hero-cta">Read the post</span>
        </span>
      </a>
      <h2 class="more-title"><span class="solid">Recent posts</span></h2>
      <ul class="cards">
${cards}
      </ul>
    </main>`
  return page({
    title: 'Blog · Rookahead',
    description: 'How Rookahead grades your moves, what’s new, and the thinking behind free chess game reviews.',
    canonical: `${SITE}/blog`,
    body: `${body}\n    <script type="module" src="${ASSETS.knight}"></script>`,
    defs: pieceDefs(new Set(['wn', 'bp'])),
    kind: 'front',
  })
}

function postPage(post, posts) {
  const used = new Set()
  const { html, toc } = renderPost(post.body, used)
  const url = `${SITE}/blog/${post.slug}`
  const ld = { '@context': 'https://schema.org', '@type': 'BlogPosting', headline: post.title, description: post.description, datePublished: post.date, author: { '@type': 'Organization', name: 'Rookahead', url: SITE }, mainEntityOfPage: url, image: `${SITE}/og.png` }
  const list = posts.map((p) => `<li><a href="/blog/${p.slug}"${p === post ? ' aria-current="page"' : ''}>${escape(p.title)}</a></li>`).join('')
  const tocList = toc.map((t) => `<li><a href="#${t.id}">${t.text}</a></li>`).join('')
  const i = posts.indexOf(post)
  const pager = [
    [posts[i - 1], 'Newer'],
    [posts[i + 1], 'Older'],
  ]
    .filter(([p]) => p)
    .map(([p, label]) => `<a class="pager-link" href="/blog/${p.slug}"><span class="pager-label">${label}</span><span class="pager-title">${escape(p.title)}</span></a>`)
    .join('')
  const body = `    <div class="post-layout">
      <nav class="side" aria-label="Posts">
        <a class="side-title" href="/blog">All posts</a>
        <div class="side-list"><span class="pill" aria-hidden="true"></span><ul>${list}</ul></div>
      </nav>
      <main class="post">
        <details class="drop posts-menu"><summary>All posts</summary><ul>${list}</ul></details>
        <h1>${escape(post.title)}</h1>
        <p class="lede">${escape(post.description)}</p>
        <div class="byline">
          <span class="avatar">${ROOK}</span>
          <span class="byline-text"><strong>Rookahead</strong>${meta(post)}</span>
          <button class="copy" type="button" data-copy>Copy link</button>
        </div>
        ${toc.length ? `<details class="drop toc-inline"><summary>On this page</summary><ul class="toc">${tocList}</ul></details>` : ''}
        <div class="prose">
${html}
        </div>
        <aside class="try">
          <h2>Review your own games, free</h2>
          <p>Paste a game, or bring in your Chess.com and Lichess games by username. Stockfish runs on your device, so there’s no limit and no account to make.</p>
          <p class="try-actions"><a class="app-btn" href="/">Open Rookahead</a><a href="${DISCORD_URL}" rel="noopener">Talk about it on Discord</a></p>
        </aside>
        ${pager ? `<nav class="pager" aria-label="More posts">${pager}</nav>` : ''}
      </main>
      <aside class="toc-rail" aria-label="On this page">${toc.length ? `<p class="toc-title">On this page</p><ul class="toc">${tocList}</ul>` : ''}</aside>
    </div>`
  return page({
    title: `${post.title} · Rookahead`,
    description: post.description,
    canonical: url,
    type: 'article',
    current: post.slug === 'whats-new' ? 'whats-new' : 'posts',
    head: `${post.slug === 'whats-new' ? readScript(post) : ''}\n    <meta property="article:published_time" content="${post.date}" />\n    <script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>`,
    body,
    defs: used.size ? pieceDefs(used) : '',
    announce: post === posts[0] ? null : posts[0],
  })
}

// Where to find Rookahead, as cards: `<!-- contact -->` in a page.
const CONTACT = `<ul class="contact">
  <li><a href="${DISCORD_URL}" rel="noopener">${DISCORD}<strong>Discord</strong><span>Talk chess, ask about a verdict, share an idea</span></a></li>
  <li><a href="https://github.com/rookahead/rookahead" rel="noopener">${GITHUB}<strong>GitHub</strong><span>Read the code, report a bug</span></a></li>
  <li><a href="https://www.youtube.com/channel/UCBgLOKhkiQKsYYEhi7mW-1A" rel="noopener">${YOUTUBE}<strong>YouTube</strong><span>Short videos about Rookahead</span></a></li>
</ul>`

function sitePage(pg, posts) {
  const { html, toc } = renderPost(pg.body.replace('<!-- contact -->', CONTACT), new Set())
  const tocList = toc.map((t) => `<li><a href="#${t.id}">${t.text}</a></li>`).join('')
  const body = `    <div class="page-layout">
      <main class="post">
        <h1>${escape(pg.title)}</h1>
        ${pg.lede ? `<p class="lede">${escape(pg.lede)}</p>` : ''}
        ${pg.updated ? `<p class="meta updated">Last updated <time datetime="${pg.updated}">${longDate(pg.updated)}</time></p>` : ''}
        ${toc.length ? `<details class="drop toc-inline"><summary>On this page</summary><ul class="toc">${tocList}</ul></details>` : ''}
        <div class="prose">
${html}
        </div>
      </main>
      <aside class="toc-rail" aria-label="On this page">${toc.length ? `<p class="toc-title">On this page</p><ul class="toc">${tocList}</ul>` : ''}</aside>
    </div>`
  return page({
    title: `${pg.tab ?? pg.title} · Rookahead`,
    description: pg.description,
    canonical: SITE + pg.href,
    current: pg.slug,
    body,
    announce: posts[0],
  })
}

// ── Donate ──────────────────────────────────────────────────────────────────────────────────────

/** The amounts offered for UPI, in rupees; "Other" leaves it to the payer's app. */
const UPI_AMOUNTS = [100, 250, 500, 1000]

/** A UPI payment link (the NPCI deep link every UPI app opens), for an amount or none. */
const upiLink = (pg, amount) =>
  `upi://pay?pa=${pg.upi || 'upi-id-not-set'}&pn=${encodeURIComponent(pg.upiName || 'Rookahead')}&cu=INR&tn=${encodeURIComponent('Rookahead')}${amount ? `&am=${amount}` : ''}`

const qr = (text) => QRCode.toString(text, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' })

/** The app's own badges (src/components/BadgeMark.tsx), drawn once here for the donate page. */
async function badgeMarks() {
  const { BadgeMark } = (await runnerImport(path.join(root, 'src/components/BadgeMark.tsx'), { root, configFile: false, logLevel: 'error' })).module
  const draw = (id, badge, small) => renderToStaticMarkup(createElement(BadgeMark, { badge, small }), { identifierPrefix: id })
  return {
    supporter: draw('s', { kind: 'supporter', no: null }, false),
    supporterSmall: draw('t', { kind: 'supporter', no: null }, true),
    first: [1, 2, 3, 4, 5].map((no) => draw(`f${no}`, { kind: 'first', no }, false)),
    firstSmall: [1, 2, 3, 4, 5].map((no) => draw(`g${no}`, { kind: 'first', no }, true)),
  }
}

/** Their colours, cut from src/index.css. */
function badgeCss() {
  const css = fs.readFileSync(path.join(root, 'src/index.css'), 'utf8')
  const start = css.indexOf('/* Player badges (BadgeMark.tsx)')
  const beat = css.indexOf('@keyframes heart-beat', start)
  const end = css.indexOf('\n}\n', beat) + 3
  if (start < 0 || beat < 0 || end - start > 8000) throw new Error('donate: the badges are missing from src/index.css')
  return css.slice(start, end)
}

/** What the money goes on, in the order pages/donate.md has them. */
const FUNDS = [
  '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
  '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
  '<rect x="9" y="2.5" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3.5"/>',
  '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
]

/** The banner's background: our name over and over, a shade lighter than the blue. */
const bannerWords = () => {
  const [r, o1, o2, k] = WM.letters
  const word = `<path id="ban-rook-word" fill-rule="evenodd" d="${[r, o1, o2, k].map((l) => l.d).join('')}"/><path id="ban-ahead-word" d="${WM.ahead}"/>`
  const pair = '<svg class="ban-r" viewBox="60 0 2826 700"><use href="#ban-rook-word"/></svg><svg class="ban-a" viewBox="2776 0 3664 700"><use href="#ban-ahead-word"/></svg>'
  return `<svg width="0" height="0" class="ban-defs" aria-hidden="true"><defs>${word}</defs></svg><span class="ban-words" aria-hidden="true">${`<span>${pair.repeat(4)}</span>`.repeat(4)}</span>`
}

/**
 * pages/donate.md: a banner, the newest supporters beside its text and a card with the ways to give (UPI for India, with a
 * QR code per amount; the front block's `github` and `bmc` (Buy Me a Coffee) links for everyone else), the first five
 * supporters, what the money goes on and its questions, as cards. The supporters come from the badges we've given
 * (scripts/donate-people.js), each with the day of the badge, or of the donation if `given` in the front block has it ("name YYYY-MM-DD | …").
 * Until the front block has a `upi` ID the page says it's a preview, and a build of main stops.
 */
async function donatePage(pg, posts) {
  const ready = Boolean(pg.upi)
  if (!ready && process.env.CF_PAGES_BRANCH === 'main') throw new Error('donate: no UPI ID in pages/donate.md')
  const [intro, ...parts] = pg.body.split(/^## /m)
  const introHtml = renderPost(intro, new Set()).html
  /** A section's parts, each a heading and its text. */
  const under = (heading) => {
    const part = parts.find((p) => p.startsWith(`${heading}\n`))
    if (!part) throw new Error(`donate: no "## ${heading}" in pages/donate.md`)
    return renderPost(part.slice(heading.length), new Set()).html.split(/(?=<h3>)/).filter((p) => p.startsWith('<h3>'))
  }
  const funds = under('Where the money goes').map((part, i) => `<li><svg viewBox="0 0 24 24" aria-hidden="true">${FUNDS[i]}</svg>${part}</li>`).join('')
  const faq = under('Questions').map((part) => `<div class="faq-item">${part}</div>`).join('')
  const given = Object.fromEntries((pg.given ?? '').split('|').filter((s) => s.trim()).map((s) => s.trim().split(/\s+/)))
  const env = Object.fromEntries([...fs.readFileSync(path.join(root, '.env'), 'utf8').matchAll(/^(VITE_SUPABASE_\w+)=(.+)$/gm)].map((m) => [m[1], m[2].trim()]))
  const marks = await badgeMarks()
  const chips = [...UPI_AMOUNTS.map((a) => [a, `₹${a.toLocaleString('en-IN')}`]), [0, 'Other']]
  const codes = await Promise.all(chips.map(([a]) => qr(upiLink(pg, a))))
  const intl = [
    ['github', 'GitHub Sponsors', 'Monthly or one-time, by card'],
    ['bmc', 'Buy Me a Coffee', 'One-time or monthly, by card'],
  ].filter(([key]) => pg[key] || (!ready && key === 'github'))
  const data = JSON.stringify({ url: `${env.VITE_SUPABASE_URL}/rest/v1/rpc/supporters`, key: env.VITE_SUPABASE_KEY, given, marks }).replace(/</g, '\\u003c')
  const body = `    <main class="donate">
      ${ready ? '' : '<p class="preview-note">Preview: the UPI ID and the links below aren’t set yet, so nothing here takes a payment.</p>'}
      <section class="ban">
        ${bannerWords()}
        ${fs.readFileSync(path.join(PAGES, 'donate-rook.svg'), 'utf8').trim()}
        <div class="ban-text">
          <h1>${escape(smarten(pg.heading ?? pg.title))}</h1>
          ${pg.subheading ? `<p>${escape(smarten(pg.subheading))}</p>` : ''}
        </div>
      </section>
      <div class="give">
        <section class="give-new" aria-labelledby="give-new"><h2 id="give-new">New supporters</h2><ul></ul></section>
        <div class="give-why">
${introHtml}
          <div class="give-badge">${marks.supporter}<div><strong>The Supporter badge</strong><span>For any amount</span></div></div>
        </div>
        <div class="give-card">
          <div class="give-tabs" role="tablist">
            <button type="button" role="tab" aria-selected="true" data-tab="upi">India · UPI</button>
            <button type="button" role="tab" aria-selected="false" data-tab="intl">Other countries</button>
          </div>
          <div class="give-panel" data-panel="upi">
            <div class="amounts" role="group" aria-label="Amount">${chips
              .map(([a, label]) => `<button type="button" data-amount="${a}" data-link="${escape(upiLink(pg, a))}"${a === 250 ? ' aria-pressed="true"' : ' aria-pressed="false"'}>${label}</button>`)
              .join('')}</div>
            <div class="upi">
              <div class="qr">${codes.map((svg, i) => `<div data-qr="${chips[i][0]}"${chips[i][0] === 250 ? '' : ' hidden'}>${svg}</div>`).join('')}</div>
              <div class="upi-text">
                <strong>Scan with any UPI app</strong>
                <span>Google Pay, PhonePe, Paytm or your bank’s app.</span>
                <button type="button" class="upi-id" data-copy-text="${escape(pg.upi || 'upi-id-not-set')}"><span>${escape(pg.upi || 'upi-id-not-set')}</span><em>Copy</em></button>
              </div>
            </div>
            <a class="pay-btn" data-pay href="${escape(upiLink(pg, 250))}">Donate ₹250</a>
          </div>
          <div class="give-panel" data-panel="intl" hidden>
            <ul class="intl">${intl
              .map(([key, name, how]) => `<li><a href="${escape(pg[key] || '#')}" rel="noopener"><strong>${name}</strong><span>${how}</span></a></li>`)
              .join('')}</ul>
          </div>
        </div>
        <section class="give-first" aria-labelledby="give-first"><h2 id="give-first">They stood beside us first</h2><ul></ul></section>
        <section class="give-funds" aria-labelledby="give-funds"><h2 id="give-funds">Where the money goes</h2><ul>${funds}</ul></section>
        <section class="faq"><h2>Questions</h2><div class="faq-grid">${faq}</div></section>
      </div>
      <section class="give-all" aria-labelledby="give-all" hidden><h2 id="give-all">The supporters who keep Rookahead free</h2><ul></ul></section>
    </main>
    <script>
    ${fs.readFileSync(path.join(root, 'scripts/donate-people.js'), 'utf8').replace('DONATE_DATA', () => data).trim().replace(/\n/g, '\n    ')}
    ;(function () {
      var tabs = document.querySelectorAll('.give-tabs [data-tab]')
      tabs.forEach(function (t) {
        t.addEventListener('click', function () {
          tabs.forEach(function (o) { o.setAttribute('aria-selected', String(o === t)) })
          document.querySelectorAll('[data-panel]').forEach(function (p) { p.hidden = p.dataset.panel !== t.dataset.tab })
          dispatchEvent(new Event('resize'))
        })
      })
      // An amount picks its QR code and the phone button's link.
      var chips = document.querySelectorAll('.amounts button')
      var pay = document.querySelector('[data-pay]')
      chips.forEach(function (c) {
        c.addEventListener('click', function () {
          chips.forEach(function (o) { o.setAttribute('aria-pressed', String(o === c)) })
          document.querySelectorAll('[data-qr]').forEach(function (q) { q.hidden = q.dataset.qr !== c.dataset.amount })
          pay.href = c.dataset.link
          pay.textContent = c.dataset.amount === '0' ? 'Donate' : 'Donate ' + c.textContent
        })
      })
      var id = document.querySelector('[data-copy-text]')
      id.addEventListener('click', function () {
        navigator.clipboard.writeText(id.dataset.copyText).then(function () {
          id.querySelector('em').textContent = 'Copied'
          setTimeout(function () { id.querySelector('em').textContent = 'Copy' }, 1600)
        })
      })
    })()
    </script>`
  return page({
    title: `${pg.tab ?? pg.title} · Rookahead`,
    description: pg.description,
    canonical: SITE + pg.href,
    current: pg.slug,
    head: `\n    <style>${badgeCss()}</style>`,
    body,
    announce: posts[0],
    kind: 'wide',
  })
}

function feed(posts) {
  const updated = posts[0]?.date ?? '2026-10-22'
  const entries = posts
    .map((p) => {
      const url = `${SITE}/blog/${p.slug}`
      return `  <entry>
    <title>${escape(p.title)}</title>
    <link href="${url}" />
    <id>${url}</id>
    <updated>${p.date}T00:00:00Z</updated>
    <summary>${escape(p.description)}</summary>
  </entry>`
    })
    .join('\n')
  return `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>Rookahead blog</title>
  <link href="${SITE}/blog" />
  <link rel="self" href="${SITE}/blog/feed.xml" />
  <id>${SITE}/blog</id>
  <updated>${updated}T00:00:00Z</updated>
  <author><name>Rookahead</name></author>
${entries}
</feed>
`
}

const plain = (html) =>
  html
    .replace(/<svg[\s\S]*?<\/svg>/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, '’')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/\(\s*\)/g, '')
    .replace(/\s+([,.;:])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()

/** What the search box looks through (blog/search.json): each post's and page's sections, as plain text, under their headings. */
function searchIndex(entries) {
  return entries.map((p) => {
    const { html } = renderPost(p.body, new Set())
    const [intro, ...rest] = html.split(/(?=<h2 id=")/)
    const sections = [{ id: '', heading: '', text: plain(intro) }]
    for (const part of rest) {
      const [, id, heading] = /^<h2 id="([^"]*)">([\s\S]*?)<\/h2>/.exec(part)
      sections.push({ id, heading: plain(heading), text: plain(part.slice(part.indexOf('</h2>') + 5)) })
    }
    return { href: p.href, title: p.title, description: p.description, sections }
  })
}

/**
 * The app's colours for the blog (blog/theme.css), so it follows the theme you picked there: the colour
 * themes' tones, cut from src/index.css, and every board's squares, read from src/components/Board.tsx.
 * blog.css builds on these the way index.css does.
 */
function themeCss() {
  const css = fs.readFileSync(path.join(root, 'src/index.css'), 'utf8')
  const start = css.indexOf('/* ═══════════════ Colour themes')
  const end = css.indexOf('/* ═══════════════ Base', start)
  if (start < 0 || end < start) throw new Error('theme: the colour themes are missing from src/index.css')
  const tsx = fs.readFileSync(path.join(root, 'src/components/Board.tsx'), 'utf8')
  const boards = (name) => {
    const block = tsx.slice(tsx.indexOf(`const ${name}`), tsx.indexOf('\n}\n', tsx.indexOf(`const ${name}`)))
    const found = [...block.matchAll(/^\s*(\w+): \{ light: '(#\w+)', dark: '(#\w+)', label: '[^']*'(?:, lastMove: '([^']+)')?/gm)]
    if (!found.length) throw new Error(`theme: no boards in ${name} (src/components/Board.tsx)`)
    return found.map(([, id, light, dark, last]) => ({ id, light, dark, last: last ?? 'rgba(255, 255, 51, 0.42)' }))
  }
  // The drawings are in the app's own board's colours already.
  const men = (b) => {
    const colors = pieceColors(b)
    return colors === DRAWN ? '' : Object.entries(colors).map(([part, hex]) => `\n  --pc-${part}: ${hex};`).join('')
  }
  const squares = (b) => `--sq-light: ${b.light};\n  --sq-dark: ${b.dark};\n  --sq-last: ${b.last};${men(b)}`
  const fixed = boards('BOARD_THEMES').map((b) => `:root[data-board='${b.id}'] {\n  ${squares(b)}\n}`)
  // The Theme board, the default: Cobalt's, the one colour theme for now.
  const themed = boards('THEME_BOARDS').map((b) => {
    const sel = `:root[data-palette='${b.id}']:is(:not([data-board]), [data-board='theme'])`
    return `${b.id === 'cobalt' ? ":root:is(:not([data-board]), [data-board='theme']),\n" : ''}${sel} {\n  ${squares(b)}\n}`
  })
  return `/* Made by scripts/build-blog.mjs from the app's own colours: don't edit, it's rebuilt. */\n${css.slice(start, end).trim()}\n\n${[...themed, ...fixed].join('\n\n')}\n\n${fs.readFileSync(path.join(root, 'src/boardKnight.css'), 'utf8')}`
}

// The app's own pages that are worth finding from a search, then the blog.
const APP_PAGES = ['/', '/games', '/puzzles', '/puzzles/daily', '/play', '/legendary', '/board', '/openings', '/openings/evans-gambit', '/openings/giuoco-piano', '/openings/scotch-game', '/openings/jobava-london', '/openings/caro-kann', '/2026', '/about', '/privacy', '/donate']

function sitemap(posts) {
  const urls = [...APP_PAGES.map((p) => ({ loc: SITE + p })), { loc: `${SITE}/blog`, lastmod: posts[0]?.date }, ...posts.map((p) => ({ loc: `${SITE}/blog/${p.slug}`, lastmod: p.date }))]
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${u.loc}</loc>${u.lastmod ? `<lastmod>${u.lastmod}</lastmod>` : ''}</url>`).join('\n')}
</urlset>
`
}

const posts = fs
  .readdirSync(POSTS)
  .filter((f) => f.endsWith('.md'))
  .map(readPost)
  .sort((a, b) => (a.date === b.date ? Number(b.order ?? 0) - Number(a.order ?? 0) : a.date < b.date ? 1 : -1))

const pages = fs
  .readdirSync(PAGES)
  .filter((f) => f.endsWith('.md'))
  .map(readPage)

// Pages ask for their stylesheets, script and search index by a hash of their contents: Cloudflare lets
// browsers keep those files for four hours, and a page drawn with an older copy comes out broken.
const theme = themeCss()
// The knight behind the list of posts, from the app's own file (src/lib/boardKnight.ts).
const knightPiece = (id) => `<svg viewBox="${PIECES[id].box}"><use href="#pc-${id}"/></svg>`
const knightTs = path.join(root, 'src/lib/boardKnight.ts')
const knightJs = `${(await transformWithOxc(fs.readFileSync(knightTs, 'utf8'), knightTs, { sourcemap: false })).code}
startKnight(document.querySelector('[data-knight]'), ${JSON.stringify({ solid: '.hero, .card, .solid', knight: knightPiece('wn'), pawn: knightPiece('bp') })})
`
const search = JSON.stringify(searchIndex([...posts, ...pages]))
const searchJs = fs.readFileSync(path.join(root, 'scripts/blog-search.js'), 'utf8').replace("'/blog/search.json'", `'/blog/search.json?v=${hash(search)}'`)
const ASSETS = {
  theme: `/blog/theme.css?v=${hash(theme)}`,
  css: `/blog.css?v=${hash(fs.readFileSync(path.join(PUBLIC, 'blog.css')))}`,
  search: `/blog/search.js?v=${hash(searchJs)}`,
  knight: `/blog/knight.js?v=${hash(knightJs)}`,
}

const out = path.join(PUBLIC, 'blog')
fs.rmSync(out, { recursive: true, force: true })
fs.mkdirSync(path.join(out, 'fonts'), { recursive: true })
// The app's Elms Sans and DM Sans, so the blog reads like Rookahead.
fs.copyFileSync(path.join(root, 'node_modules/@fontsource-variable/elms-sans/files/elms-sans-latin-wght-normal.woff2'), path.join(out, 'fonts/elms.woff2'))
fs.copyFileSync(path.join(root, 'node_modules/@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2'), path.join(out, 'fonts/dm-sans.woff2'))
fs.cpSync(path.join(POSTS, 'img'), path.join(out, 'img'), { recursive: true })
fs.cpSync(path.join(POSTS, 'covers'), path.join(out, 'covers'), { recursive: true })
for (const post of posts) fs.writeFileSync(path.join(out, `${post.slug}.html`), postPage(post, posts))
fs.writeFileSync(path.join(PUBLIC, 'blog.html'), indexPage(posts))
fs.writeFileSync(path.join(out, 'feed.xml'), feed(posts))
for (const pg of pages) fs.writeFileSync(path.join(PUBLIC, `${pg.slug}.html`), pg.layout === 'donate' ? await donatePage(pg, posts) : sitePage(pg, posts))
fs.writeFileSync(path.join(out, 'search.json'), search)
// The app's Blog tab lists the posts from this.
fs.writeFileSync(path.join(out, 'news.json'), JSON.stringify(news(posts.find((p) => p.slug === 'whats-new'))))
fs.writeFileSync(path.join(out, 'posts.json'), JSON.stringify(posts.map((p) => ({ slug: p.slug, title: p.title, description: p.description, date: p.date, minutes: p.minutes, picture: { full: p.picture.full, small: p.picture.small } }))))
fs.writeFileSync(path.join(out, 'search.js'), searchJs)
fs.writeFileSync(path.join(out, 'knight.js'), knightJs)
fs.writeFileSync(path.join(out, 'theme.css'), theme)
fs.writeFileSync(path.join(PUBLIC, 'sitemap.xml'), sitemap(posts))
console.log(`blog: ${posts.length} posts, ${pages.length} pages`)
