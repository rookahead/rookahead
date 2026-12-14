import { useEffect, useMemo, useState } from 'react'
import { GameDays, GameDaysSkeleton, HomeGames, HomeGamesSkeleton } from '../components/HomeGames'
import { PillTabs } from '../components/PillTabs'
import { puzzlePoints, PuzzleStats, puzzleStatTabs, puzzleTimes } from '../components/PuzzleStats'
import { Link } from '../components/Link'
import { OpenGameDialog } from '../components/LoadGameDialog'
import { NavIcon, PencilIcon } from '../components/NavIcons'
import { PageHeader } from '../components/PageHeader'
import { ShareProfileButton } from '../components/ShareProfile'
import { Skel } from '../components/Skeleton'
import { StatTabs } from '../components/StatTabs'
import { AvatarFace, Gear } from '../components/UserCard'
import { UsernameForm } from '../components/UsernameForm'
import { WindowDialog } from '../components/WindowDialog'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { openMyGame, useMyGames } from '../hooks/useMyGames'
import { useSettled } from '../hooks/useSettled'
import { ACCOUNTS_ENABLED, openAccountPage, useAccount } from '../lib/account'
import type { Color } from '../lib/evaluation'
import { byOpening } from '../lib/gameRecord'
import { gameDays } from '../lib/homeGames'
import { SOURCE_LABEL, SPEED_GAMES, speedGames, speedGamesNow, type GameSource, type MyGame } from '../lib/myGames'
import { useLichessRatings, useLichessTotals, withLichess } from '../lib/lichessRatings'
import { LOAD_GAME_EVENT } from '../lib/nav'
import { PHASES } from '../lib/phases'
import { perfsFor, perfStats, ratingPoints, withTotals, type Perf, type PerfTotals, type Results } from '../lib/profile'
import { localDayNumber } from '../lib/puzzles'
import { loadProgress, visitStreak, type PuzzleProgress } from '../lib/puzzleStore'
import type { CachedReview } from '../lib/reviewCache'
import { goBack, navigate, playerName, usePathname } from '../lib/router'
import type { Settings } from '../lib/settings'
import { useStoreVersion } from '../lib/syncBus'
import { ActivityCard, averageAccuracy, CloseStats, day, FriendsCard, HowYouPlay, pct, PHASE_GAMES, PHASE_LABEL, RatingCard, RatingTiles, reviewedOf, tilesFor, usePhases, YourOpenings, type Reviewed } from './profile/Dashboard'
import { FriendsPanel } from './profile/FriendsPanel'
import { ProfileRows } from './settings/Profile'

const PAGE = 40
/** A phone shows a few at a time, so it has a much shorter list to draw before the page can open. */
const PHONE_PAGE = 15
/** How long a rating's stats wait for its games before showing the ones there are. */
const STATS_WAIT_MS = 3500

/** The profile itself, and the pages it opens: every game, a rating's stats, your friends. */
type View = 'overview' | 'games' | 'stats' | 'friends'
type Show = 'all' | 'unreviewed' | MyGame['result']
type SourceFilter = 'all' | GameSource

const PUZZLES = 'puzzles'

/** /profile, /profile/games (or the old /games), /profile/stats, /profile/friends. (Someone else's have the same endings.) */
const viewFor = (path: string): View => (playerName(path) ? 'overview' : /\/stats\/?$/.test(path) ? 'stats' : /\/friends\/?$/.test(path) ? 'friends' : /games\/?$/.test(path) ? 'games' : 'overview')
const VIEW_TITLE: Record<View, string> = { overview: 'Profile', games: 'Games', stats: 'Stats', friends: 'Friends' }

// The rating whose stats you opened, so a refresh there shows it again.
const PICKED_KEY = 'rookahead.profile.rating'

const matches = (g: MyGame, s: Show, reviews: Record<string, CachedReview>) => (s === 'all' ? true : s === 'unreviewed' ? !reviews[g.key] : g.result === s)

interface Props {
  /** It stays mounted: whether it's the page on screen. */
  active: boolean
  settings: Settings
  updateSettings: (patch: Partial<Settings>) => void
  onOpenAnalysis: () => void
  onOpenSettings: () => void
}

