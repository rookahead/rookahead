import { useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { Badges } from '../components/BadgeMark'
import { Face } from '../components/DefaultFace'
import { messagesPath, NoLichessDialog, PartDialog } from '../components/Friends'
import { FriendStrip, TheirFriendCard } from '../components/FriendCards'
import { MenuButton } from '../components/GearMenu'
import { HomeGames, HomeGamesSkeleton } from '../components/HomeGames'
import { Link } from '../components/Link'
import { puzzleTimes } from '../components/PuzzleStats'
import { NavIcon } from '../components/NavIcons'
import { PageHeader } from '../components/PageHeader'
import { BLOCK, BUBBLE, DOTS, FLAG, PLUS, SHARE, SWORDS, TICK } from '../components/PeopleIcons'
import { ShareCardDialog } from '../components/ShareProfile'
import { Skel } from '../components/Skeleton'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { ACCOUNTS_ENABLED, openAccountPage, useAccount } from '../lib/account'
import { acceptFriend, requestFriend, useFriends } from '../lib/friends'
import type { MyGame } from '../lib/myGames'
import { askForFriend } from '../lib/onlineSetup'
import { SITE } from '../lib/pageMeta'
import { useFriendRatings, usePlayerPage, type Player } from '../lib/playerPage'
import { perfsFor } from '../lib/profile'
import { isPublic, profilePath, reportProfile, useVisibility, type ReportReason } from '../lib/publicProfile'
import { localDayNumber } from '../lib/puzzles'
import { visitStreak } from '../lib/puzzleStore'
import { playedHere } from '../lib/visits'
import { NOTE_MAX } from '../lib/reports'
import { goBack, navigate } from '../lib/router'
import { writeSession } from '../lib/session'
import { ActivityCard, RatingTiles, tilesFor } from './profile/Dashboard'
import { GamesList } from './profile/MyGames'
import { BackLink, openRating, RatingStats } from './Profile'

const JOINED = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric' })
/** The rating whose stats were opened, so a refresh there shows it again. */
const PICKED_KEY = 'rookahead.player.rating'
/** Weeks of activity: the card is as wide as a phone's on any screen. */
const WEEKS = 12

/**
 * Someone's profile (rookahead.com/@name): who they are, their ratings, games, activity and friends, as your own page
 * shows yours. Their games and friends have pages of their own. Nothing from Chess.com. Private, only their friends (and
 * they) get it; its owner sees it as others do, with the way back to their own.
 */
export function PublicProfilePage({ name, view, onOpenAnalysis }: { name: string; view: 'front' | 'games' | 'stats' | 'friends'; onOpenAnalysis: () => void }) {
  const { player, games, perfs, waiting } = usePlayerPage(name)
  const { username } = useAccount()
  const phone = useMediaQuery('(max-width: 1140px)')
  const small = useMediaQuery('(max-width: 720px)')
  const [reporting, setReporting] = useState(false)
  const [picked, setPickedNow] = useState(() => sessionStorage.getItem(PICKED_KEY))
  const [statTab, setStatTab] = useState('highlights')
  const friends = useFriendRatings(player)
  const puzzles = player ? player.puzzles : null
  // What they did here, not every day they came: only friends see when they were last here.
  const times = useMemo(() => [...playedHere(games), ...(puzzles ? puzzleTimes(puzzles) : [])], [games, puzzles])
  const computer = useMemo(() => perfsFor(games, 'rookahead'), [games])

  if (player === null || player === false)
    return (
      <div className="home-page">
        <PageHeader phoneOnly />
        <main className="profile player-page">
          <section className="home-card player-missing">
            <h1>{player === null ? 'No profile here' : 'Couldn’t load this profile'}</h1>
            <p>{player === null ? `@${name} is private, or there’s no player by that name.` : 'Check your connection and try again.'}</p>
            <Link to="/" className="btn primary">
              Go to Rookahead
            </Link>
          </section>
        </main>
      </div>
    )

  const shownName = player?.username ?? name
  const home = profilePath(shownName)
  const open = (g: MyGame) => {
    writeSession({ pgn: g.pgn, orientation: g.color, currentPly: 0, evals: {}, watching: true })
    onOpenAnalysis()
  }

  if (view === 'games' || view === 'friends') {
    const title = `${shownName}’s ${view}`
    const count = view === 'friends' && player ? player.friends.length : 0
    return (
      <div className="home-page">
        <PageHeader phoneOnly back={home} phoneTitle={title} phoneSub={count ? `${count} ${count === 1 ? 'friend' : 'friends'}` : undefined} />
        <main className={`profile games-page pf-page ${view === 'games' ? 'my-games' : ''}`}>
          {!phone && view === 'friends' && <BackLink to={home} label={shownName} />}
          {!phone && view === 'games' && (
            <div className="my-games-top">
              <h1>
                <Link to={home}>{shownName}’s</Link> games
              </h1>
            </div>
          )}
          {view === 'games' ? (
            <GamesList theirs games={games} reviews={player?.reviews ?? {}} busy={!player || waiting} phone={phone} onOpen={open} />
          ) : (
            player && <AllFriends player={player} title={phone ? undefined : title} />
          )}
        </main>
      </div>
    )
  }

  const tiles = tilesFor(perfs, puzzles?.rating ?? null)
  const all = [...perfs, ...computer]
  const selected = openRating(all, perfs, puzzles || picked !== 'puzzles' ? picked : null)
  const pick = (id: string) => {
    setPickedNow(id)
    sessionStorage.setItem(PICKED_KEY, id)
  }
  const recent = small ? 2 : 4
  const busy = !player || (waiting && !games.length)
  const strip = player && (
    <FriendStrip
      count={player.friends.length}
      all={
        player.friends.length > friends.length && (
          <Link to={`${home}/friends`} className="link-btn see-all">
            All ›
          </Link>
        )
      }
      none="No friends to show yet"
      cards={friends.length}
    >
      {friends.map((f) => (
        <li key={f.username}>
          <TheirFriendCard friend={f} />
        </li>
      ))}
    </FriendStrip>
  )
  return (
    <div className="home-page">
      <main className="profile games-page player-page">
        <PlayerHead name={shownName} player={player} own={username?.toLowerCase() === shownName.toLowerCase()} ratings={tiles.flatMap((t) => (t.rating == null ? [] : [{ label: t.label, rating: t.rating }]))} onReport={() => setReporting(true)} />
        {view === 'stats' ? (
          <RatingStats
            theirs
            perfs={all}
            puzzles={puzzles}
            // Nothing to show until it's known which there are.
            selected={!player || (waiting && selected === 'puzzles' && picked !== 'puzzles') ? '' : selected}
            onPick={pick}
            user={player?.lichess ?? ''}
            reviews={player?.reviews ?? {}}
            phone={phone}
            tab={statTab}
            onTab={setStatTab}
            onClose={() => goBack(home)}
          />
        ) : (
          <>
            <RatingTiles
              tiles={tiles}
              picked={selected}
              pending={waiting}
              onPick={(id) => {
                // Before the page changes: the card picked is the one that grows.
                flushSync(() => pick(id))
                navigate(`${home}/stats`)
              }}
            />
            <div className="pf-cols">
              <div className="profile-main">
                <section className="home-card games-card" aria-labelledby="my-games">
                  {busy ? <HomeGamesSkeleton recent={recent} /> : games.length ? <HomeGames games={games} reviews={player.reviews} onOpen={open} recent={recent} theirs={`${home}/games`} /> : <NoGames />}
                </section>
                {/* In one column, before the activity. */}
                {small && strip}
              </div>
              <div className="profile-main">
                <ActivityCard times={times} streak={puzzles ? visitStreak(puzzles, localDayNumber(new Date())) : 0} weeks={WEEKS} />
              </div>
            </div>
            {!small && strip}
          </>
        )}
      </main>
      {reporting && <ReportProfileDialog username={shownName} onClose={() => setReporting(false)} />}
    </div>
  )
}

const NoGames = () => (
  <>
    <header className="home-card-head">
      <h2 id="my-games">Recent games</h2>
    </header>
    <p className="pf-days-line">No games yet</p>
  </>
)

/** Who they are, then what you can do: be friends, play them, write to them, and behind the dots share, block or report. On a phone it's centred, with Back at the left. */
function PlayerHead({ name, player, own, ratings, onReport }: { name: string; player: Player | undefined; own: boolean; ratings: { label: string; rating: number }[]; onReport: () => void }) {
  const phone = useMediaQuery('(max-width: 1140px)')
  const signedIn = useAccount().status === 'signed-in'
  const [sharing, setSharing] = useState(false)
  const [blocking, setBlocking] = useState(false)
  // Private, its link and card open nothing for anyone else.
  const rows = [
    ...(player?.isPublic ? [{ label: 'Share', icon: SHARE, onClick: () => setSharing(true) }] : []),
    ...(!own && signedIn && player ? [{ label: 'Block', icon: BLOCK, onClick: () => setBlocking(true) }] : []),
    ...(own ? [] : [{ label: 'Report', icon: FLAG, onClick: onReport }]),
  ]
  return (
    <section className="pf-card player-head" aria-label={name}>
      <div className="profile-who">
        {phone && (
          <button className="btn line-btn round player-back" onClick={() => goBack('/')} aria-label="Back">
            <NavIcon name="back" />
          </button>
        )}
        <span className="user-avatar profile-avatar" aria-hidden>
          {player && <Face url={player.avatarUrl} name={player.username} />}
        </span>
        <div className="profile-name">
          <h1>{name}</h1>
          <p className="pf-sites">
            {player ? (
              <>
                {player.lichess && (
                  <a className="link-btn profile-site" href={`https://lichess.org/@/${player.lichess}`} target="_blank" rel="noreferrer">
                    Lichess <b>{player.lichess}</b>
                  </a>
                )}
                <span className="profile-site">Joined {JOINED.format(player.joined)}</span>
              </>
            ) : (
              <Skel w="160px" h="15px" />
            )}
          </p>
        </div>
        {player && <Badges badges={player.badges} />}
        {rows.length > 0 && <MenuButton className={phone ? 'btn line-btn round player-dots' : 'icon-btn player-dots'} name="More" icon={DOTS} rows={rows} />}
        {own ? <OwnLine /> : <PlayerActions name={name} player={player} />}
      </div>
      {sharing && player && <ShareCardDialog card={{ username: player.username, avatarUrl: player.avatarUrl, ratings, url: `${SITE}${profilePath(player.username)}` }} onClose={() => setSharing(false)} />}
      {/* Their page is gone for you too: to Friends. */}
      {blocking && <PartDialog kind="block" name={name} onDone={() => navigate('/friends', { replace: true })} onClose={() => setBlocking(false)} />}
    </section>
  )
}

/** On your own: who sees it, and the way back to yours. */
function OwnLine() {
  const visibility = useVisibility()
  return (
    <p className="player-own">
      {visibility === null || isPublic(visibility) ? 'This is how others see your profile.' : 'Only your friends can see your profile now.'}
      <Link to="/profile" className="link-btn">
        Your profile
      </Link>
    </p>
  )
}

/** Add friend (or where that stands) and Challenge; once you're friends, Challenge and Message. */
function PlayerActions({ name, player }: { name: string; player: Player | undefined }) {
  const { status } = useAccount()
  const { friends, loaded } = useFriends()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [asking, setAsking] = useState(false)
  const f = friends.find((x) => x.username.toLowerCase() === name.toLowerCase())
  const isFriend = f?.status === 'accepted'
  // Not known yet whether you're friends: the buttons wait, so none turns into another.
  const waiting = !player || status === 'loading' || (status === 'signed-in' && !loaded)
  const add = async () => {
    if (status !== 'signed-in') return openAccountPage('signup')
    setBusy(true)
    setError(null)
    if (f) {
      if (!(await acceptFriend(f.id))) setError('Couldn’t accept it. Check your connection and try again.')
    } else {
      const r = await requestFriend(name)
      if (r === 'busy') setError('You’ve sent a lot of requests this hour. Try again later.')
      else if (r !== 'sent' && r !== 'accepted' && r !== 'already') setError('Couldn’t send the request. Check your connection and try again.')
    }
    setBusy(false)
  }
  const challenge = () => {
    if (!player) return
    if (!isFriend && !player.lichess) return setAsking(true)
    askForFriend(isFriend ? { mate: f!.username } : { friend: player.lichess! })
    navigate('/play/friend')
  }
  return (
    <>
      <div className="pf-actions">
        {waiting ? (
          <>
            <Skel w="100%" h="46px" />
            <Skel w="100%" h="46px" />
          </>
        ) : (
          <>
            {!isFriend && ACCOUNTS_ENABLED && (
              <button className="btn accent-btn" disabled={busy || Boolean(f && !f.incoming)} onClick={() => void add()}>
                {f ? TICK : PLUS}
                {!f ? 'Add friend' : f.incoming ? 'Accept request' : 'Request sent'}
              </button>
            )}
            {/* Online games are Lichess's: a friend without an account there can be asked to connect one. */}
            {(player.lichess || isFriend) && (
              <button className={`btn ${isFriend ? 'accent-btn' : 'line-btn'}`} onClick={challenge}>
                {SWORDS}
                Challenge
              </button>
            )}
            {isFriend && (
              <button className="btn line-btn" onClick={() => navigate(messagesPath(name))}>
                {BUBBLE}
                Message
              </button>
            )}
          </>
        )}
      </div>
      {error && <p className="form-error player-own">{error}</p>}
      {asking && player && <NoLichessDialog name={player.username} onAsk={() => navigate(messagesPath(player.username))} onClose={() => setAsking(false)} />}
    </>
  )
}

/** All of them, on a page of their own. */
function AllFriends({ player, title }: { player: Player; /** None on a phone: the bar says it. */ title?: string }) {
  if (!player.friends.length) return <p className="home-card friend-none">No friends to show yet</p>
  return (
    <section className="friend-strip">
      {title && (
        <header className="lstrip-head">
          <h2>{title}</h2>
          <span className="friend-count">{player.friends.length}</span>
        </header>
      )}
      <ul className="friend-grid">
        {player.friends.map((f) => (
          <li key={f.username}>
            <TheirFriendCard friend={f} />
          </li>
        ))}
      </ul>
    </section>
  )
}

const REASONS: [ReportReason, string][] = [
  ['name', 'Username'],
  ['photo', 'Photo'],
  ['other', 'Something else'],
]

/** "Report this profile": what's wrong in one tap, a note if they like, then a thank-you. */
function ReportProfileDialog({ username, onClose }: { username: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [reason, setReason] = useState<ReportReason | null>(null)
  const [note, setNote] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)

  useEffect(() => {
    dialog.current?.showModal()
  }, [])

  const close = () => dialog.current?.close()
  const send = async () => {
    if (!reason || sending) return
    setSending(true)
    setError(null)
    const problem = await reportProfile(username, reason, note)
    setSending(false)
    if (problem) setError(problem)
    else setSent(true)
  }

  return (
    <dialog
      ref={dialog}
      className="dialog confirm-dialog report-dialog"
      onClose={() => {
        // Unmount once the closing fade (0.16s in index.css) has played.
        setTimeout(onClose, 160)
        requestAnimationFrame(() => (document.activeElement as HTMLElement | null)?.blur())
      }}
      onClick={(e) => {
        if (e.target === dialog.current) close()
      }}
    >
      <div className="dialog-inner">
        <header className="dialog-header">
          <h2>{sent ? 'Thanks for the report' : `Report ${username}`}</h2>
        </header>
        {sent ? (
          <>
            <p className="confirm-body">Every report gets read, and we’ll act on it if the profile breaks the rules.</p>
            <footer className="confirm-actions single">
              <button className="btn big primary" onClick={close} autoFocus>
                Done
              </button>
            </footer>
          </>
        ) : (
          <>
            <div className="report-body">
              <div className="filter-chips" role="radiogroup" aria-label="What’s wrong">
                {REASONS.map(([id, label]) => (
                  <button key={id} className={`filter-chip all ${reason === id ? 'on' : ''}`} role="radio" aria-checked={reason === id} onClick={() => setReason(id)}>
                    {label}
                  </button>
                ))}
              </div>
              <textarea
                className="input report-note"
                value={note}
                maxLength={NOTE_MAX}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Anything to add? (optional)"
                aria-label="Note"
                rows={3}
              />
              {error && <p className="form-error">{error}</p>}
            </div>
            <footer className="confirm-actions">
              <button className="btn big ghost" onClick={close}>
                Cancel
              </button>
              <button className="btn big primary" onClick={send} disabled={!reason || sending}>
                {sending ? 'Sending…' : 'Send report'}
              </button>
            </footer>
          </>
        )}
      </div>
    </dialog>
  )
}
