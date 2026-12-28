// What Play's pages share on desktop, in Analysis's frame (index.css, .an): round buttons, the move buttons, Focus,
// a finished game's buttons and result, and the setups' times.
import { useEffect, useState, type ReactNode } from 'react'
import { CUP, TROPHY } from '../../components/HomePlay'
import { HoldButton } from '../../components/HoldButton'
import { NavIcon, SolidIcon } from '../../components/NavIcons'
import { ResultMark } from '../../components/ResultMark'
import { Sheet } from '../../components/Sheet'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import { SPEED_ICON } from '../../components/SpeedIcon'
import type { Tool } from '../../components/ToolFan'
import { NavItemIcon } from '../../components/Sidebar'
import { timeText } from '../../lib/clock'
import { ONLINE_CLOCKS } from '../../lib/lichessPlay'
import { KNIGHT } from '../../lib/nav'
import type { Speed } from '../../lib/speed'

type IconName = Parameters<typeof SolidIcon>[0]['name']

/** A round button: one of the solid icons, its name as the tooltip, and a count on its corner if it has one. */
export function RoundButton({ icon, label, title = label, onClick, disabled, count }: { icon: IconName; label: string; title?: string; onClick: () => void; disabled?: boolean; count?: number }) {
  return (
    <button className="icon-btn rp-round" onClick={onClick} disabled={disabled} aria-label={count ? `${label}, ${count} used` : label} title={title}>
      <SolidIcon name={icon} />
      {count ? <span className="round-count">{count}</span> : null}
    </button>
  )
}

export function BackButton({ onClick, to = 'Play' }: { onClick: () => void; to?: string }) {
  return (
    <button className="icon-btn rp-round an-back" onClick={onClick} aria-label={`Back to ${to}`} title={`Back to ${to}`}>
      <NavIcon name="back" />
    </button>
  )
}

/** The knight: the game on the Analysis board. */
export function AnalyseButton({ onClick, disabled }: { onClick: () => void; disabled?: boolean }) {
  return (
    <button className="icon-btn rp-round rp-knight" onClick={onClick} disabled={disabled} aria-label="Analyse" title="Analyse">
      <NavItemIcon item={KNIGHT} />
    </button>
  )
}

/** The four move buttons. `live`: the game's latest position is on the board. */
export function MoveSteps({ ply, last, live, onShow }: { ply: number; last: number; live: boolean; onShow: (ply: number) => void }) {
  const step = (name: 'first' | 'prev' | 'next' | 'last', label: string, title: string, to: number, off: boolean) => (
    <HoldButton className="icon-btn rp-step" onStep={() => onShow(to)} disabled={off} aria-label={label} title={title}>
      <NavIcon name={name} />
    </HoldButton>
  )
  return (
    <nav className="rp-steps an-end" aria-label="Move navigation">
      {step('first', 'First move', 'First move (↑)', 0, ply === 0)}
      {step('prev', 'Previous move', 'Previous move (←)', ply - 1, ply === 0)}
      {step('next', 'Next move', 'Next move (→)', ply + 1, live)}
      {step('last', 'Last move', 'Back to the game (↓)', last, live)}
    </nav>
  )
}

const FOCUS_KEY = 'rookahead.playFocus'

function readFocus(): boolean {
  try {
    return localStorage.getItem(FOCUS_KEY) === '1'
  } catch {
    return false
  }
}

/**
 * Focus (desktop): the sidebar steps aside, the players stand beside the board and it takes the window's height.
 * Remembered for the next game, against Cassie or online. `focused`: it's on and this game is showing.
 */
export function useFocus(active: boolean, phone: boolean) {
  const [focus, setFocus] = useState(readFocus)
  const focused = focus && active && !phone
  useEffect(() => {
    if (!focused) return
    const root = document.documentElement
    root.dataset.focus = ''
    return () => {
      delete root.dataset.focus
    }
  }, [focused])
  const toggleFocus = () => {
    try {
      if (focus) localStorage.removeItem(FOCUS_KEY)
      else localStorage.setItem(FOCUS_KEY, '1')
    } catch {
      // Storage unavailable: not remembered.
    }
    setFocus(!focus)
  }
  return { focused, toggleFocus }
}

