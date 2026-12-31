import { useEffect, useRef, useState } from 'react'
import { Sheet } from '../../components/Sheet'
import { WindowDialog } from '../../components/WindowDialog'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import type { DailyPicture } from '../../lib/dailyPicture'
import { download } from '../../lib/download'
import { inApp } from '../../lib/install'
import { canShare, canSharePicture, shareLink } from '../../lib/nativeApp'
import { SITE } from '../../lib/pageMeta'

const load = () => import('../../lib/dailyPicture')

/** The picture to send, with the puzzle's own address. */
export function DailyShare({ picture, onClose }: { picture: DailyPicture; onClose: () => void }) {
  const phone = useMediaQuery('(max-width: 1140px)')
  // As it was when it opened: nothing under it changes meanwhile.
  const [spec] = useState(picture)
  const [drawn, setDrawn] = useState<{ file: File; url: string; words: string } | null>(null)
  const [failed, setFailed] = useState(false)
  const [copied, setCopied] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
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

  const link = `${SITE}/daily/${spec.no}`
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
  const body = (
    <div className="dp-send">
      <div className="dp-pic">{drawn ? <img src={drawn.url} alt={`Daily puzzle #${spec.no}. ${drawn.words}`} /> : failed && <p>Couldn’t draw the picture. The link still works.</p>}</div>
      <div className="dp-send-acts">
        <button className={sends ? 'btn line-btn' : 'btn accent-btn'} onClick={() => void copy()}>
          {copied ? 'Copied' : 'Copy link'}
        </button>
        {/* The Android app can't save files. */}
        {!inApp() && (
          <button className="btn line-btn" disabled={!drawn} onClick={() => drawn && download(drawn.file, drawn.file.name)}>
            Save picture
          </button>
        )}
        {sends && (
          <button className="btn accent-btn" onClick={() => void share()}>
            Share
          </button>
        )}
      </div>
    </div>
  )
  return phone ? (
    <Sheet bottom title="Share" onClose={onClose}>
      {body}
    </Sheet>
  ) : (
    <WindowDialog title="Share" className="dp-send-dialog" onClose={onClose}>
      {body}
    </WindowDialog>
  )
}
