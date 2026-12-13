import { useEffect, useRef, useState } from 'react'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { useAccount } from '../lib/account'
import { download } from '../lib/download'
import { inApp } from '../lib/install'
import { canShare, shareLink } from '../lib/nativeApp'
import { SITE } from '../lib/pageMeta'
import type { ProfileCard } from '../lib/profileCard'
import { isProfilePublic, profilePath, setPublic, usePublicProfile } from '../lib/publicProfile'
import { ConfirmDialog } from './ConfirmDialog'
import { SolidIcon } from './NavIcons'
import { WindowDialog } from './WindowDialog'

/** Asks before your profile goes public, saying what it shows. */
export function GoPublicDialog({ confirm, onConfirm, onClose }: { confirm: string; onConfirm: () => void; onClose: () => void }) {
  return (
    <ConfirmDialog title="Make your profile public?" confirm={confirm} onConfirm={onConfirm} onClose={onClose}>
      Anyone with the link sees your username, photo, when you joined, your online and puzzle ratings, and how many games you’ve played and reviewed, with your Legendary moves. Your games stay private. You can make it private again any time.
    </ConfirmDialog>
  )
}

const loadCard = () => import('../lib/profileCard')

/** Your card: a code that opens your profile, to share, copy the link of, or save as a picture. */
function ShareCardDialog({ card, onClose }: { card: ProfileCard; onClose: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const touch = useMediaQuery('(pointer: coarse)')
  const [drawn, setDrawn] = useState(false)
  const [failed, setFailed] = useState(false)
  const [copied, setCopied] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  // Drawn once per opening: the dialog is modal, so nothing on it changes underneath.
  const [spec] = useState(card)

  useEffect(() => {
    let live = true
    loadCard()
      .then((m) => m.drawProfileCard(canvas.current!, spec))
      .then(
        () => live && setDrawn(true),
        () => live && setFailed(true),
      )
    return () => {
      live = false
    }
  }, [spec])

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(spec.url)
      setCopied(true)
      clearTimeout(timer.current)
      timer.current = setTimeout(() => setCopied(false), 2000)
    } catch {
      window.prompt('Copy this', spec.url)
    }
  }
  const sheet = touch && canShare()
  const share = async () => {
    if (sheet) {
      try {
        await shareLink({ title: `${spec.username} on Rookahead`, url: spec.url })
        return
      } catch (e) {
        // Closed without sharing. Anything else: copied instead.
        if ((e as Error)?.name === 'AbortError') return
      }
    }
    await copy()
  }

  return (
    <WindowDialog title="Share profile" className="share-card-dialog" onClose={onClose}>
      <div className="share-card">
        <canvas ref={canvas} role="img" aria-label={`A code that opens ${spec.url.replace(/^https?:\/\//, '')}`} />
        {failed && <p>Couldn’t draw the card. The link still works.</p>}
      </div>
      <div className="share-card-actions">
        <button className="btn accent-btn" onClick={() => void share()}>
          {copied ? 'Link copied' : sheet ? 'Share' : 'Copy link'}
        </button>
        {/* The Android app can't save files. */}
        {!inApp() && (
          <button className="btn line-btn" disabled={!drawn} onClick={() => canvas.current?.toBlob((png) => png && download(png, `rookahead-${spec.username}.png`), 'image/png')}>
            Save image
          </button>
        )}
      </div>
    </WindowDialog>
  )
}

/** Opens your profile's card. A private profile asks to go public first. */
export function ShareProfileButton({ username, ratings, onError }: { username: string; ratings: ProfileCard['ratings']; onError: (message: string | null) => void }) {
  const isPublic = usePublicProfile()
  const { avatarUrl } = useAccount()
  const [open, setOpen] = useState<'ask' | 'card' | null>(null)
  const [busy, setBusy] = useState(false)

  const press = async () => {
    onError(null)
    const on = isPublic ?? (await isProfilePublic())
    if (on == null) onError('Couldn’t reach Rookahead. Check your connection and try again.')
    else setOpen(on ? 'card' : 'ask')
  }

  const goPublic = async () => {
    setOpen(null)
    setBusy(true)
    const problem = await setPublic(true)
    setBusy(false)
    onError(problem)
    if (!problem) setOpen('card')
  }

  return (
    <>
      {/* Pointed at, the card's drawing starts loading, so it's there as the dialog opens. */}
      <button className="btn line-btn" disabled={busy || !username} onPointerEnter={() => void loadCard().catch(() => {})} onClick={() => void press()}>
        <SolidIcon name="share" />
        Share
      </button>
      {open === 'ask' && <GoPublicDialog confirm="Make public and share" onConfirm={() => void goPublic()} onClose={() => setOpen(null)} />}
      {open === 'card' && <ShareCardDialog card={{ username, avatarUrl, ratings, url: `${SITE}${profilePath(username)}` }} onClose={() => setOpen(null)} />}
    </>
  )
}
