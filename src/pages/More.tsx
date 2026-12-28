import { PageHeader } from '../components/PageHeader'
import { Link } from '../components/Link'
import { useUnseenMessages } from '../components/Messages'
import { FRIENDS_ICON, MESSAGES_ICON } from '../components/PeopleIcons'
import { Flame } from '../components/PuzzleIcons'
import { NavItemIcon } from '../components/Sidebar'
import { Bar } from '../components/Xp'
import { YouFace } from '../components/YouFace'
import { ACCOUNTS_ENABLED, openAccountPage, useAccount } from '../lib/account'
import { unseenCount, useFriends } from '../lib/friends'
import { useMyXp } from '../lib/myXp'
import { MORE } from '../lib/nav'
import { loadProgress, visitStreak } from '../lib/puzzleStore'
import { localDayNumber } from '../lib/puzzles'
import type { NotifyKind } from '../lib/settings'
import { useStoreVersion } from '../lib/syncBus'
import { levelAt } from '../lib/xp'

const PEOPLE = { '/friends': FRIENDS_ICON, '/messages': MESSAGES_ICON }

/** You, at the head of More: your profile, your XP on its way to the next level, and your streak. */
function YouCard() {
  useStoreVersion('puzzles')
  const streak = Math.max(1, visitStreak(loadProgress(), localDayNumber(new Date())))
  const { status, account, username } = useAccount()
  const xp = useMyXp()
  const now = xp == null ? undefined : levelAt(xp)
  return (
    <section className="home-card more-you" aria-label="You">
      <Link to="/profile" className="widget-hit" aria-label="Your profile" />
      <YouFace />
      <div className="more-you-who">
        <strong>{username ?? account?.name ?? (status === 'guest' ? 'Guest' : '')}</strong>
        {xp !== null && (
          <Link to="/xp" className="more-you-xp" aria-label={now ? `Level ${now.level}` : 'Your XP'}>
            <Bar share={now ? now.into / now.need : 0} label="XP" into={now?.into ?? 0} need={now?.need ?? 0} />
          </Link>
        )}
      </div>
      {status === 'guest' && ACCOUNTS_ENABLED ? (
        <button className="btn primary small" onClick={() => openAccountPage('signup')}>
          Sign up
        </button>
      ) : (
        <Link to="/streak" className="you-streak" aria-label={`${streak}-day streak`}>
          <Flame size={25} />
          <b>{streak}</b>
        </Link>
      )}
    </section>
  )
}

/** A phone's More tab: you, then every page the bar has no tab for. */
export function MorePage({ notifyOff, onLoadGame }: { notifyOff: NotifyKind[]; onLoadGame: () => void }) {
  const friends = unseenCount(useFriends(), notifyOff)
  const { unseen: messages } = useUnseenMessages(notifyOff)
  return (
    <div className="home-page">
      <PageHeader phoneOnly start={<strong className="community-title">More</strong>} />
      <main className="more-page">
        <YouCard />
        {MORE.map((group) => (
          <section key={group.name} aria-labelledby={`more-${group.name}`}>
            <h2 id={`more-${group.name}`}>{group.name}</h2>
            <div className="more-tiles">
              {group.items.map(({ label, path, solid, outside }) => {
                const unseen = path === '/friends' ? friends : path === '/messages' ? messages : 0
                const inner = (
                  <>
                    {solid ? <NavItemIcon item={solid} /> : PEOPLE[path as keyof typeof PEOPLE]}
                    {label}
                    {unseen > 0 && <b className="unread-count">{unseen}</b>}
                  </>
                )
                return !path ? (
                  <button key={label} className="more-tile" onClick={onLoadGame}>
                    {inner}
                  </button>
                ) : outside ? (
                  <a key={label} className="more-tile" href={path} target="_blank" rel="noopener noreferrer">
                    {inner}
                  </a>
                ) : (
                  <Link key={label} to={path} className="more-tile">
                    {inner}
                  </Link>
                )
              })}
            </div>
          </section>
        ))}
        <nav className="you-links" aria-label="Site">
          <a href="/about">About</a>
          <a href="/privacy">Privacy</a>
        </nav>
      </main>
    </div>
  )
}
