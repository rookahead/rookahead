// A tiny History-API router: pages switch without a reload, so the engine and the loaded game survive.
import { createContext, useContext, useSyncExternalStore } from 'react'
import { flushSync } from 'react-dom'
import { startViewTransition } from '../hooks/useSettled'
import { changesTab } from './nav'

export type Route = 'home' | 'analysis' | 'board' | 'bootcamp' | 'openings' | 'editor' | 'games' | 'legendary' | 'play' | 'puzzles' | 'settings' | 'you' | 'more' | 'blog' | 'auth' | 'player' | 'notifications' | 'friends' | 'feed' | 'leaderboard' | 'xp' | 'streak' | 'messages' | 'watch' | 'feedback' | 'help' | 'join' | 'game' | 'year'
export type PuzzleTab = 'rated' | 'sprint' | 'daily' | 'mistakes' | 'themes' | 'dashboard' | 'history'
export type SettingsSection = 'profile' | 'linked' | 'board' | 'appearance' | 'notifications' | 'privacy' | 'account'

/** The daily puzzle by its number (/daily/75, the address it's shared with); plain /daily is today's. */
const DAILY = /^\/daily(?:\/([1-9]\d{0,5}))?\/?$/

/** The number in it, or null. */
export const dailyNo = (pathname: string): number | null => Number(DAILY.exec(pathname)?.[1]) || null

const SECTIONS = 'profile|linked|board|appearance|notifications|privacy|account'

export function routeFor(pathname: string): Route {
  if (/^\/(analysis|r)\/?$/.test(pathname)) return 'analysis'
  if (/^\/play(\/(online|computer|coach|friend))?\/?$/.test(pathname)) return 'play'
  // Your profile and the pages it opens; /games is All games (the address My games had).
  if (/^\/(games|profile(\/(games|coach|stats))?)\/?$/.test(pathname)) return 'games'
  // (/profile/friends is the address Friends had.)
  if (/^\/(profile\/)?friends\/?$/.test(pathname)) return 'friends'
  if (/^\/feed\/?$/.test(pathname)) return 'feed'
  if (/^\/leaderboard\/?$/.test(pathname)) return 'leaderboard'
  if (/^\/xp\/?$/.test(pathname)) return 'xp'
  if (/^\/streak\/?$/.test(pathname)) return 'streak'
  if (/^\/messages(\/[A-Za-z0-9_-]+)?\/?$/.test(pathname)) return 'messages'
  if (watchedId(pathname)) return 'watch'
  if (/^\/legendary\/?$/.test(pathname)) return 'legendary'
  if (/^\/feedback\/?$/.test(pathname)) return 'feedback'
  if (/^\/help\/?$/.test(pathname)) return 'help'
  if (inviterName(pathname)) return 'join'
  if (friendGameId(pathname)) return 'game'
  if (/^\/2026\/?$/.test(pathname)) return 'year'
  if (/^\/notifications\/?$/.test(pathname)) return 'notifications'
  // Someone's public profile: rookahead.com/@name.
  if (playerName(pathname)) return 'player'
  if (/^\/board\/?$/.test(pathname)) return 'board'
  if (/^\/bootcamp(\/[a-z2-7]+)?\/?$/.test(pathname)) return 'bootcamp'
  if (/^\/editor\/?$/.test(pathname)) return 'editor'
  if (/^\/openings(\/[a-z0-9-]+){0,2}\/?$/.test(pathname)) return 'openings'
  if (/^\/puzzles(\/(rated|sprint|daily|mistakes|dashboard|history|themes(\/[A-Za-z0-9]+)?))?\/?$/.test(pathname) || DAILY.test(pathname)) return 'puzzles'
  if (/^\/you\/?$/.test(pathname)) return 'you'
  // A phone's page of everything its tab bar has no room for.
  if (/^\/more\/?$/.test(pathname)) return 'more'
  // A tab of a phone's Community; on desktop these addresses are the blog itself (App.tsx).
  if (/^\/blog(\/[a-z0-9-]+)?\/?$/.test(pathname)) return 'blog'
  if (new RegExp(`^/settings(/(${SECTIONS}))?/?$`).test(pathname)) return 'settings'
  if (/^\/(signup|login|reset-password|auth\/google)\/?$/.test(pathname)) return 'auth'
  return 'home'
}

