import '@fontsource-variable/dm-sans'
import '@fontsource-variable/cabin'
import '@fontsource-variable/elms-sans'
// Its italic, for the big numbers on Sprint's modes and the daily goal.
import '@fontsource-variable/elms-sans/wght-italic.css'
import '@fontsource/dm-mono/400.css'
import '@fontsource/dm-mono/500.css'
// Narrow, tall digits for the clocks.
import '@fontsource/barlow-condensed/600.css'
import '@lichess-org/chessground/assets/chessground.base.css'
import './pieces.css'
import './pieces-flat.css'
import './pieces-solid.css'
import './pieces-classic.css'
import { StrictMode } from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import App from './App'
import { startViewTransition } from './hooks/useSettled'
import { forwardToApp } from './lib/nativeApp'
import { noteVisit } from './lib/puzzleStore'
import { startPixelGrid } from './lib/pixelGrid'
import './index.css'

// The app used to be called Outpost: carry its saved settings and game over to the new keys.
try {
  for (const key of Object.keys(localStorage)) {
    if (!key.startsWith('outpost.')) continue
    const renamed = 'rookahead.' + key.slice('outpost.'.length)
    if (localStorage.getItem(renamed) === null) localStorage.setItem(renamed, localStorage.getItem(key)!)
    localStorage.removeItem(key)
  }
} catch {
  // Storage unavailable — nothing to migrate.
}

// Installable as an app, and quick to open from the home screen (public/sw.js). Not in development,
// where a cached bundle would hide your edits.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => void navigator.serviceWorker.register('/sw.js').catch(() => {}))
}

// A sign-in started in the Android app, back in the Chrome tab it opened: it goes on to the app (nativeApp.ts).
if (!forwardToApp()) {
  // Boards line up with the screen's pixels (src/lib/pixelGrid.ts).
  startPixelGrid()

  // Today counts toward the visit streak (Home's counter): on opening, and on coming back to a tab left open
  // overnight.
  noteVisit()
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && noteVisit())

  const container = document.getElementById('root')!
  const root = createRoot(container)
  const app = (
    <StrictMode>
      <App />
    </StrictMode>
  )
  // The placeholder page from index.html fades into the app rather than cutting to it.
  const fade = container.querySelector('.boot') && 'startViewTransition' in document && !matchMedia('(prefers-reduced-motion: reduce)').matches
  const show = () => {
    if (fade) startViewTransition(() => flushSync(() => root.render(app)))
    else root.render(app)
  }
  // A stylesheet that failed is being fetched again (index.html): not before it's in, or the page measures itself bare.
  if (document.getElementById('styles-missing')) document.addEventListener('styles-in', show, { once: true })
  else show()
}