/**
 * Your profile: who you are, a card per rating (online play goes through Lichess, so those are your Lichess ratings,
 * and our puzzles), your latest games, your openings, how you play and the days you played. A rating's card grows into
 * its stats, in place of the rest; All games and Friends are pages of their own.
 */
export function ProfilePage({ active, settings, updateSettings, onOpenAnalysis, onOpenSettings }: Props) {
  const users = { chesscom: settings.chesscomUser, lichess: settings.lichessUser }
  const { games, reviews, loading, errors } = useMyGames(users, active)
  const busy = useSettled(loading && !games.length)
  const phone = useMediaQuery('(max-width: 1140px)')
  // One column: what you did lately, and how you play, take turns.
  const small = useMediaQuery('(max-width: 720px)')
  const [front, setFront] = useState<'overview' | 'play'>('overview')
  const [statTab, setStatTab] = useState('highlights')
  const view = viewFor(usePathname())
  const puzzlesVersion = useStoreVersion('puzzles')
  const puzzles = useMemo(() => loadProgress(), [puzzlesVersion])

  const { known, loading: ratingsLoading } = useLichessRatings(users.lichess, active)
  const online = useMemo(() => withLichess(perfsFor(games, 'lichess'), known), [games, known])
  const chesscom = useMemo(() => perfsFor(games, 'chesscom'), [games])
  const computer = useMemo(() => perfsFor(games, 'rookahead'), [games])
  // Your ratings are the ones you play for here: online, through Lichess. Chess.com's (from the games brought in) stand in
  // only for someone with none of those.
  const here = online.some((p) => p.rating != null) ? online : [...online, ...chesscom]
  const [picked, setPickedNow] = useState<string | null>(() => sessionStorage.getItem(PICKED_KEY))
  const setPicked = (id: string) => {
    setPickedNow(id)
    sessionStorage.setItem(PICKED_KEY, id)
  }
  // Whose stats are open, or were last: what you picked, while it's still there.
  const all = [...here, ...computer]
  const selected = openRating(all, here, picked)
  const tiles = useMemo(() => tilesFor(here, puzzles.rating), [here, puzzles])
  const times = useMemo(() => {
    // Lichess says which days you played before the games kept here begin.
    const oldest = Math.min(...games.filter((g) => g.source === 'lichess').map((g) => g.endedAt))
    const before = online.flatMap((p) => p.points.filter((point) => point.at < oldest).map((point) => point.at))
    return [...games.map((g) => g.endedAt), ...before, ...puzzleTimes(puzzles)]
  }, [games, online, puzzles])

  const open = async (game: MyGame, review?: CachedReview) => {
    await openMyGame(game, review)
    onOpenAnalysis()
  }
  const [loadOpen, setLoadOpen] = useState(false)
  const loadGame = () => setLoadOpen(true)
  // Phones: Load a game is the tab bar's button on this page (TabBar.tsx).
  useEffect(() => {
    window.addEventListener(LOAD_GAME_EVENT, loadGame)
    return () => window.removeEventListener(LOAD_GAME_EVENT, loadGame)
  }, [])
  // On the card you share: never Chess.com's, which your public profile doesn't show either.
  const ratings = tiles.flatMap((t) => (t.rating == null || t.chesscom ? [] : [{ label: t.label, rating: t.rating }]))
  const importError = Object.values(errors).find(Boolean)
  const none = games.length === 0 && !loading && !busy

  const pick = (id: string) => {
    setPicked(id)
    navigate('/profile/stats')
  }
  const close = () => goBack('/profile')
  const recent = small ? 2 : 4

  const bringIn = (
    <section className="home-card accent-card hero-card" aria-labelledby="games-hero">
      <h2 id="games-hero">Bring in your games</h2>
      <p>Add your Chess.com or Lichess username and your recent games show up here, ready to review.</p>
      <UsernameForm key={importError ?? ''} error={importError} onSaved={(site, name) => updateSettings(site === 'chesscom' ? { chesscomUser: name } : { lichessUser: name })} />
    </section>
  )

  const stats = view === 'stats' && (
    <RatingStats perfs={all} puzzles={puzzles} selected={selected} onPick={setPicked} user={users.lichess} reviews={reviews} phone={phone} tab={statTab} onTab={setStatTab} onClose={close} />
  )

  const loadDialog = <OpenGameDialog open={loadOpen} onClose={() => setLoadOpen(false)} settings={settings} updateSettings={updateSettings} onOpenAnalysis={onOpenAnalysis} />

  // Every game and your friends are pages of their own, with a way back here.
  if (view === 'games' || view === 'friends')
    return (
      <div className="home-page">
        <PageHeader phoneOnly back="/profile" phoneTitle={VIEW_TITLE[view]} phoneSub={view === 'games' && games.length ? `${games.length} games` : undefined} />
        <main className={`profile games-page pf-page ${view === 'games' ? 'profile-games-full' : ''}`}>
          {!phone && <BackLink />}
          {view === 'games' ? (
            none ? (
              bringIn
            ) : (
              <GamesCard games={games} reviews={reviews} busy={busy} phone={phone} error={importError} onOpen={(g, r) => void open(g, r)} />
            )
          ) : (
            <FriendsPanel onOpenAnalysis={onOpenAnalysis} />
          )}
        </main>
        {loadDialog}
      </div>
    )

  return (
    <div className="home-page">
      <main className="profile games-page">
        <ProfileCard users={users} phone={phone} ratings={ratings} onLinked={onOpenSettings} />
        {stats || (
          <>
            <RatingTiles tiles={tiles} picked={selected} pending={busy || ratingsLoading} onPick={pick} />
            {small && (
              <PillTabs
                label="Show"
                value={front}
                options={[
                  ['overview', 'Overview'],
                  ['play', 'Play style'],
                ]}
                onChange={setFront}
              />
            )}
            <div className="pf-cols">
              {(!small || front === 'overview') && (
                <div className="profile-main">
                  {none ? (
                    bringIn
                  ) : (
                    <section className="home-card games-card" aria-labelledby="my-games">
                      {/* Home's own list. */}
                      {busy ? <HomeGamesSkeleton recent={recent} /> : <HomeGames games={games} reviews={reviews} error={importError} onOpen={(g, r) => void open(g, r)} recent={recent} />}
                    </section>
                  )}
                  <FriendsCard />
                </div>
              )}
              {(!small || front === 'play') && (
                <div className="profile-main">
                  <HowYouPlay games={games} reviews={reviews} active={active && !busy} />
                  <YourOpenings games={games} />
                </div>
              )}
            </div>
            {(!small || front === 'overview') && <ActivityCard times={times} streak={Math.max(1, visitStreak(puzzles, localDayNumber(new Date())))} />}
          </>
        )}
      </main>
      {loadDialog}
    </div>
  )
}

