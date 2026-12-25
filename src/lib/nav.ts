import { FACE_PIECES } from '../components/DefaultFace'
import { DISCORD_URL } from './links'
import type { Route } from './router'

// The app's sections, for the sidebar. `path: null` = no page: its menu (Community, Study, More), or not built yet ("Soon"). Your profile opens from the user card at its foot.
export interface NavItem {
  id: 'home' | 'play' | 'puzzles' | 'community' | 'analysis' | 'board' | 'games' | 'legendary' | 'more'
  label: string
  path: string | null
  /** Solid icon (even-odd, so inner shapes are cut out), 24×24 unless `grid` says otherwise. */
  icon: string
  /** The icon's square, for one drawn on another grid (Phosphor's 256). */
  grid?: number
  /** Lines (with a width) and shapes taken out of the icon, where even-odd can't: they cross its edge. */
  cuts?: { d: string; width?: number }[]
  /** Other pages that light it up (Study: the board editor too). */
  also?: Route[]
  /** Its own pages, shown beside it when it's pointed at (desktop): Community's feed, leaderboard and blog, Study's two boards. */
  menu?: NavShortcut[]
  /** Its menu opens under its row and pushes the rest down (beside it on the rail, which has no room for words). */
  inPlace?: boolean
}

export interface NavShortcut {
  label: string
  path: string
  /** Its solid icon, as the sidebar's own. */
  solid: Pick<NavItem, 'icon' | 'grid' | 'cuts'>
  /** Outside the app (the blog, About, Discord), so a plain link; another site's opens in a tab of its own. */
  outside?: boolean
}

// Solid icons, for the Study menu and the pages that borrow them.
/** Phosphor's puzzle piece (MIT): Puzzles' own icon. */
export const PUZZLE_PIECE = 'M165.78,224H208a16,16,0,0,0,16-16V170.35A8,8,0,0,0,212.94,163a23.37,23.37,0,0,1-8.94,1.77c-13.23,0-24-11.1-24-24.73s10.77-24.73,24-24.73a23.37,23.37,0,0,1,8.94,1.77A8,8,0,0,0,224,109.65V72a16,16,0,0,0-16-16H171.78a35.36,35.36,0,0,0,.22-4,36,36,0,0,0-72,0,35.36,35.36,0,0,0,.22,4H64A16,16,0,0,0,48,72v32.22a35.36,35.36,0,0,0-4-.22,36,36,0,0,0,0,72,35.36,35.36,0,0,0,4-.22V208a16,16,0,0,0,16,16h42.22Z'
/** Rated puzzles: the puzzle piece with a rising arrow cut through it. */
export const RATED_PIECE: Pick<NavItem, 'icon' | 'grid' | 'cuts'> = { icon: PUZZLE_PIECE, grid: 256, cuts: [{ d: 'M92 190L176 106M120 100H182V162', width: 26 }] }
/** The puzzle history's clock, solid (its hands cut out of the face). */
export const HISTORY_SOLID = 'M128,24A104,104,0,1,1,127.9,24ZM136,72A8,8,0,0,0,120,72V128A8,8,0,0,0,128,136H176A8,8,0,0,0,176,120H136Z'
/** Cassie: a rook with two eyes, as she looks on Play. */
export const CASSIE: Pick<NavItem, 'icon'> = {
  icon: 'M5 3H8V5.2H10.5V3H13.5V5.2H16V3H19V21H5ZM7.7 13.4A2 1.5 0 0 0 11.7 13.4A2 1.5 0 0 0 7.7 13.4ZM12.3 13.4A2 1.5 0 0 0 16.3 13.4A2 1.5 0 0 0 12.3 13.4Z',
}

/** Bootcamp's icon: a tent with a rook's top. */
export const TENT: Pick<NavItem, 'icon'> = { icon: 'M7.6 2H9.9V3.9H10.9V2H13.1V3.9H14.1V2H16.4V7.6L22.4 19.2A1.9 1.9 0 0 1 20.7 22H15.6L12 13.4L8.4 22H3.3A1.9 1.9 0 0 1 1.6 19.2L7.6 7.6Z' }

