import { describe, expect, it, vi } from 'vitest'
import { afterSignIn, bootcampCode, dailyNo, isBoardPage, navigate, onReselect, playView, puzzleTab, puzzleTheme, routeFor, settingsSection, openingAt } from './router'

describe('bootcampCode', () => {
  it('is the code in an invite, when it’s a whole one', () => {
    expect(bootcampCode('/bootcamp/abcdefgh234567ab')).toBe('abcdefgh234567ab')
    expect(bootcampCode('/bootcamp/abcdefgh234567ab/')).toBe('abcdefgh234567ab')
    for (const p of ['/bootcamp', '/bootcamp/', '/bootcamp/short', '/bootcamp/ABCDEFGH234567AB', '/bootcamp/abcdefgh234567abc', '/board']) expect(bootcampCode(p)).toBeNull()
  })
})

describe('routeFor', () => {
  it('maps paths to pages', () => {
    expect(routeFor('/')).toBe('home')
    expect(routeFor('/analysis')).toBe('analysis')
    expect(routeFor('/analysis/')).toBe('analysis')
    expect(routeFor('/r')).toBe('analysis')
    expect(routeFor('/r/')).toBe('analysis')
    expect(routeFor('/play')).toBe('play')
    for (const path of ['/openings', '/openings/evans-gambit', '/openings/evans-gambit/castle']) expect(routeFor(path)).toBe('openings')
    expect(openingAt('/openings/evans-gambit/castle')).toEqual({ opening: 'evans-gambit', line: 'castle' })
    expect(openingAt('/openings/')).toEqual({ opening: null, line: null })
    expect(routeFor('/play/')).toBe('play')
    expect(routeFor('/games')).toBe('games')
    expect(routeFor('/games/')).toBe('games')
    expect(routeFor('/profile')).toBe('games')
    expect(routeFor('/profile/games')).toBe('games')
    expect(routeFor('/profile/coach')).toBe('games')
    expect(routeFor('/profile/stats/')).toBe('games')
    expect(routeFor('/profile/other')).toBe('home')
    expect(routeFor('/legendary')).toBe('legendary')
    expect(routeFor('/2026')).toBe('year')
    expect(routeFor('/2025')).toBe('home')
    expect(routeFor('/notifications')).toBe('notifications')
    expect(routeFor('/settings/notifications')).toBe('settings')
    expect(routeFor('/legendary/')).toBe('legendary')
    expect(routeFor('/board')).toBe('board')
    expect(routeFor('/bootcamp')).toBe('bootcamp')
    expect(routeFor('/bootcamp/abcdefgh234567ab')).toBe('bootcamp')
    expect(routeFor('/bootcamp/a/b')).toBe('home')
    expect(routeFor('/puzzles')).toBe('puzzles')
    expect(routeFor('/puzzles/daily')).toBe('puzzles')
    expect(routeFor('/puzzles/mistakes/')).toBe('puzzles')
    expect(routeFor('/puzzles/other')).toBe('home')
  })

  it('reads the part of Play', () => {
    expect(routeFor('/play/online')).toBe('play')
    expect(routeFor('/play/friend/')).toBe('play')
    expect(routeFor('/play/other')).toBe('home')
    expect(playView('/play')).toBe('hub')
    expect(playView('/play/')).toBe('hub')
    expect(playView('/play/online')).toBe('online')
    expect(playView('/play/computer/')).toBe('computer')
    expect(playView('/play/friend')).toBe('friend')
    expect(routeFor('/play/coach')).toBe('play')
    expect(playView('/play/coach/')).toBe('coach')
  })

  it('reads the puzzle tab', () => {
    expect(puzzleTab('/puzzles')).toBe('rated')
    expect(puzzleTab('/puzzles/daily')).toBe('daily')
    // By its number, as it's shared.
    for (const [path, no] of [['/daily/365', 365], ['/daily/365/', 365], ['/daily', null], ['/puzzles/daily', null], ['/daily/0', null], ['/daily/x', null]] as const) expect(dailyNo(path)).toBe(no)
    expect([routeFor('/daily/365'), puzzleTab('/daily/365'), routeFor('/daily'), routeFor('/daily/x')]).toEqual(['puzzles', 'daily', 'puzzles', 'home'])
    expect(isBoardPage('/daily/365')).toBe(true)
    expect(puzzleTab('/puzzles/sprint')).toBe('sprint')
    expect(routeFor('/puzzles/sprint')).toBe('puzzles')
    expect(puzzleTab('/puzzles/mistakes/')).toBe('mistakes')
    expect(puzzleTab('/puzzles/themes')).toBe('themes')
    expect(puzzleTab('/puzzles/themes/fork')).toBe('themes')
    expect(puzzleTheme('/puzzles/themes/mateIn2')).toBe('mateIn2')
    expect(puzzleTheme('/puzzles/themes')).toBe(null)
    expect(routeFor('/puzzles/themes/fork')).toBe('puzzles')
  })

  it('reads the settings section', () => {
    expect(routeFor('/settings')).toBe('settings')
    expect(routeFor('/settings/board/')).toBe('settings')
    expect(routeFor('/settings/nope')).toBe('home')
    expect(settingsSection('/settings')).toBe(null)
    expect(settingsSection('/settings/linked')).toBe('linked')
    expect(settingsSection('/settings/account/')).toBe('account')
  })

  it('sends unknown paths home', () => {
    expect(routeFor('/nope')).toBe('home')
    expect(routeFor('')).toBe('home')
  })
})

describe('navigate', () => {
  it('tells reselect listeners when the link for the current page is clicked again', () => {
    vi.stubGlobal('location', { pathname: '/play', search: '', hash: '' })
    vi.stubGlobal('history', { pushState: vi.fn() })
    vi.stubGlobal('window', { scrollTo: vi.fn() })
    const seen: string[] = []
    const stop = onReselect((path) => seen.push(path))
    navigate('/play')
    expect(seen).toEqual(['/play'])
    expect(history.pushState).not.toHaveBeenCalled()
    navigate('/analysis')
    expect(seen).toEqual(['/play'])
    stop()
    navigate('/play')
    expect(seen).toEqual(['/play'])
    vi.unstubAllGlobals()
  })
})

describe('auth routes', () => {
  it('sends /signup and /login to the account page', () => {
    expect(routeFor('/signup')).toBe('auth')
    expect(routeFor('/login/')).toBe('auth')
    expect(routeFor('/reset-password')).toBe('auth')
  })
})

describe('afterSignIn', () => {
  it('goes on to an account page’s next', () => {
    expect(afterSignIn('/login?next=%2Fgames')).toBe('/games')
    expect(afterSignIn('/signup?next=/puzzles/daily')).toBe('/puzzles/daily')
    expect(afterSignIn('/reset-password?next=/play')).toBe('/play')
  })

  it('goes Home from an account page without one, or with one off the site', () => {
    expect(afterSignIn('/signup')).toBe('/')
    expect(afterSignIn('/login?next=//evil.example')).toBe('/')
    expect(afterSignIn('/login?next=https://evil.example')).toBe('/')
  })

  it('stays on any other page', () => {
    expect(afterSignIn('/games')).toBe('/games')
  })
})
