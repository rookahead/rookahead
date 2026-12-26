// A card of the year as a picture to share: its SVG (components/YearCards.tsx) with the fonts put inside it, since an SVG
// drawn as an image can't use the page's. Loaded with the cards.
import cabin from '@fontsource-variable/cabin/files/cabin-latin-wght-normal.woff2?url'
import elms from '@fontsource-variable/elms-sans/files/elms-sans-latin-wght-normal.woff2?url'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { YearCard } from '../components/YearCards'
import { canvasToPng } from './render'
import type { Year } from './year'
import type { CardId } from './yearPost'

/** A story's size, as phones show them. */
const WIDTH = 1080
const HEIGHT = 1920

async function dataUrl(address: string): Promise<string> {
  const blob = await (await fetch(address)).blob()
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => reject(reader.error ?? new Error('Couldn’t read a font'))
    reader.readAsDataURL(blob)
  })
}

let fonts: Promise<string> | null = null
function fontRules(): Promise<string> {
  fonts ??= Promise.all([dataUrl(cabin), dataUrl(elms)]).then(
    ([c, e]) =>
      `@font-face{font-family:'Cabin Variable';src:url(${c}) format('woff2');font-weight:400 700}@font-face{font-family:'Elms Sans Variable';src:url(${e}) format('woff2');font-weight:100 900}`,
  )
  // One that didn't come is asked for again the next time.
  fonts.catch(() => (fonts = null))
  return fonts
}

export async function yearPicture(id: CardId, y: Year, pieces: Record<string, string>, name: string): Promise<File> {
  const rules = await fontRules()
  const svg = renderToStaticMarkup(createElement(YearCard, { id, y, pieces }))
    .replace('<svg ', `<svg width="${WIDTH}" height="${HEIGHT}" `)
    .replace('<defs>', `<defs><style>${rules}</style>`)
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
  try {
    const img = new Image(WIDTH, HEIGHT)
    img.src = url
    await img.decode()
    const canvas = document.createElement('canvas')
    canvas.width = WIDTH
    canvas.height = HEIGHT
    const ctx = canvas.getContext('2d')!
    // Safari draws the fonts and pieces inside an SVG only from the second time on.
    ctx.drawImage(img, 0, 0, WIDTH, HEIGHT)
    if (/^((?!chrome|android).)*safari/i.test(navigator.userAgent)) {
      await new Promise((done) => setTimeout(done, 120))
      ctx.drawImage(img, 0, 0, WIDTH, HEIGHT)
    }
    return new File([await canvasToPng(canvas)], name, { type: 'image/png' })
  } finally {
    URL.revokeObjectURL(url)
  }
}
