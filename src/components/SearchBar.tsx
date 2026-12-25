// The site's search bar, with the filters in it: My games' and the openings'. The filters that are on are pills under it.
import type { ReactNode } from 'react'
import { SEARCH } from './PeopleIcons'
import { PillTabs } from './PillTabs'
import { WindowDialog } from './WindowDialog'

const SLIDERS = (
  <svg className="line" viewBox="0 0 24 24" aria-hidden>
    <path d="M3 7.5h9.2M18.8 7.5H21M3 16.5h2.2M11.8 16.5H21" />
    <circle cx="15.5" cy="7.5" r="3.1" />
    <circle cx="8.5" cy="16.5" r="3.1" />
  </svg>
)

/** The search, and the sliders that open the filters: lit while any is on. */
export const SearchBar = ({ value, placeholder, filtered, onChange, onFilters }: { value: string; placeholder: string; filtered: boolean; onChange: (value: string) => void; onFilters: () => void }) => (
  <div className="my-games-bar">
    <label>
      {SEARCH}
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} spellCheck={false} autoComplete="off" enterKeyHint="search" />
    </label>
    <button className={`icon-btn ${filtered ? 'on' : ''}`} onClick={onFilters} aria-label="Filters" title="Filters">
      {SLIDERS}
    </button>
  </div>
)

/** The filters that are on, each a pill that takes it off. */
export function FiltersOn<K extends string>({ on, onRemove, onClear }: { on: [K, string][]; onRemove: (key: K) => void; onClear: () => void }) {
  if (!on.length) return null
  return (
    <div className="my-games-on">
      {on.map(([key, label]) => (
        <button key={key} className="my-games-pill" onClick={() => onRemove(key)} aria-label={`Remove ${label}`}>
          {label}
          <span aria-hidden>✕</span>
        </button>
      ))}
      <button className="link-btn" onClick={onClear}>
        Clear all
      </button>
    </div>
  )
}

/** One filter's choices, under its name. */
export const FilterRow = <T extends string>({ label, value, options, onChange }: { label: string; value: T; options: (readonly [T, string])[]; onChange: (value: T) => void }) => (
  <div className="add-game-field">
    <span aria-hidden>{label}</span>
    <PillTabs large label={label} value={value} options={options} onChange={onChange} />
  </div>
)

/** The filters' window: nothing changes until they're applied. */
export const FiltersWindow = ({ none, children, onClear, onApply, onClose }: { none: boolean; children: ReactNode; onClear: () => void; onApply: () => void; onClose: () => void }) => (
  <WindowDialog title="Filters" className="filters-dialog" onClose={onClose}>
    <div className="add-game">
      {children}
      <div className="add-game-foot">
        <button className="btn line-btn" disabled={none} onClick={onClear}>
          Clear all
        </button>
        <button
          className="btn accent-btn"
          onClick={(e) => {
            onApply()
            e.currentTarget.closest('dialog')?.close()
          }}
        >
          Apply
        </button>
      </div>
    </div>
  </WindowDialog>
)
