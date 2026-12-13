import { useEffect, useRef, useState } from 'react'
import { GoPublicDialog } from '../../components/ShareProfile'
import { chosenPiece, DefaultFace, Face, isPhoto, namePiece, PIECE_NAMES, type FacePiece } from '../../components/DefaultFace'
import { changeUsername, chooseAvatarPiece, findPhoto, keptPhoto, openAccountPage, removePhoto, uploadAvatar, useAccount, backToPhoto } from '../../lib/account'
import { setPublic, usePublicProfile } from '../../lib/publicProfile'
import { UsernameField } from '../auth/fields'
import { Row, Section } from './shared'

const PERKS: [string, string][] = [
  ['M4 7a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3zM9 20h6M12 16v4', 'The same games, reviews and puzzle progress on your phone and computer'],
  ['M12 3l7 3v5c0 4.5-3 8.5-7 10-4-1.5-7-5.5-7-10V6z', 'Nothing lost if this browser’s data is cleared'],
  ['M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20a7.5 7.5 0 0 1 15 0', 'Your own username and photo'],
]

/** Guests: what an account gives you, and the way to one. */
function GuestProfile() {
  const { status } = useAccount()
  return (
    <Section title="Profile" lead="You’re using Rookahead as a guest, so everything is kept in this browser only.">
      <div className="settings-guest">
        <h3>Make it yours</h3>
        <ul className="settings-perks">
          {PERKS.map(([d, text]) => (
            <li key={text}>
              <svg viewBox="0 0 24 24" aria-hidden>
                <path d={d} />
              </svg>
              {text}
            </li>
          ))}
        </ul>
        <div className="settings-guest-actions">
          <button className="btn signup-btn" disabled={status === 'loading'} onClick={() => openAccountPage('signup')}>
            Sign up, it’s free
          </button>
          <button className="btn ghost" disabled={status === 'loading'} onClick={() => openAccountPage('login')}>
            Log in
          </button>
        </div>
      </div>
    </Section>
  )
}

/** Renaming: the username box (checks it's free as you type), then Save. */
function UsernameEditor({ current, onDone }: { current: string; onDone: () => void }) {
  const [name, setName] = useState(current)
  const [ok, setOk] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  return (
    <form
      className="settings-inline-form"
      onSubmit={async (e) => {
        e.preventDefault()
        if (!ok) return
        setBusy(true)
        setError(null)
        const err = await changeUsername(name)
        setBusy(false)
        if (err) setError(err)
        else onDone()
      }}
    >
      <UsernameField value={name} onChange={setName} onStatus={setOk} current={current} />
      {error && <p className="form-error">{error}</p>}
      <div className="settings-form-actions">
        <button type="button" className="btn ghost" onClick={onDone}>
          Cancel
        </button>
        <button className="btn primary" disabled={!ok || busy}>
          {busy ? 'Saving…' : 'Save username'}
        </button>
      </div>
    </form>
  )
}

/** Whether anyone can open your profile's link. Turning it on says what it shows first. */
function PublicRow() {
  const isPublic = usePublicProfile()
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const turn = async (on: boolean) => {
    setBusy(true)
    setError(null)
    const problem = await setPublic(on)
    setBusy(false)
    setError(problem)
  }
  return (
    <>
      <Row label="Public profile">
        <label className="switch">
          <input type="checkbox" role="switch" aria-label="Public profile" checked={isPublic ?? false} disabled={busy || isPublic == null} onChange={() => (isPublic ? void turn(false) : setAsking(true))} />
          <span className="switch-track" />
        </label>
      </Row>
      {error && <p className="form-error">{error}</p>}
      {asking && (
        <GoPublicDialog
          confirm="Make public"
          onConfirm={() => {
            setAsking(false)
            void turn(true)
          }}
          onClose={() => setAsking(false)}
        />
      )}
    </>
  )
}