/** Your Legendary moves: the verdict's !!. */
export const LEGENDARY: Pick<NavItem, 'icon'> = {
  icon: 'M5.6 3.5H10.2L9.6 14.6H6.2ZM13.8 3.5H18.4L17.8 14.6H14.4ZM7.9 16.6A2.1 2.1 0 1 1 7.89 16.6ZM16.1 16.6A2.1 2.1 0 1 1 16.09 16.6Z',
}

/** The Analysis board's icon: a knight in a monocle, studying the position. */
export const KNIGHT: Pick<NavItem, 'icon' | 'cuts'> = {
  icon: 'M6 21H19.5C19.5 17 18.8 15 18.8 12.5C18.8 8.2 16.8 5.2 14 4.1L13.6 2.2L11.8 4C9.6 4.5 7.8 6 6.6 7.8L3.8 11.2C3.3 11.9 3.5 12.8 4.2 13.2L4.9 13.6C5.5 14 6.3 13.9 6.8 13.4L7.8 12.6C8.6 12.2 9.6 12.2 10.6 12.6C10.2 15.6 7 17.5 6 21Z',
  cuts: [
    { d: 'M13.8 7.6A2.6 2.6 0 1 1 8.6 7.6A2.6 2.6 0 1 1 13.8 7.6Z', width: 1 },
    { d: 'M12.1 7.6A0.9 0.9 0 1 1 10.3 7.6A0.9 0.9 0 1 1 12.1 7.6Z' },
    { d: 'M13.2 9.4c.9 1.6 1.2 3.4.8 5.4', width: 0.9 },
  ],
}

/** The leaderboard's three rook towers, the first in the middle. */
export const TOWERS: Pick<NavItem, 'icon'> = {
  icon: 'M8.6 3H10.3V4.7H11.15V3H12.85V4.7H13.7V3H15.4V21H8.6ZM1.4 9H3.1V10.7H3.95V9H5.05V10.7H5.9V9H7.6V21H1.4ZM16.4 12H18.1V13.7H18.95V12H20.05V13.7H20.9V12H22.6V21H16.4Z',
}
/** The blog's: a page of writing, Phosphor's (MIT). */
const PAPER = 'M216,48H56A16,16,0,0,0,40,64V184a8,8,0,0,1-16,0V88A8,8,0,0,0,8,88v96.11A24,24,0,0,0,32,208H208a24,24,0,0,0,24-24V64A16,16,0,0,0,216,48ZM176,152H96a8,8,0,0,1,0-16h80a8,8,0,0,1,0,16Zm0-32H96a8,8,0,0,1,0-16h80a8,8,0,0,1,0,16Z'

/** The feed's: a post, its board beside its words, over the next one. */
export const FEED: Pick<NavItem, 'icon'> = {
  icon: 'M4.5 3h15A2.5 2.5 0 0 1 22 5.5v7a2.5 2.5 0 0 1-2.5 2.5h-15A2.5 2.5 0 0 1 2 12.5v-7A2.5 2.5 0 0 1 4.5 3ZM5 6v6h6V6ZM13 6.5V8.5H19V6.5ZM13 10v2H17v-2ZM4 17H20a1.5 1.5 0 0 1 0 4H4a1.5 1.5 0 0 1 0-4Z',
}

/** Study's: our rook in a graduation cap. */
const CAP =
  'M12 1.6L23 6.2L12 10.8L1 6.2ZM20.2 8.4L21.8 7.7V13.4H20.2ZM6.4 9.7L12 12.1L17.6 9.7V13.6H15.4C15.4 16.2 16.3 17.6 18.6 18.6V22H5.4V18.6C7.7 17.6 8.6 16.2 8.6 13.6H6.4Z'
