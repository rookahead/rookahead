import { useEffect, useRef, useState, type ClipboardEvent as ReactClipboardEvent, type DragEvent } from 'react'
import { closeFeedback, EXPECTED_MAX, MAX_SHOTS, PLACES, placeOf, sendFeedback, shrinkShot, useFeedbackOpen, WHAT_MAX, type FeedbackKind } from '../lib/feedback'
import { DISCORD_URL } from '../lib/links'
import { navigate } from '../lib/router'
import { CROSS, PLUS } from './PeopleIcons'
import { PillTabs } from './PillTabs'
import { DISCORD_MARK } from './Sidebar'

const PICTURE = (
  <svg viewBox="0 0 24 24" className="line" aria-hidden>
    <rect x="3.5" y="4.5" width="17" height="15" rx="2.5" />
    <circle cx="9" cy="10" r="1.6" />
    <path d="M20.5 15.5 16 11l-8.5 8.5" />
  </svg>
)

/** The Send feedback window, wherever it was opened from (openFeedback, lib/feedback.ts). */
export function FeedbackHost() {
  const open = useFeedbackOpen()
  return open && <FeedbackDialog key={open.nth} opensOn={open.kind} onGone={() => closeFeedback(open)} />
}

interface Shot {
  blob: Blob
  url: string
}

