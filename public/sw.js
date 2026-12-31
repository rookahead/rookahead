// Rookahead's service worker: makes the app installable and quick to open.
// Pages come from the network first (so a new version shows at once) and from the cache when offline;
// the hashed bundles in /assets never change, so they're served from the cache once fetched.
// Everything else (the engine, puzzles, accounts) goes straight to the network.
// v2: a blog page reached through v1 could be stored as the app's own page.
// v3: an HTML page could be stored as a bundle (Cloudflare served the app's page for a bundle mid-deploy, 18 Nov
// 2026), and a page that can't load its bundle never starts. Only real scripts, styles and the like are kept now.
const CACHE = 'rookahead-v3'

/** A bundle as it should be: anything but a web page standing in for it. */
const isBundle = (response) => response.ok && !(response.headers.get('content-type') || '').startsWith('text/html')

self.addEventListener('install', () => self.skipWaiting())

// No clients.claim() here: on a first visit Firefox could freeze half-way through it, and every page opened after
// that waited for good (1 in 40 in a stress test, 16 Dec 2026). The first page goes without the worker instead.
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))))
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== location.origin) return

  // The plain pages (About, Privacy, Donate, the blog, the embed viewer) aren't the app: leave them to the network.
  if (/^\/(about|privacy|donate|blog|embed)/.test(url.pathname)) return

  if (request.mode === 'navigate') {
    // The app is one page: any address opens it, and the router takes over.
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone()
            caches.open(CACHE).then((cache) => cache.put('/', copy))
          }
          return response
        })
        .catch(() => caches.match('/').then((cached) => cached ?? Response.error())),
    )
    return
  }

  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      caches.match(request).then((cached) =>
        cached && isBundle(cached)
          ? cached
          : fetch(request).then((response) => {
              if (isBundle(response)) {
                const copy = response.clone()
                caches.open(CACHE).then((cache) => cache.put(request, copy))
              }
              return response
            }),
      ),
    )
  }
})
