import { useEffect, useRef, useState } from 'react'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { canShare, shareLink } from '../lib/nativeApp'
import { SITE } from '../lib/pageMeta'
import { isProfilePublic, profilePath, setPublic, usePublicProfile } from '../lib/publicProfile'
import { ConfirmDialog } from './ConfirmDialog'
import { SolidIcon } from './NavIcons'

/** Asks before your profile goes public, saying what it shows. */
export function GoPublicDialog({ confirm, onConfirm, onClose }: { confirm: string; onConfirm: () => void; onClose: () => void }) {
  return (
    <ConfirmDialog title="Make your profile public?" confirm={confirm} onConfirm={onConfirm} onClose={onClose}>
      Anyone with the link sees your username, photo, when you joined, your online and puzzle ratings, and how many games you’ve played and reviewed, with your Legendary moves. Your games stay private. You can make it private again any time.
    </ConfirmDialog>
  )
}

/** Your profile's link: a phone's own share sheet, or copied. A private profile asks to go public first. */
export function ShareProfileButton({ username, onError }: { username: string; onError: (message: string | null) => void }) {
  const isPublic = usePublicProfile()
  const touch = useMediaQuery('(pointer: coarse)')
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])

  const send = async () => {
    const url = `${SITE}${profilePath(username)}`
    if (touch && canShare()) {
      try {
        await shareLink({ title: `${username} on Rookahead`, url })
        return
      } catch (e) {
        // Closed without sharing. Anything else (too long since the tap, say): copied instead.
        if ((e as Error)?.name === 'AbortError') return
      }
    }
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      clearTimeout(timer.current)
      timer.current = setTimeout(() => setCopied(false), 2000)
    } catch {
      window.prompt('Copy this', url)
    }
  }

  const press = async () => {
    onError(null)
    const on = isPublic ?? (await isProfilePublic())
    if (on == null) onError('Couldn’t reach Rookahead. Check your connection and try again.')
    else if (on) await send()
    else setAsking(true)
  }

  const goPublic = async () => {
    setAsking(false)
    setBusy(true)
    const problem = await setPublic(true)
    setBusy(false)
    onError(problem)
    if (!problem) await send()
  }

  return (
    <>
      <span className="share-profile">
        <button className="btn line-btn round" disabled={busy || !username} aria-label="Share profile" title="Share profile" onClick={() => void press()}>
          <SolidIcon name="share" />
        </button>
        <span className="share-said" role="status">
          {copied && 'Link copied'}
        </span>
      </span>
      {asking && <GoPublicDialog confirm="Make public and share" onConfirm={() => void goPublic()} onClose={() => setAsking(false)} />}
    </>
  )
}