/** An open book. */
const BOOK = 'M11.2 6.4C9 4.9 5.7 4.4 2.4 5V18.6C5.7 18 9 18.5 11.2 20ZM12.8 6.4C15 4.9 18.3 4.4 21.6 5V18.6C18.3 18 15 18.5 12.8 20Z'

/** Playing: no row of its own in the sidebar, as Home's right column has every way to play; a phone's Home opens /play from its button. */
export const PLAY: NavItem = {
  id: 'play',
  label: 'Play',
  path: '/play',
  // A chess clock: two faces, a button on top for each side.
  icon:
    'M4.5 8.1H19.5A2.4 2.4 0 0 1 21.9 10.5V17.5A2.4 2.4 0 0 1 19.5 19.9H4.5A2.4 2.4 0 0 1 2.1 17.5V10.5A2.4 2.4 0 0 1 4.5 8.1ZM8.2 10.6A3.4 3.4 0 0 0 8.2 17.4A3.4 3.4 0 0 0 8.2 10.6ZM8.2 12.2A1.8 1.8 0 0 1 8.2 15.8A1.8 1.8 0 0 1 8.2 12.2ZM15.8 10.6A3.4 3.4 0 0 0 15.8 17.4A3.4 3.4 0 0 0 15.8 10.6ZM15.8 12.2A1.8 1.8 0 0 1 15.8 15.8A1.8 1.8 0 0 1 15.8 12.2ZM5.5 6.1H8.5A0.9 0.9 0 0 1 8.5 7.9H5.5A0.9 0.9 0 0 1 5.5 6.1ZM6.1 7.9H7.9V8.1H6.1ZM15.5 5.1H18.5A0.9 0.9 0 0 1 18.5 6.9H15.5A0.9 0.9 0 0 1 15.5 5.1ZM16.1 6.9H17.9V8.1H16.1Z',
}

/** Discord's own mark. */
export const DISCORD = 'M20.317 4.3698a19.7913 19.7913 0 00-4.8851-1.5152.0741.0741 0 00-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 00-.0785-.037 19.7363 19.7363 0 00-4.8852 1.515.0699.0699 0 00-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 00.0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 00.0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 00-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 01-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 01.0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 01.0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 01-.0066.1276 12.2986 12.2986 0 01-1.873.8914.0766.0766 0 00-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 00.0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 00.0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 00-.0312-.0286zM8.02 15.3312c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9555-2.4189 2.157-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.9555 2.4189-2.1569 2.4189zm7.9748 0c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9554-2.4189 2.1569-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.946 2.4189-2.1568 2.4189Z'
/** About's: an i in a circle. */
const INFO = 'M12 2A10 10 0 1 1 11.99 2ZM12 5.8A1.5 1.5 0 1 0 12.01 5.8ZM10.6 10.4V18H13.4V10.4Z'
/** Privacy's: a shield. */
const SHIELD = 'M12 1.8L20.5 4.8V11.2C20.5 16.6 17 20.6 12 22.4C7 20.6 3.5 16.6 3.5 11.2V4.8Z'
/** Three dots, cut out of a tile. */
const DOTS = 'M6.7 2.5h10.6a4.2 4.2 0 0 1 4.2 4.2v10.6a4.2 4.2 0 0 1 -4.2 4.2h-10.6a4.2 4.2 0 0 1 -4.2 -4.2v-10.6a4.2 4.2 0 0 1 4.2 -4.2ZM7.3 10.35A1.65 1.65 0 1 1 7.29 10.35ZM12 10.35A1.65 1.65 0 1 1 11.99 10.35ZM16.7 10.35A1.65 1.65 0 1 1 16.69 10.35Z'

