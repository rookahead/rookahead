import { useEffect, useState } from 'react'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { PersonFace } from '../../components/Friends'
import { blockedPlayers, unblockPlayer, type Blocked } from '../../lib/friends'
import { publicFrom, setHidden, useVisibility } from '../../lib/publicProfile'
import { Row, Section } from './shared'

const DATE = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long' })

/** Settings → Privacy: who can open your profile. Public unless you turn this on; turning it on says what stops first. Under it, who you've blocked. */
export function PrivacySection() {
  const now = useVisibility()
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const hidden = now !== null && now !== 'untold' && now.hidden
  const from = publicFrom(now)
  const turn = async (on: boolean) => {
    setBusy(true)
    setError(null)
    setError(await setHidden(on))
    setBusy(false)
  }
  return (
    <Section title="Privacy">
      <label className="notify-row">
        {/* Told, and its week isn't over. */}
        <Row label="Private profile" hint={from !== null && from > Date.now() ? `Public from ${DATE.format(from)}` : undefined}>
          <span className="switch">
            <input type="checkbox" role="switch" checked={hidden} disabled={busy || now === null} onChange={() => (hidden ? void turn(false) : setAsking(true))} />
            <span className="switch-track" />
          </span>
        </Row>
      </label>
      {error && <p className="form-error">{error}</p>}
      <BlockedList />
      {asking && (
        <ConfirmDialog
          title="Make your profile private?"
          confirm="Make private"
          cancel="Keep it public"
          danger
          onConfirm={() => {
            setAsking(false)
            void turn(true)
          }}
          onClose={() => setAsking(false)}
        >
          <p>Nobody can find you by your username, and your profile link and share card stop working.</p>
          <p>Your friends still see your profile.</p>
        </ConfirmDialog>
      )}
    </Section>
  )
}

/** Who you've blocked, with the way back; nothing while there's nobody. */
function BlockedList() {
  const [list, setList] = useState<Blocked[]>([])
  const [busy, setBusy] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    void blockedPlayers().then((b) => live && b && setList(b))
    return () => {
      live = false
    }
  }, [])
  const unblock = async (name: string) => {
    setBusy(name)
    if (await unblockPlayer(name)) setList((l) => l.filter((b) => b.username !== name))
    setBusy(null)
  }
  if (!list.length) return null
  return (
    <section className="notify-group" aria-label="Blocked">
      <h3>Blocked</h3>
      <ul className="people">
        {list.map((b) => (
          <li key={b.username} className="person-row">
            <PersonFace name={b.username} url={b.avatarUrl} />
            <span className="person-text">
              <strong>{b.username}</strong>
            </span>
            <span className="person-answers">
              <button className="link-btn" disabled={busy === b.username} onClick={() => void unblock(b.username)}>
                Unblock
              </button>
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}
