import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AppNews } from '../components/AppNews'
import { DailyCard } from '../components/DailyCard'
import { HomePanel } from '../components/HomePanel'
import { HomeWidgets, HomeWidgetsSkeleton, type WidgetData } from '../components/HomeWidgets'
import { HomeGames, HomeGamesSkeleton } from '../components/HomeGames'
import { FeedStrip } from '../components/FeedStrip'
import { OpenGameDialog } from '../components/LoadGameDialog'
import { PageHeader } from '../components/PageHeader'
import { HomeBanners } from '../components/HomeBanners'
import { HomeBarButtons } from '../components/HomeBar'
import { Link } from '../components/Link'
import { Flame } from '../components/PuzzleIcons'
import { HomeCounts } from '../components/Xp'
import { YouFace } from '../components/YouFace'
import { CoachFace } from '../components/CoachFace'
import { TypedLine } from '../components/TypedLine'
import { BatchCard } from '../components/ReviewGamesDialog'
import { CoinMoment } from '../components/CoinMoment'
import { PostWindow } from '../components/PostWindow'
import { ScrollHandle } from '../components/ScrollHandle'
import { Skel } from '../components/Skeleton'
import { UsernameForm } from '../components/UsernameForm'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { useSettled } from '../hooks/useSettled'
import { useHomeLine } from '../hooks/useHomeLine'
import { useMistakes } from '../hooks/useMistakes'
import { openMyGame, useMyGames } from '../hooks/useMyGames'
import { ACCOUNTS_ENABLED, openAccountPage, useAccount } from '../lib/account'
import { unreviewed, useBatchActive } from '../lib/batchReview'
import { tallyToday } from '../lib/dailyTally'
import { dismissedNudges, dismissNudge, pickGuestNudge } from '../lib/guestNudge'
import { greeting } from '../lib/home'
import { perfLine, perfSpeeds } from '../lib/gameRecord'
import { useYourRatings } from '../lib/lichessRatings'
import { loadOnlineSetup } from '../lib/onlineSetup'
import { speedOf } from '../lib/speed'
import { gameStats, type MyGame } from '../lib/myGames'
import { dayNumber, localDayNumber } from '../lib/puzzles'
import { navigate } from '../lib/router'
import { setReviewBadge } from '../lib/reviewBadge'
import { dayStreak, loadProgress, visitStreak } from '../lib/puzzleStore'
import type { CachedReview } from '../lib/reviewCache'
import type { Settings } from '../lib/settings'
import { useStoreVersion } from '../lib/syncBus'
import { yearCardOn, yearSeason } from '../lib/yearCard'
import { useCoin } from '../lib/coins'
import { useFeed } from '../lib/feed'
import { hashed, useThings } from '../lib/feedThings'
import { cleanWidgets, studying } from '../lib/widgets'
import { PHASE_GAMES, reviewedOf, usePhases } from './profile/Dashboard'

interface Props {
  /** It stays mounted: whether it's the page on screen. */
  active: boolean
  settings: Settings
  updateSettings: (patch: Partial<Settings>) => void
  /** A game has been put in the session (or the Load dialog requested): show Analysis. */
  onOpenAnalysis: () => void
}

