import { useId } from 'react'

/** A wrong move in a puzzle: a white ✗ on red, its lines as thick as the white border. */
export function WrongMark({ size = 18 }: { size?: number }) {
  return (
    <svg className="class-icon" width={size} height={size} viewBox="0 0 100 100" role="img" aria-label="Wrong move">
      <circle cx="50" cy="50" r="47" fill="#fff" />
      <circle cx="50" cy="50" r="41.5" fill="#d81f2a" />
      <path d="M36 36l28 28M64 36 36 64" fill="none" stroke="#fff" strokeWidth={5.5} strokeLinecap="round" />
    </svg>
  )
}

/** The same mark for the right move: a tick on green. */
export function RightMark({ size = 18 }: { size?: number }) {
  return (
    <svg className="class-icon" width={size} height={size} viewBox="0 0 100 100" role="img" aria-label="Right move">
      <circle cx="50" cy="50" r="47" fill="#fff" />
      <circle cx="50" cy="50" r="41.5" fill="#12a84f" />
      <path d="M33 52l12 12 23-26" fill="none" stroke="#fff" strokeWidth={7} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export const FLAME = 'M12 2.5c.6 3.3-1.2 5.2-2.8 7C7.6 11.2 6 13 6 15.6A6 6 0 0 0 12 21.5a6 6 0 0 0 6-5.9c0-2.9-1.5-5-2.6-6.3-.3 1.6-1 2.8-2.2 3.4.4-3.7-.2-7.6-1.2-10.2z'

/** The streak flame, as on Home: a small flame cut out of it, showing what it sits on. */
export function Flame({ size = 18, lit = true }: { size?: number; lit?: boolean }) {
  const id = useId()
  return (
    <svg className={`flame ${lit ? 'lit' : ''}`} width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <mask id={id}>
        <rect width="24" height="24" fill="#fff" />
        <path fill="#000" d="M12 19.4a2.8 2.8 0 0 1-2.8-2.8c0-1.7 1.3-2.7 2.3-4.2.5 1 1.2 1.6 1.9 2.2.9.8 1.4 1.6 1.4 2.6a2.6 2.6 0 0 1-2.8 2.2z" />
      </mask>
      <path d={FLAME} mask={`url(#${id})`} />
    </svg>
  )
}

const ICONS = {
  hint: <path d="M9 19.4h6M10 22.4h4M8.2 15.9a6 6 0 1 1 7.6 0c-.6.5-.8 1-.8 1.5H9c0-.5-.2-1-.8-1.5ZM12 .9v1.6M4.4 3.7l1.3 1.3M19.6 3.7l-1.3 1.3M1.3 11.3h1.8M20.9 11.3h1.8" />,
  solution: <path d="M2.2 12S5.8 5.4 12 5.4 21.8 12 21.8 12 18.2 18.6 12 18.6 2.2 12 2.2 12ZM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z" />,
  retry: <path d="M4 5v5h5M4.6 14a7.5 7.5 0 1 0 1.7-7.300L4 9" />,
  analyse: (
    <>
      <circle cx="11" cy="11" r="6.5" />
      <path d="M16 16l4.5 4.500M11 8.500v5M8.5 11h5" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.500V12l3 2" />
    </>
  ),
  // A solved puzzle's numbers (Rated): its theme and how hard it was; its time has the clock.
  theme: <path d="M4.5 4.5h6v6h-6zM13.5 4.5h6v6h-6zM4.5 13.5h6v6h-6zM13.5 13.5h6v6h-6z" />,
  difficulty: <path d="M5 20v-8M12 20V5M19 20v-6M3 20h18" />,
  // Sprint's: your best run, and how a past puzzle went.
  best: <path d="M7.5 4h9v5.500a4.500 4.500 0 0 1-9 0zM7.500 5.500H4.500v1.500a3 3 0 0 0 3 3M16.500 5.500h3v1.500a3 3 0 0 1-3 3M12 14v3.500M8.500 20h7" />,
  result: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M8.500 12.300l2.400 2.400 4.600-5" />
    </>
  ),
  // Play it out: a position played on against the computer.
  playout: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M10.2 8.6v6.8l5.4-3.4z" />
    </>
  ),
  options: (
    <>
      <path d="M4 7h8M18 7h2M4 17h2M12 17h8" />
      <circle cx="15" cy="7" r="2.5" />
      <circle cx="9" cy="17" r="2.5" />
    </>
  ),
}

// A rated puzzle's numbers, solid: a fork, weights and a clock. Each drawing fills its square from top to bottom, so at one height they're the same height to the eye.
const FACTS = {
  theme: (
    <svg viewBox="2 2 20 20" aria-hidden>
      <rect x="2" y="2" width="8" height="8" rx="2.2" />
      <rect x="14" y="2" width="8" height="8" rx="2.2" />
      <path d="M7.1 8.1 12.9 17.4 11 18.6 5.2 9.3zM16.9 8.1 11.1 17.4 13 18.6 18.8 9.3z" />
      <circle cx="12" cy="18.3" r="3.7" />
    </svg>
  ),
  difficulty: (
    <svg viewBox="0 0 28 20" aria-hidden>
      <rect y="8.4" width="28" height="3.2" rx="1.6" />
      <rect x="1.5" y="3.6" width="3.3" height="12.8" rx="1.5" />
      <rect x="6.5" width="4.5" height="20" rx="1.9" />
      <rect x="17" width="4.5" height="20" rx="1.9" />
      <rect x="23.2" y="3.6" width="3.3" height="12.8" rx="1.5" />
    </svg>
  ),
  clock: (
    <svg viewBox="2 2 20 20" aria-hidden>
      <path fillRule="evenodd" d="M12 2a10 10 0 1 1 0 20a10 10 0 0 1 0-20zM10.7 6.7v5.3a1.3 1.3 0 0 0 .55 1.06l3.3 2.35a1.3 1.3 0 0 0 1.5-2.12l-2.75-1.96V6.7a1.3 1.3 0 0 0-2.6 0z" />
    </svg>
  ),
}

export const FactIcon = ({ name }: { name: keyof typeof FACTS }) => FACTS[name]

/** The puzzle panel's line icons (24×24), drawn like the page's other actions. */
export function PuzzleIcon({ name }: { name: keyof typeof ICONS }) {
  return (
    <svg className="line-icon" viewBox="0 0 24 24" aria-hidden>
      {ICONS[name]}
    </svg>
  )
}
