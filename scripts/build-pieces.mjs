// Builds the board's piece sets. src/pieces.css: Contour, Rookahead's pieces and everyone's default, from the drawings in
// scripts/pieces/contour. src/pieces-flat.css: the same pieces without their shading, wherever the page says
// data-pieces="flat". src/pieces-classic.css: the classic Lichess pieces (cburnett, GPL-2.0-or-later, from
// chessground) wherever the page says data-pieces="classic". src/pieceSets.ts: each set's white knight for the Pieces
// option to show, Solid's taken from src/pieces-solid.css (kept as it is). src/lib/pieceOutlines.ts: the opponent search's
// piece (piece-outlines.mjs). Run: node scripts/build-pieces.mjs
import fs from 'node:fs'
import path from 'node:path'
import { buildOutlines } from './piece-outlines.mjs'

const root = path.join(path.dirname(new URL(import.meta.url).pathname), '..')
const ROLES = ['pawn', 'knight', 'bishop', 'rook', 'queen', 'king']

// Contour: one SVG per piece, drawn on a 64 grid with the piece's foot 10% above the square's bottom edge.
// Each is a custom property on the page, so that src/lib/pieceColors.ts can put it in another board's colours.
const dataUrl = (svg) => `url('data:image/svg+xml;base64,${Buffer.from(svg.trim()).toString('base64')}')`
let own = "/* Contour: Rookahead's pieces and the default, from scripts/pieces/contour (GPL-3.0-or-later, like the rest of the\n   repo). Built by scripts/build-pieces.mjs. */\n"
// The black pieces' ring: a thin band just outside the outline, white at 22.5%, so it lifts the piece off every square,
// light or dark. Drawn by a ::before over the piece, cut to the ring by a mask built from the piece's silhouette.
// render.ts draws it at the same 22.5%.
const ring = (svg) => {
  const d = /<path id="silhouette" d="([^"]+)"/.exec(svg)?.[1]
  const w = Number(/stroke-width="([\d.]+)"/.exec(svg)?.[1])
  if (!d || !w) throw new Error('no silhouette or outline')
  return `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><defs><path id="s" d="${d}" stroke-linejoin="round"/><mask id="m" maskUnits="userSpaceOnUse" x="0" y="0" width="64" height="64"><rect width="64" height="64" fill="#fff"/><use href="#s" stroke="#000" stroke-width="${w}"/></mask></defs><use href="#s" fill="none" stroke="#000" stroke-width="${w + 3}" mask="url(#m)"/></svg>`
}
// Contour's ring, and Flat's.
const CONTOUR = ":root:not([data-pieces='solid'], [data-pieces='classic'])"
let rings = `${CONTOUR} :is(.cg-wrap piece, .card-piece).black::before {
  content: '';
  position: absolute;
  inset: 0;
  background: rgb(255 255 255 / 22.5%);
  mask-size: 100% 100%;
}
`
// Flat: Contour without its shade, the group of filled shapes cut to the piece's inside.
const unshaded = (svg) => {
  const out = svg.replace(/<g clip-path="url\(#interior\)">.*?<\/g>/s, '')
  if (out === svg) throw new Error('no shade to take off')
  return out
}
let flat = "/* Flat: the Contour pieces without their shading (GPL-3.0-or-later, like the rest of the repo), when picked in Board\n   settings. Their ring is Contour's (pieces.css). Built by scripts/build-pieces.mjs. */\n"
const drawings = []
const flats = []
let uses = ''
for (const color of ['white', 'black'])
  for (const role of ROLES) {
    const svg = fs.readFileSync(path.join(root, `scripts/pieces/contour/${color}-${role}.svg`), 'utf8')
    drawings.push(`  --${color}-${role}: ${dataUrl(svg)};\n`)
    flats.push(`  --${color}-${role}: ${dataUrl(unshaded(svg))};\n`)
    uses += `.cg-wrap piece.${role}.${color},\n.card-piece.${role}.${color} {\n  background-image: var(--${color}-${role});\n}\n`
    if (color === 'black') rings += `${CONTOUR} :is(.cg-wrap piece, .card-piece).${role}.black::before {\n  mask-image: ${dataUrl(ring(svg))};\n}\n`
  }