/** The rating whose stats show: the one picked, while it's there, else the one played most that has a line, else puzzles. */
export function openRating(all: Perf[], rated: Perf[], picked: string | null): string {
  if (picked === PUZZLES || all.some((p) => p.id === picked)) return picked!
  const some = rated.filter((p) => p.rating != null)
  return (some.find((p) => p.points.length > 1) ?? some[0])?.id ?? PUZZLES
}

/** A rating opened, yours or someone's (`theirs`): its line, and its stats; the others are a tab away. */
export function RatingStats({
  perfs,
  puzzles,
  selected,
  onPick,
  user,
  reviews,
  phone,
  tab,
  onTab,
  onClose,
  theirs,
}: {
  perfs: Perf[]
  puzzles: PuzzleProgress | null
  selected: string
  onPick: (id: string) => void
  /** On Lichess. */
  user: string
  reviews: Record<string, CachedReview>
  phone: boolean
  tab: string
  onTab: (id: string) => void
  onClose: () => void
  theirs?: boolean
}) {
  const shown = perfs.find((p) => p.id === selected)
  const totals = useLichessTotals(user, shown?.source === 'lichess' ? shown.id.split(':')[1] : null, theirs)
  const puzzleLine = useMemo(() => (puzzles ? puzzlePoints(puzzles) : []), [puzzles])
  const line = useTheirLine(theirs ? shown : undefined, user)
  const tabs = [...perfs.map((p) => [p.id, p.label] as const), ...(puzzles ? [[PUZZLES, 'Puzzles'] as const] : [])]
  const solving = selected === PUZZLES && puzzles
  return (
    <>
      {tabs.length > 1 && <PillTabs className="pf-stats-tabs" label="Rating" value={selected} options={tabs} onChange={onPick} />}
      {/* One card for whichever is picked, so its line moves from one rating's to the next's. */}
      {solving ? (
        <RatingCard label="Puzzle" rating={Math.round(puzzles.rating)} points={puzzleLine} theirs={theirs} onClose={onClose} />
      ) : (
        shown?.rating != null && <RatingCard label={shown.label} rating={shown.rating} points={line.points ?? shown.points} highest={totals?.highest?.rating} theirs={theirs} waiting={line.waiting} onClose={onClose} />
      )}
      {solving ? (
        phone ? (
          <StatTabs label="Puzzle stats" tabs={puzzleStatTabs(puzzles, theirs)} value={tab} onChange={onTab} />
        ) : (
          <PuzzleStats progress={puzzles} hideCard theirs={theirs} />
        )
      ) : shown ? (
        <PerfStatsView key={shown.id} perf={shown} totals={totals} user={user} reviews={reviews} onClose={onClose} phone={phone} tab={tab} onTab={onTab} theirs={theirs} />
      ) : (
        <StatsSkeleton />
      )}
    </>
  )
}

