import { useState } from 'react'
import { inApp } from '../lib/install'
import { TESTERS_GROUP_URL, TESTING_URL } from '../lib/links'
import { TICK } from './PeopleIcons'
import { ROOK } from './RookLogo'
import { WindowDialog } from './WindowDialog'

// The robot's head (Material Icons, Apache 2.0): the card folded to a button, on the rail and in a short window.
const ANDROID =
  'M17.6 9.48l1.84-3.18c.16-.31.04-.69-.26-.85-.29-.15-.65-.06-.83.22l-1.88 3.24c-2.86-1.21-6.08-1.21-8.94 0L5.65 5.67c-.19-.29-.58-.38-.87-.2-.28.18-.37.54-.22.83L6.4 9.48C3.3 11.25 1.28 14.44 1 18h22c-.28-3.56-2.3-6.75-5.4-8.52zM7 15.25c-.69 0-1.25-.56-1.25-1.25S6.31 12.75 7 12.75s1.25.56 1.25 1.25-.56 1.25-1.25 1.25zm10 0c-.69 0-1.25-.56-1.25-1.25s.56-1.25 1.25-1.25 1.25.56 1.25 1.25-.56 1.25-1.25 1.25z'

// In this order: Google Play only lets in someone who's in the group.
const STEPS = [
  { what: 'Join the testers’ group', go: 'Join', href: TESTERS_GROUP_URL },
  { what: 'Become a tester, then install', go: 'Google Play', href: TESTING_URL },
]

/** The sidebar's card asking for testers of the Android app, and its window. Not in the app itself. */
export function TestApp({ rail }: { rail: boolean }) {
  const [open, setOpen] = useState(false)
  if (inApp()) return null
  return (
    <>
      <button className="test-app" onClick={() => setOpen(true)} aria-haspopup="dialog" aria-label="Test the Rookahead Android app" title={rail ? 'Test the Rookahead Android app' : undefined}>
        <svg className="test-app-android" viewBox="0 0 24 24" aria-hidden>
          <path d={ANDROID} />
        </svg>
        <span className="test-app-words sidebar-label">
          Test the <span>Android app</span>
        </span>
        <span className="test-app-phone" aria-hidden>
          <svg viewBox="0 0 24 24">
            <path d={ROOK} />
          </svg>
        </span>
      </button>
      {open && <TestAppWindow onClose={() => setOpen(false)} />}
    </>
  )
}

/** The two steps, the next one's button blue. A step is ticked once its page was opened: whether they joined, only Google knows. */
function TestAppWindow({ onClose }: { onClose: () => void }) {
  const [done, setDone] = useState(0)
  return (
    <WindowDialog title="Test the Rookahead Android app" className="test-app-dialog" onClose={onClose}>
      <p className="test-app-note">{done < STEPS.length ? 'We’re almost on Google Play, and we’d love your help.' : 'Thank you, it means a lot! Please keep it for two weeks.'}</p>
      <ol className="test-app-steps">
        {STEPS.map(({ what, go, href }, i) => (
          <li key={go} className={done > i ? 'done' : undefined}>
            <b>{done > i ? TICK : i + 1}</b>
            <span>{what}</span>
            <a className={`btn small ${done === i ? 'accent-btn' : 'ghost'}`} href={href} target="_blank" rel="noopener noreferrer" onClick={() => setDone((n) => Math.max(n, i + 1))}>
              {go}
            </a>
          </li>
        ))}
      </ol>
      <p className="test-app-account">Use the same Google account for both.</p>
    </WindowDialog>
  )
}
