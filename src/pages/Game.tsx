import { useEffect, useRef, useState } from 'react'
import { BrandHead } from '../components/BrandHead'
import { Link } from '../components/Link'
import { Sticker } from '../components/Stickers'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { openAccountPage, preloadAccounts, useAccount } from '../lib/account'
import { startKnight } from '../lib/boardKnight'
import { startFriendGame } from '../lib/challenges'
import { clockOf, friendGame, isError, joinFriendGame, waitAgain, type FriendGame } from '../lib/friendGame'
import { navigate } from '../lib/router'
import { SPEED_LABEL } from '../lib/speed'
import { speedOf } from '../lib/lichessPlay'
import '../boardKnight.css'

// A game's link (/game/<code>): who wants to play and at what time, and Play, with or without an account. It has the
// window to itself, as an invite's page (Join.tsx) does. A game you're already in goes straight to its board.

type Found = { game: FriendGame } | { error: string }

export function GamePage({ id }: { id: string }) {
  const { status } = useAccount()
  const phone = useMediaQuery('(max-width: 1140px)')
  const [found, setFound] = useState<Found | null>(null)
  const [busy, setBusy] = useState(false)
  const [tries, setTries] = useState(0)
  const host = useRef<HTMLDivElement>(null)
  const known = status !== 'loading'
  useEffect(() => {
    if (!known) return
    let live = true
    void friendGame(id).then((a) => {
      if (!live) return
      if (isError(a)) return setFound(a)
      if (a.status === 'started' && a.you) return startFriendGame({ id, color: a.you, ours: true })
      setFound({ game: a })
    })
    return () => {
      live = false
    }
  }, [id, known, status, tries])
  useEffect(preloadAccounts, [])
  useEffect(
    () =>
      startKnight(host.current!, {
        solid: '.gs-head > *, .join-card',
        knight: '<span class="card-piece knight white"></span>',
        pawn: '<span class="card-piece pawn black"></span>',
      }),
    [phone],
  )

  const play = async () => {
    setBusy(true)
    const a = await joinFriendGame(id)
    if (!isError(a) && a.you) return startFriendGame({ id, color: a.you, ours: true })
    setBusy(false)
    setFound(isError(a) ? a : { error: 'offline' })
  }

  const game = found && 'game' in found ? found.game : null
  const error = found && 'error' in found ? found.error : null
  const home = (
    <Link to="/" className="btn line-btn">
      Go to Rookahead
    </Link>
  )
  let title = 'Play a friend'
  let line: string | null = null
  let ways = (
    <button className="btn accent-btn" disabled>
      Play
    </button>
  )
  if (error === 'offline') {
    title = 'Couldn’t open the game'
    line = 'Check your connection.'
    ways = (
      <button
        className="btn accent-btn"
        onClick={() => {
          setFound(null)
          setTries((n) => n + 1)
        }}
      >
        Try again
      </button>
    )
  } else if (error || (game && game.status !== 'waiting')) {
    const taken = error === 'taken' || game?.status === 'started'
    title = taken ? 'This game is taken' : game && game.moves.length ? 'This game is over' : 'This link has closed'
    line = 'Ask your friend for a new one.'
    ways = home
  } else if (game?.you) {
    title = 'This is your link'
    line = 'The game starts when a friend opens it.'
    ways = (
      <button
        className="btn accent-btn"
        onClick={() => {
          waitAgain(game)
          navigate('/play/friend')
        }}
      >
        Wait for them
      </button>
    )
  } else if (game) {
    title = `${game.host ?? 'A friend'} wants to play`
    line = [`${SPEED_LABEL[speedOf(game.initial, game.increment)]} ${clockOf(game)}`, game.picked !== 'random' && `you play ${game.picked === 'white' ? 'Black' : 'White'}`].filter(Boolean).join(', ')
    ways = (
      <>
        <button className="btn accent-btn" disabled={busy} onClick={() => void play()}>
          Play
        </button>
        {status === 'guest' && (
          <button className="btn line-btn" disabled={busy} onClick={() => openAccountPage('login')}>
            Log in first
          </button>
        )}
      </>
    )
  }

  return (
    <div className="join-page knight-host" ref={host}>
      <BrandHead />
      <main>
        <section className="home-card join-card" aria-busy={!found}>
          <div className="invite-pic">
            <Sticker piece="king" />
            <Sticker piece="knight" />
          </div>
          <div className="join-words">
            <h1>{title}</h1>
            {line && <p>{line}</p>}
            {ways}
          </div>
        </section>
      </main>
    </div>
  )
}
