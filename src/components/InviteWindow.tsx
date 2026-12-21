import { useEffect, useRef, useState } from 'react'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { openAccountPage, useAccount } from '../lib/account'
import { BADGE_NAME, refreshBadges, useMyBadges, type Invited } from '../lib/badges'
import { INVITE_DAYS, INVITE_FRIENDS, INVITE_TEXT, inviteUrl } from '../lib/invite'
import { canShare, shareLink } from '../lib/nativeApp'
import { logUse } from '../lib/usage'
import { BadgeMark } from './BadgeMark'
import { PersonFace } from './Friends'
import { TICK } from './PeopleIcons'
import { Sheet } from './Sheet'
import { Sticker, StickerGap } from './Stickers'
import { WindowDialog } from './WindowDialog'

// Bring your friends (/help): your link and the ways to send it, then the badge, when a friend counts, and yours so far.

const TITLE = 'Bring your friends'

export function InviteWindow({ onClose }: { onClose: () => void }) {
  const phone = useMediaQuery('(max-width: 1140px)')
  // Up to date as it opens: a friend may have come back today.
  useEffect(() => void refreshBadges(), [])
  const body = (
    <div className="invite">
      <Send />
      <Progress />
    </div>
  )
  return phone ? (
    <Sheet bottom title={TITLE} onClose={onClose}>
      <div className="invite-sheet">{body}</div>
    </Sheet>
  ) : (
    <WindowDialog title={TITLE} className="invite-dialog" onClose={onClose}>
      {body}
    </WindowDialog>
  )
}

/** The picture a chat shows with the link (public/join.png is the same, drawn by scripts/join-image.html). */
const Picture = () => (
  <div className="invite-pic">
    <strong>Play me.</strong>
    <Sticker piece="king" />
    <StickerGap piece="king" />
  </div>
)

function Send() {
  const { status, username } = useAccount()
  const touch = useMediaQuery('(pointer: coarse)')
  const [copied, setCopied] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  const name = username ?? 'yourname'
  const url = inviteUrl(name)

  const copy = async () => {
    logUse('help', 'invite-copy')
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      clearTimeout(timer.current)
      timer.current = setTimeout(() => setCopied(false), 2000)
    } catch {
      window.prompt('Copy this', url)
    }
  }
  const share = async () => {
    logUse('help', 'invite-send')
    try {
      await shareLink({ text: INVITE_TEXT, url })
    } catch (e) {
      // Closed without sharing. Anything else: copied instead.
      if ((e as Error)?.name !== 'AbortError') await copy()
    }
  }
  const sheet = touch && canShare()
  const sent = () => logUse('help', 'invite-send')

  return (
    <section className="invite-send" aria-labelledby="invite-send">
      <h3 id="invite-send">Send your link</h3>
      <div className="invite-card">
        <Picture />
        <p>
          <strong>{name} invited you</strong>
          <span>{url.replace(/^https?:\/\//, '')}</span>
        </p>
      </div>
      {status === 'guest' ? (
        <button className="btn accent-btn" onClick={() => openAccountPage('signup')}>
          Sign up to get your link
        </button>
      ) : (
        <>
          <button className="btn accent-btn" disabled={!username} onClick={() => void (sheet ? share() : copy())}>
            {sheet ? 'Send to a friend' : copied ? 'Copied' : 'Copy link'}
          </button>
          <div className="invite-ways">
            {sheet ? (
              <button className="btn ghost" disabled={!username} onClick={() => void copy()}>
                {copied ? 'Copied' : 'Copy link'}
              </button>
            ) : (
              <>
                <a className="btn ghost" href={`https://wa.me/?text=${encodeURIComponent(`${INVITE_TEXT}: ${url}`)}`} target="_blank" rel="noreferrer" onClick={sent}>
                  WhatsApp
                </a>
                <a className="btn ghost" href={`https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(INVITE_TEXT)}`} target="_blank" rel="noreferrer" onClick={sent}>
                  Telegram
                </a>
              </>
            )}
          </div>
        </>
      )}
    </section>
  )
}

function Progress() {
  const mine = useMyBadges()
  const invited = mine?.invited ?? []
  const counted = invited.filter((f) => f.days >= INVITE_DAYS).length
  const got = mine?.badges.some((b) => b.kind === 'crew') ?? false
  return (
    <section className="invite-get" aria-labelledby="invite-get">
      <div className="invite-badge">
        <BadgeMark badge={{ kind: 'crew', no: null }} />
        <div>
          <h3 id="invite-get">{got ? BADGE_NAME.crew : 'Bring three friends'}</h3>
          <small>{got ? 'It’s on your profile' : 'Get this badge'}</small>
        </div>
      </div>
      <h4>A friend counts when they</h4>
      <ol className="invite-rules">
        <li>Open your link</li>
        <li>Make a free account</li>
        <li>Use Rookahead on 3 different days</li>
      </ol>
      <h4>
        Your friends <b>{got ? counted : `${Math.min(counted, INVITE_FRIENDS)} of ${INVITE_FRIENDS}`}</b>
      </h4>
      {invited.length ? (
        <ul className="invite-friends">
          {invited.map((f) => (
            <FriendRow key={f.username} friend={f} />
          ))}
          {invited.length < INVITE_FRIENDS && (
            <li className="next">
              <i className="invite-slot" />
              <strong>Your next friend</strong>
            </li>
          )}
        </ul>
      ) : (
        <div className="invite-slots" aria-hidden>
          <i className="invite-slot" />
          <i className="invite-slot" />
          <i className="invite-slot" />
        </div>
      )}
    </section>
  )
}

function FriendRow({ friend: { username, avatarUrl, days } }: { friend: Invited }) {
  const left = INVITE_DAYS - days
  return (
    <li>
      <PersonFace name={username} url={avatarUrl} />
      <strong>{username}</strong>
      <span className="invite-days" role="img" aria-label={`${days} of ${INVITE_DAYS} days`}>
        {Array.from({ length: INVITE_DAYS }, (_, i) => (
          <i key={i} className={i < days ? 'on' : ''} />
        ))}
      </span>
      <small>{left <= 0 ? TICK : `${left} more ${left === 1 ? 'day' : 'days'}`}</small>
    </li>
  )
}
