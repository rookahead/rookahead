import type { ReactNode } from 'react'
import { PillTabs } from './PillTabs'

export type StatTab = readonly [id: string, label: string, panel: ReactNode]

/**
 * A phone's card of stats, one kind at a time. The panels lie over each other, so the card is as tall as its tallest
 * and the page doesn't move as you switch. A `value` it doesn't have shows its first.
 */
export function StatTabs({ label, tabs, value, onChange }: { label: string; tabs: StatTab[]; value: string; onChange: (id: string) => void }) {
  const on = tabs.some(([id]) => id === value) ? value : tabs[0][0]
  return (
    <section className="home-card stat-tabs" aria-label={label}>
      <PillTabs label={label} value={on} options={tabs.map(([id, text]) => [id, text] as const)} onChange={onChange} />
      <div className="stat-tabs-panels">
        {tabs.map(([id, , panel]) => (
          <div key={id} className={id === on ? 'on' : ''}>
            {panel}
          </div>
        ))}
      </div>
    </section>
  )
}