// Some browsers send the @ as %40.
const PLAYER = /^\/(?:@|%40)([A-Za-z0-9][A-Za-z0-9_-]{2,19})(?:\/(games|stats|friends))?\/?$/

/** The username in a public profile's address (/@name, /@name/games, /@name/stats, /@name/friends), or null. */
export const playerName = (pathname: string): string | null => PLAYER.exec(pathname)?.[1] ?? null

/** Which page of it. */
export const playerView = (pathname: string) => (PLAYER.exec(pathname)?.[2] ?? 'front') as 'front' | 'games' | 'stats' | 'friends'

/** Whose invite an address is (/join/<name>), or null. */
export const inviterName = (pathname: string): string | null => /^\/join\/([A-Za-z0-9][A-Za-z0-9_-]{2,19})\/?$/.exec(pathname)?.[1] ?? null

/** The code in a friend's game's address (/game/<code>), or null. */
export const friendGameId = (pathname: string): string | null => /^\/game\/([a-z2-7]{16})\/?$/.exec(pathname)?.[1] ?? null

/** Whose chat an address opens (/messages/<name>), or null. */
export const chatName = (pathname: string): string | null => /^\/messages\/([A-Za-z0-9_-]+)\/?$/.exec(pathname)?.[1] ?? null

/** The Lichess game in /watch/<id>, or null. */
export const watchedId = (pathname: string): string | null => /^\/watch\/([A-Za-z0-9]{8})\/?$/.exec(pathname)?.[1] ?? null

/** The code in a bootcamp's address (/bootcamp/<code>), or null. */
export const bootcampCode = (pathname: string): string | null => /^\/bootcamp\/([a-z2-7]{16})\/?$/.exec(pathname)?.[1] ?? null

/** What an openings address shows: an opening's own page (/openings/evans-gambit), and one of its lines (/openings/evans-gambit/castle). */
export function openingAt(pathname: string): { opening: string | null; line: string | null } {
  const m = /^\/openings(?:\/([a-z0-9-]+))?(?:\/([a-z0-9-]+))?\/?$/.exec(pathname)
  return { opening: m?.[1] ?? null, line: m?.[2] ?? null }
}

export type PlayView = 'hub' | 'online' | 'computer' | 'coach' | 'friend'

/** Play's part: plain /play lists the ways to play; /play/online, /play/computer, /play/coach and /play/friend set one up. */
export function playView(pathname: string): PlayView {
  const m = /^\/play\/(online|computer|coach|friend)\/?$/.exec(pathname)
  return m ? (m[1] as PlayView) : 'hub'
}

/** The Puzzles page's tab: /puzzles (or /puzzles/rated), /puzzles/sprint, /puzzles/daily, /puzzles/mistakes,
 * /puzzles/dashboard (a phone's; desktop's is /puzzles), /puzzles/history, and /puzzles/themes (the list, and
 * /puzzles/themes/fork for one). */
export function puzzleTab(pathname: string): PuzzleTab {
  if (DAILY.test(pathname)) return 'daily'
  const m = /^\/puzzles\/(rated|sprint|daily|mistakes|dashboard|history|themes)(\/[A-Za-z0-9]+)?\/?$/.exec(pathname)
  return m && (m[1] === 'themes' || !m[2]) ? (m[1] as PuzzleTab) : 'rated'
}

/** The theme in /puzzles/themes/fork ("fork"), or null. */
export function puzzleTheme(pathname: string): string | null {
  return /^\/puzzles\/themes\/([A-Za-z0-9]+)\/?$/.exec(pathname)?.[1] ?? null
}

/** Plain /puzzles: on phones the list of modes, on desktop rated puzzles. */
/** The Puzzles front, its tabs one page: /puzzles (a phone's Play, desktop's Dashboard), the dashboard, the themes and
 * your history. */
export const isPuzzleHub = (pathname: string) => /^\/puzzles(\/(dashboard|themes|history))?\/?$/.test(pathname)

/** A board to play or solve on: every way to play, every puzzle, and a game you're watching. The sidebar folds itself
 * there. (index.html has the same list, for the loading screen.) */
export const isBoardPage = (pathname: string) => /^\/(play\/(online|computer|coach|friend)|puzzles\/(rated|sprint|daily|mistakes|themes\/[A-Za-z0-9]+)|daily(\/\d+)?|watch\/[A-Za-z0-9]{8})\/?$/.test(pathname)

