import { useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { joinTesters, TESTER_DAYS, useMyBadges, type MyBadges } from '../lib/badges'
import { inApp } from '../lib/install'
import { TESTERS_GROUP_URL, TESTING_URL } from '../lib/links'
import { loadTesters, onAndroid, saveTesters, type TestStep } from '../lib/testers'
import { CROSS, TICK } from './PeopleIcons'
import { ROOK } from './RookLogo'
import { Sheet } from './Sheet'
import { WindowDialog } from './WindowDialog'

// The robot's head (Material Icons, Apache 2.0): the card folded to a button, on the rail and in a short window.
const ANDROID =
  'M17.6 9.48l1.84-3.18c.16-.31.04-.69-.26-.85-.29-.15-.65-.06-.83.22l-1.88 3.24c-2.86-1.21-6.08-1.21-8.94 0L5.65 5.67c-.19-.29-.58-.38-.87-.2-.28.18-.37.54-.22.83L6.4 9.48C3.3 11.25 1.28 14.44 1 18h22c-.28-3.56-2.3-6.75-5.4-8.52zM7 15.25c-.69 0-1.25-.56-1.25-1.25S6.31 12.75 7 12.75s1.25.56 1.25 1.25-.56 1.25-1.25 1.25zm10 0c-.69 0-1.25-.56-1.25-1.25s.56-1.25 1.25-1.25 1.25.56 1.25 1.25-.56 1.25-1.25 1.25z'

const TITLE = 'Test the Rookahead Android app'

// In this order: Google Play only lets in someone who's in the group.
const STEPS = [
  { what: 'Join the testers’ group', go: 'Join', did: 'I joined', href: TESTERS_GROUP_URL },
  { what: 'Become a tester, then install', go: 'Google Play', did: 'I installed it', href: TESTING_URL },
]

/** The card's words, and the phone rising from its foot. */
const CARD = (
  <>
    <span className="test-app-words">
      Test the <span>Android app</span>
    </span>
    <span className="test-app-phone" aria-hidden>
      <svg viewBox="0 0 24 24">
        <path d={ROOK} />
      </svg>
    </span>
  </>
)

/** The sidebar's card asking for testers of the Android app, and its window. Not in the app itself. */
export function TestApp({ rail }: { rail: boolean }) {
  const [open, setOpen] = useState(false)
  if (inApp()) return null
  return (
    <>
      <button className="test-app" onClick={() => setOpen(true)} aria-haspopup="dialog" aria-label={TITLE} title={rail ? TITLE : undefined}>
        <svg className="test-app-android" viewBox="0 0 24 24" aria-hidden>
          <path d={ANDROID} />
        </svg>
        {CARD}
      </button>
      {open && <TestAppWindow onClose={() => setOpen(false)} />}
    </>
  )
}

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

/** The two steps, opened from elsewhere (the Badges card). */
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

/** Home on an Android phone: the sidebar's card made wide, until it's closed or both steps are done, and its sheet. */
export function TestAppBanner() {
  const [closed, setClosed] = useState(() => loadTesters().closed)
  const [open, setOpen] = useState(false)
  if (!onAndroid() || closed) return null
  const close = () => {
    saveTesters({ ...loadTesters(), closed: true })
    setClosed(true)
  }
  return (
    <section className="test-banner" aria-label="Rookahead for Android">
      <button className="test-app" onClick={() => setOpen(true)} aria-haspopup="dialog" aria-label={TITLE}>
        {CARD}
      </button>
      <button className="icon-btn" onClick={close} aria-label="Not now">
        {CROSS}
      </button>
      {open && (
        <TestAppSheet
          onClose={() => {
            setOpen(false)
            setClosed(loadTesters().closed)
          }}
        />
      )}
    </section>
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
    saveTesters({ ...loadTesters(), steps: [next[0], next[1]] })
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