/** A bug (what happened, the steps, what you expected, where) or an idea, up to three screenshots, then a thank-you. */
function FeedbackDialog({ opensOn, onGone }: { opensOn: FeedbackKind; onGone: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const picker = useRef<HTMLInputElement>(null)
  const [kind, setKind] = useState<FeedbackKind>(opensOn)
  const [what, setWhat] = useState('')
  const [steps, setSteps] = useState('')
  const [expected, setExpected] = useState('')
  const [place, setPlace] = useState(() => placeOf(location.pathname))
  const [shots, setShots] = useState<Shot[]>([])
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)

  useEffect(() => {
    dialog.current?.showModal()
  }, [])
  // Their pictures, let go of once the window has gone.
  const urls = useRef<string[]>([])
  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), [])

  const close = () => dialog.current?.close()
  const ready = kind === 'bug' ? Boolean(what.trim() && steps.trim()) : Boolean(what.trim())

  const add = async (files: Iterable<File>) => {
    const pictures = [...files].filter((f) => f.type.startsWith('image/')).slice(0, MAX_SHOTS - shots.length)
    if (!pictures.length) return
    setError(null)
    const made: Shot[] = []
    for (const file of pictures) {
      try {
        const blob = await shrinkShot(file)
        const url = URL.createObjectURL(blob)
        urls.current.push(url)
        made.push({ blob, url })
      } catch {
        setError('That picture couldn’t be added. Try another.')
      }
    }
    setShots((now) => [...now, ...made].slice(0, MAX_SHOTS))
  }
  const onPaste = (e: ReactClipboardEvent) => {
    const files = [...e.clipboardData.files]
    if (!files.some((f) => f.type.startsWith('image/'))) return
    e.preventDefault()
    void add(files)
  }
  const onDrop = (e: DragEvent) => {
    if (!e.dataTransfer.files.length) return
    e.preventDefault()
    void add(e.dataTransfer.files)
  }

  const send = async () => {
    if (!ready || sending) return
    setSending(true)
    setError(null)
    const problem = await sendFeedback({ kind, what, steps, expected, place }, shots.map((s) => s.blob))
    setSending(false)
    if (problem) setError(problem)
    else setSent(true)
  }

  const yours = () => {
    close()
    navigate('/feedback')
  }

  return (
    <dialog
      ref={dialog}
      className="dialog confirm-dialog feedback-dialog"
      onClose={() => {
        // Unmount once the closing fade (0.16s in index.css) has played.
        setTimeout(onGone, 160)
        requestAnimationFrame(() => (document.activeElement as HTMLElement | null)?.blur())
      }}
      onClick={(e) => {
        if (e.target === dialog.current) close()
      }}
      onPaste={sent ? undefined : onPaste}
      onDragOver={(e) => e.dataTransfer.types.includes('Files') && e.preventDefault()}
      onDrop={sent ? undefined : onDrop}
    >
      <div className="dialog-inner">
        <header className="dialog-header">
          <h2>{sent ? 'Thanks!' : 'Send feedback'}</h2>
          {!sent && (
            <button className="link-btn see-all" onClick={yours}>
              Your feedback ›
            </button>
          )}
        </header>
        {sent ? (
          <>
            <p className="confirm-body">You’ll hear back in the bell.</p>
            <footer className="confirm-actions">
              <button className="btn big ghost" onClick={yours}>
                Your feedback
              </button>
              <button className="btn big primary" onClick={close} autoFocus>
                Done
              </button>
            </footer>
          </>
        ) : (
          <>
            <div className="feedback-body">
              <div className="feedback-top">
                <PillTabs<FeedbackKind>
                  label="Kind"
                  value={kind}
                  options={[
                    ['bug', 'Bug'],
                    ['idea', 'Idea'],
                  ]}
                  onChange={setKind}
                />
                {kind === 'bug' && (
                  <label className="feedback-where">
                    Where
                    <select className="input" value={place} onChange={(e) => setPlace(e.target.value)}>
                      {PLACES.map((p) => (
                        <option key={p}>{p}</option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
              <label className="add-game-field">
                <span>{kind === 'bug' ? 'What happened?' : 'What would you like?'}</span>
                <textarea className="input" rows={3} value={what} maxLength={WHAT_MAX} onChange={(e) => setWhat(e.target.value)} autoFocus />
              </label>
              {kind === 'bug' && (
                <label className="add-game-field">
                  <span>Steps to make it happen</span>
                  <textarea className="input" rows={3} value={steps} maxLength={WHAT_MAX} onChange={(e) => setSteps(e.target.value)} />
                </label>
              )}
              {kind === 'bug' ? (
                <label className="add-game-field">
                  <span>
                    What did you expect? <small>(optional)</small>
                  </span>
                  <input className="input" value={expected} maxLength={EXPECTED_MAX} onChange={(e) => setExpected(e.target.value)} />
                </label>
              ) : (
                <label className="add-game-field">
                  <span>
                    How would it help you? <small>(optional)</small>
                  </span>
                  <textarea className="input" rows={2} value={expected} maxLength={WHAT_MAX} onChange={(e) => setExpected(e.target.value)} />
                </label>
              )}
              <div className="add-game-field">
                <span>
                  Screenshots <small>(optional)</small>
                </span>
                <div className="feedback-shots">
                  {shots.map((s, i) => (
                    <div key={s.url} className="feedback-shot" style={{ backgroundImage: `url(${s.url})` }}>
                      <button type="button" onClick={() => setShots((now) => now.filter((_, j) => j !== i))} aria-label="Remove screenshot" title="Remove">
                        {CROSS}
                      </button>
                    </div>
                  ))}
                  {shots.length < MAX_SHOTS && (
                    <button type="button" className={`feedback-add ${shots.length ? 'small' : ''}`} onClick={() => picker.current?.click()} aria-label="Add screenshots">
                      {shots.length ? PLUS : PICTURE}
                      {!shots.length && 'Add screenshots'}
                    </button>
                  )}
                  <input
                    ref={picker}
                    type="file"
                    accept="image/*"
                    multiple
                    hidden
                    onChange={(e) => {
                      void add(e.target.files ?? [])
                      e.target.value = ''
                    }}
                  />
                </div>
              </div>
              <a className="feedback-discord" href={DISCORD_URL} target="_blank" rel="noopener noreferrer">
                {DISCORD_MARK}
                Ask on Discord
              </a>
              {error && <p className="form-error">{error}</p>}
            </div>
            <footer className="confirm-actions">
              <button className="btn big ghost" onClick={close}>
                Cancel
              </button>
              <button className="btn big primary" onClick={send} disabled={!ready || sending}>
                {sending ? 'Sending…' : 'Send'}
              </button>
            </footer>
          </>
        )}
      </div>
    </dialog>
  )
}