export const NAV_ITEMS: NavItem[] = [
  // The logo goes Home too, but a row of its own is easier to find. A rook with a door: a rook you live in. Lit up while
  // you play too: that's where you started it.
  {
    id: 'home',
    label: 'Home',
    path: '/',
    also: ['play'],
    icon: 'M5 3H8V5H10.5V3H13.5V5H16V3H19V11H15.5C15.5 15 16.5 17 19.5 18V21H4.5V18C7.5 17 8.5 15 8.5 11H5ZM10.4 21V17.9A1.6 1.6 0 0 1 13.6 17.9V21Z',
  },
  {
    id: 'puzzles',
    label: 'Puzzles',
    path: '/puzzles',
    icon: PUZZLE_PIECE,
    grid: 256,
  },
  // Community: a menu of its own, no page (clicking it opens the menu). Three pawns, the two behind showing past a gap round the one in front.
  {
    id: 'community',
    label: 'Community',
    path: null,
    icon: 'M12 2.6a3.7 3.7 0 1 1 0 7.4 3.7 3.7 0 0 1 0-7.4zM9.2 10.5h5.6c-.1 3.2 1.2 5.3 3.6 6.7v4.4H5.6v-4.4c2.4-1.4 3.7-3.5 3.6-6.7zM5 7.4a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5zM3.2 13H6.9C6.6 14.4 5.6 15.7 4.1 16.6V21.6H.4V18.4C2.3 17.4 3.3 15.7 3.2 13zM19 7.4a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5zM20.8 13H17.1C17.4 14.4 18.4 15.7 19.9 16.6V21.6H23.6V18.4C21.7 17.4 20.7 15.7 20.8 13z',
    also: ['feed', 'leaderboard', 'xp', 'streak'],
    menu: [
      { label: 'Feed', path: '/feed', solid: FEED },
      { label: 'Leaderboard', path: '/leaderboard', solid: TOWERS },
      { label: 'Blog', path: '/blog', solid: { icon: PAPER, grid: 256 }, outside: true },
    ],
  },
  // Study: a menu, as Community. Lit up on the pages it holds, and the board editor
  // (opened from them). Our rook in a graduation cap.
  {
    id: 'board',
    label: 'Study',
    path: null,
    icon: CAP,
    also: ['legendary', 'bootcamp', 'editor', 'openings'],
    menu: [
      { label: 'Openings', path: '/openings', solid: { icon: BOOK } },
      { label: 'Analysis board', path: '/board', solid: KNIGHT },
      { label: 'Legendary moves', path: '/legendary', solid: LEGENDARY },
      { label: 'Bootcamp', path: '/bootcamp', solid: TENT },
    ],
  },
  // The rest: worth finding, but not a place you go every day. It opens in place, under its own row.
  {
    id: 'more',
    label: 'More',
    path: null,
    icon: DOTS,
    also: ['help'],
    inPlace: true,
    menu: [
      { label: 'Help us get better', path: '/help', solid: { icon: FACE_PIECES.pawn } },
      { label: 'Discord', path: DISCORD_URL, solid: { icon: DISCORD }, outside: true },
      { label: 'About', path: '/about', solid: { icon: INFO }, outside: true },
      { label: 'Privacy', path: '/privacy', solid: { icon: SHIELD }, outside: true },
    ],
  },
  // Rookahead's main thing, one click from any page, standing apart from the rest. The coach's speech bubble, a verdict's star cut out of it.
  {
    id: 'analysis',
    label: 'Game review',
    path: '/analysis',
    icon: 'M5 3.1h14a2.9 2.9 0 0 1 2.9 2.9v9a2.9 2.9 0 0 1-2.9 2.9h-6.7l-4.8 3.7a.6.6 0 0 1-1-.5v-3.2H5a2.9 2.9 0 0 1-2.9-2.9V6A2.9 2.9 0 0 1 5 3.1zM12 5.27L13.38 8.83L17.19 9.04L14.22 11.46L15.21 15.15L12 13.07L8.79 15.15L9.78 11.46L6.81 9.04L10.62 8.83Z',
  },
]

/** The phone's tab bar. You is your profile, its settings behind a gear. Playing starts from Home's button. */
export interface PhoneTab extends Pick<NavItem, 'icon' | 'grid' | 'cuts'> {
  id: 'home' | 'puzzles' | 'study' | 'community' | 'you'
  label: string
  path: string
  /** The pages that light this tab up. */
  routes: Route[]
}