/** The Settings page's section: /settings/board and so on; plain /settings is none (phones show the list). */
export function settingsSection(pathname: string): SettingsSection | null {
  const m = new RegExp(`^/settings/(${SECTIONS})/?$`).exec(pathname)
  return m ? (m[1] as SettingsSection) : null
}

/** Where a sign-in started at `back` ends up: an account page's `?next=` (a path on this site, else Home); any other page is itself. */
export function afterSignIn(back: string): string {
  const url = new URL(back, 'https://x.invalid')
  if (!/^\/(login|signup|reset-password)\/?$/.test(url.pathname)) return back
  const next = url.searchParams.get('next')
  return next && next.startsWith('/') && !next.startsWith('//') ? next : '/'
}

const listeners = new Set<() => void>()
// Analyze is Game review's page without a game: moving between them isn't a change of page.
// A phone shows what the profile opens (All games) as a page of its own, so it comes in like one.
/** The profile (yours or someone's), and the profile with one of its ratings opened: its card grows into its stats (index.css, :root[data-rate]). */
const RATINGS = /^\/(?:profile|(?:@|%40)[\w-]+)(\/stats)?\/?$/
/** On a wide screen, All games grows out of the profile's Recent games card, and shrinks back into it (index.css, :root[data-list]). A phone slides it in. */
const FRONT = /^\/(?:profile|(?:@|%40)[\w-]+)\/?$/
const ALL_GAMES = /^\/(?:(?:(?:profile|(?:@|%40)[\w-]+)\/)?games|profile\/coach)\/?$/
/** Coach sessions, which does the same from its own card (:root[data-list='…'][data-coach]). */
const SESSIONS = /^\/profile\/coach\/?$/
const pageOf = (pathname: string): string => {
  const route = routeFor(pathname)
  if (route === 'board') return 'analysis'
  if (route === 'games' && !RATINGS.test(pathname) && typeof matchMedia === 'function' && matchMedia('(max-width: 1140px)').matches) return 'profile-page'
  // A phone's feed, leaderboard and blog are tabs of one page.
  if (/^\/(feed|leaderboard|blog)\/?$/.test(pathname) && typeof matchMedia === 'function' && matchMedia('(max-width: 1140px)').matches) return 'community'
  // Play's front and each way's setup come in like pages of their own; so do Puzzles' front, each mode, and a theme's
  // puzzles.
  if (route === 'play') return `play-${playView(pathname)}`
  // A phone's open chat is a screen of its own; a wide one's sits beside the list, so changing it isn't a change of page.
  if (route === 'messages' && chatName(pathname) && typeof matchMedia === 'function' && matchMedia('(max-width: 1140px)').matches) return 'chat'
  if (route === 'player') return /^(front|stats)$/.test(playerView(pathname)) ? `player-${playerName(pathname)}` : 'player-page'
  // The list, an opening's page, and its board: changing lines isn't a change of page.
  if (route === 'openings') return `openings-${openingsDepth(pathname)}`
  if (route === 'puzzles') return isPuzzleHub(pathname) ? 'puzzles-hub' : `puzzles-${puzzleTab(pathname)}${puzzleTheme(pathname) ? `-${puzzleTheme(pathname)}` : ''}`
  return route
}

/** How far into the openings a path is: the list, one's page, then playing its lines. */
function openingsDepth(pathname: string): number {
  if (routeFor(pathname) !== 'openings') return 0
  const { opening, line } = openingAt(pathname)
  return line ? 3 : opening ? 2 : 1
}

// How far into Puzzles a path is: its front, a mode (or the list of themes), then one theme's puzzles.
const puzzleDepth = (pathname: string) => (routeFor(pathname) !== 'puzzles' ? 0 : isPuzzleHub(pathname) ? 1 : puzzleTheme(pathname) ? 3 : 2)

/** On a phone, going further into Puzzles or the openings slides the next page in from the right, and coming back slides it away, as on Play. */
function puzzleSlide(from: string, to: string): 'forward' | 'back' | null {
  const depth = routeFor(to) === 'openings' ? openingsDepth : puzzleDepth
  const a = depth(from)
  const b = depth(to)
  if (!a || !b || a === b) return null
  return b > a ? 'forward' : 'back'
}