// The pieces taken (PlayerBar.tsx): each as one flat shape, its lines cut out, used as a mask so the page shows through
// them; and the same shape a little bigger, for White's edge on a light page. Cut to 12, 13 or 16px wide at 20px tall.
const TAKEN = { knight: 13, queen: 16 }
let taken = ''
for (const role of ROLES) {
  const svg = fs.readFileSync(path.join(root, `scripts/pieces/contour/black-${role}.svg`), 'utf8')
  const shape = /<path id="silhouette" d="([^"]+)"/.exec(svg)?.[1]
  const line = /<path d="([^"]+)" fill="none"/.exec(svg)?.[1]
  const eye = /<path d="([^"]+)" fill="#69758d"/.exec(svg)?.[1]
  if (!shape || !line || (role === 'knight') !== Boolean(eye)) throw new Error(`can't flatten the ${role}`)
  const wide = ((TAKEN[role] ?? 12) * 64) / 20
  const start = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${32 - wide / 2} 0 ${wide} 64">`
  const cut = `${start}<mask id="m" maskUnits="userSpaceOnUse" x="0" y="0" width="64" height="64"><path fill="#fff" d="${shape}"/><path fill="none" stroke="#000" stroke-width="2.6" d="${line}"/>${eye ? `<path d="${eye}"/>` : ''}</mask><path mask="url(#m)" d="${shape}"/></svg>`
  const edge = `${start}<path stroke="#000" stroke-width="3.6" stroke-linejoin="round" d="${shape}"/></svg>`
  taken += `.taken.${role} {\n  --shape: ${dataUrl(cut)};\n  --edge: ${dataUrl(edge)};\n  width: ${TAKEN[role] ?? 12}px;\n}\n`
}
own += `:root {\n${drawings.join('')}}\n${uses}${rings}${taken}`
flat += `:root[data-pieces='flat'] {\n${flats.join('')}}\n`
fs.writeFileSync(path.join(root, 'src/pieces.css'), own)
fs.writeFileSync(path.join(root, 'src/pieces-flat.css'), flat)

const classic = fs.readFileSync(path.join(root, 'node_modules/@lichess-org/chessground/assets/chessground.cburnett.css'), 'utf8')
const rules = [...classic.matchAll(/\.cg-wrap piece\.(\w+)\.(\w+) \{\s*background-image: (url\([^)]*\));\s*\}/g)]
if (rules.length !== 12) throw new Error(`expected 12 pieces, found ${rules.length}`)

let css = '/* The classic Lichess pieces (cburnett, GPL-2.0-or-later, by Colin M.L. Burnett), when picked in Board settings.\n   Built by scripts/build-pieces.mjs from chessground\'s copy. */\n'
for (const [, role, color, url] of rules) {
  css += `[data-pieces='classic'] .cg-wrap piece.${role}.${color},\n[data-pieces='classic'] .card-piece.${role}.${color} {\n  background-image: ${url};\n}\n`
}
fs.writeFileSync(path.join(root, 'src/pieces-classic.css'), css)

// The Pieces option: each set's white knight, as an image of its own.
const bare = (url) => url.replace(/^url\('?|'?\)$/g, '')
const knightIn = (file) => {
  const url = /(?:\.card-piece\.knight\.white \{\s*background-image|--white-knight): (url\([^)]*\));/.exec(fs.readFileSync(path.join(root, file), 'utf8'))?.[1]
  if (!url) throw new Error(`no white knight in ${file}`)
  return bare(url)
}
const ts = `// Each piece set's white knight, for the Pieces option (BoardOptions.tsx). Built by scripts/build-pieces.mjs.
export const SET_KNIGHTS = {
  contour: '${knightIn('src/pieces.css')}',
  flat: '${knightIn('src/pieces-flat.css')}',
  solid: '${knightIn('src/pieces-solid.css')}',
  classic: '${bare(rules.find(([, role, color]) => role === 'knight' && color === 'white')[3])}',
}
`
fs.writeFileSync(path.join(root, 'src/pieceSets.ts'), ts)
console.log(`${own.length} + ${flat.length} + ${css.length} + ${ts.length} + ${buildOutlines(root)} bytes`)
