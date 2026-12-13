/** Told to the blog's page as it loads (scripts/build-blog.mjs, headScript), so it fades in on what grew. */
const ARRIVING = 'rookahead.blog.arriving'

const GROW_MS = 340
/** The page is asked for a little before: by now it's all but covered, and the last of it plays while the page loads. */
const LEAVE_MS = 250
/** Still here this long after leaving: the page never came (stopped, or no connection), so the app shows again. */
const GIVE_UP_MS = 8000

/** Has the page ready by the time you tap its link. */
export function prefetchPage(href: string): void {
  const path = href.split('#')[0]
  if (document.head.querySelector(`link[rel="prefetch"][href="${path}"]`)) return
  const link = document.createElement('link')
  link.rel = 'prefetch'
  link.href = path
  document.head.append(link)
}

/**
 * Leaves for a page of the blog (a site of its own on a wide screen) as if `from` opened into it: it grows over the
 * window in the page's colour, and the blog fades in there. Drawn by hand, as Firefox has no view transitions from one
 * page to another. `onCovered` is called once `from` is hidden under it.
 */
export function growInto(href: string, from: Element | null, onCovered?: () => void): void {
  if (document.querySelector('.grow-sheet')) return
  if (!from || matchMedia('(prefers-reduced-motion: reduce)').matches) return void location.assign(href)
  const box = from.getBoundingClientRect()
  const sheet = document.createElement('div')
  sheet.className = 'grow-sheet'
  document.body.append(sheet)
  const { width, height } = sheet.getBoundingClientRect()
  const start = `inset(${box.top}px ${width - box.right}px ${height - box.bottom}px ${box.left}px round 16px)`
  sheet.animate({ clipPath: [start, 'inset(0px 0px 0px 0px round 0px)'] }, { duration: GROW_MS, easing: 'cubic-bezier(0.32, 0.72, 0, 1)', fill: 'both' })
  // The list gives way to the page's empty colour as it grows.
  sheet.animate({ opacity: [0, 1] }, { duration: 120, easing: 'ease-out' })
  sheet.animate({ backgroundColor: ['var(--surface)', 'var(--bg)'] }, { duration: GROW_MS, easing: 'ease-in' })
  // Gone as the page is left, so Back finds the app as it was.
  const clear = () => {
    window.removeEventListener('pagehide', clear)
    clearTimeout(late)
    sheet.remove()
  }
  const late = setTimeout(() => {
    sessionStorage.removeItem(ARRIVING)
    clear()
  }, GROW_MS + GIVE_UP_MS)
  window.addEventListener('pagehide', clear)
  setTimeout(() => {
    onCovered?.()
    try {
      sessionStorage.setItem(ARRIVING, '1')
    } catch {
      // No storage: the page just appears.
    }
    location.assign(href)
  }, LEAVE_MS)
}