/** Few of a rating's games are in the list kept of the latest at any speed. */
const isFew = (perf: Perf) => perf.source === 'lichess' && perf.games.length < Math.min(SPEED_GAMES, perf.total ?? 0)

/**
 * Someone else's rating line. Lichess often has an empty history for a visitor who isn't connected there; then it's drawn
 * from their latest games at that speed, which its stats ask for too.
 */
function useTheirLine(perf: Perf | undefined, user: string): { points?: Perf['points']; waiting: boolean } {
  const speed = perf && isFew(perf) ? perf.id.split(':')[1] : null
  const [got, setGot] = useState<{ speed: string; games: MyGame[] } | null>(null)
  useEffect(() => {
    if (!speed) return
    let live = true
    const done = (games: MyGame[]) => live && setGot({ speed, games })
    speedGames(user, speed).then(done, () => done([]))
    return () => {
      live = false
    }
  }, [speed, user])
  const games = got?.speed === speed ? got?.games : undefined
  const points = useMemo(() => {
    if (!perf || !games) return undefined
    const first = perf.points[0]?.at ?? Infinity
    return [...ratingPoints(games).filter((p) => p.at < first), ...perf.points]
  }, [perf, games])
  return { points, waiting: Boolean(speed && !games && perf!.points.length < 2) }
}

/** The way back to the profile from the pages it opens, on a wide screen (a phone's bar has Back). */
export const BackLink = ({ to = '/profile', label = 'Profile' }: { to?: string; label?: string }) => (
  <Link to={to} className="pf-back">
    <NavIcon name="back" />
    {label}
  </Link>
)

