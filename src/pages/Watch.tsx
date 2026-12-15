import { useEffect, useRef, useState } from 'react'
import { Board } from '../components/Board'
import { Face } from '../components/DefaultFace'
import { Link } from '../components/Link'
import { PageHeader } from '../components/PageHeader'
import { PlayerBar } from '../components/PlayerBar'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { LEFT_ALONE_MS, useAwake } from '../lib/awake'
import { lowTimeMs } from '../lib/clock'
import { formatClockFace } from '../lib/clocks'
import type { Color } from '../lib/evaluation'
import { useFriends } from '../lib/friends'
import { endMarks } from '../lib/gameEnd'
import { gamePgn } from '../lib/lichessPlay'
import { materialDiff } from '../lib/material'
import { goBack } from '../lib/router'
import { writeSession } from '../lib/session'
import type { Settings } from '../lib/settings'
import { moveSoundKind, playSound } from '../lib/sound'
import { clocksNow, endLine, useWatchedGame } from '../lib/watchGame'

const NO_SHAPES: never[] = []
const other = (c: Color): Color => (c === 'white' ? 'black' : 'white')

/** A friend's game on Lichess as it's played (/watch/<id>): nothing to do but look, and review it once it's over. */
export function WatchPage({ id, settings, onOpenAnalysis }: { id: string; settings: Settings; onOpenAnalysis: () => void }) {
  const phone = useMediaQuery('(max-width: 1140px)')
  const { friends } = useFriends()
  const { game, missing } = useWatchedGame(id)
  const [now, setNow] = useState(Date.now())
  const [opening, setOpening] = useState(false)
  const [failed, setFailed] = useState(false)
  useAwake(!missing && !game.end, LEFT_ALONE_MS, game.moves)
  const friendOf = (c: Color) => {
    const name = game.players?.[c].name.toLowerCase()
    return friends.find((f) => f.status === 'accepted' && f.lichess?.toLowerCase() === name)
  }
  // Your friend at the foot of the board, as they sit.
  const side: Color = friendOf('black') && !friendOf('white') ? 'black' : 'white'

  useEffect(() => {
    if (game.end) return
    const t = setInterval(() => setNow(Date.now()), 200)
    return () => clearInterval(t)
  }, [game.end])
  // Each move as it comes, not the ones made before you opened it.
  const seen = useRef<number | null>(null)
  useEffect(() => {
    if (!game.players) return
    if (seen.current !== null && game.moves > seen.current && game.san) playSound(moveSoundKind(game.san), settings.soundVolume)
    seen.current = game.moves
  }, [game.moves, game.players])

  const nameOf = (c: Color) => friendOf(c)?.username ?? game.players?.[c].name ?? ''
  const material = materialDiff(game.fen)
  const clocks = clocksNow(game, Math.max(now, game.at))
  const turn: Color = game.fen.split(' ')[1] === 'w' ? 'white' : 'black'
  const bar = (c: Color) => {
    const p = game.players?.[c]
    const friend = friendOf(c)
    const s = clocks?.[c]
    return (
      <PlayerBar
        color={c}
        name={p ? `${p.title ? `${p.title} ` : ''}${nameOf(c)}` : ' '}
        avatar={friend && <Face url={friend.avatarUrl} name={friend.username} />}
        rating={p?.rating != null ? String(p.rating) : undefined}
        captured={material.captured[c]}
        advantage={material.advantage[c]}
        clock={s != null && <span className={`player-clock ${!game.end && turn === c ? 'running' : ''} ${!game.end && s * 1000 < lowTimeMs(0) ? 'low' : ''}`}>{formatClockFace(s)}</span>}
      />
    )
  }
  const review = async () => {
    setOpening(true)
    const pgn = await gamePgn(id)
    setOpening(false)
    if (!pgn) return setFailed(true)
    writeSession({ pgn, orientation: side, currentPly: 0, evals: {}, review: true })
    onOpenAnalysis()
  }
  const name = friendOf(side)?.username
  const what = [game.speed && game.speed[0].toUpperCase() + game.speed.slice(1), game.players && (game.rated ? 'Rated' : 'Casual')].filter(Boolean).join(' · ')
  const result = game.end?.winner === 'white' ? '1-0' : game.end?.winner === 'black' ? '0-1' : '1/2-1/2'
  const called = game.end && /^(aborted|noStart)$/.test(game.end.status)

  if (missing)
    return (
      <div className="home-page">
        <PageHeader phoneOnly back="/friends" phoneTitle="Watch" />
        <main className="profile player-page">
          <section className="home-card player-missing">
            <h1>No game here</h1>
            <p>It may have just ended.</p>
            <Link to="/friends" className="btn primary">
              Friends
            </Link>
          </section>
        </main>
      </div>
    )

  return (
    <div className="play-page watch-page">
      <PageHeader phoneOnly back="/friends" phoneTitle={name ? `${name}’s game` : 'Watch'} phoneSub={what || undefined} />
      <main className="play-layout">
        <section className="play-board">
          {bar(other(side))}
          <Board
            fen={game.fen}
            orientation={side}
            lastMove={(game.lastMove as [never, never] | null) ?? undefined}
            shapes={NO_SHAPES}
            theme={settings.boardTheme}
            coordinates={settings.coordinates}
            onMove={() => {}}
            locked
            ends={game.end && !called ? endMarks(game.fen, { result, termination: game.end.status === 'resign' ? 'resignation' : game.end.status === 'outoftime' ? 'timeout' : game.end.status }) : undefined}
          />
          {bar(side)}
        </section>
        <aside className="home-card watch-card" aria-live="polite">
          {!phone && <h1>{name ? `${name}’s game` : 'Watch'}</h1>}
          {!phone && <p>{what || ' '}</p>}
          <strong>{game.end ? endLine(game, nameOf) : ''}</strong>
          {game.end && !called && (
            <button className="btn accent-btn" disabled={opening} onClick={() => void review()}>
              {opening ? 'Opening…' : 'Review'}
            </button>
          )}
          {failed && <p className="form-error">Couldn’t get the game. Try again in a moment.</p>}
          {!phone && (
            <button className="btn line-btn" onClick={() => goBack('/friends')}>
              Back
            </button>
          )}
        </aside>
      </main>
    </div>
  )
}
