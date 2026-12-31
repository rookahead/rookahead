import { useEffect, useRef, useState } from 'react'
import { FeedPost, FeedSkeleton, useWantedPost } from '../components/FeedPost'
import { PeopleGuest, PersonFace } from '../components/Friends'
import { Link } from '../components/Link'
import { PageHeader } from '../components/PageHeader'
import { PillTabs } from '../components/PillTabs'
import { PostWindow } from '../components/PostWindow'
import { Skel } from '../components/Skeleton'
import { useMyGames } from '../hooks/useMyGames'
import { openAccountPage, useAccount } from '../lib/account'
import { askFeed, useFeed, type Whose } from '../lib/feed'
import { useThings } from '../lib/feedThings'
import { usePlayers } from '../lib/players'
import { profilePath } from '../lib/publicProfile'
import { navigate, usePathname } from '../lib/router'
import type { Settings } from '../lib/settings'
import { ranked } from '../lib/xp'
import { BlogPage, BlogPosts } from './Blog'
import { LeaderboardTab } from './Friends'

// The feed (/feed): what people chose to share, newest first, yours and your friends' or everyone's; beside it this week's
// first three. On a phone it's the first of the Community tab's three, with the leaderboard and
// the blog.

const PLUS = (
  <svg className="line" viewBox="0 0 24 24" aria-hidden>
    <path d="M12 5v14M5 12h14" />
  </svg>
)
const WHOSE: [Whose, string][] = [
  ['friends', 'Friends'],
  ['everyone', 'Global'],
]

interface Props {
  settings: Settings
  onOpenAnalysis: () => void
}

/** The feed's state, for the page and its Post button, which sits in the bar on a phone. */
function useFeedPage(settings: Settings, active = true) {
  const { status } = useAccount()
  const [whose, setWhose] = useState<Whose>('everyone')
  const feed = useFeed(whose, active)
  const { all: games, reviews } = useMyGames({ chesscom: settings.chesscomUser, lichess: settings.lichessUser }, active)
  const yours = useThings(games, reviews, settings.lichessUser, feed.shared, active)
  const [posting, setPosting] = useState(false)
  const guest = status === 'guest'
  const post = () => (guest ? openAccountPage('signup') : setPosting(true))
  return { whose, setWhose, ...feed, games, things: yours?.things ?? null, posting, setPosting, post, guest }
}
type FeedState = ReturnType<typeof useFeedPage>

const WhoseTabs = ({ whose, setWhose }: Pick<FeedState, 'whose' | 'setWhose'>) => <PillTabs className="fd-whose" label="Whose posts" value={whose} options={WHOSE} onChange={setWhose} />

/** The posts, more of them as you near the end. */
function Posts({ list, whose, guest, arrived, settings, onOpenAnalysis }: FeedState & Props) {
  const end = useRef<HTMLDivElement>(null)
  const more = !!list && list.more
  useWantedPost(list ? list.posts : null, more ? () => void askFeed(whose, true) : null)
  const last = list ? list.posts.at(-1)?.id : undefined
  useEffect(() => {
    if (!more || !end.current) return
    const watch = new IntersectionObserver(([e]) => e.isIntersecting && void askFeed(whose, true), { rootMargin: '900px' })
    watch.observe(end.current)
    return () => watch.disconnect()
    // Watched anew after each lot: the end may still be in view.
  }, [more, whose, last])
  if (whose === 'friends' && guest)
    return (
      <section className="home-card people-card">
        <PeopleGuest title="Your friends’ posts">Add your friends, and see what they share.</PeopleGuest>
      </section>
    )
  if (list === undefined) return <FeedSkeleton />
  if (list === false) return <p className="home-card friend-none">The feed didn’t load. Check your connection.</p>
  if (!list.posts.length) return <p className="home-card friend-none">{whose === 'friends' ? 'Nothing from your friends yet' : 'Nothing here yet'}</p>
  return (
    <div className="fd-list">
      {list.posts.map((p) => (
        <FeedPost key={p.id} post={p} theme={settings.boardTheme} arrived={p.id === arrived} onOpenAnalysis={onOpenAnalysis} />
      ))}
      {more && <div ref={end} aria-hidden />}
    </div>
  )
}