// How far into Play a path is: Home, Play's front, then a way's setup (or its game).
const playDepth = (pathname: string) => (routeFor(pathname) !== 'play' ? 0 : playView(pathname) === 'hub' ? 1 : 2)

/** Play's cards that grow into their page on a phone (index.css, :root[data-zoom]). */
const ZOOMS = new Set(['play-coach', 'play-computer', 'play-friend'])

/** On a phone, going further into Play slides the next page in from the right, and coming back out slides it away, like an app. */
function playSlide(from: string, to: string): 'forward' | 'back' | null {
  const a = playDepth(from)
  const b = playDepth(to)
  if (a === b || (a === 0 && from !== '/') || (b === 0 && to !== '/')) return null
  return b > a ? 'forward' : 'back'
}
/** On a phone, Play's front comes up from the bottom over the page you're on, and goes back down off it. From its own pages it's one of a stack. */
function playSheet(from: string, to: string, back: boolean): 'up' | 'down' | undefined {
  const a = playDepth(from)
  const b = playDepth(to)
  return !back && a === 0 && b === 1 ? 'up' : back && a === 1 && b === 0 ? 'down' : undefined
}
/** On a phone these slide in over where you were, and back out of the way on Back (or to a tab). */
const SLID = new Set(['friends', 'messages', 'chat', 'watch', 'feedback', 'help'])
/** So does every page More opens, and your profile from Home's corner. */
const intoMore = (from: string, to: string) => routeFor(from) === 'more' || routeFor(to) === 'more' || (from === '/' && FRONT.test(to)) || (to === '/' && FRONT.test(from))

let shownPage = typeof location === 'undefined' ? 'home' : pageOf(location.pathname)
// The path the app shows. It moves on with the redraw, not with the address: a page that re-renders between the
// two (a dialog closing) would otherwise switch pages early, before the view transition has taken its picture of
// the page you're leaving, and the transition would then fade the new page into itself.
let shownPath = typeof location === 'undefined' ? '/' : location.pathname

/**
 * Play's and Puzzles' pages fade in by themselves as they appear (a game starting). In a view transition that fade
 * would run inside the page's own, and the board came up out of black: it's over before the picture is taken. Between a
 * phone's tabs it would do the same.
 */
function skipFades() {
  document.querySelectorAll('.play-layout').forEach((el) => el.getAnimations().forEach((a) => a.finish()))
}

/** An opening's card on the list (pages/openings/Choose.tsx), which grows into its page; and how far down the list was, to come back to. */
let openingsAt = 0
const openingCard = (path: string) => document.querySelector<HTMLElement>(`.op-tile[href="${path}"]`)

// How far down the page you left was scrolled.
let leftAt = 0

/** Play coming up from the bottom over the page at `path`, or going back down off it. */
export interface PlaySheet {
  way: 'up' | 'down'
  path: string
}
let sheet: PlaySheet | null = null
/** How Play is moving with this change of address, if it is (App.tsx moves it). */
export const sheetNow = () => sheet
/** The page Play came up over, and how far down it was: there as Play goes back down. */
let underAt = { path: '', y: 0 }

let fixes: boolean | undefined
/** Whether something fixed is fixed to the window inside a size container (.shell-page). Older browsers fix it to the container, where a sheet would come up in the wrong place. */
function fixesToWindow(): boolean {
  if (fixes === undefined) {
    const box = document.createElement('div')
    box.style.containerType = 'inline-size'
    const el = box.appendChild(document.createElement('div'))
    el.style.position = 'fixed'
    document.body.append(box)
    fixes = el.offsetParent === null
    box.remove()
  }
  return fixes
}

let changes = 0

/**
 * How this change moves, on the root for index.css. A change begun before the last one is over takes its place, so each
 * starts from nothing, and only clears up after itself (the function it returns).
 */
function markChange(how: { slide?: string | null; swap?: string; swapPieces?: boolean; zoom?: { way: 'in' | 'out'; card: string }; rate?: 'in' | 'out'; list?: 'in' | 'out'; coach?: boolean }): () => void {
  const { dataset } = document.documentElement
  const n = ++changes
  const clear = () => {
    delete dataset.slide
    delete dataset.swap
    delete dataset.swapPieces
    delete dataset.rate
    delete dataset.list
    delete dataset.coach
    delete dataset.zoom
    delete dataset.zoomCard
    delete dataset.zoomNew
    delete dataset.fold
  }
  clear()
  if (how.slide) dataset.slide = how.slide
  if (how.swap) dataset.swap = how.swap
  if (how.rate) dataset.rate = how.rate
  if (how.list) dataset.list = how.list
  if (how.coach) dataset.coach = ''
  if (how.swapPieces) dataset.swapPieces = ''
  if (how.zoom) {
    dataset.zoom = how.zoom.way
    dataset.zoomCard = how.zoom.card
  }
  return () => {
    if (n === changes) clear()
  }
}

