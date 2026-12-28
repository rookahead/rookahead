import { useState, type CSSProperties, type ReactNode } from 'react'
import { useBoardPrefs } from '../lib/boardPrefs'
import { timeText } from '../lib/clock'
import { ONLINE_CLOCKS, type OnlineClock } from '../lib/lichessPlay'
import type { MyGame } from '../lib/myGames'
import { ONLINE_CLOCK_GROUPS, TimeSheet } from '../pages/play/parts'
import { boardColors } from './Board'
import { useDailyPuzzle } from './DailyCard'
import { MateBoard } from './HomeArt'
import { CUP, TROPHY, usePlay } from './HomePlay'
import { LichessLogo } from './LichessLogo'
import { Link } from './Link'
import { PlayFriendWindow } from './PlayFriendWindow'
import { COACH_HEAD } from './RookCoach'
import { SPEED_ICON } from './SpeedIcon'

/**
 * A card's subject: the same small square in the same corner, swaying a little and blinking. It's a picture bigger than
 * what's drawn (the faint sheet over the whole of it), as some graphics cards cut a leaning picture's own edge into steps.
 */
const Subject = ({ children }: { children: ReactNode }) => (
  <svg className="hp-subject" viewBox="13 7 94 92" aria-hidden>
    <rect x="13" y="7" width="94" height="92" fill="#888" fillOpacity=".004" />
    {children}
  </svg>
)

const COACH = (
  <Subject>
    <path className="body" d={COACH_HEAD} />
    <g className="eyes">
      <ellipse cx="45" cy="54" rx="7" ry="9.5" />
      <ellipse cx="75" cy="54" rx="7" ry="9.5" />
    </g>
  </Subject>
)

/** The bots: a rook up to something, one eyebrow raised. */
const BOT = (
  <Subject>
    <path className="body" d={COACH_HEAD} />
    <g className="eyes">
      <path d="M33 50.5L56 52.5A11.5 11.5 0 0 1 33 50.5ZM64 52.5L87 50.5A11.5 11.5 0 0 1 64 52.5Z" />
      <path className="brow" d="M65 43L88 38" />
    </g>
  </Subject>
)

/** Your friend: crowned, in thick black glasses that slip down now and then, so the eyes look over them. */
const FRIEND = (
  <Subject>
    <path className="body" d="M22 94A4 4 0 0 1 18 90V25Q18 19.5 22.5 23L37 35L56.5 14Q60 10.5 63.5 14L83 35L97.5 23Q102 19.5 102 25V90A4 4 0 0 1 98 94Z" />
    <g className="under">
      <ellipse cx="45" cy="56" rx="5.5" ry="7.5" />
      <ellipse cx="75" cy="56" rx="5.5" ry="7.5" />
    </g>
    <g className="glasses">
      <g transform="translate(60 58) scale(1.18)">
        <path d="M-32 -8.5Q-32 -10 -30.5 -10H30.5Q32 -10 32 -8.5L30.5 7.5Q30.2 10 27.5 10H8Q5.5 10 4.9 7.5L4 -0.5Q0 -3 -4 -0.5L-4.9 7.5Q-5.5 10 -8 10H-27.5Q-30.2 10 -30.5 7.5Z" />
        <path className="lens" d="M-25.5 -5H-8.5L-9.5 5.5H-24.5ZM25.5 -5H8.5L9.5 5.5H24.5Z" />
        <path className="glint" d="M-22 -2.5H-15M12 -2.5H19" />
      </g>
    </g>
  </Subject>
)

/** What's in a card of this pattern, Home's and the Puzzles page's: its name, one short line, and its subject. */
export const Words = ({ name, line, children }: { name: string; line?: string; children: ReactNode }) => (
  <>
    <strong>{name}</strong>
    {line && <small>{line}</small>}
    <span className="hp-art">{children}</span>
  </>
)

/**
 * Desktop Home's right column (DESIGN.md), as tall as the window: four cards of one pattern (the words at the top left, one
 * subject at the bottom right), then Play online. Bots and a friend wait while a game of yours is on. A phone's Play page is
 * the same (`page`), where a friend is picked on their own page.
 */
