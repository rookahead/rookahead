import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { DailyCard } from '../components/DailyCard'
import { HomeFooter } from '../components/HomeFooter'
import { HomeGrid, HomeTopTiles } from '../components/HomePlay'
import { HomeWidgets, HomeWidgetsSkeleton, type WidgetData } from '../components/HomeWidgets'
import { HomeGames, HomeGamesSkeleton } from '../components/HomeGames'
import { FeedStrip } from '../components/FeedStrip'
import { LegendaryStrip } from '../components/LegendaryStrip'
import { OpenGameDialog } from '../components/LoadGameDialog'
import { PageHeader } from '../components/PageHeader'
import { HelpBanner } from '../components/HelpCard'
import { HomeBarButtons } from '../components/HomeBar'
import { HomeCounts } from '../components/Xp'
import { CoachFace } from '../components/CoachFace'
import { TypedLine } from '../components/TypedLine'
import { BatchCard } from '../components/ReviewGamesDialog'
import { CoinMoment } from '../components/CoinMoment'
import { PostWindow } from '../components/PostWindow'
import { ScrollHandle } from '../components/ScrollHandle'
import { Skel } from '../components/Skeleton'
import { UsernameForm } from '../components/UsernameForm'
import { YearBanner } from '../components/YearBanner'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { useSettled } from '../hooks/useSettled'
import { useMistakes } from '../hooks/useMistakes'
import { openMyGame, useMyGames } from '../hooks/useMyGames'
import { ACCOUNTS_ENABLED, openAccountPage, useAccount } from '../lib/account'
import { unreviewed, useBatchActive } from '../lib/batchReview'
import { tallyToday } from '../lib/dailyTally'
import { dismissedNudges, dismissNudge, pickGuestNudge } from '../lib/guestNudge'
import { greeting, nudges } from '../lib/home'
import { hasLegendary } from '../lib/legendary'
import { perfLine, perfSpeeds } from '../lib/gameRecord'
import { useYourRatings } from '../lib/lichessRatings'
import { loadOnlineSetup } from '../lib/onlineSetup'
import { speedOf } from '../lib/speed'
import { gameStats, type MyGame } from '../lib/myGames'
import { WEAKEST_MIN_REVIEWED } from '../lib/phases'
import { localDayNumber } from '../lib/puzzles'
import { setReviewBadge } from '../lib/reviewBadge'
import { dayStreak, loadProgress, visitStreak } from '../lib/puzzleStore'
import type { CachedReview } from '../lib/reviewCache'
import type { Settings } from '../lib/settings'
import { useStoreVersion } from '../lib/syncBus'
import { closeYearCard, yearCardOn } from '../lib/yearCard'
import { useCoin } from '../lib/coins'
import { useFeed } from '../lib/feed'
import { hashed, useThings } from '../lib/feedThings'
import { cleanWidgets, withMoments } from '../lib/widgets'
import { PHASE_GAMES, reviewedOf, usePhases } from './profile/Dashboard'

/** Your latest games, for the line under the greeting. */
const FORM_GAMES = 10

interface Props {
  /** It stays mounted: whether it's the page on screen. */
  active: boolean
  settings: Settings
  updateSettings: (patch: Partial<Settings>) => void
  /** A game has been put in the session (or the Load dialog requested): show Analysis. */
  onOpenAnalysis: () => void
}

/** How long one of the coach's lines stays before the next, ms. */
const LINE_MS = 20_000
/** Which line the coach said last, so the next visit opens on the one after it. */
const LINE_KEY = 'rookahead.homeLine'

