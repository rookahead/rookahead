import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { ErrorBoundary } from './components/ErrorBoundary'
import { OpenGameDialog } from './components/LoadGameDialog'
import { Sidebar, SidebarTools } from './components/Sidebar'
import { LevelUp } from './components/LevelUp'
import { TabBar } from './components/TabBar'
import { UserCard } from './components/UserCard'
import { useEngine } from './hooks/useEngine'
import { useMediaQuery } from './hooks/useMediaQuery'
import { useOnline } from './hooks/useOnline'
import { transitionsDone } from './hooks/useSettled'
import { ACCOUNTS_ENABLED, finishAppSignIn, openAccountPage, startAccounts, useAccount } from './lib/account'
import { setInside, useInside } from './lib/getStarted'
import { followInvite } from './lib/invite'
import { startUsage } from './lib/usage'
import { heldBy, holdBatch } from './lib/batchReview'
import { runningInstalled } from './lib/install'
import { followBadges } from './lib/badges'
import { shareLichessName } from './lib/friends'
import { listenForChallenges } from './lib/challenges'
import { listenForFriendGames } from './lib/friendGame'
import { PAGE_ALONE_MS, useAwake } from './lib/awake'
import { followLichessAccount } from './lib/lichessAccount'
import { canPlay, finishLichess, isLichessReturn, useLichess } from './lib/lichessAuth'
import { listenForReturns, setBarIcons } from './lib/nativeApp'
import { BoardPrefsContext } from './lib/boardPrefs'
import { regradeStale } from './lib/regrade'
import { titleFor } from './lib/pageMeta'
import { slidesByHand, tabSlide } from './lib/nav'
import { chatName, friendGameId, inviterName, navigate, playerName, playerView, routeFor, scrollLeftAt, settingsSection, usePathname, useRoute, watchedId, type Route } from './lib/router'
import { recentGame } from './lib/session'
import { useSettings } from './lib/settings'
import { useStoreVersion } from './lib/syncBus'
import { AnalysisPage } from './pages/Analysis'
import { AuthPage } from './pages/Auth'
import { BootcampPage } from './pages/Bootcamp'
import { NotificationsPage } from './pages/Notifications'
import { EditorPage } from './pages/Editor'
import { FeedbackHost } from './components/FeedbackDialog'
import { FeedbackPage } from './pages/Feedback'
import { HelpPage } from './pages/Help'
import { JoinPage } from './pages/Join'
import { CommunityPage, FeedPage, type CommunityTab } from './pages/Feed'
import { FriendsPage, LeaderboardPage } from './pages/Friends'
import { GamePage } from './pages/Game'
import { GetStartedPage } from './pages/GetStarted'
import { HomePage } from './pages/Home'
import { LegendaryPage } from './pages/Legendary'
import { MessagesPage } from './pages/Messages'
import { PlayPage } from './pages/Play'
import { ProfilePage } from './pages/Profile'
import { PublicNote } from './components/PublicNote'
import { PublicProfilePage } from './pages/PublicProfile'
import { PuzzlesPage } from './pages/Puzzles'
import { SettingsPage } from './pages/Settings'
import { WatchPage } from './pages/Watch'
import { StreakPage } from './pages/Streak'
import { XpPage } from './pages/Xp'
import { YouPage } from './pages/You'

/** Loaded when it's opened: most visits never do. */
const OpeningsPage = lazy(() => import('./pages/Openings').then((m) => ({ default: m.OpeningsPage })))
const YearPage = lazy(() => import('./pages/Year').then((m) => ({ default: m.YearPage })))

/** Whether the sidebar is collapsed to a rail ('rail') or full ('expanded', the default), on every page. */
const SIDEBAR_KEY = 'rookahead.sidebar'
/** How long the account page takes to fade in, and out (the .auth-layer animations in index.css). */
const AUTH_FADE_MS = 220

let statusFrame = 0

/** The phone's status bar (and a browser's bar) in the page's colour; the app's draws the page's frosted glass itself. */
function paintStatusBar() {
  // Two frames on, so the bar changes with the header drawn under it rather than a moment before.
  cancelAnimationFrame(statusFrame)
  statusFrame = requestAnimationFrame(() => {
    statusFrame = requestAnimationFrame(() => {
      const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim()
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bg)
    })
  })
}

/** How long after opening a phone starts drawing the Review tab in the background. */
const GAMES_EARLY_MS = 1500
/** A little longer than the pages' slide (index.css, .page-leaving). */
const SLIDE_MS = 320