/** You, at the head of the page: your accounts, and the ways to edit, share and set up. Who sees your profile is in Settings → Privacy. */
function ProfileCard({ users, phone, ratings, onLinked }: { users: { chesscom: string; lichess: string }; phone: boolean; ratings: { label: string; rating: number }[]; onLinked: () => void }) {
  const { status, account, username } = useAccount()
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)
  const signedIn = status === 'signed-in' && account
  const name = username ?? (signedIn ? account.name : status === 'loading' ? 'Signing in…' : 'Guest')
  return (
    <section className="pf-card" aria-label="You">
      <div className="profile-who">
        <span className={`user-avatar profile-avatar ${signedIn || status === 'loading' ? '' : 'guest'}`} aria-hidden>
          <AvatarFace account={account} />
        </span>
        <div className="profile-name">
          <h1>{name}</h1>
          {status === 'guest' && <p>Your games and puzzles on this device</p>}
          <p className="pf-sites">
            {(['lichess', 'chesscom'] as const).map((s) =>
              users[s].trim() ? (
                <button key={s} className="link-btn profile-site" onClick={onLinked} title="Change">
                  {SOURCE_LABEL[s]} <b>{users[s]}</b>
                </button>
              ) : (
                <button key={s} className="link-btn profile-site" onClick={onLinked}>
                  Add {SOURCE_LABEL[s]}
                </button>
              ),
            )}
          </p>
        </div>
        {phone && (
          <Link to="/settings" className="btn line-btn round" aria-label="Settings" title="Settings">
            <Gear />
          </Link>
        )}
        {/* Signing in, the same buttons are there, so nothing moves when you are. */}
        <div className="pf-actions">
          {status !== 'guest' ? (
            <button className="btn line-btn" disabled={!signedIn} onClick={() => setEditing(true)}>
              <PencilIcon />
              Edit profile
            </button>
          ) : (
            ACCOUNTS_ENABLED && (
              <>
                <button className="btn primary" onClick={() => openAccountPage('signup')}>
                  Sign up
                </button>
                <button className="btn ghost" onClick={() => openAccountPage('login')}>
                  Log in
                </button>
              </>
            )
          )}
          {(username || status === 'loading') && <ShareProfileButton username={username ?? ''} ratings={ratings} onError={setError} />}
          {!phone && (
            <Link to="/settings" className="btn line-btn">
              <Gear />
              Settings
            </Link>
          )}
        </div>
      </div>
      {error && <p className="form-error">{error}</p>}
      {editing && (
        <WindowDialog title="Edit profile" onClose={() => setEditing(false)}>
          <ProfileRows />
        </WindowDialog>
      )}
    </section>
  )
}

/**
 * One rating's stats: how your games went, highlights, who you played, and what your reviews say. Over every game where
 * Lichess counts them (`totals`); the rest is read from your latest ones, and says so.
 */
function PerfStatsView({
  perf: kept,
  totals,
  user,
  reviews,
  onClose,
  phone,
  tab,
  onTab,
  theirs,
}: {
  perf: Perf
  totals: PerfTotals | null
  user: string
  reviews: Record<string, CachedReview>
  onClose: () => void
  phone: boolean
  /** On a phone, the highlights and the rest are tabs: the one open, kept from rating to rating. */
  tab: string
  onTab: (id: string) => void
  theirs?: boolean
}) {
  // Few of its games are kept here, so its latest ones are fetched. The ones from last time show meanwhile; without any,
  // there's a short wait, so the numbers don't change as you read them, and then the few there are.
  const speed = kept.id.split(':')[1]
  const few = isFew(kept)
  const [more, setMore] = useState<MyGame[] | null>(() => (few ? speedGamesNow(user, speed) : null))
  const [waited, setWaited] = useState(false)
  const waiting = few && !(more && totals) && !waited
  useEffect(() => {
    if (!few) return
    let live = true
    const enough = setTimeout(() => setWaited(true), STATS_WAIT_MS)
    speedGames(user, speed)
      .then((games) => live && setMore(games))
      .catch(() => live && setWaited(true))
    return () => {
      live = false
      clearTimeout(enough)
    }
  }, [few, user, speed])
  const perf = useMemo(() => (more && more.length > kept.games.length ? { ...kept, games: more } : kept), [kept, more])
  const stats = useMemo(() => withTotals(perfStats(perf), totals), [perf, totals])
  const reviewed = useMemo(() => reviewedOf(perf.games, reviews), [perf, reviews])
  const [side, setSide] = useState<'all' | Color>('all')
  // Said beside what's read from some of your games only.
  const last = (perf.total ?? 0) > perf.games.length ? `last ${perf.games.length} games` : null
  const r = stats.results[side]
  const rated = perf.rating != null
  return (
    <>
      {waiting && <StatsSkeleton />}
      {!waiting && (perf.games.length > 0 || totals) && (
        <>
          <section className="home-card profile-stat-card" aria-labelledby="results-head">
            <header className="profile-stat-head">
              <h2 id="results-head">Results</h2>
              {last && !(side === 'all' && totals) && <small className="pf-last">{last}</small>}
              {perf.games.length > 0 && (
                <PillTabs
                  label="Side"
                  value={side}
                  options={[
                    ['all', 'All games'],
                    ['white', 'As White'],
                    ['black', 'As Black'],
                  ]}
                  onChange={setSide}
                />
              )}
              {/* Games with no rating have no card above to close. */}
              {!rated && <CloseStats onClose={onClose} />}
            </header>
            <ResultsRow r={r} />
          </section>
          {phone ? (
            <StatTabs
              label="More stats"
              value={tab}
              onChange={onTab}
              tabs={[
                ['highlights', 'Highlights', <Highlights perf={perf} stats={stats} />],
                ['opponents', 'Opponents', <Opponents stats={stats} last={last} all={Boolean(totals)} average />],
                ...(perf.games.length ? [...(theirs && !reviewed.length ? [] : [['accuracy', 'Accuracy', <ReviewAccuracy perf={perf} reviewed={reviewed} count theirs={theirs} />] as const]), ['openings', 'Openings', <Openings perf={perf} />] as const] : []),
              ]}
            />
          ) : (
            <>
              <div className="profile-stat-pair">
                <section className="home-card profile-stat-card" aria-labelledby="highlights-head">
                  <h2 id="highlights-head">Highlights</h2>
                  <Highlights perf={perf} stats={stats} />
                </section>
                <section className="home-card profile-stat-card" aria-labelledby="opponents-head">
                  <h2 id="opponents-head">{perf.source === 'rookahead' ? 'Average level' : 'Average opponent'}</h2>
                  <Opponents stats={stats} last={last} all={Boolean(totals)} />
                </section>
              </div>
              {perf.games.length > 0 && (
                <section className="home-card profile-stat-card" aria-labelledby="reviews-head">
                  <header className="profile-stat-head">
                    <h2 id="reviews-head">{!theirs ? 'From your reviews' : reviewed.length ? 'Accuracy and openings' : 'Openings'}</h2>
                    {(!theirs || reviewed.length > 0) && <small>{reviewedCount(perf, reviewed, theirs)}</small>}
                  </header>
                  {(!theirs || reviewed.length > 0) && <ReviewAccuracy perf={perf} reviewed={reviewed} theirs={theirs} />}
                  <Openings perf={perf} />
                </section>
              )}
            </>
          )}
        </>
      )}
    </>
  )
}

