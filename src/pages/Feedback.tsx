import { useEffect, useMemo, useState } from 'react'
import { PeopleGuest } from '../components/Friends'
import { PageHeader } from '../components/PageHeader'
import { PLUS, Ringed } from '../components/PeopleIcons'
import { Skel } from '../components/Skeleton'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { useAccount } from '../lib/account'
import { openFeedback, shotLinks, STATUS_LABEL, useMyFeedback, type Feedback } from '../lib/feedback'

const DAY = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' })

/** What you've sent (/feedback), newest first: each with its status and our reply, and its screenshots. + sends another.
 *  A guest is asked to sign up or log in. */
export function FeedbackPage() {
  const phone = useMediaQuery('(max-width: 1140px)')
  const guest = useAccount().status === 'guest'
  const { items, loaded } = useMyFeedback()
  const links = useShotLinks(items)

  const plus = (
    <button className={phone ? 'btn line-btn round' : 'person-btn my-games-add'} onClick={() => openFeedback()} aria-label="Send feedback" title="Send feedback">
      {phone ? PLUS : <Ringed icon={PLUS} size={20} />}
    </button>
  )

  if (guest)
    return (
      <div className="home-page">
        <PageHeader phoneOnly back="/settings" phoneTitle="Feedback" />
        <main className="profile friends-page guest">
          {!phone && <h1>Feedback</h1>}
          <section className="home-card people-card">
            <PeopleGuest title="Send feedback">Report a bug or share an idea, and hear back from us.</PeopleGuest>
          </section>
        </main>
      </div>
    )

  return (
    <div className="home-page">
      <PageHeader phoneOnly back="/settings" phoneTitle="Feedback">
        {plus}
      </PageHeader>
      <main className="profile pf-page feedback-page">
        {!phone && (
          <div className="my-games-top">
            <h1>Feedback</h1>
            {plus}
          </div>
        )}
        {items.length ? (
          <ul className="feedback-list">
            {items.map((f) => (
              <FeedbackRow key={f.id} item={f} links={links} />
            ))}
          </ul>
        ) : loaded ? (
          <section className="home-card feedback-none">
            <p>Nothing sent yet</p>
            <button className="btn primary" onClick={() => openFeedback()}>
              Send feedback
            </button>
          </section>
        ) : (
          <ul className="feedback-list skel-group" aria-busy>
            {[0, 1].map((i) => (
              <li key={i}>
                <Skel w="55%" h="18px" />
                <Skel w="30%" h="14px" />
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  )
}

/** Links to every screenshot shown, asked for once per set. */
function useShotLinks(items: Feedback[]): Record<string, string> {
  const paths = useMemo(() => items.flatMap((f) => f.shots), [items])
  const key = paths.join()
  const [links, setLinks] = useState<Record<string, string>>({})
  useEffect(() => {
    let live = true
    void shotLinks(paths).then((got) => live && setLinks(got))
    return () => {
      live = false
    }
  }, [key])
  return links
}

function FeedbackRow({ item: f, links }: { item: Feedback; links: Record<string, string> }) {
  const shots = f.shots.filter((p) => links[p])
  return (
    <li>
      <strong>{f.what.split('\n')[0]}</strong>
      <small>
        {f.kind === 'bug' ? 'Bug' : 'Idea'}
        {f.place && ` · ${f.place}`} · {DAY.format(f.at)} · <b className={`feedback-status ${f.status}`}>{STATUS_LABEL[f.status]}</b>
      </small>
      {shots.length > 0 && (
        <span className="feedback-shots">
          {shots.map((p) => (
            <a key={p} className="feedback-shot" href={links[p]} target="_blank" rel="noopener noreferrer" style={{ backgroundImage: `url(${links[p]})` }} aria-label="Screenshot" />
          ))}
        </span>
      )}
      {f.reply && (
        <p className="feedback-reply">
          <span>Rookahead{f.answeredAt ? ` · ${DAY.format(f.answeredAt)}` : ''}</span>
          {f.reply}
        </p>
      )}
    </li>
  )
}
