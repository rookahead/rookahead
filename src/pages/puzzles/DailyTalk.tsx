// What people said of a daily puzzle: comments with their answers under them, and a box to write one.
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Face } from '../../components/DefaultFace'
import { HEART, OwnMenu } from '../../components/FeedPost'
import { Link } from '../../components/Link'
import { SEND } from '../../components/PeopleIcons'
import { Sheet } from '../../components/Sheet'
import { AvatarFace } from '../../components/UserCard'
import { openAccountPage, useAccount } from '../../lib/account'
import { dropSaid, likeSaid, SAY_MAX, saidAgo, sendSaid, threads, useTalk, type Said, type Sort } from '../../lib/daily'
import type { Liker } from '../../lib/feed'
import { agoText } from '../../lib/friends'
import { profilePath } from '../../lib/publicProfile'

export const FaceOf = ({ who }: { who: Liker }) => (
  <span className="user-avatar" aria-hidden>
    <Face url={who.avatarUrl} name={who.username} />
  </span>
)

const CROSS = (
  <svg viewBox="0 0 24 24" aria-hidden>
    <path d="M5 5l14 14M19 5L5 19" />
  </svg>
)

/** One comment (or an answer): who, when, what, and its likes. */
function Comment({ said, day, guest, onReply }: { said: Said; day: number; guest: boolean; /** None: you can't. */ onReply?: (to: Said) => void }) {
  if (!said.by) return <p className="dt-gone">Comment deleted</p>
  const { username } = said.by
  return (
    <div className="dt-said">
      <Link to={profilePath(username)} tabIndex={-1} aria-hidden>
        <FaceOf who={said.by} />
      </Link>
      <div>
        <p className="dt-who">
          <Link to={profilePath(username)}>{username}</Link>
          <small title={agoText(said.at)}>{saidAgo(said.at)}</small>
          {onReply && <button onClick={() => onReply(said)}>Reply</button>}
          {!guest && <OwnMenu thing="comment" mine={said.mine} says="Its likes go with it." onDrop={() => dropSaid(day, said)} />}
        </p>
        <p>{said.say}</p>
      </div>
      <button className={`dt-like ${said.liked ? 'on' : ''}`} onClick={() => (guest ? openAccountPage('signup') : void likeSaid(day, said))} aria-label="Like" aria-pressed={said.liked}>
        <svg viewBox="0 0 24 24" aria-hidden>
          <path d={HEART} />
        </svg>
        {said.likes || ''}
      </button>
    </div>
  )
}

/** The box at the foot, your picture in it. `to`: the comment it answers. */
function Write({ day, first, to, onTo }: { day: number; first: boolean; to: Said | null; onTo: (to: Said | null) => void }) {
  const { status, account } = useAccount()
  const input = useRef<HTMLInputElement>(null)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const guest = status !== 'signed-in'
  useEffect(() => {
    if (to) input.current?.focus()
  }, [to])
  const send = async (e: FormEvent) => {
    e.preventDefault()
    if (guest) return openAccountPage('signup')
    if (!text.trim() || busy) return
    setBusy(true)
    const problem = await sendSaid(day, text, to?.id ?? null)
    setBusy(false)
    setError(problem)
    if (problem) return
    setText('')
    onTo(null)
  }
  return (
    <>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <form className="dt-form" onSubmit={(e) => void send(e)} onClick={() => (guest ? openAccountPage('signup') : input.current?.focus())}>
        {!guest && (
          <span className="user-avatar" aria-hidden>
            <AvatarFace account={account} />
          </span>
        )}
        <input
          ref={input}
          value={text}
          readOnly={guest}
          maxLength={SAY_MAX}
          placeholder={to ? `Reply to ${to.by?.username}` : first ? 'Say something first' : 'Add a comment'}
          aria-label={to ? `Reply to ${to.by?.username}` : 'Add a comment'}
          onChange={(e) => {
            setText(e.target.value)
            setError(null)
          }}
          onKeyDown={(e) => {
            // Escape leaves the answer, not the comments.
            if (e.key !== 'Escape' || !to) return
            e.preventDefault()
            e.stopPropagation()
            onTo(null)
          }}
        />
        {to && !text && (
          <button type="button" className="icon-btn" onClick={() => onTo(null)} aria-label="Don’t reply">
            {CROSS}
          </button>
        )}
        {text.trim() && (
          <button className="online-chat-send" disabled={busy} aria-label="Send" onPointerDown={(e) => e.preventDefault()}>
            {SEND}
          </button>
        )}
      </form>
    </>
  )
}

/** Everything people said, over the column beside the board; on a phone, in a sheet. */
export function Discussion({ day, may, phone, onClose }: { day: number; may: boolean; phone: boolean; onClose: () => void }) {
  const guest = useAccount().status !== 'signed-in'
  const { talk, fresh } = useTalk(day)
  const [sort, setSort] = useState<Sort>('top')
  const [to, setTo] = useState<Said | null>(null)
  const list = useRef<HTMLUListElement>(null)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    // (Not the box to write in, which would bring a phone's keyboard up.)
    box.current?.focus({ preventScroll: true })
    if (phone) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('dialog[open], .fd-menu')) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [phone, onClose])
  // What you've just said is in view: a new comment at the top, an answer under its comment.
  const newest = Math.max(0, ...fresh)
  useEffect(() => {
    if (talk && newest) list.current?.querySelector(`[data-id="${newest}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [newest, talk])

  const reply = guest ? () => openAccountPage('signup') : may ? setTo : undefined
  const shown = talk ? threads(talk, sort, fresh) : []
  const count = talk ? talk.filter((c) => c.by).length : 0
  const order = shown.length > 1 && (
    <span className="dt-sort">
      {(['top', 'new'] as const).map((s) => (
        <button key={s} aria-pressed={sort === s} onClick={() => setSort(s)}>
          {s === 'top' ? 'Top' : 'New'}
        </button>
      ))}
    </span>
  )
  const body = (
    <>
      {shown.length > 0 ? (
        <ul className="dt-list" ref={list}>
          {shown.map((c) => (
            <li key={c.id} data-id={c.id}>
              <Comment said={c} day={day} guest={guest} onReply={reply} />
              {c.answers.length > 0 && (
                <ul>
                  {c.answers.map((a) => (
                    <li key={a.id} data-id={a.id}>
                      <Comment said={a} day={day} guest={guest} onReply={reply} />
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="dt-none">{talk ? 'No comments yet.' : talk === false ? 'Couldn’t load the comments. Check your connection.' : ''}</p>
      )}
      {may || guest ? (
        <Write day={day} first={Boolean(talk) && !shown.length} to={to} onTo={setTo} />
      ) : (
        <p className="dt-private">
          Only a public profile can comment here.
          <Link to="/settings/privacy">Privacy settings</Link>
        </p>
      )}
    </>
  )
  if (phone)
    return (
      <Sheet title={count ? `Comments ${count}` : 'Comments'} bottom action={order} onClose={onClose}>
        <div ref={box} className="dt" tabIndex={-1}>
          {body}
        </div>
      </Sheet>
    )
  return (
    <section ref={box} className="dt over" aria-label="Comments" tabIndex={-1}>
      <header>
        <h2>Comments {count > 0 && <span>{count}</span>}</h2>
        {order}
        <button className="icon-btn" onClick={onClose} aria-label="Close" title="Close">
          {CROSS}
        </button>
      </header>
      {body}
    </section>
  )
}
