// Drawn in lines (index.css, .line-icon), like the page's other actions; Play stays solid, as media controls are.
const PATHS = {
  first: <path d="M7 6v12m10-12-6 6 6 6" />,
  prev: <path d="m15 6-6 6 6 6" />,
  next: <path d="m9 6 6 6-6 6" />,
  last: <path d="M17 6v12M7 6l6 6-6 6" />,
  play: <path className="solid" d="M8.5 6.5v11l8.5-5.5z" />,
  pause: <path d="M9 6v12m6-12v12" />,
  back: <path d="M19 12H5m6-6-6 6 6 6" />,
}

/** A move-control icon (24×24), shared by Analysis and Play. */
export function NavIcon({ name }: { name: keyof typeof PATHS }) {
  return (
    <svg className="line-icon" viewBox="0 0 24 24" aria-hidden>
      {PATHS[name]}
    </svg>
  )
}

/** Flip board: a rounded square turning round, the same everywhere (move controls, headers, menus). */
export function FlipIcon() {
  return (
    <svg className="line-icon" viewBox="0 0 24 24" aria-hidden>
      <path d="M5 14.5v-6A3.5 3.5 0 0 1 8.5 5H16m-2-2 2 2-2 2m5 2.5v6a3.5 3.5 0 0 1-3.5 3.5H8m2-2-2 2 2 2" />
    </svg>
  )
}

/** Sounds on or off: the speaker, crossed out when muted. */
export function SoundIcon({ muted }: { muted: boolean }) {
  return (
    <svg className="line-icon" viewBox="0 0 24 24" aria-hidden>
      <path d={muted ? 'M4 9.5h3.5L12 5.5v13l-4.5-4H4zM16 9.5l5 5M21 9.5l-5 5' : 'M4 9.5h3.5L12 5.5v13l-4.5-4H4zM15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11'} />
    </svg>
  )
}

/** Share: three joined dots, the sign everyone knows (not an arrow, which reads like Load's). */
export function ShareIcon() {
  return (
    <svg className="line-icon" viewBox="0 0 24 24" aria-hidden>
      <circle cx="18" cy="5.5" r="2.5" />
      <circle cx="6" cy="12" r="2.5" />
      <circle cx="18" cy="18.5" r="2.5" />
      <path d="M8.2 10.8 15.8 6.7M8.2 13.2l7.6 4.1" />
    </svg>
  )
}

/** New board: a board with a plus. */
export function NewBoardIcon() {
  return (
    <svg className="line-icon" viewBox="0 0 24 24" aria-hidden>
      <rect x="2.5" y="2.5" width="14" height="14" rx="2" />
      <path d="M2.5 9.5h14M9.5 2.5v14M19.5 15v7M16 18.5h7" />
    </svg>
  )
}

/** Load a game: an open folder. */
export function LoadIcon() {
  return (
    <svg className="line-icon" viewBox="0 0 24 24" aria-hidden>
      <path d="M3.5 18V6.5a2 2 0 0 1 2-2h3.8l2 2h6.2a2 2 0 0 1 2 2V10" />
      <path d="M3.5 18l2.4-6.2A2.5 2.5 0 0 1 8.2 10.2h12.3a1 1 0 0 1 .95 1.3l-2 6.3a2.5 2.5 0 0 1-2.4 1.7H4.5a1 1 0 0 1-1-1.5z" />
    </svg>
  )
}

// The same signs, solid (index.css, .solid-icon): Analysis's round buttons. A part marked .thick is a heavy line.
const SOLID = {
  share: <path d="M13.5 4.2v4C7 8.8 3.6 12.6 2.8 19c2.6-3.3 5.9-4.8 10.7-4.8v4.1l7.8-7.05z" />,
  newBoard: (
    <>
      <path fillRule="evenodd" d="M5 2.5h10A2.5 2.5 0 0 1 17.5 5v6.5a6.5 6.5 0 0 0-6 6H5A2.5 2.5 0 0 1 2.5 15V5A2.5 2.5 0 0 1 5 2.5zM10.6 4.8v4.6h4.6V4.8zM4.8 10.6v4.6h4.6v-4.6z" />
      <path className="thick" d="M18 14.5v7M14.5 18h7" />
    </>
  ),
  load: (
    <>
      <path d="M2.5 16V6a2 2 0 0 1 2-2h4.3l2 2H17a2 2 0 0 1 2 2v1H8a3.4 3.4 0 0 0-3.2 2.3z" />
      <path d="M8.1 10.6h12.4a1.2 1.2 0 0 1 1.1 1.6l-2.2 6.5a2 2 0 0 1-1.9 1.3H4.4a1 1 0 0 1-.95-1.3l2.75-6.8a2 2 0 0 1 1.9-1.3z" />
    </>
  ),
  flip: (
    <>
      <path className="thick" d="M5 13.5V9.2a3.7 3.7 0 0 1 3.7-3.7H14M19 10.5v4.3a3.7 3.7 0 0 1-3.7 3.7H10" />
      <path d="M13.5 1.6v7.8l5.6-3.9zM10.5 14.6v7.8l-5.6-3.9z" />
    </>
  ),
}

// Each drawing's own square, just as wide as its longer side, so they all come out the same size and centred. The
// new board's is moved up and left: its corner and its plus then end just as far from the round button's edge.
const SOLID_BOX: Record<keyof typeof SOLID, string> = {
  share: '2.8 2.35 18.5 18.5',
  newBoard: '1.9 1.9 20.3 20.3',
  load: '2.5 2.4 19.2 19.2',
  flip: '1.6 1.6 20.8 20.8',
}

export function SolidIcon({ name }: { name: keyof typeof SOLID }) {
  return (
    <svg className="solid-icon" viewBox={SOLID_BOX[name]} aria-hidden>
      {SOLID[name]}
    </svg>
  )
}