/** Games, wins, draws and losses, each with its share, over one bar. */
function ResultsRow({ r }: { r: Results }) {
  return (
    <div className="profile-results">
      <p className="profile-results-nums">
        <span>
          <b>{r.games.toLocaleString('en')}</b>
          <small>{r.games === 1 ? 'game' : 'games'}</small>
        </span>
        <span className="result-dot win">
          <b>{r.won.toLocaleString('en')}</b>
          <small>won · {pct(r.won, r.games)}</small>
        </span>
        <span className="result-dot">
          <b>{r.drawn.toLocaleString('en')}</b>
          <small>drawn · {pct(r.drawn, r.games)}</small>
        </span>
        <span className="result-dot loss">
          <b>{r.lost.toLocaleString('en')}</b>
          <small>lost · {pct(r.lost, r.games)}</small>
        </span>
      </p>
      <span className="result-bar profile-results-bar" aria-hidden>
        {r.won > 0 && <i className="win" style={{ flexGrow: r.won }} />}
        {r.drawn > 0 && <i className="draw" style={{ flexGrow: r.drawn }} />}
        {r.lost > 0 && <i className="loss" style={{ flexGrow: r.lost }} />}
      </span>
    </div>
  )
}

type Stats = ReturnType<typeof perfStats>

function Highlights({ perf, stats }: { perf: Perf; stats: Stats }) {
  const rated = perf.rating != null
  return (
    <ul className="stat-rows">
      {rated && stats.highest && (
        <li>
          <span>Highest rating</span>
          <b>{stats.highest.rating}</b>
          <small>{day(stats.highest.at)}</small>
        </li>
      )}
      {rated && stats.lowest && (
        <li>
          <span>Lowest rating</span>
          <b>{stats.lowest.rating}</b>
          <small>{day(stats.lowest.at)}</small>
        </li>
      )}
      <li>
        <span>Best win</span>
        <b>{stats.bestWin ? stats.bestWin.rating : '–'}</b>
        <small>{stats.bestWin?.name}</small>
      </li>
      <li>
        <span>Longest win streak</span>
        <b>{stats.winStreak}</b>
        <small />
      </li>
      <li>
        <span>Longest losing streak</span>
        <b>{stats.lossStreak}</b>
        <small />
      </li>
    </ul>
  )
}