const HOME_ICON = NAV_ITEMS.find((i) => i.id === 'home')!.icon
const PAWNS = NAV_ITEMS.find((i) => i.id === 'community')!.icon
// Phosphor's fill set (MIT): a person.
const PERSON = 'M230.93,220a8,8,0,0,1-6.93,4H32a8,8,0,0,1-6.92-12c15.23-26.33,38.7-45.21,66.09-54.16a72,72,0,1,1,73.66,0c27.39,8.95,50.86,27.83,66.09,54.16A8,8,0,0,1,230.93,220Z'

/** The sidebar's solid icons: Home's rook with a door, the puzzle piece, Study's cap. */
export const PHONE_TABS: PhoneTab[] = [
  // Home itself, your XP and your streak, opened from its corner: Play and Analysis are pages you go to from it, and light no tab.
  { id: 'home', label: 'Home', path: '/', icon: HOME_ICON, routes: ['home', 'xp', 'streak'] },
  { id: 'puzzles', label: 'Puzzles', path: '/puzzles', icon: PUZZLE_PIECE, grid: 256, routes: ['puzzles'] },
  // The openings, with the Analysis board under them.
  { id: 'study', label: 'Study', path: '/openings', icon: CAP, routes: ['openings', 'board'] },
  // The feed, with the leaderboard and the blog as its other tabs.
  { id: 'community', label: 'Community', path: '/feed', icon: PAWNS, routes: ['feed', 'leaderboard', 'blog'] },
  { id: 'you', label: 'You', path: '/profile', icon: PERSON, grid: 256, routes: ['games', 'legendary', 'friends', 'you', 'settings', 'help'] },
]

/** Review's Load a game, asked for from the tab bar. */
export const LOAD_GAME_EVENT = 'rookahead:load-game'

/** Each phone tab's main thing to do, as a blue pill over the tabs at the right, with its icon. */
export const PHONE_ACTIONS: Partial<Record<Route, { label: string; icon: Pick<NavItem, 'icon' | 'grid'>; to?: string; event?: string }>> = {
  home: { label: 'Play', icon: PLAY, to: '/play' },
  games: { label: 'Load a game', icon: { icon: 'M10.6 4h2.8v6.6H20v2.8h-6.6V20h-2.8v-6.6H4v-2.8h6.6Z' }, event: LOAD_GAME_EVENT },
}

/** The tabs whose pages slide as real elements (App.tsx). Study changes as pages do elsewhere. */
const HAND_SLID = new Set(['/', '/puzzles', '/feed', '/profile'])

/** Community's three, tabs of one page. */
const COMMUNITY = /^\/(feed|leaderboard|blog)\/?$/

/** The tab an address belongs to: the profile, with a rating opened or not, is the You tab; All games and Friends are pages you go into. */
const tabPath = (path: string) => (/^\/profile(\/stats)?\/?$/.test(path) ? '/profile' : COMMUNITY.test(path) ? '/feed' : path)

/**
 * Whether going from one tab to another slides the real pages rather than a view transition. A view transition
 * stops all drawing until the next page is painted, and with it the tab bar's pill; Review's boards take long
 * enough on a phone for that to show.
 */
export const slidesByHand = (from: string, to: string) => HAND_SLID.has(tabPath(from)) && HAND_SLID.has(tabPath(to)) && tabPath(from) !== tabPath(to)

/** Which way the pages slide going straight from one tab to another; anything else has no slide. */
export function tabSlide(from: string, to: string): 'forward' | 'back' | null {
  const a = PHONE_TABS.findIndex((t) => t.path === tabPath(from))
  const b = PHONE_TABS.findIndex((t) => t.path === tabPath(to))
  if (a < 0 || b < 0 || a === b) return null
  return b > a ? 'forward' : 'back'
}