/**
 * Tells the app the address changed (running `first` just before it redraws). Going to another page plays
 * as one view transition (index.css, ::view-transition-*(page)): the page fades out and the next rises in,
 * or on a phone they slide along together (`back`: the other way, on Back), the sidebar staying put; a phone's tabs just change. The sign-in pages have their own slide, so they and reduced motion just switch.
 */
function notify(first?: () => void, opener?: Element | null, back = false) {
  const from = shownPage
  shownPage = pageOf(location.pathname)
  if (typeof window !== 'undefined') leftAt = window.scrollY
  const update = () => {
    first?.()
    shownPath = location.pathname
    listeners.forEach((l) => l())
  }
  const stats = (path: string) => /\/stats\/?$/.test(path)
  // Yours and someone else's are two pages, not one.
  const same = playerName(shownPath) === playerName(location.pathname)
  const rate = same && RATINGS.test(shownPath) && RATINGS.test(location.pathname) && stats(shownPath) !== stats(location.pathname) ? (stats(shownPath) ? 'out' : 'in') : undefined
  const gamesWay = !same ? undefined : FRONT.test(shownPath) && ALL_GAMES.test(location.pathname) ? 'in' : ALL_GAMES.test(shownPath) && FRONT.test(location.pathname) ? 'out' : undefined
  const animate =
    (shownPage !== from || rate || gamesWay || opener) &&
    from !== 'auth' &&
    shownPage !== 'auth' &&
    typeof document !== 'undefined' &&
    'startViewTransition' in document &&
    !matchMedia('(prefers-reduced-motion: reduce)').matches
  const phone = typeof matchMedia === 'function' && matchMedia('(max-width: 1140px)').matches
  // Play's front comes up over the page, and goes down off it: the real pages (App.tsx), as a view transition would first
  // stop to take their pictures. The page under it keeps its place.
  const way = animate && phone && !opener ? playSheet(shownPath, location.pathname, back) : undefined
  sheet = way && fixesToWindow() ? { way, path: way === 'up' ? shownPath : location.pathname } : null
  if (sheet?.way === 'up') underAt = { path: shownPath, y: leftAt }
  if (way) {
    flushSync(update)
    skipFades()
    if (way === 'down' && underAt.path === location.pathname) window.scrollTo(0, underAt.y)
  }
  // The phone bar's own pages change at once.
  else if (animate && phone && !opener && changesTab(shownPath, location.pathname, back)) {
    flushSync(update)
    skipFades()
  } else if (animate) {
    // On a phone, going into All games or a way to play and back out slides the two pages along together (index.css,
    // :root[data-slide]).
    const root = document.documentElement
    // On a phone, Play's Coach, Cassie and Play a friend cards grow into their page, and it shrinks back into its card.
    // What you opened it with (a notification) does the same on any screen.
    // So does an opening's card on the list.
    const left = shownPath
    const card = !opener && from === 'openings-1' && shownPage === 'openings-2' ? openingCard(location.pathname) : null
    const shut = !opener && from === 'openings-2' && shownPage === 'openings-1'
    const zoom = opener ? ({ way: 'in', card: 'opener' } as const) : card ? ({ way: 'in', card: 'opening' } as const) : shut ? ({ way: 'out', card: 'opening' } as const) : !phone ? undefined : from === 'play-hub' && ZOOMS.has(shownPage) ? ({ way: 'in', card: shownPage.slice('play-'.length) } as const) : shownPage === 'play-hub' && ZOOMS.has(from) ? ({ way: 'out', card: from.slice('play-'.length) } as const) : undefined
    const slide = zoom ? null : phone
      ? (shownPage === 'profile-page' || shownPage === 'player-page' ? 'forward' : from === 'profile-page' || from === 'player-page' ? 'back' : (playSlide(shownPath, location.pathname) ?? puzzleSlide(shownPath, location.pathname) ?? (SLID.has(from) || SLID.has(shownPage) || intoMore(shownPath, location.pathname) ? (back ? 'back' : 'forward') : null)))
      : null
    // On a wide screen Play's board stays put, and the card for a way to play grows into its setup's (index.css,
    // :root[data-swap], by the way it's for): the one gone to, or going back to the front, the one left.
    const swap = !slide && !zoom && from.startsWith('play-') && shownPage.startsWith('play-') ? (shownPage === 'play-hub' ? from : shownPage).slice('play-'.length) : undefined
    // Only the coach's setup has another position on its board. A game stays on it whichever page is asked for.
    const swapPieces = Boolean(swap) && (from === 'play-coach' || shownPage === 'play-coach') && !document.querySelector('.play-game')
    // Scrolled far down the list its card would fly past on its way back, so the pages just change.
    const list = zoom || phone || (gamesWay === 'out' && leftAt > window.innerHeight / 2) ? undefined : gamesWay
    const done = markChange({ slide, swap, swapPieces, zoom, rate: zoom ? undefined : rate, list, coach: SESSIONS.test(shownPath) || SESSIONS.test(location.pathname) })
    let grown = opener ?? card
    grown?.classList.add('zoom-opener')
    // The page's picture is drawn where the next page sits (at the top, mostly): the one you left is moved
    // back to where you had it scrolled (index.css, ::view-transition-old(page)), so it doesn't jump first.
    const wasAt = leftAt
    if (card) openingsAt = wasAt
    if (shut) {
      root.style.setProperty('--zoom-left-at', `${wasAt}px`)
      // The parts of its long page out of view aren't drawn again for the picture, only keep their room.
      for (const el of document.querySelectorAll<HTMLElement>('.og-body > *')) {
        const { top, bottom, height } = el.getBoundingClientRect()
        if (bottom > 0 && top < window.innerHeight) continue
        el.style.containIntrinsicHeight = `${height}px`
        el.style.contentVisibility = 'hidden'
      }
    }
    // Into a board's page the sidebar folds, and out of it it opens: the page starts further left or right.
    const beside = () => ({ x: document.querySelector('.shell-page')?.getBoundingClientRect(), side: document.querySelector('.sidebar')?.getBoundingClientRect().width })
    const was = beside()
    void startViewTransition(() => {
      flushSync(update)
      skipFades()
      const now = beside()
      if (was.x && now.x && was.side && now.side && was.x.left !== now.x.left) {
        root.style.setProperty('--page-was-x', `${was.x.left - now.x.left}px`)
        root.style.setProperty('--page-was-w', `${was.x.width}px`)
        root.style.setProperty('--side-was-w', `${was.side}px`)
        root.dataset.fold = was.side > now.side ? 'in' : was.side < now.side ? 'out' : 'open'
      }
      if (shut) {
        grown = openingCard(left)
        grown?.classList.add('zoom-opener')
        window.scrollTo(0, openingsAt)
        const box = grown?.getBoundingClientRect()
        if (box && (box.bottom < 0 || box.top > window.innerHeight)) grown?.scrollIntoView({ block: 'center' })
      }
      // A zoom names the card in one picture and the whole page in the other: from here on it's the next one's.
      if (zoom) root.dataset.zoomNew = ''
      root.style.setProperty('--page-was-at', `${window.scrollY - wasAt}px`)
    }, 'page-change')
      .finished.catch(() => {})
      .finally(() => {
        done()
        grown?.classList.remove('zoom-opener')
        root.style.removeProperty('--zoom-left-at')
        for (const at of ['--page-was-at', '--page-was-x', '--page-was-w', '--side-was-w']) root.style.removeProperty(at)
      })
  } else update()
}
if (typeof window !== 'undefined') window.addEventListener('popstate', () => notify(undefined, null, true))

