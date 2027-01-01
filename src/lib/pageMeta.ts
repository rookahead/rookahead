// Each page's title and description, for the browser tab (App.tsx) and for search engines: the build writes
// a copy of the app's page per address with these in its head (vite.config.ts, routePages).

export const SITE = 'https://rookahead.com'

export interface PageMeta {
  title: string
  description: string
  /** The picture a chat shows with its link, when it has its own (public/). */
  image?: string
}

/** The pages search engines should know, by address. */
export const PAGE_META: Record<string, PageMeta> = {
  '/': {
    title: 'Rookahead · Free chess game review',
    description:
      'Play chess, solve puzzles and review your games free with Stockfish 19. Every review marks the moves that matter, from Legendary to Blunder, with your accuracy and an eval graph. No sign-up to start.',
  },
  '/games': {
    title: 'My chess games · Rookahead',
    description:
      'Your Chess.com and Lichess games in one place, newest first, each with its accuracy. Review any of them free with Stockfish 19, with no limit and no sign-up.',
  },
  '/puzzles': {
    title: 'Free chess puzzles · Rookahead',
    description:
      'Rated chess puzzles, a daily puzzle and Puzzle Sprint, free with no daily limit. The mistakes from your own reviewed games come back as puzzles too.',
  },
  '/puzzles/daily': {
    title: 'Daily chess puzzle · Rookahead',
    description: 'A new chess puzzle every day, the same for everyone. Solve it to keep your puzzle streak going. Free, no sign-up.',
  },
  '/play': {
    title: 'Play chess against the computer · Rookahead',
    description:
      'Play Cassie, a chess computer at 8 levels from 400 to 2600, at any time control. The lower levels make the mistakes people make at that rating. Review the game free afterwards.',
  },
  '/legendary': {
    title: 'Brilliant moves · Rookahead',
    description: 'Your Brilliant moves: the sound sacrifices Stockfish 19 found in your reviewed games, the moves only you saw.',
  },
  '/editor': {
    title: 'Chess board editor · Rookahead',
    description: 'Set up any chess position: drag pieces on and off the board, choose who is to move and castling, copy the FEN, then analyse it free with Stockfish 19.',
  },
  '/help': {
    title: 'Become a contributor · Rookahead',
    description: 'Help make a free chess site better: explain moves to the coach, test the Android app, find bugs, send ideas or bring your friends, and earn a badge for each.',
  },
  '/2026': {
    title: 'Your 2026 chess rewind · Rookahead',
    description: 'Your year on Chess.com or Lichess in seven cards: your best win, your worst loss, your favourite opening and more. Free, with no account needed.',
    image: '/2026.png',
  },
  '/bootcamp': {
    title: 'Bootcamp: study chess together · Rookahead',
    description: 'One live chess board for up to 8 people: a coach and students, or friends. Share a link and pass the board to anyone. Free, with no account to join.',
  },
  '/openings': {
    title: 'Learn chess openings · Rookahead',
    description: 'Learn a chess opening by playing it: you make your moves, the coach plays the other side, then you do it from memory. Free, no sign-up.',
  },
  '/openings/evans-gambit': {
    title: 'Evans Gambit: learn it by playing · Rookahead',
    description: 'Learn the Evans Gambit in 15 short lines you play on the board: the ideas, the traps and what to do against every answer. Free, no sign-up.',
  },
  '/openings/giuoco-piano': {
    title: 'Giuoco Piano: learn it by playing · Rookahead',
    description: 'Learn the Giuoco Piano, the Italian opening that isn’t quiet at all, in 15 short lines you play on the board: the ideas, the traps and what to do against every answer. Free, no sign-up.',
  },
  '/openings/scotch-game': {
    title: 'Scotch Game: learn it by playing · Rookahead',
    description: 'Learn the Scotch Game, the opening that breaks the middle open on move three, in 15 short lines you play on the board: the ideas, the traps and what to do against every answer. Free, no sign-up.',
  },
  '/openings/jobava-london': {
    title: 'Jobava London: learn it by playing · Rookahead',
    description: 'Learn the Jobava London, where your knight jumps at the corner on move four, in 15 short lines you play on the board: the ideas, the traps and what to do against every answer. Free, no sign-up.',
  },
  '/openings/caro-kann': {
    title: 'Caro-Kann: learn it by playing · Rookahead',
    description: 'Learn the Caro-Kann, a solid answer to the king’s pawn, in 15 short lines you play as Black on the board: the ideas, the traps and what to do against every answer. Free, no sign-up.',
  },
  '/board': {
    title: 'Chess analysis board · Rookahead',
    description: 'A free chess analysis board with Stockfish 19 in your browser. Set up any position, paste a PGN or FEN, and explore lines with the engine.',
  },
}

/** The browser tab's title for an address the app shows (pages without their own entry get the plain name). */
export function titleFor(pathname: string): string {
  const path = pathname.replace(/\/+$/, '') || '/'
  if (PAGE_META[path]) return PAGE_META[path].title
  if (/^\/puzzles\//.test(path)) return PAGE_META['/puzzles'].title
  if (/^\/play\//.test(path)) return PAGE_META['/play'].title
  if (/^\/openings\//.test(path)) return (PAGE_META[path.split('/').slice(0, 3).join('/')] ?? PAGE_META['/openings']).title
  if (/^\/settings/.test(path)) return 'Settings · Rookahead'
  if (/^\/(analysis|r)$/.test(path)) return 'Game review · Rookahead'
  if (/^\/bootcamp\//.test(path)) return 'Bootcamp · Rookahead'
  if (path === '/you') return 'You · Rookahead'
  if (path === '/more') return 'More · Rookahead'
  if (/^\/(profile\/)?friends$/.test(path)) return 'Friends · Rookahead'
  if (path === '/feed') return 'Feed · Rookahead'
  if (path === '/leaderboard') return 'Leaderboard · Rookahead'
  if (path === '/xp') return 'Your XP · Rookahead'
  if (path === '/streak') return 'Streak · Rookahead'
  if (/^\/messages(\/|$)/.test(path)) return 'Messages · Rookahead'
  const inviter = /^\/join\/([A-Za-z0-9_-]+)$/.exec(path)
  if (inviter) return `${inviter[1]} invited you · Rookahead`
  if (/^\/game\//.test(path)) return 'Play a friend · Rookahead'
  if (/^\/watch\//.test(path)) return 'Watch · Rookahead'
  if (/^\/profile(\/(games|stats))?$/.test(path)) return 'Profile · Rookahead'
  const player = /^\/(?:@|%40)([A-Za-z0-9_-]+)(?:\/(?:games|stats|friends))?$/.exec(path)
  if (player) return `${player[1]} · Rookahead`
  if (path === '/signup') return 'Sign up · Rookahead'
  if (/^\/(login|reset-password)$/.test(path)) return 'Log in · Rookahead'
  return PAGE_META['/'].title
}
