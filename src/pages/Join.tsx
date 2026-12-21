import { useEffect, useRef, useState } from 'react'
import { BrandHead } from '../components/BrandHead'
import { Link } from '../components/Link'
import { Sticker, StickerGap } from '../components/Stickers'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { openAccountPage, preloadAccounts, useAccount } from '../lib/account'
import { startKnight } from '../lib/boardKnight'
import { requestFriend, useFriends } from '../lib/friends'
import { openInvite, useJoining } from '../lib/invite'
import '../boardKnight.css'

// An invite's page (/join/<username>): who invited you, and joining. It has the window to itself, on the blog's board. Once
// you've signed up it's where you come back to, friends already.

export function JoinPage({ name: asked }: { name: string }) {
  const { status, username } = useAccount()
  const { friends, loaded } = useFriends()
  const joining = useJoining()
  const phone = useMediaQuery('(max-width: 1140px)')
  // As they write it, once it's known; null when there's nobody by it.
  const [found, setFound] = useState<string | null | undefined>(undefined)
  const [added, setAdded] = useState<'no' | 'asking' | 'sent' | 'failed'>('no')
  const host = useRef<HTMLDivElement>(null)
  const known = status !== 'loading'
  useEffect(() => {
    if (!known) return
    let live = true
    void openInvite(asked).then((n) => live && setFound(n))
    return () => {
      live = false
    }
  }, [asked, known])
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

  const name = found ?? asked
  const same = (n: string | null) => n?.toLowerCase() === name.toLowerCase()
  const friend = friends.find((f) => same(f.username))
  const home = (
    <Link to="/" className="btn line-btn">
      Go to Rookahead
    </Link>
  )
  const add = async () => {
    setAdded('asking')
    const said = await requestFriend(name)
    setAdded(said === 'sent' || said === 'already' || said === 'accepted' ? 'sent' : 'failed')
  }

  let title = `${name} invited you`
  let line: string | null = null
  let ways = (
    <button className="btn accent-btn" disabled>
      Join
    </button>
  )
  if (found === null) {
    title = 'This link doesn’t work'
    line = 'Ask your friend for a new one.'
    ways = home
  } else if (status === 'guest') {
    line = 'Join, and you two are friends. It’s free.'
    ways = (
      <>
        <button className="btn accent-btn" onClick={() => openAccountPage('signup')}>
          Join
        </button>
        <Link to="/" className="btn line-btn">
          Look around first
        </Link>
      </>
    )
  } else if (status === 'signed-in' && username && !joining) {
    if (same(username)) {
      title = 'This is your link'
      line = 'Send it to a friend.'
      ways = (
        <Link to="/help" className="btn accent-btn">
          Invite a friend
        </Link>
      )
    } else if (friend?.status === 'accepted') {
      title = `You and ${name} are friends`
      ways = (
        <>
          <Link to="/play/friend" className="btn accent-btn">
            Play a friend
          </Link>
          {home}
        </>
      )
    } else if (loaded) {
      const waiting = added === 'sent' || (friend && !friend.incoming)
      ways = (
        <>
          <button className="btn accent-btn" disabled={waiting || added === 'asking'} onClick={() => void add()}>
            {waiting ? 'Request sent' : added === 'failed' ? 'Try again' : 'Add friend'}
          </button>
          {home}
        </>
      )
    }
  }

  return (
    <div className="join-page knight-host" ref={host}>
      <BrandHead />
      <main>
        <section className="home-card join-card">
          <div className="invite-pic">
            <Sticker piece="king" />
            {friend?.status === 'accepted' ? <Sticker piece="knight" /> : <StickerGap piece="king" />}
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
