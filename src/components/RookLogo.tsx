export const ROOK = 'M5 3H8V5H10.5V3H13.5V5H16V3H19V11H15.5C15.5 15 16.5 17 19.5 18V21H4.5V18C7.5 17 8.5 15 8.5 11H5ZM10.01 6.5L9.09 9.7H11.19L12.11 6.5ZM14.51 6.5L13.59 9.7H15.69L16.61 6.5Z'

/** The Rookahead mark: a rook with two eyes that lean as AHEAD does in the wordmark (16°), looking ahead. */
export function RookLogo() {
  return (
    <span className="brand-logo" aria-hidden>
      <svg viewBox="0 0 24 24" fill="currentColor">
        <path d={ROOK} />
      </svg>
    </span>
  )
}
