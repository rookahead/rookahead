import { useState } from 'react'
import { PageHeader } from '../components/PageHeader'
import { Skel } from '../components/Skeleton'
import { EarnXp, LevelBar, useHasXp, XpGuest, XpIcon } from '../components/Xp'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { useMyXp, useXpLog } from '../lib/myXp'
import type { LogDay } from '../lib/xp'

const FULL = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
const DAY_MS = 86_400_000
/** The days shown first. */
const FIRST = 7

/** "Today", "Yesterday", "Sunday 20 December". XP's days are UTC, for everyone. */
function dayName(day: string): string {
  const at = Date.parse(day)
  const ago = Math.round((Date.parse(new Date().toISOString().slice(0, 10)) - at) / DAY_MS)
  return ago === 0 ? 'Today' : ago === 1 ? 'Yesterday' : FULL.format(at)
}

const Day = ({ day, rows, xp }: LogDay) => (
  <section className="home-card xp-day" aria-label={dayName(day)}>
    <h2>
      {dayName(day)} <b>+{xp} XP</b>
    </h2>
    <ul>
      {rows.map((r) => (
        <li key={r.kind}>
          <XpIcon icon={r.icon} />
          <span>
            {r.what}
            {r.count !== null && <small>{r.count}</small>}
          </span>
          <b>+{r.xp}</b>
        </li>
      ))}
    </ul>
  </section>
)

const DayWaiting = () => (
  <section className="home-card xp-day" aria-hidden>
    <h2>
      <Skel w="80px" h="16px" /> <Skel w="60px" h="16px" />
    </h2>
    <ul>
      {['130px', '110px', '150px'].map((w) => (
        <li key={w}>
          <Skel w="20px" h="20px" />
          <span>
            <Skel w={w} h="14px" />
          </span>
          <Skel w="32px" h="14px" />
        </li>
      ))}
    </ul>
  </section>
)

/** Your XP (/xp): your level, and where the last 30 days' came from, a day at a time; beside them, what earns it. */
export function XpPage() {
  const phone = useMediaQuery('(max-width: 1140px)')
  const has = useHasXp()
  const total = useMyXp()
  const log = useXpLog()
  const [all, setAll] = useState(false)
  return (
    <div className="home-page">
      <PageHeader phoneOnly back="/" phoneTitle="Your XP" />
      <main className="profile friends-page xp-page">
        {!phone && <h1>Your XP</h1>}
        <div className="xp-log">
          {has === false ? (
            <XpGuest />
          ) : (
            <>
              {total !== null && (
                <section className="home-card" aria-label="Your level">
                  <LevelBar total={total} />
                </section>
              )}
              {log === false ? (
                <p className="home-card friend-none">Couldn’t load your XP. Check your connection and open the page again.</p>
              ) : !log ? (
                <>
                  <DayWaiting />
                  <DayWaiting />
                </>
              ) : log.length ? (
                <>
                  {(all ? log : log.slice(0, FIRST)).map((d) => (
                    <Day key={d.day} {...d} />
                  ))}
                  {!all && log.length > FIRST && (
                    <button className="btn ghost xp-more" onClick={() => setAll(true)}>
                      Show more
                    </button>
                  )}
                </>
              ) : (
                <p className="home-card friend-none">Nothing earned in the last 30 days.</p>
              )}
            </>
          )}
        </div>
        <div className="friends-side">
          <EarnXp />
        </div>
      </main>
    </div>
  )
}