/** A game's tools behind the gear: Share, Focus (desktop) and Flip. */
export function boardTools({ onShare, canShare, focused, onFocus, onFlip, phone }: { onShare: () => void; canShare: boolean; focused: boolean; onFocus: () => void; onFlip: () => void; phone: boolean }): Tool[] {
  return [
    { label: 'Share game', icon: <SolidIcon name="share" />, onClick: onShare, disabled: !canShare },
    ...(phone ? [] : [{ label: focused ? 'Leave focus' : 'Focus', icon: <SolidIcon name={focused ? 'unfocus' : 'focus'} />, onClick: onFocus }]),
    { label: 'Flip board', icon: <SolidIcon name="flip" />, onClick: onFlip },
  ]
}

/** Focus's column beside the board: your opponent at the top, you at the foot, and the way out in the window's corner. */
export function FocusPlayers({ onLeave, children }: { onLeave: () => void; children: ReactNode }) {
  return (
    <>
      <button className="icon-btn rp-round play-focus-close" onClick={onLeave} aria-label="Leave focus" title="Leave focus (Esc)">
        <SolidIcon name="close" />
      </button>
      <aside className="play-players">{children}</aside>
    </>
  )
}

/** A finished game's buttons, level with the board's top: quiet ones, then the main one at the right end. */
export function OverActions({ children }: { children: ReactNode }) {
  return <div className="rv-start play-over">{children}</div>
}

export function QuietAction({ label, onClick, disabled }: { label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button className="rv-go quiet" onClick={onClick} disabled={disabled}>
      {label}
    </button>
  )
}

export function MainAction({ label, onClick, disabled }: { label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button className="rv-go play-go" onClick={onClick} disabled={disabled}>
      {label}
      <NavIcon name="next" />
    </button>
  )
}

/** How a game ended, with your new rating once Lichess has it. A game called off has no mark. */
export function ResultCard({ result, title, detail, rating, post }: { result: 'win' | 'loss' | 'draw' | null; title: string; detail: string; rating?: { rating: number; diff: number } | null; /** Post to feed. */ post?: ReactNode }) {
  return (
    <section className="an-card play-result" role="status">
      {result && <ResultMark result={result} />}
      <div className="rv-said">
        <strong>{title}</strong>
        {detail && <p>{detail}</p>}
      </div>
      {rating && (
        <span className="play-rating" title="Your Lichess rating">
          <b>{rating.rating}</b>
          <i className={rating.diff > 0 ? 'up' : rating.diff < 0 ? 'down' : ''}>{signed(rating.diff)}</i>
        </span>
      )}
      {post}
    </section>
  )
}

export const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '±0')

/** A player on one side of a new game's face-off. */
export function VsCard({ side, picture, name, rating }: { side: 'you' | 'them'; picture: ReactNode; name: ReactNode; rating?: ReactNode }) {
  return (
    <div className={`vs-card ${side}`}>
      {picture}
      <span className="vs-name">
        <strong>{name}</strong>
        {rating != null && <span>{rating}</span>}
      </span>
    </div>
  )
}

/** The time controls on offer, a group a speed: what's kept (`value`) and what's shown ("10+5"). */
export interface ClockGroup {
  name: string
  speed: Speed
  clocks: { value: string; label: string }[]
}

/** What Lichess has for each speed, online or against a friend. */
export const onlineGroup = (g: { group: string; clocks: readonly string[] }): ClockGroup => ({ name: g.group, speed: g.group.toLowerCase() as Speed, clocks: g.clocks.map((value) => ({ value, label: timeText(value) })) })
export const ONLINE_CLOCK_GROUPS = ONLINE_CLOCKS.map(onlineGroup)

function SpeedMark({ speed }: { speed: Speed }) {
  return (
    <svg className={`play-speed ${speed === 'untimed' ? 'line' : ''}`} viewBox="0 0 24 24" aria-hidden>
      <path d={SPEED_ICON[speed]} />
    </svg>
  )
}

/** Every time in a row a speed, after the speed's icon. */
export function TimeRows({ groups, value, onPick }: { groups: ClockGroup[]; value: string; onPick: (value: string) => void }) {
  // As many columns as the longest row has times, so every time is the same width.
  const columns = Math.max(...groups.map((g) => g.clocks.length))
  return (
    <div className="play-times-rows" role="radiogroup" aria-label="Time">
      {groups.map((g) => (
        <div key={g.name} className="play-times-row" style={{ gridTemplateColumns: `var(--time-name, 104px) repeat(${columns}, minmax(0, 1fr))` }}>
          <span>
            <SpeedMark speed={g.speed} />
            {g.name}
          </span>
          {g.clocks.map((c) => (
            <button
              key={c.value}
              role="radio"
              aria-checked={c.value === value}
              className={`play-pick ${c.value === value ? 'on' : ''}`}
              // One on its own (Untimed) is a word: it takes two times' width.
              style={g.clocks.length === 1 ? { gridColumn: 'span 2' } : undefined}
              onClick={() => onPick(c.value)}
            >
              {c.label}
            </button>
          ))}
        </div>
      ))}
    </div>
  )
}

