/// <reference types="vitest/config" />
import fs from 'node:fs'
import path from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import { PAGE_META, SITE } from './src/lib/pageMeta.ts'

// Multi-threaded Stockfish needs SharedArrayBuffer, which browsers only expose
// on cross-origin isolated pages. These two headers turn isolation on.
const isolationHeaders = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
}

// The Full networks are ~100 MB each, over the host's per-file limit, so the web build
// (`npm run build:web`) leaves them out of dist/: they're served from R2 instead
// (functions/engine/[file].ts). Lite-only, the Full loaders go too.
const FULL_ENGINE_NETS = ['stockfish-19.wasm', 'stockfish-19-single.wasm']
const FULL_ENGINE_LOADERS = ['stockfish-19.js', 'stockfish-19-single.js']

function dropFullEngine(liteOnly: boolean): Plugin {
  let outDir = 'dist'
  return {
    name: 'drop-full-engine',
    apply: 'build',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir)
    },
    closeBundle() {
      for (const file of [...FULL_ENGINE_NETS, ...(liteOnly ? FULL_ENGINE_LOADERS : [])]) fs.rmSync(path.join(outDir, 'engine', file), { force: true })
    },
  }
}

// The browser only fetches a font once text needs it, and React draws the text late, so the page
// would paint in a fallback face first. Preloading the Latin files starts them with the HTML.
// Elms Sans's italic too: it's only on Sprint's modes and the daily goal, but fetched late it swaps in as you look.
const PRELOAD_FONTS = /^assets\/(cabin-latin-wght-normal|elms-sans-latin-wght-(normal|italic)|dm-mono-latin-(400|500)-normal)-[\w-]+\.woff2$/

function preloadFonts(): Plugin {
  return {
    name: 'preload-fonts',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(_html, ctx) {
        return Object.keys(ctx.bundle ?? {})
          .filter((file) => PRELOAD_FONTS.test(file))
          .map((file) => ({ tag: 'link', attrs: { rel: 'preload', as: 'font', type: 'font/woff2', href: `/${file}`, crossorigin: '' }, injectTo: 'head-prepend' as const }))
      },
    },
  }
}

// The app is one page, so every address used to tell search engines the home page's title and description.
// After the build, each page in PAGE_META gets its own copy (dist/puzzles.html is served at /puzzles), the
// same app with that page's title, description and address in its head.
const escapeHtml = (text: string) => text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')

function routePages(): Plugin {
  let outDir = 'dist'
  return {
    name: 'route-pages',
    apply: 'build',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir)
    },
    closeBundle() {
      const html = fs.readFileSync(path.join(outDir, 'index.html'), 'utf8')
      for (const [route, meta] of Object.entries(PAGE_META)) {
        if (route === '/') continue
        const title = escapeHtml(meta.title)
        const description = escapeHtml(meta.description)
        let page = html
          .replace(/<title>[^<]*<\/title>/, `<title>${title}</title>`)
          .replace(/(<meta name="description" content=")[^"]*/, `$1${description}`)
          .replace(/(<meta property="og:title" content=")[^"]*/, `$1${title}`)
          .replace(/(<meta property="og:description" content=")[^"]*/, `$1${description}`)
          .replace(/(<meta property="og:url" content=")[^"]*/, `$1${SITE}${route}`)
          .replace(/(<link rel="canonical" href=")[^"]*/, `$1${SITE}${route}`)
        if (meta.image) page = page.replace(/(<meta property="og:image" content=")[^"]*/, `$1${SITE}${meta.image}`)
        const file = path.join(outDir, `${route.slice(1)}.html`)
        fs.mkdirSync(path.dirname(file), { recursive: true })
        fs.writeFileSync(file, page)
      }
    },
  }
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), preloadFonts(), routePages(), mode === 'web' && dropFullEngine(loadEnv(mode, process.cwd()).VITE_LITE_ONLY === 'true')],
  // Two pages: the app, and the engine-free viewer other sites embed (rookahead.com/embed).
  build: { rollupOptions: { input: { main: 'index.html', embed: 'embed.html' } } },
  server: { headers: isolationHeaders },
  preview: { headers: isolationHeaders },
  // The commit a build came from (Cloudflare Pages sets it), so a verdict report says which rules graded the move.
  define: { __BUILD__: JSON.stringify((process.env.CF_PAGES_COMMIT_SHA ?? 'dev').slice(0, 7)) },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
}))