/** Your face: your photo or one of six pieces, in one row. A photo stays there when you pick a piece. */
function AvatarRow() {
  const { username, avatarUrl } = useAccount()
  const picker = useRef<HTMLInputElement>(null)
  const [kept, setKept] = useState(keptPhoto)
  // What's being saved: the choice shows at once.
  const [saving, setSaving] = useState<'photo' | FacePiece | null>(null)
  const [error, setError] = useState<string | null>(null)
  const using = isPhoto(avatarUrl)
  const photo = using ? avatarUrl : kept
  const now = saving ?? (using ? 'photo' : (chosenPiece(avatarUrl) ?? namePiece(username ?? '')))

  useEffect(() => {
    let live = true
    if (!using) void findPhoto().then((url) => live && setKept(url))
    return () => {
      live = false
    }
  }, [using])

  const save = async (choice: 'photo' | FacePiece, action: () => Promise<string | null>) => {
    setSaving(choice)
    setError(null)
    const problem = await action()
    setKept(keptPhoto())
    setSaving(null)
    setError(problem)
  }
  const pick = () => picker.current?.click()

  return (
    <>
      <div className="settings-row wide avatar-row">
        <div className="avatar-row-head">
          <span className="settings-row-label">Avatar</span>
          {photo ? (
            <>
              <button className="link-btn" disabled={saving != null} onClick={pick}>
                Change photo
              </button>
              <button className="link-btn" disabled={saving != null} onClick={() => void save(using ? namePiece(username ?? '') : now, removePhoto)}>
                Remove photo
              </button>
            </>
          ) : (
            photo === null && (
              <button className="link-btn" disabled={saving != null} onClick={pick}>
                Add a photo
              </button>
            )
          )}
        </div>
        <div className="avatar-tiles" role="radiogroup" aria-label="Avatar">
          {photo ? (
            <button role="radio" aria-checked={now === 'photo'} aria-label="Your photo" title="Your photo" className={`user-avatar ${now === 'photo' ? 'active' : ''}`} disabled={saving != null} onClick={() => now !== 'photo' && void save('photo', () => backToPhoto(photo))}>
              <Face url={photo} name={username ?? ''} />
            </button>
          ) : (
            <button className="user-avatar avatar-add" aria-label="Add a photo" title="Add a photo" disabled={saving != null || photo === undefined} onClick={pick}>
              <svg viewBox="0 0 24 24" aria-hidden>
                <path d="M12 5v14M5 12h14" />
              </svg>
            </button>
          )}
          {PIECE_NAMES.map((piece) => (
            <button
              key={piece}
              role="radio"
              aria-checked={now === piece}
              aria-label={piece}
              title={piece[0].toUpperCase() + piece.slice(1)}
              className={`user-avatar ${now === piece ? 'active' : ''}`}
              disabled={saving != null}
              onClick={() => void save(piece, () => chooseAvatarPiece(piece))}
            >
              <DefaultFace name="" piece={piece} />
            </button>
          ))}
        </div>
        <input
          ref={picker}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (file) void save('photo', () => uploadAvatar(file))
          }}
        />
      </div>
      {error && <p className="form-error">{error}</p>}
    </>
  )
}

/** What you can change about how you appear: the same rows here and in the profile's Edit profile. */
export function ProfileRows() {
  const { username } = useAccount()
  const [renaming, setRenaming] = useState(false)
  return (
    <>
      <AvatarRow />
      {renaming && username ? (
        <Row wide>
          <UsernameEditor current={username} onDone={() => setRenaming(false)} />
        </Row>
      ) : (
        <Row label="Username" hint={<strong className="settings-value">{username ?? '…'}</strong>}>
          <button className="btn ghost small" disabled={!username} onClick={() => setRenaming(true)}>
            Change
          </button>
        </Row>
      )}
      {username && <PublicRow />}
    </>
  )
}

/** Settings → Profile: how you appear, and your email. */
export function ProfileSection() {
  const { status, account } = useAccount()
  if (status === 'guest') return <GuestProfile />
  if (status === 'loading' || !account) {
    return (
      <Section title="Profile">
        <p className="settings-loading">Signing in…</p>
      </Section>
    )
  }
  return (
    <Section title="Profile" lead="How you appear on Rookahead.">
      <ProfileRows />
      <Row label="Email" hint={<span className="settings-value">{account.email}</span>} />
    </Section>
  )
}
