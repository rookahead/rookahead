import { useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { joinTesters, TESTER_DAYS, useMyBadges, type MyBadges } from '../lib/badges'
import { onAndroid } from '../lib/install'
import { APP_URL, TESTERS_GROUP_URL, TESTING_URL } from '../lib/links'
import { loadTesters, saveTesters, type TestStep } from '../lib/testers'
import { logUse } from '../lib/usage'
import { BadgeMark } from './BadgeMark'
import { TICK } from './PeopleIcons'
import { Sheet } from './Sheet'
import { closeWindow, WindowDialog } from './WindowDialog'

const title = () => (onAndroid() ? 'Get the Rookahead app' : 'Get the Android app')

// In this order: Google Play only lets in someone who's in the group.
const STEPS = [
  { what: 'Join our Google group', why: 'Only members can install it', go: 'Join', did: 'I joined', href: TESTERS_GROUP_URL },
  { what: 'Become a tester', why: 'Same Google account', go: 'Open', did: 'I’m a tester', href: TESTING_URL },
  { what: 'Install the app', why: 'From Google Play', go: 'Install', did: 'I installed it', href: APP_URL },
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

/** The steps, opened from elsewhere (Become a contributor, the Badges card). */
export function TestAppSteps({ onClose }: { onClose: () => void }) {
  return useMediaQuery('(max-width: 1140px)') ? <TestAppSheet onClose={onClose} /> : <TestAppWindow onClose={onClose} />
}

/** The window, on a computer. */
function TestAppWindow({ onClose }: { onClose: () => void }) {
  const [steps, set] = useSteps()
  const mine = useMyBadges()
  const note = noteFor(steps, mine)
  return (
    <WindowDialog title={title()} className="test-app-dialog" onClose={onClose}>
      {note && <p className="test-app-note">{note}</p>}
      <Steps steps={steps} set={set} mine={mine} close={closeWindow} />
    </WindowDialog>
  )
}

function TestAppSheet({ onClose }: { onClose: () => void }) {
  const [steps, set] = useSteps()
  const mine = useMyBadges()
  return (
    <Sheet bottom title={title()} sub={noteFor(steps, mine)} onClose={onClose}>
      <div className="test-app-sheet">
        <Steps steps={steps} set={set} mine={mine} close={(el) => el?.close()} />
      </div>
    </Sheet>
  )
}

const noteFor = (steps: TestStep[], mine: MyBadges | null) => {
  const day = mine?.tester?.day
  if (day && !mine!.badges.some((b) => b.kind === 'tester')) return `Day ${day} of ${TESTER_DAYS}. Thank you, it means a lot!`
  return steps.every((s) => s === 'done') ? 'Thank you, it means a lot!' : undefined
}

type Reached = (i: number, to: 'opened' | 'done') => void

/** How far they got, kept for next time. */
function useSteps(): [TestStep[], Reached] {
  const [steps, setSteps] = useState<TestStep[]>(() => loadTesters().steps)
  const set: Reached = (i, to) => {
    const next = loadTesters().steps.map((s, j) => (j === i ? to : s))
    saveTesters({ steps: [next[0], next[1], next[2]] })
    setSteps(next)
    // Signed in, the badge's days can start; a guest's Join counts once they have an account (badges.ts).
    if (i === 0) void joinTesters()
  }
  return [steps, set]
}

/**
 * The steps, the next one's button blue. Only Google knows who joined, so a step's button opens its page and then asks:
 * it's ticked when they say so. Its words open the page again.
 */
function Steps({ steps, set, mine, close }: { steps: TestStep[]; set: Reached; mine: MyBadges | null; close: (el: HTMLDialogElement | null) => void }) {
  const next = steps.findIndex((s) => s !== 'done')
  return (
    <>
      <ol className="test-app-steps">
        {STEPS.map(({ what, why, go, did, href }, i) => {
          const look = `btn small ${next === i ? 'accent-btn' : 'ghost'}`
          const page = { href, target: '_blank', rel: 'noopener noreferrer' }
          return (
            <li key={go} className={steps[i] === 'done' ? 'done' : undefined}>
              <b>{steps[i] === 'done' ? TICK : i + 1}</b>
              <span>
                {steps[i] ? <a {...page}>{what}</a> : what}
                <small>{why}</small>
              </span>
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
      <div className="test-app-foot">
        {!mine?.badges.some((b) => b.kind === 'tester') && (
          <span>
            <BadgeMark badge={{ kind: 'tester', no: null }} />
            Bonus: a Tester badge
          </span>
        )}
        {next >= 0 && (
          <button
            onClick={(e) => {
              STEPS.forEach((_, i) => set(i, 'done'))
              logUse('help', 'have-app')
              close(e.currentTarget.closest('dialog'))
            }}
          >
            I have it already
          </button>
        )}
      </div>
    </>
  )
}
