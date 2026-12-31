import { useEffect, useRef, useState, type ReactNode } from 'react'
import { leaveFor, PeopleGuest, PeopleSkeleton, PersonFace, PresenceLine, useFriendsHere } from '../../components/Friends'
import { SearchBox } from '../../components/Messages'
import { Sheet } from '../../components/Sheet'
import { WindowDialog } from '../../components/WindowDialog'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import { useAccount } from '../../lib/account'
import { dailyMessage, sendMessage } from '../../lib/chat'
import type { DailyPicture } from '../../lib/dailyPicture'
import { download } from '../../lib/download'
import { inApp } from '../../lib/install'
import { canShare, canSharePicture, shareLink } from '../../lib/nativeApp'
import { SITE } from '../../lib/pageMeta'

const load = () => import('../../lib/dailyPicture')

/** The puzzle's own address, and copying it. */
function useLink(no: number) {
  const link = `${SITE}/daily/${no}`
  const [copied, setCopied] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
      clearTimeout(timer.current)
      timer.current = setTimeout(() => setCopied(false), 2000)
    } catch {
      window.prompt('Copy this', link)
    }
  }
  return { link, copied, copy }
}

/** A window, or a phone's sheet. */
function Frame({ title, className = '', onClose, children }: { title: string; className?: string; onClose: () => void; children: ReactNode }) {
  const phone = useMediaQuery('(max-width: 1140px)')
  return phone ? (
    <Sheet bottom slides title={title} onClose={onClose}>
      {children}
    </Sheet>
  ) : (
    <WindowDialog title={title} className={`dp-send-dialog ${className}`} onClose={onClose}>
      {children}
    </WindowDialog>
  )
}

/** To a friend, in your chat with them, or by its link. */
export function DailySend({ no, onClose }: { no: number; onClose: () => void }) {
  const { link, copied, copy } = useLink(no)
  const guest = useAccount().status === 'guest'
  // Not on the search, where a sheet puts it: a phone's keyboard would cover your friends.
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => box.current?.focus({ preventScroll: true }), [])
  const more = async () => {
    try {
      await shareLink({ title: `Daily puzzle #${no}`, url: link })
    } catch (e) {
      if ((e as Error)?.name !== 'AbortError') await copy()
    }
  }
  return (
    <Frame title="Share" onClose={onClose}>
      <div ref={box} className="dp-to" tabIndex={-1}>
        <div className="dp-to-who">{guest ? <PeopleGuest title="Send it to a friend">Sign up to add your friends.</PeopleGuest> : <ToFriends no={no} onClose={onClose} />}</div>
        <div className="dp-send-acts">
          <button className="btn accent-btn" onClick={() => void copy()}>
            {copied ? 'Copied' : 'Copy link'}
          </button>
          {canShare() && (
            <button className="rp-btn" onClick={() => void more()}>
              Other apps
            </button>
          )}
        </div>
      </div>
    </Frame>
  )
}

function ToFriends({ no, onClose }: { no: number; onClose: () => void }) {
  const { friends, loaded } = useFriendsHere()
  const [find, setFind] = useState('')
  const [sent, setSent] = useState<Record<string, 'sending' | 'sent'>>({})
  const [error, setError] = useState<string | null>(null)
  const found = friends.filter((f) => f.username.toLowerCase().includes(find.trim().toLowerCase()))
  const send = async (name: string) => {
    setError(null)
    setSent((s) => ({ ...s, [name]: 'sending' }))
    // (The same key each time: one that failed goes again, not twice.)
    const problem = await sendMessage(name, dailyMessage(no), `daily${no}`)
    setSent(({ [name]: _, ...s }) => (problem ? s : { ...s, [name]: 'sent' }))
    setError(problem)
  }
  if (loaded && !friends.length)
    return (
      <div className="dp-to-none">
        <p>You can send it to your friends. Add one first.</p>
        <button className="rp-btn" onClick={(e) => leaveFor('/friends', e.currentTarget, onClose)}>
          Add a friend
        </button>
      </div>
    )
  return (
    <>
      {friends.length > 5 && <SearchBox value={find} onChange={setFind} />}
      {error && <p className="form-error">{error}</p>}
      <ul className="people" aria-busy={!loaded}>
        {loaded ? (
          found.map((f) => (
            <li key={f.id} className="person-row">
              <PersonFace name={f.username} url={f.avatarUrl} here={f.presence.here} />
              <span className="person-text">
                <strong>{f.username}</strong>
                <PresenceLine presence={f.presence} />
              </span>
              <button className="link-btn" disabled={Boolean(sent[f.username])} onClick={() => void send(f.username)} aria-label={`Send to ${f.username}`}>
                {sent[f.username] ? (sent[f.username] === 'sent' ? 'Sent' : 'Sending…') : 'Send'}
              </button>
            </li>
          ))
        ) : (
          <PeopleSkeleton />
        )}
      </ul>
    </>
  )
}

/** The picture to send, with the puzzle's own address. */
export function DailyPictureWindow({ picture, onClose }: { picture: DailyPicture; onClose: () => void }) {
  // As it was when it opened: nothing under it changes meanwhile.
  const [spec] = useState(picture)
  const [drawn, setDrawn] = useState<{ file: File; url: string; words: string } | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let live = true
    let url = ''
    load()
      .then(async (m) => ({ file: await m.dailyPicture(spec), words: m.dailyWords(spec.how) }))
      .then(
        ({ file, words }) => {
          if (!live) return
          url = URL.createObjectURL(file)
          setDrawn({ file, url, words })
        },
        () => live && setFailed(true),
      )
    return () => {
      live = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [spec])

  const { link, copied, copy } = useLink(spec.no)
  const share = async () => {
    try {
      // The picture goes too, where it can (the Android app only passes the link on).
      if (drawn && !inApp() && canSharePicture(drawn.file)) await navigator.share({ files: [drawn.file], text: `${drawn.words} ${link}` })
      else await shareLink({ title: `Daily puzzle #${spec.no}`, url: link })
    } catch (e) {
      // Closed without sharing. Anything else: copied instead.
      if ((e as Error)?.name !== 'AbortError') await copy()
    }
  }

  const sends = canShare()
  const saves = !inApp()
  return (
    <Frame title="Share image" className="dp-pic-dialog" onClose={onClose}>
      <div className="dp-send">
        <div className="dp-pic">{drawn ? <img src={drawn.url} alt={`Daily puzzle #${spec.no}. ${drawn.words}`} /> : failed && <p>Couldn’t draw the image. The link still works.</p>}</div>
        <div className="dp-send-acts">
          <p className="dp-pic-what">
            <b>Daily puzzle #{spec.no}</b>
            {spec.task}
          </p>
          {sends && (
            <button className="btn accent-btn" onClick={() => void share()}>
              Share
            </button>
          )}
          {/* The Android app can't save files. */}
          {saves && (
            <button className={sends ? 'rp-btn' : 'btn accent-btn'} disabled={!drawn} onClick={() => drawn && download(drawn.file, drawn.file.name)}>
              Save image
            </button>
          )}
          <button className="rp-btn" onClick={() => void copy()}>
            {copied ? 'Copied' : 'Copy link'}
          </button>
        </div>
      </div>
    </Frame>
  )
}
