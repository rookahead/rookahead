import { useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { joinTesters, TESTER_DAYS, useMyBadges, type MyBadges } from '../lib/badges'
import { TESTERS_GROUP_URL, TESTING_URL } from '../lib/links'
import { loadTesters, saveTesters, type TestStep } from '../lib/testers'
import { TICK } from './PeopleIcons'
import { Sheet } from './Sheet'
import { WindowDialog } from './WindowDialog'

const TITLE = 'Test the Rookahead Android app'

// In this order: Google Play only lets in someone who's in the group.
const STEPS = [
  { what: 'Join the testers’ group', go: 'Join', did: 'I joined', href: TESTERS_GROUP_URL },
  { what: 'Become a tester, then install', go: 'Google Play', did: 'I installed it', href: TESTING_URL },
]

/** A plain button for it (the Get started page): the window on a computer, the sheet on a phone. */
export function TestAppButton({ className, phone, children }: { className: string; phone: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)
  return (
    <>
      <button className={className} onClick={() => setOpen(true)} aria-haspopup="dialog">
        {children}
      </button>
      {/* On the page's body, so the look of the page it's on stays out of it. */}
      {open && createPortal(phone ? <TestAppSheet onClose={close} /> : <TestAppWindow onClose={close} />, document.body)}
    </>
  )
}

/** The two steps, opened from elsewhere (Help us get better, the Badges card). */
export function TestAppSteps({ onClose }: { onClose: () => void }) {
  return useMediaQuery('(max-width: 1140px)') ? <TestAppSheet onClose={onClose} /> : <TestAppWindow onClose={onClose} />
}

/** The window, on a computer. */
function TestAppWindow({ onClose }: { onClose: () => void }) {
  const [steps, set] = useSteps()
  const mine = useMyBadges()
  return (
    <WindowDialog title={TITLE} className="test-app-dialog" onClose={onClose}>
      <p className="test-app-note">{noteFor(steps, mine)}</p>
      <Steps steps={steps} set={set} />
    </WindowDialog>
  )
}

function TestAppSheet({ onClose }: { onClose: () => void }) {
  const [steps, set] = useSteps()
  const mine = useMyBadges()
  return (
    <Sheet bottom title={TITLE} sub={noteFor(steps, mine)} onClose={onClose}>
      <div className="test-app-sheet">
        <Steps steps={steps} set={set} />
      </div>
    </Sheet>
  )
}

const noteFor = (steps: TestStep[], mine: MyBadges | null) => {
  const day = mine?.tester?.day
  if (day && !mine!.badges.some((b) => b.kind === 'tester')) return `Day ${day} of ${TESTER_DAYS}. Thank you, it means a lot!`
  return steps.every((s) => s === 'done') ? 'Thank you, it means a lot! Please keep it for two weeks.' : 'We’re almost on Google Play, and we’d love your help.'
}

type Reached = (i: number, to: 'opened' | 'done') => void

/** How far they got, kept for next time. */
function useSteps(): [TestStep[], Reached] {
  const [steps, setSteps] = useState<TestStep[]>(() => loadTesters().steps)
  const set: Reached = (i, to) => {
    const next = steps.map((s, j) => (j === i ? to : s))
    saveTesters({ steps: [next[0], next[1]] })
    setSteps(next)
    // Signed in, the badge's days can start; a guest's Join counts once they have an account (badges.ts).
    if (i === 0) void joinTesters()
  }
  return [steps, set]
}

/**
 * The two steps, the next one's button blue. Only Google knows who joined, so a step's button opens its page and then asks:
 * it's ticked when they say so. Its words open the page again.
 */
function Steps({ steps, set }: { steps: TestStep[]; set: Reached }) {
  const next = steps.findIndex((s) => s !== 'done')
  return (
    <>
      <ol className="test-app-steps">
        {STEPS.map(({ what, go, did, href }, i) => {
          const look = `btn small ${next === i ? 'accent-btn' : 'ghost'}`
          const page = { href, target: '_blank', rel: 'noopener noreferrer' }
          return (
            <li key={go} className={steps[i] === 'done' ? 'done' : undefined}>
              <b>{steps[i] === 'done' ? TICK : i + 1}</b>
              {steps[i] ? <a {...page}>{what}</a> : <span>{what}</span>}
              {steps[i] === null && (
                <a className={look} {...page} onClick={() => set(i, 'opened')}>
                  {go}
                </a>
              )}
              {steps[i] === 'opened' && (
                <button className={look} onClick={() => set(i, 'done')}>
                  {did}
                </button>
              )}
            </li>
          )
        })}
      </ol>
      <p className="test-app-account">Use the same Google account for both.</p>
    </>
  )
}