/** Everything you could post, in a window over the page. */
const Posting = ({ posting, setPosting, things, may, games, settings }: FeedState & Pick<Props, 'settings'>) =>
  posting && <PostWindow start="things" things={things} may={may} games={games} theme={settings.boardTheme} onShared={() => window.scrollTo({ top: 0, behavior: 'smooth' })} onClose={() => setPosting(false)} />

/** This week's first three, as on the leaderboard. */
function TopThree() {
  const list = usePlayers()
  const top = list ? ranked(list, 'week').filter((r) => r.place).slice(0, 3) : []
  if (list === false || (list && !top.length)) return null
  return (
    <section className="home-card fd-top">
      <header>
        <h2>This week</h2>
        <Link to="/leaderboard" className="link-btn see-all">
          Leaderboard ›
        </Link>
      </header>
      <ol className={list ? '' : 'skel-group'} aria-busy={!list}>
        {list
          ? top.map(({ player: p, place }) => (
              <li key={p.username}>
                <b>{place}</b>
                <Link to={profilePath(p.username)}>
                  <PersonFace name={p.username} url={p.avatarUrl} />
                  <strong>{p.username}</strong>
                </Link>
                <span>
                  <b>{p.xp.week.toLocaleString('en-US')}</b> XP
                </span>
              </li>
            ))
          : [0, 1, 2].map((i) => (
              <li key={i}>
                <Skel w="38px" h="38px" className="skel-round" />
                <Skel w="110px" h="14px" />
              </li>
            ))}
      </ol>
    </section>
  )
}

/** Desktop's. */
export function FeedPage(props: Props) {
  const feed = useFeedPage(props.settings)
  return (
    <div className="home-page">
      <main className="profile friends-page players-page feed-page">
        <div className="players-head">
          <h1>Feed</h1>
          <WhoseTabs {...feed} />
          <button className="btn line-btn fd-new" onClick={feed.post}>
            {PLUS}
            Post
          </button>
        </div>
        <Posts {...feed} {...props} />
        <div className="friends-side">
          <TopThree />
        </div>
      </main>
      <Posting {...feed} settings={props.settings} />
    </div>
  )
}

export type CommunityTab = 'feed' | 'leaderboard' | 'blog'
const TABS: [CommunityTab, string][] = [
  ['feed', 'Feed'],
  ['leaderboard', 'Leaderboard'],
  ['blog', 'Blog'],
]

/** A phone's Community: the feed, the leaderboard and the blog as tabs of one page. A post of the blog has the screen to itself. */
export function CommunityPage({ tab, ...props }: Props & { tab: CommunityTab }) {
  const path = usePathname()
  const feed = useFeedPage(props.settings, tab === 'feed')
  if (tab === 'blog' && /^\/blog\/[^/]/.test(path)) return <BlogPage />
  return (
    <div className="home-page community">
      <PageHeader phoneOnly start={<strong className="community-title">Community</strong>}>
        {tab === 'feed' && (
          <button className="btn line-btn round" onClick={feed.post} aria-label="Post">
            {PLUS}
          </button>
        )}
      </PageHeader>
      <main className="profile friends-page">
        {/* Each has an address of its own; going between them adds no steps to Back. */}
        <PillTabs large className="fd-tabs" label="Show" value={tab} options={TABS} onChange={(t) => navigate(`/${t}`, { replace: true })} />
        {tab === 'leaderboard' ? (
          <LeaderboardTab />
        ) : tab === 'blog' ? (
          <BlogPosts />
        ) : (
          <div className="feed-page">
            <WhoseTabs {...feed} />
            <Posts {...feed} {...props} />
            <Posting {...feed} settings={props.settings} />
          </div>
        )}
      </main>
    </div>
  )
}