const readRail = () => {
  try {
    return localStorage.getItem(SIDEBAR_KEY) === 'rail'
  } catch {
    return false
  }
}

/** The app shell: settings, the engine (shared by every page), navigation and the current page. */
export default function App() {
  const [settings, updateSettings] = useSettings()
  // A thread count synced from a bigger computer is capped at this device's cores.
  const threads = settings.threads ? Math.min(settings.threads, navigator.hardwareConcurrency || 4) : undefined
  const { engine, status } = useEngine(settings.engine, { threads })
  const { highlightLastMove, lastMoveColor, lastMoveCustom, lastMoveStrength, showLegalMoves, animation, notation, moveEffects, soundVolume, palette, boardTheme } = settings
  const boardPrefs = useMemo(
    () => ({ highlightLastMove, lastMoveColor, lastMoveCustom, lastMoveStrength, showLegalMoves, animation, notation, moveEffects, soundVolume, palette, boardTheme }),
    [highlightLastMove, lastMoveColor, lastMoveCustom, lastMoveStrength, showLegalMoves, animation, notation, moveEffects, soundVolume, palette, boardTheme],
  )
  const route = useRoute()
  const pathname = usePathname()
  // Up after all: the "didn't load" note (index.html) goes once the app is on screen, whenever a slow start brought it.
  useEffect(() => document.querySelector('.boot-fail')?.remove(), [])
  // The tab says which page this is (pageMeta.ts; the same titles search engines get).
  useEffect(() => {
    document.title = titleFor(pathname)
  }, [pathname])
  const phone = useMediaQuery('(max-width: 1140px)')
  const { status: accountStatus, needsUsername, account } = useAccount()
  const accountId = account?.id
  // A guest's Home is the Get started page until they go in (lib/getStarted.ts); logging out comes back to it.
  const inside = useInside()
  const outside = accountStatus === 'guest' && !inside
  useEffect(() => {
    if (accountStatus === 'signed-in') setInside(false)
  }, [accountStatus])
  const [rail, setRail] = useState(readRail)
  // Analysis mounts on first visit and then stays, hidden, so a running review or a loaded game
  // survives a trip to Home. Opening a game from Home remounts it (new key) to read that game.
  // /board (Analyze) is the same page, opened on a clean board.
  const onBoard = route === 'analysis' || route === 'board'
  // Reviewing many games waits while a page needs the device for its own engine.
  const needsEngine = onBoard || route === 'play' || route === 'bootcamp' || /^\/puzzles\/mistakes/.test(pathname)
  useEffect(() => holdBatch('page', needsEngine), [needsEngine])
  const [analysisMounted, setAnalysisMounted] = useState(onBoard)
  const [analysisKey, setAnalysisKey] = useState(0)
  if (onBoard && !analysisMounted) setAnalysisMounted(true)
  // Play also stays mounted once visited, so a game keeps going (and the computer keeps moving) elsewhere.
  const [playMounted, setPlayMounted] = useState(route === 'play')
  if (route === 'play' && !playMounted) setPlayMounted(true)
  // And Bootcamp: its host's page is what keeps it going for everyone.
  const [bootcampMounted, setBootcampMounted] = useState(route === 'bootcamp')
  if (route === 'bootcamp' && !bootcampMounted) setBootcampMounted(true)

  // Home and My games read your whole history to draw, so they stay mounted too: going back to one just shows it.
  const [homeMounted, setHomeMounted] = useState(route === 'home' && !outside)
  if (route === 'home' && !outside && !homeMounted) setHomeMounted(true)
  const [gamesMounted, setGamesMounted] = useState(route === 'games')
  if (route === 'games' && !gamesMounted) setGamesMounted(true)

  // A phone's Review tab is drawn soon after the app opens, once things are quiet, so even the first tap on it is instant.
  useEffect(() => {
    if (!phone || gamesMounted) return
    const t = setTimeout(() => void transitionsDone().then(() => setGamesMounted(true)), GAMES_EARLY_MS)
    return () => clearTimeout(t)
  }, [phone, gamesMounted])

  // The account page has the window to itself: no sidebar or tab bar.
  const auth = route === 'auth'
  // On the way into the account page, the page you were on stays underneath for a moment while it fades
  // in over it; on the way out, the account page stays on top while it fades away.
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const [shownRoute, setShownRoute] = useState(route)
  const [under, setUnder] = useState<Route | null>(null)
  const [leaving, setLeaving] = useState(false)
  // A sign-in handed back by the Android app's Chrome tab: the page you were headed for, at once, rather than the
  // account page fading away over it (it was already showing when the tab closed).
  const [backFromApp, setBackFromApp] = useState(false)
  if (route !== shownRoute) {
    setShownRoute(route)
    if (backFromApp) setBackFromApp(false)
    if (!reducedMotion && auth && shownRoute !== 'auth') setUnder(shownRoute)
    if (!reducedMotion && !backFromApp && !auth && shownRoute === 'auth') {
      setUnder(null)
      setLeaving(true)
    }
  }
  useEffect(() => {
    if (!under) return
    const t = setTimeout(() => setUnder(null), AUTH_FADE_MS)
    return () => clearTimeout(t)
  }, [under])
  useEffect(() => {
    if (!leaving) return
    const t = setTimeout(() => setLeaving(false), AUTH_FADE_MS)
    return () => clearTimeout(t)
  }, [leaving])
  // The app page on screen: none once the account page has fully arrived.
  const appRoute = auth ? under : route
  // It has the window to itself too.
  const starting = outside && appRoute === 'home'
  const alone = starting || appRoute === 'join' || appRoute === 'game' || appRoute === 'year'
  const systemLight = useMediaQuery('(prefers-color-scheme: light)')

  // Going from one phone tab to another, the page you left stays on screen just long enough to slide away beside
  // the next one (index.css, .page-leaving). These are the real pages, so nothing else on screen has to wait for them.
  const path = usePathname()
  const [slidPath, setSlidPath] = useState(path)
  const [sliding, setSliding] = useState<{ route: Route; slide: 'forward' | 'back'; y: number } | null>(null)
  if (path !== slidPath) {
    setSlidPath(path)
    const slide = phone && !reducedMotion && slidesByHand(slidPath, path) ? tabSlide(slidPath, path) : null
    setSliding(slide ? { route: routeFor(slidPath), slide, y: scrollLeftAt() } : null)
  }
  useEffect(() => {
    if (!sliding) return
    const t = setTimeout(() => setSliding(null), SLIDE_MS)
    return () => clearTimeout(t)
  }, [sliding])
  const slideHost = (page: Route) => {
    const goes = sliding?.route === page
    return {
      hidden: appRoute !== page && !goes,
      className: `page-host ${goes ? `page-leaving ${sliding.slide}` : sliding && appRoute === page ? `page-arriving ${sliding.slide}` : ''}`,
      style: goes ? ({ '--left-at': `${-sliding.y}px` } as CSSProperties) : undefined,
    }
  }
  // A phone's Community: one page, whichever of its tabs (or the one sliding away).
  const community = phone ? [appRoute, sliding?.route].find((r): r is CommunityTab => r === 'feed' || r === 'leaderboard' || r === 'blog') : undefined
  const online = useOnline()
  const theme = settings.appearance === 'system' ? (systemLight ? 'light' : 'dark') : settings.appearance
  // Layout effect, so the first paint already has the right colours and widths.
  useLayoutEffect(() => {
    const root = document.documentElement
    root.dataset.theme = theme
    root.dataset.palette = settings.palette
    // The pieces on every board: Contour (pieces.css), or Flat, Solid or Cburnett over it (pieces-*.css).
    root.dataset.pieces = settings.pieceSet
    // Opened from the home screen rather than in a browser tab (index.css, the tabs' top bar).
    root.toggleAttribute('data-installed', runningInstalled())
    root.dataset.side = phone || !appRoute || alone ? 'none' : rail ? 'rail' : 'sidebar'
    // The browser's (and an installed app's) bars take the page's own background.
    paintStatusBar()
    // (The rewind is dark in both themes.)
    setBarIcons(theme === 'dark' || appRoute === 'year')
  }, [theme, settings.appearance, settings.palette, settings.pieceSet, phone, rail, appRoute, alone])

  // Any page; the boards hold it longer themselves.
  useAwake(true, PAGE_ALONE_MS)
  useEffect(() => {
    void startAccounts()
    startUsage()
    followLichessAccount()
    followBadges()
    followInvite()
    listenForFriendGames()
    // Back from Lichess after Connect Lichess (lichessAuth.ts).
    if (isLichessReturn(location.pathname)) void finishLichess(location.pathname + location.search)
  }, [])
  // Just connected to Lichess with no Lichess username yet: your games and online ratings come from that account.
  // Only as it connects, so clearing the username afterwards sticks.
  const lichessLink = useLichess().link
  const lichessName = lichessLink?.username
  // Challenges to you, for the bell and Play.
  const canPlayOnline = canPlay(lichessLink)
  useEffect(() => listenForChallenges(canPlayOnline), [canPlayOnline])
  const settingsNow = useRef(settings)
  settingsNow.current = settings
  useEffect(() => {
    if (lichessName && !settingsNow.current.lichessUser.trim()) updateSettings({ lichessUser: lichessName })
  }, [lichessName, updateSettings])
  // Your Lichess username on your account, so friends can challenge you there and your profile has your games. Only
  // disconnecting takes it off (lichessAccount.ts): a browser can be without the connection, so one that is says nothing.
  const signedInId = accountStatus === 'signed-in' ? accountId : null
  useEffect(() => {
    if (signedInId && lichessName) void shareLichessName(lichessName)
  }, [signedInId, lichessName])
  // The Android app: a sign-in finished in its Chrome tab comes back here.
  useEffect(
    () =>
      listenForReturns((path) => {
        if (isLichessReturn(new URL(path, location.origin).pathname)) return void finishLichess(path)
        setBackFromApp(true)
        void finishAppSignIn(path)
      }),
    [],
  )

  // Saved reviews follow the verdict rules: any graded under older ones (here, or synced in) are graded again.
  const reviewsVersion = useStoreVersion('reviews')
  useEffect(() => void regradeStale(), [reviewsVersion])

  // Signed in without a username (a new Google account lands on the page it was headed for): choose one first.
  useEffect(() => {
    if (accountStatus === 'signed-in' && needsUsername && !auth) openAccountPage('signup')
  }, [accountStatus, needsUsername, auth])

  const toggleRail = () => {
    setRail((was) => {
      try {
        localStorage.setItem(SIDEBAR_KEY, was ? 'expanded' : 'rail')
      } catch {
        // Not remembered; fine.
      }
      return !was
    })
  }

  const enter = () => {
    setInside(true)
    window.scrollTo(0, 0)
  }

  /** Home has put a game in the session: show it in Analysis. */
  const openAnalysis = () => {
    setAnalysisKey((k) => k + 1)
    navigate('/analysis')
  }

  // Game review from the sidebar: the game you were just on (its review running, or worked on in the last half
  // hour) opens as you left it. Otherwise Load a game opens here, over this page, and only a game loaded there goes
  // to the review; dismissed, you stay where you were.
  const [gameReviewLoad, setGameReviewLoad] = useState(false)
  const onGameReview = () => {
    if (heldBy('review') || recentGame()) return false
    setGameReviewLoad(true)
    return true
  }

  const openSettings = () => navigate('/settings')
  const userCard = (
    <UserCard
      rail={rail}
      onSettings={openSettings}
      tools={<SidebarTools rail={rail} onToggleRail={toggleRail} settings={settings} onChange={updateSettings} settingsOpen={route === 'settings'} onSettings={openSettings} />}
    />
  )

  // Phones' You tab is your profile, its settings behind a gear (plain /settings is the phones' list of them);
  // /you, its old address, goes to the profile there and to Settings on desktop.
  useEffect(() => {
    if (route === 'you') navigate(phone ? '/profile' : '/settings', { replace: true })
    // The blog is its own site on desktop (public/blog, built by scripts/build-blog.mjs).
    if (!phone && route === 'blog' && import.meta.env.PROD) location.reload()
  }, [phone, route])

  return (
    <BoardPrefsContext.Provider value={boardPrefs}>
      <div className="shell" hidden={!appRoute}>
        {!phone && appRoute && !alone && <Sidebar
            route={appRoute}
            rail={rail}
            footer={userCard}
            onGameReview={onGameReview}
          />}
        <div className="shell-page">
          {!online && (
            <p className="offline-bar" role="status">
              <svg viewBox="0 0 24 24" aria-hidden>
                <path d="M2 8.5a15 15 0 0 1 20 0M5.5 12a10 10 0 0 1 13 0M9 15.5a5 5 0 0 1 6 0M12 19h.01M3 3l18 18" />
              </svg>
              You’re offline. Saved games still work.
            </p>
          )}
          <ErrorBoundary>
            {starting && <GetStartedPage theme={theme} settings={settings} updateSettings={updateSettings} onEnter={enter} onOpenAnalysis={openAnalysis} />}
            {homeMounted && !outside && (
              <div {...slideHost('home')}>
                <HomePage active={appRoute === 'home'} settings={settings} updateSettings={updateSettings} onOpenAnalysis={openAnalysis} />
              </div>
            )}
            {gamesMounted && (
              <div {...slideHost('games')}>
                <ProfilePage active={appRoute === 'games'} settings={settings} updateSettings={updateSettings} onOpenAnalysis={openAnalysis} onOpenSettings={() => navigate('/settings/linked')} />
              </div>
            )}
            {appRoute === 'editor' && <EditorPage settings={settings} onOpenAnalysis={openAnalysis} />}
            {appRoute === 'legendary' && <LegendaryPage settings={settings} onOpenAnalysis={openAnalysis} />}
            {appRoute && !auth && <PublicNote route={appRoute} />}
            {appRoute === 'notifications' && <NotificationsPage notifyOff={settings.notifyOff} />}
            {appRoute === 'friends' && <FriendsPage />}
            {!phone && appRoute === 'feed' && <FeedPage settings={settings} onOpenAnalysis={openAnalysis} />}
            {!phone && appRoute === 'leaderboard' && <LeaderboardPage />}
            {appRoute === 'xp' && <XpPage />}
            {appRoute === 'streak' && <StreakPage />}
            {appRoute === 'feedback' && <FeedbackPage />}
            {appRoute === 'help' && <HelpPage settings={settings} />}
            {appRoute === 'join' && <JoinPage key={inviterName(pathname)} name={inviterName(pathname) ?? ''} />}
            {appRoute === 'game' && <GamePage key={friendGameId(pathname)} id={friendGameId(pathname) ?? ''} />}
            {appRoute === 'openings' && (
              <Suspense fallback={null}>
                <OpeningsPage settings={settings} onOpenAnalysis={openAnalysis} />
              </Suspense>
            )}
            {appRoute === 'year' && (
              <Suspense fallback={null}>
                <YearPage settings={settings} updateSettings={updateSettings} />
              </Suspense>
            )}
            <FeedbackHost />
            {ACCOUNTS_ENABLED && <LevelUp home={appRoute === 'home'} />}
            {appRoute === 'messages' && <MessagesPage name={chatName(pathname)} settings={settings} onOpenAnalysis={openAnalysis} />}
            {appRoute === 'watch' && <WatchPage id={watchedId(pathname) ?? ''} settings={settings} onOpenAnalysis={openAnalysis} />}
            {appRoute === 'player' && <PublicProfilePage key={playerName(pathname)} name={playerName(pathname) ?? ''} view={playerView(pathname)} onOpenAnalysis={openAnalysis} />}
            {(appRoute === 'puzzles' || sliding?.route === 'puzzles') && (
              <div {...slideHost('puzzles')}>
                <PuzzlesPage leaving={sliding?.route === 'puzzles'} settings={settings} updateSettings={updateSettings} onOpenAnalysis={openAnalysis} />
              </div>
            )}
            {appRoute === 'settings' &&
              (phone && !settingsSection(pathname) ? <YouPage settings={settings} updateSettings={updateSettings} /> : <SettingsPage settings={settings} updateSettings={updateSettings} />)}
            {community && (
              <div {...slideHost(community)}>
                <CommunityPage tab={community} settings={settings} onOpenAnalysis={openAnalysis} />
              </div>
            )}
            {playMounted && (
              <div className="page-host" hidden={appRoute !== 'play'}>
                <PlayPage active={route === 'play'} settings={settings} updateSettings={updateSettings} onOpenAnalysis={openAnalysis} />
              </div>
            )}
            {bootcampMounted && (
              <div className="analysis-host" hidden={appRoute !== 'bootcamp'}>
                <BootcampPage settings={settings} updateSettings={updateSettings} engine={engine} status={status} active={route === 'bootcamp'} />
              </div>
            )}
            {analysisMounted && (
              <div className="analysis-host" hidden={appRoute !== 'analysis' && appRoute !== 'board'}>
                <AnalysisPage
                  key={analysisKey}
                  settings={settings}
                  updateSettings={updateSettings}
                  engine={engine}
                  status={status}
                  active={onBoard}
                  blank={route === 'board'}
               
                />
              </div>
            )}
          </ErrorBoundary>
        </div>
        {phone && appRoute && !alone && <TabBar route={appRoute} notifyOff={settings.notifyOff} />}
      </div>
      <OpenGameDialog open={gameReviewLoad} onClose={() => setGameReviewLoad(false)} settings={settings} updateSettings={updateSettings} onOpenAnalysis={openAnalysis} />
      {(auth || leaving) && (
        <div className={`auth-layer ${under ? 'entering' : ''} ${leaving ? 'leaving' : ''}`}>
          <AuthPage />
        </div>
      )}
    </BoardPrefsContext.Provider>
  )
}
