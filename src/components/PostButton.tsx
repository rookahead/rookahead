import { useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { ACCOUNTS_ENABLED, useAccount } from '../lib/account'
import { useFeed } from '../lib/feed'
import { gameThing, hashed, type Thing } from '../lib/feedThings'
import { loadGames } from '../lib/games'
import { loadImportCache, myGames, type Usernames } from '../lib/myGames'
import { loadReviews } from '../lib/reviewCache'
import { navigate } from '../lib/router'
import type { BoardTheme } from '../lib/settings'
import { useStoreVersion } from '../lib/syncBus'
import { wantPost } from './FeedPost'
import { PostWindow } from './PostWindow'

interface Props {
  /** The game's key (reviewCache.ts, gameKey). */
  gameKey: string
  users: Usernames
  theme: BoardTheme
  /** It's yours, and on its way into your games: the button waits for it. */
  coming?: boolean
}

/** Post to feed, for a game of yours that's over; once it's there, the way to it. Nothing for a guest, or a game that isn't in your list. */
export function PostButton({ gameKey, users, theme, coming = false }: Props) {
  const { status, username } = useAccount()
  const signedIn = ACCOUNTS_ENABLED && status === 'signed-in' && !!username
  const versions = [useStoreVersion('games'), useStoreVersion('added'), useStoreVersion('reviews')].join()
  const games = useMemo(() => (signedIn ? myGames(users, loadImportCache()) : []), [signedIn, users.chesscom, users.lichess, versions])
  const thing = useMemo(() => {
    const game = games.find((g) => g.key === gameKey)
    return game ? gameThing(game, loadReviews()[gameKey], loadGames()) : null
  }, [games, gameKey])
  const listed = games.some((g) => g.key === gameKey)
  const { shared, may } = useFeed('everyone', signedIn && !!thing)
  const [open, setOpen] = useState<Thing | null>(null)
  const post = useMemo(() => thing && shared && postOf(thing, shared), [thing, shared])
  if (!signedIn || (!thing && !(coming && !listed))) return null
  return (
    <>
      <button
        className="btn line-btn post-btn"
        disabled={!thing}
        onClick={() => {
          if (!post) return setOpen(thing)
          wantPost(post)
          navigate('/feed')
        }}
      >
        {post ? 'View post' : 'Post to feed'}
      </button>
      {/* Out of the card the button is on, whose styles aren't for it. */}
      {open && createPortal(<PostWindow start={open} things={null} may={may} games={games} theme={theme} onClose={() => setOpen(null)} />, document.body)}
    </>
  )
}

/** The post it's in: the game's own, or its Legendary move's. */
function postOf({ key, game, review }: Thing, shared: Record<string, number>): number | null {
  if (key in shared) return shared[key]
  if (!game || !review?.brilliant[game.color]) return null
  for (let ply = 1; ply <= game.moves * 2; ply++) {
    const id = shared[hashed(`${game.key}#${ply}`)]
    if (id) return id
  }
  return null
}