/** The home dashboard: your games from everywhere, your numbers, and the ways into review, puzzles and play. */
export function HomePage({ active, settings, updateSettings, onOpenAnalysis }: Props) {
  const users = { chesscom: settings.chesscomUser, lichess: settings.lichessUser }
  const { games, all, reviews, loading: importing, errors } = useMyGames(users, active)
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
  // (Your Brilliant moves count from games with the coach too.)
  const stats = useMemo(() => {
    const { legendary, legendaryAll } = gameStats(all, reviews)
    return { ...gameStats(games, reviews), legendary, legendaryAll }
  }, [games, all, reviews])
  const puzzlesVersion = useStoreVersion('puzzles')
  // Read again on coming back: puzzles solved meanwhile are in it.
  const progress = useMemo(() => loadProgress(), [puzzlesVersion, active])
  const today = localDayNumber(new Date())
  // The daily puzzle changes at midnight UTC, not yours.
  const daily = progress.daily?.day === dayNumber(new Date()) ? progress.daily.result : undefined
  const hour = new Date().getHours()
  const phone = useMediaQuery('(max-width: 1140px)')

  const mistakes = useMistakes()

  // What you could post on the feed: your latest Brilliant move and milestone.
  const { shared, may } = useFeed('everyone', active && ACCOUNTS_ENABLED)
  const yours = useThings(all, reviews, users.lichess, shared, active)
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
  // The sidebar's Game review counts this week's games not reviewed yet.
  const weekToReview = useMemo(() => {
    const weekAgo = Date.now() - 7 * 86400000
    return unreviewed(games, reviews).filter((g) => g.endedAt > weekAgo)
  }, [games, reviews])
  useEffect(() => {
    setReviewBadge(weekToReview.length)
  }, [weekToReview])

  const hasUsers = !!(users.chesscom || users.lichess)
  const firstVisit = all.length === 0 && !loading && !waiting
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
  // The right column scrolls by itself; its handle shows only while it moves.
  const side = useRef<HTMLElement>(null)
  const reviewedLast = games.find((g) => reviews[g.key]?.accuracy[g.color] != null)
  const said = useHomeLine(
    active,
    waiting || (loading && !games.length)
      ? null
      : {
          now: Date.now(),
          games,
          accuracy: reviewedLast && Date.now() - reviewedLast.endedAt < 7 * 86400000 ? { game: reviewedLast, value: reviews[reviewedLast.key].accuracy[reviewedLast.color]! } : null,
          toReview: weekToReview.length ? { game: weekToReview[0], count: weekToReview.length } : null,
          mistakes: mistakes?.length ?? 0,
          streak,
          solvedToday: progress.days?.last === today,
          dailyDone: !!daily,
          legendary: stats.legendary,
          rating: rating?.over === 'week' ? { change: rating.change, speed: rating.speed } : null,
          trend: stats.trend,
          weakest: weakest?.phase ?? null,
          year: yearSeason(),
        },
  )
  const line = said?.text ?? 'Loading your games…'
  const welcomeLine = firstVisit ? 'Welcome! Bring in your games and I’ll go through every move.' : line
  // Good news gets a smile; the rest is said plainly.
  const cheerful = !waiting && !!said?.glad
  // The line opens what it's about: a game in review, or a page.
  const follow = firstVisit || !said ? undefined : said.game ? () => void open(said.game!, reviews[said.game!.key]) : said.to ? () => navigate(said.to!) : undefined

  // While the year's rewind is on, its banners go before the nudge to save your progress.
  const [yearFirst] = useState(() => yearCardOn())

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
  const banner = firstVisit || (guestNudge && !yearFirst) ? guestNudge : <HomeBanners active={active} />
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

  const loadDialog = (
    <>
      {posting && <PostWindow start="moments" things={moments} may={may} games={all} theme={settings.boardTheme} onClose={() => setPosting(false)} />}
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

  const feedStrip = ACCOUNTS_ENABLED && !firstVisit && <FeedStrip active={active} theme={settings.boardTheme} />

  // What the cards show (HomeWidgets): today's counts and your numbers.
  const midnight = new Date().setHours(0, 0, 0, 0)
  const hourAgo = Date.now() - 3_600_000
  const weekAgo = Date.now() - 7 * 86400000
  // The play goal is for your time: the speed of the clock you last set up to play online (rapid or classical).
  const playSpeed = speedOf(loadOnlineSetup().clock, 'lichess')
  const playedHere = games.filter((g) => g.source === 'rookahead' && g.endedAt > weekAgo)
  const widgetData: WidgetData = {
    moments,
    reviews: tallyToday('review'),
    toReview: weekToReview.length,
    justPlayed: (weekToReview[0]?.endedAt ?? 0) > hourAgo,
    played: playedHere.filter((g) => g.endedAt >= midnight && speedOf(g.time, g.source) === playSpeed).length,
    playedHere: playedHere.length > 0,
    playSpeed,
    mistakesFixed: progress.today?.day === today ? progress.today.mistakes : 0,
    mistakesWaiting: mistakes ? mistakes.length : null,
    daily,
    ratingFor: (speed) => (speed ? perfLine(ratings, speed) : rating),
    speeds: perfSpeeds(ratings),
    weakest,
    opening: studying(progress.openings),
  }
  // The latest game still to review, else your latest.
  const review = weekToReview[0] ?? latest

  const widgetRow = waiting ? (
    <HomeWidgetsSkeleton />
  ) : (
    <HomeWidgets
      active={active}
      saved={cleanWidgets(settings.homeWidgets)}
      onChange={(homeWidgets) => updateSettings({ homeWidgets })}
      data={widgetData}
      theme={settings.boardTheme}
      onReview={review ? () => void open(review, reviews[review.key]) : loadGame}
      onMoments={() => setPosting(true)}
    />
  )

  if (phone) {
    // Phones: the desktop page's middle column (the cards a row you swipe), under the greeting and the coach. Play
    // stays above the tabs. The rest of the app is in the More tab.
    return (
      <div className="home-page">
        {/* You, your level on your picture, and your visit streak where the logo was; search and the bell at the right. */}
        <PageHeader
          phoneOnly
          start={
            !firstVisit && (
              <div className="home-you">
                <Link to="/profile" aria-label="Your profile">
                  <YouFace />
                </Link>
                <Link to="/streak" className="you-streak" aria-label={`${visitDays}-day streak`}>
                  <Flame size={27} />
                  <b>{visitDays}</b>
                </Link>
              </div>
            )
          }
        >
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
                !firstVisit && (
                  <p>
                    {follow ? (
                      <button type="button" className="home-said" onClick={follow}>
                        {line}
                      </button>
                    ) : (
                      line
                    )}
                  </p>
                )
              )}
            </div>
            <span className="phone-welcome-face">
              <CoachFace happy={cheerful} moodKey={line} />
            </span>
          </div>
          {banner}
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
              {feedStrip}
            </>
          )}
        </main>
        {loadDialog}
        {!firstVisit && <AppNews active={active && !waiting} />}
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
                    {follow ? (
                      <button type="button" className="home-said" onClick={follow} aria-label={welcomeLine}>
                        <TypedLine text={welcomeLine} />
                      </button>
                    ) : (
                      <TypedLine text={welcomeLine} />
                    )}
                  </h1>
                )}
              </div>
            </div>
            {/* Your level, and your visit streak: days in a row you've opened Rookahead (today counts), at the greeting's end. */}
            {!firstVisit && <HomeCounts streak={visitDays} />}
          </header>

          {banner}

          {/* A first visit: the way to bring your games in heads the page; the rest is the page you'll have after. */}
          {firstVisit && hero}
          {batchActive && <BatchCard />}
          {/* Today's goals and your numbers, in the order they matter now. */}
          {widgetRow}
          {gamesCard}
          {feedStrip}
        </div>

        <aside ref={side} className="home-side home-panel" aria-label="Today">
          {/* Everything you can play: puzzles, the coach, the bots, a friend, then online. (Your mistakes are among the cards.) */}
          <HomePanel active={active} games={games} />
        </aside>
        <ScrollHandle target={side} />
      </main>
      {loadDialog}
    </div>
  )
}