/** How strong the players you met were. `all`: the first is over every game. `average`: with no heading to say so. */
function Opponents({ stats, last, all, average = false }: { stats: Stats; last: string | null; all: boolean; average?: boolean }) {
  return (
    <ul className="stat-rows two">
      {(['all', 'win', 'draw', 'loss'] as const).map((k) => (
        <li key={k}>
          <span>
            {k === 'all' ? (average ? 'Average' : 'All games') : k === 'win' ? 'In wins' : k === 'draw' ? 'In draws' : 'In losses'}
            {last && !(k === 'all' && all) && <small> · {last}</small>}
          </span>
          <b>{stats.opponents[k] ?? '–'}</b>
        </li>
      ))}
    </ul>
  )
}

const reviewedCount = (perf: Perf, reviewed: Reviewed[], theirs = false) => `${reviewed.length} of ${(perf.total ?? 0) > perf.games.length ? `${theirs ? 'the' : 'your'} last ${perf.games.length}` : perf.games.length} reviewed`

/** Your accuracy in a rating's games, from your reviews of them, and by phase. `count`: says how many those are. Someone else's reviews aren't sent, only how accurate they were: no phases. */
function ReviewAccuracy({ perf, reviewed, count = false, theirs }: { perf: Perf; reviewed: Reviewed[]; count?: boolean; theirs?: boolean }) {
  const accuracy = averageAccuracy(reviewed)
  const latest = useMemo(() => reviewed.slice(0, PHASE_GAMES), [reviewed])
  const phases = usePhases(latest, !theirs)
  if (!reviewed.length) return <p className="profile-stat-empty">Review a few of these games and your accuracy shows here, by phase of the game.</p>
  return (
    <>
      <div className="profile-phases">
        <span>
          <small>Accuracy</small>
          <b>{accuracy != null ? accuracy.toFixed(1) : '–'}</b>
        </span>
        {!theirs && PHASES.map((p) => (
          <span key={p}>
            <small>{PHASE_LABEL[p]}</small>
            <b>{phases === undefined ? <Skel w="40px" h="18px" /> : (phases.accuracy[p]?.toFixed(1) ?? '–')}</b>
          </span>
        ))}
      </div>
      {count && <p className="stat-tabs-note">{reviewedCount(perf, reviewed, theirs)}</p>}
    </>
  )
}

