/** The engine as a chip with how deep it has looked inside: a tap opens Stockfish's settings. */
export function EngineChip({ on, depth, onOpen }: { on: boolean; depth?: number; onOpen: () => void }) {
  return (
    <button className={`engine-chip ${on ? '' : 'off'}`} aria-label="Stockfish settings" onClick={onOpen}>
      <svg viewBox="0 0 36 36" aria-hidden>
        <path d="M12.5 2.5V33.5M18 2.5V33.5M23.5 2.5V33.5M2.5 12.5H33.5M2.5 18H33.5M2.5 23.5H33.5" />
        <rect x="6" y="6" width="24" height="24" rx="6" />
      </svg>
      <b aria-hidden>{on ? depth : ''}</b>
    </button>
  )
}