/** A phone's times, in a sheet from the foot of the screen, a card a speed: picking one shuts it. */
export function TimeSheet({ groups, value, onPick, onClose }: { groups: ClockGroup[]; value: string; onPick: (value: string) => void; onClose: () => void }) {
  return (
    <Sheet bottom handle title="Choose a time control" onClose={onClose}>
      <div className="time-sheet" role="radiogroup" aria-label="Time">
        {groups.map((g) => (
          <section key={g.name} className="time-card">
            <h3>
              <SpeedMark speed={g.speed} />
              {g.name}
            </h3>
            <div style={{ gridTemplateColumns: `repeat(${g.clocks.length}, minmax(0, 1fr))` }}>
              {g.clocks.map((c) => (
                <button
                  key={c.value}
                  role="radio"
                  aria-checked={c.value === value}
                  className={`play-pick ${c.value === value ? 'on' : ''}`}
                  onClick={(e) => {
                    onPick(c.value)
                    e.currentTarget.closest('dialog')?.close()
                  }}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </section>
        ))}
      </div>
    </Sheet>
  )
}

/**
 * An online game's time and Rated or Casual, side by side as on the Play online card. The time opens the others under
 * it (in a sheet on a phone), and picking one closes them; the other block says which of the two it is, and pressing
 * it changes it.
 */
export function OnlineTime({ groups, value, onPick, rated, onRated }: { groups: ClockGroup[]; value: string; onPick: (value: string) => void; rated: boolean; /** Not when it can only be casual. */ onRated?: (rated: boolean) => void }) {
  const [open, setOpen] = useState(false)
  const group = groups.find((g) => g.clocks.some((c) => c.value === value)) ?? groups[0]
  const label = group.clocks.find((c) => c.value === value)?.label ?? value
  // A phone has no room under it: the times open in a sheet from the foot.
  const phone = useMediaQuery('(max-width: 1140px)')
  return (
    <div>
      <div className="play-times-top">
        <button className="play-time" aria-expanded={open} aria-label={`Time: ${label}, ${group.name.toLowerCase()}. Change`} onClick={() => setOpen(!open)}>
          <SpeedMark speed={group.speed} />
          <strong>{label}</strong>
          <svg className="play-time-chevron" viewBox="0 0 24 24" aria-hidden>
            <path d="M6 9l6 6 6-6" />
          </svg>
        </button>
        {onRated && (
          <button
            className="play-rated"
            aria-pressed={rated}
            onClick={() => onRated(!rated)}
            title={rated ? 'Rated: counts for your Lichess rating. Change' : 'Casual: doesn’t count for your rating. Change'}
          >
            <svg viewBox="0 0 24 24" aria-hidden>
              <path d={rated ? TROPHY : CUP} />
            </svg>
            {rated ? 'Rated' : 'Casual'}
          </button>
        )}
      </div>
      {open && phone && <TimeSheet groups={groups} value={value} onPick={onPick} onClose={() => setOpen(false)} />}
      {open && !phone && (
        <TimeRows
          groups={groups}
          value={value}
          onPick={(v) => {
            onPick(v)
            setOpen(false)
          }}
        />
      )}
    </div>
  )
}

/** White, random or black, each with its disc. */
export function SidePicker({ value, onPick }: { value: 'white' | 'black' | 'random'; onPick: (side: 'white' | 'black' | 'random') => void }) {
  return (
    <div className="play-picks three" role="radiogroup" aria-label="You play">
      {(['white', 'random', 'black'] as const).map((c) => (
        <button key={c} role="radio" aria-checked={value === c} className={`play-pick ${value === c ? 'on' : ''}`} onClick={() => onPick(c)}>
          <i className={`play-disc ${c}`} aria-hidden />
          {c === 'random' ? 'Random' : c === 'white' ? 'White' : 'Black'}
        </button>
      ))}
    </div>
  )
}
