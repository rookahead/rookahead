import { useAccount } from '../../lib/account'
import type { NotifyKind, Settings } from '../../lib/settings'
import { Row, Section } from './shared'

const GROUPS: { title: string; friends?: boolean; kinds: [NotifyKind, string][] }[] = [
  { title: 'Play', kinds: [['challenges', 'Challenges']] },
  {
    title: 'Friends',
    friends: true,
    kinds: [
      ['requests', 'Friend requests'],
      ['games', 'Games friends send you'],
    ],
  },
  {
    title: 'Rookahead',
    kinds: [
      ['news', 'What’s new'],
      ['announcements', 'Announcements'],
    ],
  },
]

/** What the bell tells you about, each on until you turn it off. */
export function NotificationsSection({ settings, onChange }: { settings: Settings; onChange: (patch: Partial<Settings>) => void }) {
  const guest = useAccount().status === 'guest'
  const off = settings.notifyOff
  return (
    <Section title="Notifications" lead="What the bell tells you about.">
      {GROUPS.filter((g) => !(g.friends && guest)).map((g) => (
        <section key={g.title} className="notify-group" aria-label={g.title}>
          <h3>{g.title}</h3>
          {g.kinds.map(([kind, label]) => (
            <label key={kind} className="notify-row">
              <Row label={label}>
                <span className="switch">
                  <input type="checkbox" role="switch" checked={!off.includes(kind)} onChange={() => onChange({ notifyOff: off.includes(kind) ? off.filter((k) => k !== kind) : [...off, kind] })} />
                  <span className="switch-track" />
                </span>
              </Row>
            </label>
          ))}
        </section>
      ))}
    </Section>
  )
}