/** The coach's turn through its lines: the next one each time Home opens, then a new one every LINE_MS while it's on screen. */
function useLineTurn(active: boolean) {
  const [turn, setTurn] = useState(() => Number(localStorage.getItem(LINE_KEY)) || 0)
  useEffect(() => {
    if (!active) return
    const next = () => {
      lastLineStep = Date.now()
      const t = (Number(localStorage.getItem(LINE_KEY)) || 0) + 1
      localStorage.setItem(LINE_KEY, String(t))
      setTurn(t)
    }
    // Once per visit, however many times the page wakes on the way in (with two lines, two steps would be none).
    if (Date.now() - lastLineStep > 2000) next()
    const timer = setInterval(() => document.visibilityState === 'visible' && next(), LINE_MS)
    return () => clearInterval(timer)
  }, [active])
  return turn
}

/** When the coach last moved on a line, ms. */
let lastLineStep = 0

/** The home dashboard: your games from everywhere, your numbers, and the ways into review, puzzles and play. */
export function HomePage({ active, settings, updateSettings, onOpenAnalysis }: Props) {
  const users = { chesscom: settings.chesscomUser, lichess: settings.lichessUser }
  const { games, reviews, loading: importing, errors } = useMyGames(users, active)
  const account = useAccount()
  // Just signed in on a device with nothing yet: your games are on their way down, so wait for them
  // rather than showing the empty welcome for a moment.
  const restoring = !games.length && (account.status === 'loading' || (account.status === 'signed-in' && account.sync === 'syncing'))
  const loading = importing || restoring
  // The numbers wait for your games, so they don't show "Not yet" and then change a moment later. When
  // they come, the placeholders turn into them (useSettled).
  const arriving = loading && !games.length
  const waiting = useSettled(arriving)
  // Only the Rookahead username: the Google name would show first and then swap on every reload.
  const name = account.status === 'guest' ? null : account.username
  const stats = useMemo(() => gameStats(games, reviews), [games, reviews])
  const puzzlesVersion = useStoreVersion('puzzles')
  // Read again on coming back: puzzles solved meanwhile are in it.
  const progress = useMemo(() => loadProgress(), [puzzlesVersion, active])
  const today = localDayNumber(new Date())
  const hour = new Date().getHours()
  const phone = useMediaQuery('(max-width: 1140px)')

  const mistakes = useMistakes()

  // What you could post on the feed: your latest Legendary move and milestone.
  const { shared, may } = useFeed('everyone', active && ACCOUNTS_ENABLED)
  const yours = useThings(games, reviews, users.lichess, shared, active)
  const moments = yours?.moments ?? null
  const [posting, setPosting] = useState(false)
  // A milestone just reached, over the whole page.
  const isShared = useCallback((key: string) => !!shared && hashed(key) in shared, [shared])
  const [coin, putAway] = useCoin(active && account.status === 'signed-in' ? (account.account?.id ?? null) : null, yours?.milestones ?? null, isShared)

  // Your weakest phase, read from the same reviews as the profile's How you play (and kept between visits, so Home
  // opens with it).
  const latestReviewed = useMemo(() => reviewedOf(games, reviews).slice(0, PHASE_GAMES), [games, reviews])
  const phases = usePhases(latestReviewed, active)
  const weakest = phases && (phases.weakest ? { phase: phases.weakest, accuracy: phases.accuracy[phases.weakest]! } : null)

  const open = async (game: MyGame, review?: CachedReview, ply?: number) => {
    await openMyGame(game, review, ply ? { ply } : undefined)
    onOpenAnalysis()
  }
  const [loadOpen, setLoadOpen] = useState(false)
  const loadGame = () => setLoadOpen(true)
  const batchActive = useBatchActive()
  // Desktop only: a long run is no use on a phone, so its card stays as it is there.
  const toReview = useMemo(() => (phone ? [] : unreviewed(games, reviews)), [phone, games, reviews])
  // The sidebar's Game review counts this week's games not reviewed yet.
  useEffect(() => {
    const weekAgo = Date.now() - 7 * 86400000
    setReviewBadge(unreviewed(games, reviews).filter((g) => g.endedAt > weekAgo).length)
  }, [games, reviews])

  const hasUsers = !!(users.chesscom || users.lichess)
  const firstVisit = games.length === 0 && !loading && !waiting
  const importError = Object.values(errors).find(Boolean)
  const latest = games[0]
  const streak = dayStreak(progress, today)
  // Opening Home counts as today's visit (main.tsx notes it); at least 1.
  const visitDays = Math.max(1, visitStreak(progress, today))
  const [dismissed, setDismissed] = useState(dismissedNudges)
  const saveNudge =
    ACCOUNTS_ENABLED && account.status === 'guest' ? pickGuestNudge({ streak, reviews: Object.keys(reviews).length, dismissed }) : null
  // Your ratings as the profile has them: Lichess's own numbers, not only the games brought in.
  const { here: ratings } = useYourRatings(games, users.lichess, active)
  const rating = useMemo(() => perfLine(ratings), [ratings])
  const lastGames = games.slice(0, FORM_GAMES)
  const lineTurn = useLineTurn(active)
  // The right column scrolls by itself; its handle shows only while it moves.
  const side = useRef<HTMLElement>(null)
  const lines = nudges({
    mistakes: mistakes?.length ?? 0,
    streak,
    solvedToday: progress.days?.last === today,
    legendary: stats.legendary,
    ratingUp:
      rating && rating.change > 0 && (rating.over === 'week' || rating.points.length >= FORM_GAMES)
        ? { points: rating.change, time: rating.label.split(',')[0].toLowerCase(), over: rating.over === 'week' ? 'this week' : `over your last ${rating.points.length} games` }
        : null,
    trend: stats.trend,
    won: lastGames.filter((g) => g.result === 'win').length,
    played: lastGames.length,
    hasGames: games.length > 0,
  })
  const line = loading && !games.length ? 'Loading your games…' : lines[lineTurn % lines.length]

  const welcomeLine = firstVisit ? 'Welcome! Bring in your games and I’ll go through every move.' : line

  // Good news gets a smile; the rest is said plainly.
  const cheerful = !waiting && /^(You won|Up \d|Your accuracy is up|\d+ Legendary)/.test(line)

  // The year's rewind goes before the other banners; closing it leaves the place empty until you're next here.
  const [yearCard, setYearCard] = useState(() => (yearCardOn() ? 'on' : 'off'))
  const yearBanner = yearCard === 'on' && (
    <YearBanner
      onClose={() => {
        closeYearCard()
        setYearCard('closed')
      }}
    />
  )

  const guestNudge = saveNudge && (
    <section className="save-nudge" aria-label="Save your progress">
      <span className="save-nudge-icon" aria-hidden>
        <svg viewBox="0 0 24 24">
          <path d="M7 18a5 5 0 0 1-.6-9.96A6 6 0 0 1 18 9a4.5 4.5 0 0 1-.5 9zM12 15V10M9.5 12.5 12 10l2.5 2.5" />
        </svg>
      </span>
      <span className="save-nudge-text">
        <strong>{saveNudge.title}</strong>
        <span>{saveNudge.text}</span>
      </span>
      <button className="btn accent-btn save-nudge-cta" onClick={() => openAccountPage('signup')}>
        Sign up
      </button>
      <button
        className="icon-btn save-nudge-close"
        aria-label="Not now"
        title="Not now"
        onClick={() => {
          dismissNudge(saveNudge.kind)
          setDismissed(dismissedNudges())
        }}
      >
        <svg viewBox="0 0 24 24" aria-hidden>
          <path d="M6 6l12 12M18 6 6 18" />
        </svg>
      </button>
    </section>
  )
  const hero = (
    <section className="home-card accent-card hero-card home-hero" aria-labelledby="hero">
      <h2 id="hero">Review your games, free</h2>
      <p>Stockfish 19 marks the moves that matter, from Legendary to Blunder. No limits, no sign-up needed.</p>
      <UsernameForm
        key={importError ?? ''}
        error={hasUsers ? importError : undefined}
        onSaved={(site, name) => updateSettings(site === 'chesscom' ? { chesscomUser: name } : { lichessUser: name })}
      />
      <p className="hero-alt">
        Or{' '}
        <button className="link-btn" onClick={loadGame}>
          paste a PGN
        </button>
      </p>
    </section>
  )

  // No games yet: the goal to review one points at the box that brings them in.
  const addGames = () => document.querySelector<HTMLInputElement>('.hero-card input')?.focus()
  // With one game left to review, the card goes to that one, whether or not it's your latest.
  const next = toReview.length === 1 ? toReview[0] : latest
  const openNext = () => next && void open(next, reviews[next.key])
  const loadDialog = (
    <>
      {posting && <PostWindow start="moments" things={moments} may={may} games={games} theme={settings.boardTheme} onClose={() => setPosting(false)} />}
      {coin && <CoinMoment milestone={coin} may={may} theme={settings.boardTheme} onClose={putAway} />}
      <OpenGameDialog open={loadOpen} onClose={() => setLoadOpen(false)} settings={settings} updateSettings={updateSettings} onOpenAnalysis={onOpenAnalysis} />
    </>
  )

  const gamesCard = (
    <section className="home-card games-card" aria-labelledby="my-games">
      {waiting || (loading && !games.length) ? (
        <HomeGamesSkeleton />
      ) : games.length ? (
        <HomeGames games={games} reviews={reviews} error={hasUsers ? importError : undefined} onOpen={(g, r) => void open(g, r)} />
      ) : (
        <>
          <header className="home-card-head">
            <h2 id="my-games">My games</h2>
          </header>
          {importError && hasUsers && !firstVisit && <p className="games-error">{importError}</p>}
          <div className="games-empty">
            <svg viewBox="0 0 24 24" aria-hidden>
              <path d="M4 5h16M4 12h16M4 19h10" />
            </svg>
            <p>
              <strong>Your games show up here, newest first</strong>
              <span>From Chess.com, Lichess and games you play on Rookahead, each with your accuracy.</span>
            </p>
          </div>
        </>
      )}
    </section>
  )

  // Your latest Legendary moves, once a review has found one.
  const legendaryStrip = !waiting && hasLegendary(games, reviews) && (
    <LegendaryStrip games={games} reviews={reviews} theme={settings.boardTheme} onOpen={(m) => void open(m.game, m.review, m.ply)} />
  )

  const feedStrip = ACCOUNTS_ENABLED && !firstVisit && <FeedStrip active={active} theme={settings.boardTheme} />

  // What the widgets show (HomeWidgets): today's counts and your numbers.
  const kept = cleanWidgets(settings.homeWidgets)
  const widgets = settings.homeMoments ? kept : withMoments(kept)
  const midnight = new Date().setHours(0, 0, 0, 0)
  // The play goal is for your time: the speed of the clock you last set up to play online (rapid or classical).
  const playSpeed = speedOf(loadOnlineSetup().clock, 'lichess')
  const widgetData: WidgetData = {
    moments,
    reviews: tallyToday('review'),
    played: games.filter((g) => g.source === 'rookahead' && g.endedAt >= midnight && speedOf(g.time, g.source) === playSpeed).length,
    playSpeed,
    mistakesFixed: progress.today?.day === today ? progress.today.mistakes : 0,
    mistakesWaiting: mistakes ? mistakes.length : null,
    daily: progress.daily?.day === today ? progress.daily.result : undefined,
    ratingFor: (speed) => (speed ? perfLine(ratings, speed) : rating),
    speeds: perfSpeeds(ratings),
    weakest,
    reviewed: phases ? latestReviewed.length : 0,
    phaseNeeds: WEAKEST_MIN_REVIEWED - (phases ? latestReviewed.length : 0),
  }

  const widgetRow = waiting ? (
    <HomeWidgetsSkeleton />
  ) : (
    <HomeWidgets widgets={widgets} onChange={(homeWidgets) => updateSettings({ homeWidgets, homeMoments: true })} data={widgetData} onReview={next ? openNext : firstVisit ? addGames : loadGame} onMoments={() => setPosting(true)} />
  )

  if (phone) {
    // Phones: the desktop page's middle column (the widgets a row you swipe), under the greeting and the coach. Play
    // stays above the tabs. The site's links are in the You tab.
    return (
      <div className="home-page">
        {/* Your level and visit streak where the logo was; search and the bell at the right. */}
        <PageHeader phoneOnly start={!firstVisit && <HomeCounts streak={visitDays} />}>
          <HomeBarButtons notifyOff={settings.notifyOff} />
        </PageHeader>
        <main className="phone-home">
          <div className={`phone-welcome ${firstVisit ? 'first' : ''}`}>
            <div className="phone-welcome-text">
              {/* No name: the logo's the only other thing up here. A good morning (evening) gets a cheer. */}
              <h1>{firstVisit ? 'Welcome to Rookahead' : greeting(hour).replace(/^(Good \w+)$/, '$1!!')}</h1>
              {waiting ? (
                <p className="skel-lines">
                  <span className="skel-line">
                    <Skel w="88%" h="13px" />
                  </span>
                </p>
              ) : (
                !firstVisit && <p>{line}</p>
              )}
            </div>
            <span className="phone-welcome-face">
              <CoachFace happy={cheerful} moodKey={line} />
            </span>
          </div>
          {/* One banner at a time: the year's, then Android phones are offered the app. */}
          {!firstVisit && yearCard !== 'off' ? yearBanner : guestNudge || (!firstVisit && <HelpBanner />)}
          {firstVisit ? (
            <>
              {hero}
              <DailyCard compact theme={settings.boardTheme} />
            </>
          ) : (
            <>
              {batchActive && <BatchCard />}
              {widgetRow}
              {gamesCard}
              {legendaryStrip}
              {feedStrip}
            </>
          )}
        </main>
        {loadDialog}
      </div>
    )
  }

  return (
    <div className="home-page">
      <PageHeader phoneOnly />
      <main className="home">
        <div className="home-main">
          {/* The greeting heads the middle column only: the right column runs the screen's height beside it. */}
          <header className="home-top">
            {/* The coach greets you, and says the one thing worth knowing today. */}
            <div className="home-coach">
              <span className="home-coach-face">
                <CoachFace happy={cheerful} moodKey={line} />
              </span>
              {/* One plain line: the coach's word for today, no headline over it. */}
              <div className="home-welcome">
                {waiting ? (
                  <span className="skel-line">
                    <Skel w="320px" h="14px" />
                  </span>
                ) : (
                  <h1 title={name ? greeting(hour, name) : undefined} aria-label={welcomeLine}>
                    <TypedLine text={welcomeLine} />
                  </h1>
                )}
              </div>
            </div>
            {/* Your level, and your visit streak: days in a row you've opened Rookahead (today counts), at the greeting's end. */}
            {!firstVisit && <HomeCounts streak={visitDays} />}
          </header>

          {!firstVisit && yearCard !== 'off' ? yearBanner : guestNudge}

          {/* A first visit: the way to bring your games in heads the page; the rest is the page you'll have after. */}
          {firstVisit && hero}
          {batchActive && <BatchCard />}
          {/* Today's goals: what to do, across the middle column, under the greeting. */}
          {/* Your widgets: the goals and numbers you picked, in your order. */}
          {widgetRow}
          {gamesCard}
          {legendaryStrip}
          {feedStrip}
        </div>

        <aside ref={side} className="home-side" aria-label="Today">
          {/* Your mistakes and puzzles, the coach and Cassie, then playing online. */}
          <HomeTopTiles mistakesWaiting={mistakes ? mistakes.filter((m) => !progress.mistakesSolved.includes(m.id)).length : null} mistakesFixed={progress.mistakesSolved.length} />
          <HomeGrid active={active} games={games} />
        </aside>
        <ScrollHandle target={side} />
        <HomeFooter />
      </main>
      {loadDialog}
    </div>
  )
}
