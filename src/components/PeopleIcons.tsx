import type { ReactNode } from 'react'

// Friends and messages: their icons, solid unless they're lines (index.css, svg.solid and svg.line).
// `box`: for the ones that stand in a row, so each drawing is 18 of its 24 tall and in the middle (the bell's and the
// magnifier's are too, and the nut is as drawn).
const svg = (d: ReactNode, line = false, box = '0 0 24 24') => (
  <svg viewBox={box} className={line ? 'line' : 'solid'} aria-hidden>
    {d}
  </svg>
)

/** Friends: two pawns, the one behind showing past a gap. */
export const FRIENDS_ICON = svg(
  <>
    <path d="M8.7 3.4a3.9 3.9 0 0 1 2.6 6.8h.5a.95.95 0 0 1 0 1.9h-.75c.25 2.7 1.5 4.6 3.3 6.1.5.4.65.8.65 1.4v.4c0 .7-.5 1.2-1.2 1.2H3.6c-.7 0-1.2-.5-1.2-1.2v-.4c0-.6.15-1 .65-1.4 1.8-1.5 3.05-3.4 3.3-6.1H5.6a.95.95 0 0 1 0-1.9h.5A3.9 3.9 0 0 1 8.7 3.4Z" />
    <path d="M15.6 5.1a3.5 3.5 0 0 1 2.5 5.9h.4a.9.9 0 0 1 0 1.8h-.65c.2 2.3 1.3 3.95 2.9 5.25.45.35.6.75.6 1.25v.7c0 .65-.45 1.2-1.1 1.2h-3.1c.2-.4.3-.9.3-1.4v-.4c0-1.05-.35-1.9-1.15-2.55-1.35-1.1-2.2-2.4-2.6-4.05.75-.4 1.2-1.15 1.2-2 0-.75-.35-1.4-.9-1.85.45-.85.65-1.75.6-2.7a5.7 5.7 0 0 0-.2-1.1c.4-.05.8-.05 1.2-.05Z" />
  </>,
  false,
  '0 .43 23.73 23.73',
)
/** Messages: a speech bubble with the rook's battlements along its top, as the bell has. */
export const MESSAGES_ICON = svg(
  <path d="M2.4 4.4c0-.65.5-1.2 1.2-1.2h2.7v2.5h3.3V3.2h4.8v2.5h3.3V3.2h2.7c.7 0 1.2.55 1.2 1.2v10.5a2.6 2.6 0 0 1-2.6 2.6h-6.4l-4.9 3.9a.8.8 0 0 1-1.3-.62V17.5H5a2.6 2.6 0 0 1-2.6-2.6Z" />,
  false,
  '-.25 .14 24.51 24.51',
)
/** Write to someone: the bubble plain, for a small button. */
export const BUBBLE = svg(
  <path d="M5 3.2h14a2.6 2.6 0 0 1 2.6 2.6v9.1a2.6 2.6 0 0 1-2.6 2.6h-6.4l-4.9 3.9a.8.8 0 0 1-1.3-.62V17.5H5a2.6 2.6 0 0 1-2.6-2.6V5.8A2.6 2.6 0 0 1 5 3.2z" />,
)
export const SWORD = svg(<path d="M20.5 3.5l-.6 4.3-8.7 8.7 1.3 1.3-1.6 1.6-2.3-2.3-3 3a1.5 1.5 0 0 1-2.1 0 1.5 1.5 0 0 1 0-2.1l3-3-2.3-2.3 1.6-1.6 1.3 1.3 8.7-8.7Z" />)
/** Watch. */
export const EYE = svg(
  <path
    fillRule="evenodd"
    d="M12 5c4.7 0 8.4 3 10.1 6.3.2.4.2.9 0 1.3C20.4 16 16.7 19 12 19S3.6 16 1.9 12.6c-.2-.4-.2-.9 0-1.3C3.6 8 7.3 5 12 5Zm0 2.6a4.4 4.4 0 1 0 0 8.8 4.4 4.4 0 0 0 0-8.8Zm0 2.3a2.1 2.1 0 1 1 0 4.2 2.1 2.1 0 0 1 0-4.2Z"
  />,
)
export const PLUS = svg(<path d="M12 5v14M5 12h14" />, true)
export const TICK = svg(<path d="M5 12.5 10 17.5 19 7.5" />, true)
export const DOTS = svg(
  <>
    <circle cx="12" cy="5.5" r="1.9" />
    <circle cx="12" cy="12" r="1.9" />
    <circle cx="12" cy="18.5" r="1.9" />
  </>,
)
export const FLAG = svg(<path d="M6 21V4M6 4.5h11.5l-2.5 4 2.5 4H6" />, true)
export const SHARE = svg(<path d="M13.5 4.2v4C7 8.8 3.6 12.6 2.8 19c2.6-3.3 5.9-4.8 10.7-4.8v4.1l7.8-7.05z" />)
export const BLOCK = svg(<path d="M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17ZM6 6l12 12" />, true)
export const PERSON = svg(<path d="M12 3.6a4.3 4.3 0 1 1 0 8.6 4.3 4.3 0 0 1 0-8.6ZM12 13.8c4 0 7.2 2.2 8.3 5.2.3.8-.3 1.6-1.1 1.6H4.8c-.8 0-1.4-.8-1.1-1.6 1.1-3 4.3-5.2 8.3-5.2Z" />)
export const UNFRIEND = svg(<path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />, true)
export const SEND = svg(<path d="M12 19V5m-6 6 6-6 6 6" />, true)
export const SEARCH = svg(<path d="M10.5 4a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13ZM15.5 15.5l4.5 4.5" />, true)
