// Drawn in lines (index.css, .line-icon), like the page's other actions; Play stays solid, as media controls are.
const PATHS = {
  first: <path d="M7 6v12m10-12-6 6 6 6" />,
  // Moved towards their tips: their open ends reach further, so centred by their width they look off in a circle.
  prev: <path d="m14 6-6 6 6 6" />,
  next: <path d="m10 6 6 6-6 6" />,
  /** Both at once: the phone's closed arrows. */
  steps: <path d="m9 7-5 5 5 5M15 7l5 5-5 5" />,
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

/** Sounds on or off: the speaker, crossed out when muted. */
export function SoundIcon({ muted }: { muted: boolean }) {
  return (
    <svg className="line-icon" viewBox="0 0 24 24" aria-hidden>
      <path d={muted ? 'M4 9.5h3.5L12 5.5v13l-4.5-4H4zM16 9.5l5 5M21 9.5l-5 5' : 'M4 9.5h3.5L12 5.5v13l-4.5-4H4zM15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11'} />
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

// The same signs, solid (index.css, .solid-icon): the round buttons on Analysis, Game review and Play. A part marked .thick is a heavy line.
const SOLID = {
  // A paper plane, its fold cut out.
  share: <path d="M20.21 2.27 3.21 8.17a1.2 1.2 0 0 0-.29 2.12l5.62 3.83 5.59-5.59a.95.95 0 0 1 1.34 1.34l-5.59 5.59 3.93 5.72a1.2 1.2 0 0 0 2.13-.29l5.8-17.1a1.2 1.2 0 0 0-1.53-1.52z" />,
  picture: <path fillRule="evenodd" d="M5.6 3.8h12.8a3.2 3.2 0 0 1 3.2 3.2v10a3.2 3.2 0 0 1-3.2 3.2H5.6a3.2 3.2 0 0 1-3.2-3.2V7a3.2 3.2 0 0 1 3.2-3.2zM8 6.9a1.9 1.9 0 1 0 0 3.8a1.9 1.9 0 0 0 0-3.8zM5.7 17.7h12.6a.7.7 0 0 0 .58-1.09l-3.72-5.56a1 1 0 0 0-1.64-.03l-2.94 4.18-1.68-1.85a1 1 0 0 0-1.48 0l-2.24 3.19a.7.7 0 0 0 .52 1.16z" />,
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
  // The sides change ends: one arrow going down round the corner, the other up.
  flip: (
    <g transform="rotate(90 12 12)">
      <path className="thick" d="M5 13.5V9.2a3.7 3.7 0 0 1 3.7-3.7H14M19 10.5v4.3a3.7 3.7 0 0 1-3.7 3.7H10" />
      <path d="M13.5 1.6v7.8l5.6-3.9zM10.5 14.6v7.8l-5.6-3.9z" />
    </g>
  ),
  bin: <path d="M216,48H176V40a24,24,0,0,0-24-24H104A24,24,0,0,0,80,40v8H40a8,8,0,0,0,0,16h8V208a16,16,0,0,0,16,16H192a16,16,0,0,0,16-16V64h8a8,8,0,0,0,0-16ZM112,168a8,8,0,0,1-16,0V104a8,8,0,0,1,16,0Zm48,0a8,8,0,0,1-16,0V104a8,8,0,0,1,16,0Zm0-120H96V40a8,8,0,0,1,8-8h48a8,8,0,0,1,8,8Z" />,
  takeback: (
    <>
      <path className="thick" d="M9 8.5h5.2a5.2 5.2 0 0 1 0 10.4H8" />
      <path d="M9.6 2.9v11.2L2.6 8.5z" />
    </>
  ),
  hint: (
    <>
      <path d="M12 2a6.9 6.9 0 0 0-4.1 12.45c.65.5 1.1 1.2 1.1 2V17h6v-.55c0-.8.45-1.5 1.1-2A6.9 6.9 0 0 0 12 2z" />
      <path d="M9 18.4h6v.9A2.7 2.7 0 0 1 12.3 22h-.6A2.7 2.7 0 0 1 9 19.3z" />
    </>
  ),
  out: <path className="thick" style={{ strokeWidth: 3.2 }} d="M3.6 20.4 20.4 3.6M7.6 3.6h12.8v12.8" />,
  close: <path className="thick" style={{ strokeWidth: 3.2 }} d="M3.6 3.6 20.4 20.4M20.4 3.6 3.6 20.4" />,
  // From Phosphor Icons (MIT), on its 256 grid: a handshake, a flag, a raised hand, four arrows out and in.
  draw: <path d="M254.3,107.91,228.78,56.85a16,16,0,0,0-21.47-7.15L182.44,62.13,130.05,48.27a8.14,8.14,0,0,0-4.1,0L73.56,62.13,48.69,49.7a16,16,0,0,0-21.47,7.15L1.7,107.9a16,16,0,0,0,7.15,21.47l27,13.51,55.49,39.63a8.06,8.06,0,0,0,2.71,1.25l64,16a8,8,0,0,0,7.6-2.1l40-40,15.08-15.08,26.42-13.21a16,16,0,0,0,7.15-21.46Zm-54.89,33.37L165,113.72a8,8,0,0,0-10.68.61C136.51,132.27,116.66,130,104,122L147.24,80h31.81l27.21,54.41Zm-41.87,41.86L99.42,168.61l-49.2-35.14,28-56L128,64.28l9.8,2.59-45,43.68-.08.09a16,16,0,0,0,2.72,24.81c20.56,13.13,45.37,11,64.91-5L188,152.66Zm-25.72,34.8a8,8,0,0,1-7.75,6.06,8.13,8.13,0,0,1-1.95-.24L80.41,213.33a7.89,7.89,0,0,1-2.71-1.25L51.35,193.26a8,8,0,0,1,9.3-13l25.11,17.94L126,208.24A8,8,0,0,1,131.82,217.94Z" />,
  resign: <path d="M239.22,59.44l-45.63,95.82a3.54,3.54,0,0,1-.16.34l-34.21,71.84a8,8,0,1,1-14.44-6.88L173.62,160H40a8,8,0,0,1-5.66-13.66L76.69,104,34.34,61.66A8,8,0,0,1,40,48H232a8,8,0,0,1,7.22,11.44Z" />,
  abort: <path d="M216,104v48a88,88,0,0,1-176,0V64a16,16,0,0,1,32,0v56a8,8,0,0,0,16,0V32a16,16,0,0,1,32,0v80a8,8,0,0,0,16,0V48a16,16,0,0,1,32,0v80.67A48.08,48.08,0,0,0,128,176a8,8,0,0,0,16,0,32,32,0,0,1,32-32,8,8,0,0,0,8-8V104a16,16,0,0,1,32,0Z" />,
  chat: <path d="M5 3.2h14a2.6 2.6 0 0 1 2.6 2.6v9.1a2.6 2.6 0 0 1-2.6 2.6h-6.4l-4.9 3.9a.8.8 0 0 1-1.3-.62V17.5H5a2.6 2.6 0 0 1-2.6-2.6V5.8A2.6 2.6 0 0 1 5 3.2z" />,
  comments: <path fillRule="evenodd" d="M5 3.2h14a2.6 2.6 0 0 1 2.6 2.6v9.1a2.6 2.6 0 0 1-2.6 2.6h-6.4l-4.9 3.9a.8.8 0 0 1-1.3-.62V17.5H5a2.6 2.6 0 0 1-2.6-2.6V5.8A2.6 2.6 0 0 1 5 3.2zM7.2 7.1a1 1 0 0 0 0 2h9.6a1 1 0 0 0 0-2zM7.2 11.6a1 1 0 0 0 0 2h6a1 1 0 0 0 0-2z" />,
  report: <path fillRule="evenodd" d="M10.27 3.2a2 2 0 0 1 3.46 0l8.5 14.8A2 2 0 0 1 20.5 21h-17a2 2 0 0 1-1.73-3l8.5-14.8zM10.75 8.6h2.5l-.45 6.2h-1.6zm1.25 7.6a1.45 1.45 0 1 0 0 2.9 1.45 1.45 0 0 0 0-2.9z" />,
  info: <path fillRule="evenodd" d="M12 1.9a10.1 10.1 0 1 1 0 20.2 10.1 10.1 0 0 1 0-20.2zm0 4.3a1.55 1.55 0 1 0 0 3.1 1.55 1.55 0 0 0 0-3.1zm-1.45 4.9v6.9h2.9v-6.9z" />,
  focus: <path d="M109.66,146.34a8,8,0,0,1,0,11.32L83.31,184l18.35,18.34A8,8,0,0,1,96,216H48a8,8,0,0,1-8-8V160a8,8,0,0,1,13.66-5.66L72,172.69l26.34-26.35A8,8,0,0,1,109.66,146.34ZM83.31,72l18.35-18.34A8,8,0,0,0,96,40H48a8,8,0,0,0-8,8V96a8,8,0,0,0,13.66,5.66L72,83.31l26.34,26.35a8,8,0,0,0,11.32-11.32ZM208,40H160a8,8,0,0,0-5.66,13.66L172.69,72,146.34,98.34a8,8,0,0,0,11.32,11.32L184,83.31l18.34,18.35A8,8,0,0,0,216,96V48A8,8,0,0,0,208,40Zm3.06,112.61a8,8,0,0,0-8.72,1.73L184,172.69l-26.34-26.35a8,8,0,0,0-11.32,11.32L172.69,184l-18.35,18.34A8,8,0,0,0,160,216h48a8,8,0,0,0,8-8V160A8,8,0,0,0,211.06,152.61Z" />,
  unfocus: <path d="M144,104V64a8,8,0,0,1,13.66-5.66L172,72.69l30.34-30.35a8,8,0,0,1,11.32,11.32L183.31,84l14.35,14.34A8,8,0,0,1,192,112H152A8,8,0,0,1,144,104Zm-40,40H64a8,8,0,0,0-5.66,13.66L72.69,172,42.34,202.34a8,8,0,0,0,11.32,11.32L84,183.31l14.34,14.35A8,8,0,0,0,112,192V152A8,8,0,0,0,104,144Zm3.06-87.39a8,8,0,0,0-8.72,1.73L84,72.69,53.66,42.34A8,8,0,0,0,42.34,53.66L72.69,84,58.34,98.34A8,8,0,0,0,64,112h40a8,8,0,0,0,8-8V64A8,8,0,0,0,107.06,56.61ZM183.31,172l14.35-14.34A8,8,0,0,0,192,144H152a8,8,0,0,0-8,8v40a8,8,0,0,0,13.66,5.66L172,183.31l30.34,30.35a8,8,0,0,0,11.32-11.32Z" />,
}

// Each drawing's square, 20px on a round button, with the room round the drawing that makes them all look the same
// size. The same width isn't enough: an arrow into the corners looks far bigger than a handshake as wide. How big
// one looks is a disc's width for its shape (0.45), its reach (0.4) and its ink (0.15), multiplied together; each comes to
// 16, or 18.5px on its longer side if that's smaller. They're centred by their reach, mostly.
const SOLID_BOX: Record<keyof typeof SOLID, string> = {
  share: '0.8 0.05 23 23',
  picture: '0.7 0.7 22.6 22.6',
  newBoard: '-1.01 -1.01 26.12 26.12',
  load: '0.04 -0.06 24.13 24.13',
  flip: '0.64 0.64 22.73 22.73',
  bin: '-10 -18 276 276',
  takeback: '1.07 1.87 20.86 20.86',
  hint: '1.24 1.24 21.53 21.53',
  out: '-1.36 -1.36 26.72 26.72',
  close: '-1.94 -1.94 27.89 27.89',
  draw: '-9.5 -22.3 274.9 274.9',
  resign: '10.9 -11.3 249.7 249.7',
  abort: '-5 -2.2 258.4 258.4',
  chat: '0.6 0.6 22.8 22.8',
  comments: '0.6 0.6 22.8 22.8',
  info: '0.6 0.6 22.8 22.8',
  report: '0.6 0.6 22.8 22.8',
  focus: '2.2 2.7 251.2 251.2',
  unfocus: '3.7 3.7 248.5 248.5',
}

export type SolidName = keyof typeof SOLID

/** One of these drawn inside another picture, at x, y and this size. */
export const SolidGlyph = ({ name, x, y, size, fill }: { name: SolidName; x: number; y: number; size: number; fill: string }) => (
  <svg x={x} y={y} width={size} height={size} viewBox={SOLID_BOX[name]} fill={fill}>
    {SOLID[name]}
  </svg>
)

export function SolidIcon({ name }: { name: SolidName }) {
  return (
    <svg className="solid-icon" viewBox={SOLID_BOX[name]} aria-hidden>
      {SOLID[name]}
    </svg>
  )
}

/** The board editor: Phosphor's pencil (MIT), solid, the same size to the eye as the rest. */
export const PlusIcon = () => (
  <svg className="line-icon" viewBox="0 0 24 24" aria-hidden>
    <path d="M12 5v14M5 12h14" />
  </svg>
)

export function PencilIcon() {
  return (
    <svg className="solid-icon" viewBox="-12 -12 280 280" aria-hidden>
      <path d="M227.31,73.37,182.63,28.68a16,16,0,0,0-22.63,0L36.69,152A15.86,15.86,0,0,0,32,163.31V208a16,16,0,0,0,16,16H92.69A15.86,15.86,0,0,0,104,219.31L227.31,96a16,16,0,0,0,0-22.63ZM192,108.68,147.31,64l24-24L216,84.68Z" />
    </svg>
  )
}