export function HomePanel({ active, games, page }: { active: boolean; games: MyGame[]; page?: boolean }) {
  const play = usePlay(active, games)
  const { rating } = useDailyPuzzle()
  const { boardTheme, palette } = useBoardPrefs()
  const squares = boardColors(boardTheme, palette)
  const [friends, setFriends] = useState<DOMRect | null>(null)
  return (
    <>
      <nav className="hp-tiles" aria-label="Puzzles and play">
        <Link to="/puzzles/rated" className="hp-tile puzzles" style={{ '--sq-light': squares.light, '--sq-dark': squares.dark } as CSSProperties}>
          <Words name="Puzzles" line={`Rating ${rating}`}>
            <MateBoard />
          </Words>
        </Link>
        <Link to="/play/coach" className="hp-tile coach">
          <Words name="Coach" line="Learn with live feedback">
            {COACH}
          </Words>
        </Link>
        <Link to="/play/computer" className="hp-tile bots" inert={play.playing}>
          <Words name="Bots">{BOT}</Words>
        </Link>
        {page ? (
          <Link to="/play/friend" className="hp-tile friend" inert={play.playing}>
            <Words name="Play a friend">{FRIEND}</Words>
          </Link>
        ) : (
          <button className="hp-tile friend" inert={play.playing} aria-haspopup="dialog" onClick={(e) => setFriends(e.currentTarget.getBoundingClientRect())}>
            <Words name="Play a friend">{FRIEND}</Words>
          </button>
        )}
      </nav>
      <Online active={active} play={play} sheet={page} />
      {friends && <PlayFriendWindow from={friends} onClose={() => setFriends(null)} />}
    </>
  )
}

/** Play online: how many are on Lichess now, your time and rated or casual, and Start. */
function Online({ active, play, sheet }: { active: boolean; play: ReturnType<typeof usePlay>; /** The other times come in a sheet from the foot (a phone's). */ sheet?: boolean }) {
  const { online, linked, playing, group, busy, change, go, goLabel, line, live } = play
  // The other times, open in the card under the one picked, or in the sheet. Leaving the page closes them, so it's always found shut.
  const [picking, setPicking] = useState(false)
  if (!active && picking) setPicking(false)
  const speed = (name: string) => (
    <svg viewBox="0 0 24 24" aria-hidden>
      <path d={SPEED_ICON[name === 'Classical' ? 'classical' : 'rapid']} />
    </svg>
  )
  return (
    <>
      <section className="hp-online" aria-labelledby="hp-online">
        <h2 id="hp-online">{playing ? 'Game in progress' : 'Play online'}</h2>
        <p className="hp-line">
          <span>
            {(live != null || (linked && !playing)) && <i className="tile-live" aria-hidden />}
            {live != null ? `${live.toLocaleString('en-US')} online` : line}
          </span>
          {/* Whose players and clocks these are: every online game here is a Lichess game. A longer line has the row to itself. */}
          {(live != null || (linked && !playing)) && (
            <span>
              Powered by Lichess
              <LichessLogo />
            </span>
          )}
        </p>
        <div className="hp-play">
          {linked && !playing && (
            <div className="hp-controls">
              <button className="hp-time" aria-expanded={picking} {...(sheet ? { 'aria-haspopup': 'dialog' } : { 'aria-controls': 'hp-times' })} aria-label={`Time: ${timeText(online.clock)}, ${group.toLowerCase()}. Change`} onClick={() => setPicking(!picking)}>
                {speed(group)}
                <strong>{timeText(online.clock)}</strong>
                <svg className="hp-down" viewBox="0 0 24 24" aria-hidden>
                  <path d="M6 9l6 6 6-6" />
                </svg>
              </button>
              <button
                className="hp-rated"
                aria-pressed={online.rated}
                onClick={() => change({ rated: !online.rated })}
                title={online.rated ? 'Rated: counts for your Lichess rating. Change' : 'Casual: doesn’t count for your rating. Change'}
              >
                <svg viewBox="0 0 24 24" aria-hidden>
                  <path d={online.rated ? TROPHY : CUP} />
                </svg>
                {online.rated ? 'Rated' : 'Casual'}
              </button>
            </div>
          )}
          {!sheet && linked && !playing && (
            <div id="hp-times" className={`hp-times ${picking ? 'open' : ''}`} inert={!picking}>
              <div role="radiogroup" aria-label="Time">
                {ONLINE_CLOCKS.map((g) => (
                  <div key={g.group}>
                    <span>
                      {speed(g.group)}
                      {g.group}
                    </span>
                    {g.clocks.map((clock) => (
                      <button
                        key={clock}
                        role="radio"
                        aria-checked={clock === online.clock}
                        onClick={() => {
                          change({ clock })
                          setPicking(false)
                        }}
                      >
                        {timeText(clock)}
                      </button>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          )}
          <button className="btn hp-go" onClick={go} disabled={busy}>
            {goLabel}
          </button>
        </div>
      </section>
      {sheet && picking && <TimeSheet groups={ONLINE_CLOCK_GROUPS} value={online.clock} onPick={(v) => change({ clock: v as OnlineClock })} onClose={() => setPicking(false)} />}
    </>
  )
}