/** The openings you play most in a rating's games, and how often you win with them. */
function Openings({ perf }: { perf: Perf }) {
  const openings = useMemo(() => byOpening(perf.games, 5), [perf])
  if (!openings.length) return null
  return (
    <table className="profile-openings">
      <thead>
        <tr>
          <th>Opening</th>
          <th>Games</th>
          <th>Win rate</th>
        </tr>
      </thead>
      <tbody>
        {openings.map((o) => (
          <tr key={o.key}>
            <td title={o.label}>
              <span className="pf-opening">
                <span>{o.label}</span>
                <small>as {o.color === 'white' ? 'White' : 'Black'}</small>
              </span>
            </td>
            <td>{o.games}</td>
            <td>{pct(o.won, o.games)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function StatsSkeleton() {
  return (
    <section className="home-card profile-stat-card skel-group" aria-busy aria-label="Loading your stats">
      <Skel w="90px" h="18px" />
      <Skel w="60%" h="44px" />
      <Skel w="100%" h="8px" />
    </section>
  )
}

/** Every game in one list, newest first and grouped by day, in Home's rows; chips to narrow it. */
export function GamesCard({
  title = 'Games',
  theirs,
  games,
  reviews,
  busy,
  phone,
  error,
  onOpen,
}: {
  title?: string
  /** Someone else's: nothing about reviewing them, and no Where from. */
  theirs?: boolean
  games: MyGame[]
  reviews: Record<string, CachedReview>
  busy: boolean
  phone: boolean
  error?: string
  onOpen: (game: MyGame, review?: CachedReview) => void
}) {
  const [show, setShow] = useState<Show>('all')
  const [source, setSource] = useState<SourceFilter>('all')
  const pageSize = phone ? PHONE_PAGE : PAGE
  const [shown, setShown] = useState(pageSize)
  const narrowed = useMemo(() => games.filter((g) => source === 'all' || g.source === source), [games, source])
  const filtered = useMemo(() => narrowed.filter((g) => matches(g, show, reviews)), [narrowed, show, reviews])
  // Filtered, a day's heading counts the games that match, and leaves out a rating the other games moved too.
  const narrow = show !== 'all' || source !== 'all'
  // In the list's deps: left open overnight, Today has become Yesterday.
  const today = new Date().toDateString()
  const days = useMemo(
    () => gameDays(filtered.slice(0, shown), narrow ? filtered : games).map((d) => (narrow ? { ...d, rating: null } : d)),
    [filtered, shown, games, narrow, today],
  )
  const count = (s: Show) => narrowed.filter((g) => matches(g, s, reviews)).length
  const sources = (['lichess', 'chesscom', 'rookahead'] as const).filter((s) => games.some((g) => g.source === s))
  const reset = () => setShown(pageSize)

  const chip = (id: Show, label: string) => (
    <button
      key={id}
      role="radio"
      aria-checked={show === id}
      className={`filter-chip ${id === 'all' || id === 'unreviewed' ? 'all' : id} ${show === id ? 'on' : ''}`}
      onClick={() => {
        setShow(id)
        reset()
      }}
    >
      {label}
      {id !== 'all' && !phone && <span className="filter-count">{count(id)}</span>}
    </button>
  )

  if (busy)
    return (
      <section className="home-card games-card skel-group" aria-busy aria-label="Loading your games">
        <header className="home-card-head games-toolbar">
          <span className="filter-chips">
            {(theirs ? [44, 74, 84, 76] : [44, 118, 74, 84, 76]).map((w, i) => (
              <Skel key={i} w={`${w}px`} h="30px" className="skel-pill" />
            ))}
          </span>
        </header>
        <GameDaysSkeleton rows={8} />
      </section>
    )

  return (
    <section className="home-card games-card" aria-labelledby="games-head">
      {/* Where from in a row of its own, so the chips' changing counts below never move it. */}
      <header className="home-card-head profile-games-head">
        <h2 id="games-head">{title}</h2>
        <span className="profile-games-count">{narrowed.length}</span>
        {sources.length > 1 && !theirs && (
          <PillTabs
            className="profile-games-where"
            label="Where from"
            value={source}
            options={(['all', ...sources] as const).map((s) => [s, s === 'all' ? 'Everywhere' : s === 'lichess' ? 'Online' : s === 'rookahead' ? 'Cassie' : SOURCE_LABEL[s]] as const)}
            onChange={(s) => {
              setSource(s)
              reset()
            }}
          />
        )}
      </header>
      <div className="home-card-head games-toolbar">
        <div className="filter-chips" role="radiogroup" aria-label="Show">
          {chip('all', 'All')}
          {!theirs && chip('unreviewed', phone ? 'To review' : 'Not reviewed')}
          {chip('win', phone ? 'Won' : 'Wins')}
          {chip('loss', phone ? 'Lost' : 'Losses')}
          {chip('draw', phone ? 'Drawn' : 'Draws')}
        </div>
      </div>
      {error && <p className="games-error">{error}</p>}
      {days.length ? (
        <GameDays days={days} reviews={reviews} onOpen={onOpen} theirs={theirs} />
      ) : (
        <div className="games-empty">
          <svg viewBox="0 0 24 24" aria-hidden>
            <path d="M4 5h16l-6 7.5V19l-4-2v-4.5z" />
          </svg>
          <p>
            <strong>{show === 'unreviewed' ? 'Every one of these games is reviewed' : 'No games match'}</strong>
            <span>Try another filter, or All.</span>
          </p>
        </div>
      )}
      {filtered.length > shown && (
        <button className="btn ghost games-older" onClick={() => setShown((n) => n + pageSize)}>
          Show older games
        </button>
      )}
    </section>
  )
}