/**
 * A change on Play that isn't a change of address (the coach's setup into its game, and back): one's card becomes the
 * other's and its pieces give way to the next ones, as between Play's pages. Only on a wide screen; otherwise it's just made.
 */
export function swapPlay(update: () => void): void {
  if (!('startViewTransition' in document) || matchMedia('(max-width: 1140px), (prefers-reduced-motion: reduce)').matches) return update()
  const done = markChange({ swap: 'game', swapPieces: true })
  void startViewTransition(() => {
    flushSync(update)
    skipFades()
  }, 'page-change')
    .finished.catch(() => {})
    .finally(done)
}

const reselectListeners = new Set<(path: string) => void>()

/** Runs when a link to the page already showing is clicked (e.g. Play during a finished game). */
export function onReselect(listener: (path: string) => void): () => void {
  reselectListeners.add(listener)
  return () => reselectListeners.delete(listener)
}

/** What a page is opened from, when it grows out of it: a notification, its window. */
export interface Opener {
  from?: Element | null
  /** Takes it away, as the page comes. */
  gone?: () => void
}

/** Goes to `path`; `replace` swaps the current history entry (Back skips it), and with `from` the page grows out of that. */
export function navigate(path: string, { replace = false, from, gone }: { replace?: boolean } & Opener = {}): void {
  if (path === location.pathname + location.search + location.hash) {
    gone?.()
    reselectListeners.forEach((l) => l(path))
    return
  }
  // The donate page isn't the app's: a receipt's link, or logging in from there, opens it for real.
  if (/^\/donate(?![^/?#])/.test(path)) return void (replace ? location.replace(path) : location.assign(path))
  // Messages on a wide screen is one page whichever chat is open: changing it adds no step, so its ✕ (and Back) leaves.
  if (pageOf(location.pathname) === 'messages' && pageOf(path) === 'messages') replace = true
  // Pages reached inside the app are marked, so a Back button knows there's somewhere to go back to.
  if (replace) history.replaceState(history.state, '', path)
  else history.pushState({ inApp: true, from: location.pathname, steps: (inAppState()?.steps ?? 0) + 1 }, '', path)
  // The page you're leaving is captured where you left it; the next one starts at the top.
  notify(
    () => {
      // (Play coming up over a page leaves it where it is.)
      if (sheet?.way !== 'up') window.scrollTo(0, 0)
      gone?.()
    },
    from?.isConnected ? from : null,
    replace,
  )
}

/** A page reached inside the app: the page before it, and how many there are behind it. */
const inAppState = () => history.state as { inApp?: boolean; from?: string; steps?: number } | null

let gameOn = false
/** Whether a game is running on Play, which then shows it at every address of its own. */
export function setGameOn(on: boolean): void {
  gameOn = on
}

/** Phones' Back button: the page you came from, or `fallback` when this page was opened directly. */
export function goBack(fallback: string): void {
  const state = inAppState()
  // Out of a running game: Play's front, behind it, would only show the game again.
  if (gameOn && routeFor(location.pathname) === 'play' && state?.from === '/play') {
    if ((state.steps ?? 0) > 1) history.go(-2)
    else navigate(fallback, { replace: true })
  } else if (state?.inApp) history.back()
  else navigate(fallback, { replace: true })
}

/** Android's back swipe: shuts the window that's open, else goes back a page. False on Home, where there's nothing left to go back to. */
export function swipeBack(): boolean {
  const open = [...document.querySelectorAll<HTMLDialogElement>('dialog[open]')].at(-1)
  if (open) {
    // As Escape does: some windows have their own way of going.
    if (open.dispatchEvent(new Event('cancel', { cancelable: true }))) open.close()
    return true
  }
  if (location.pathname === '/') return false
  goBack('/')
  return true
}

/** The path of a page that's still on screen once the address has moved on: the one Play is coming up over. */
export const HeldPath = createContext<string | null>(null)

/** The address's path; re-renders when it changes through `navigate` or Back/Forward. */
export function usePathname(): string {
  const held = useContext(HeldPath)
  const live = useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => shownPath,
  )
  return held ?? live
}

export const useRoute = (): Route => routeFor(usePathname())

/** A change of the whole page that isn't a change of address (Sprint's results to its start), shown as one, from its top. */
export function turnPage(update: () => void): void {
  if (!('startViewTransition' in document) || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    flushSync(update)
    return window.scrollTo(0, 0)
  }
  const root = document.documentElement
  const wasAt = window.scrollY
  void startViewTransition(() => {
    flushSync(update)
    skipFades()
    window.scrollTo(0, 0)
    root.style.setProperty('--page-was-at', `${-wasAt}px`)
  }, 'page-change')
    .finished.catch(() => {})
    .finally(() => root.style.removeProperty('--page-was-at'))
}
