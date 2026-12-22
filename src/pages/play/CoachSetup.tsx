// Before a game with the coach: no board yet. Cassie stands where it will be, with the modes under her name, and in
// the chat she says hello, what the mode means, and asks which side you want. Answering starts the game.
import type { ReactNode } from 'react'
import { CoachFace } from '../../components/CoachFace'
import { LevelCount } from '../../components/LevelCount'
import { Link } from '../../components/Link'
import { NavIcon } from '../../components/NavIcons'
import { PillTabs } from '../../components/PillTabs'
import { RookLogo } from '../../components/RookLogo'
import { StackedWordmark } from '../../components/Wordmark'
import { COACH_MODES, type CoachMode, type CoachSetup } from '../../lib/coachPlay'
import { goBack } from '../../lib/router'
import type { ChatLine } from '../../lib/playStore'
import { ChatThread, Chip, Chips } from './CoachChat'
import { BackButton } from './parts'

/** How every game with her starts: hello, the mode, and the question. */
export function hello(mode: CoachMode): ChatLine[] {
  return [
    { who: 'her', text: 'Hi! I’m Cassie, your coach.' },
    { who: 'her', text: COACH_MODES.find((m) => m.value === mode)!.says },
    { who: 'her', text: 'Which side do you want?' },
  ]
}

/** Her face, big, with her name, over the modes. */
export function CoachHero({ mode, onMode }: { mode: CoachMode; onMode: (mode: CoachMode) => void }) {
  return (
    <div className="cassie-hero cc-hero">
      <span className="rv-float">
        <CoachFace happy={false} moodKey={mode} />
      </span>
      <h2>Cassie</h2>
      <p className="cassie-level">Your coach</p>
      <PillTabs label="Mode" large className="cc-modes" value={mode} options={COACH_MODES.map((m) => [m.value, m.label] as const)} onChange={onMode} />
    </div>
  )
}

/** A phone's top for a game page: Back (to Play, or `back`), the logo, and what's given (Board settings). */
export function CoachTop({ children, back = { to: '/play', name: 'Play' } }: { children: ReactNode; back?: { to: string; name: string } }) {
  return (
    <div className="cassie-top">
      <BackButton to={back.name} onClick={() => goBack(back.to)} />
      <LevelCount />
      <Link to="/" className="page-header-home cassie-logo" aria-label="Rookahead home">
        <RookLogo />
        <StackedWordmark />
      </Link>
      <span className="an-end" />
      {children}
    </div>
  )
}

interface Props {
  setup: CoachSetup
  onChange: (setup: CoachSetup) => void
  onStart: (setup: CoachSetup) => void
  /** Board settings, as a round button. */
  nut: ReactNode
  phone: boolean
}

export function CoachSetupView({ setup, onChange, onStart, nut, phone }: Props) {
  const chat = (
    <section className="an-card cc-chat">
      <ChatThread items={hello(setup.mode)} />
      <Chips>
        {(['white', 'black'] as const).map((color) => (
          <Chip key={color} side onClick={() => onStart({ ...setup, color })}>
            {color === 'white' ? 'White' : 'Black'}
          </Chip>
        ))}
      </Chips>
    </section>
  )
  return (
    <>
      {phone && <CoachTop>{nut}</CoachTop>}
      <main className="play-layout play-game play-coach cc-starting">
        <section className={`play-board cc-start ${phone ? '' : 'cassie-room'}`}>
          <CoachHero mode={setup.mode} onMode={(mode) => onChange({ ...setup, mode })} />
        </section>
        <aside className="panel play-panel">
          <div className={`an ${phone ? 'coach-phone' : ''}`}>
            {!phone && (
              <div className="an-top">
                {/* Back to the ways to play, as Cassie's and Play online's setups have it. */}
                <Link to="/play" className="icon-btn rp-round an-back" aria-label="Back to the ways to play" title="Back to the ways to play">
                  <NavIcon name="back" />
                </Link>
                <h1 className="sr-only">Coach</h1>
                <span className="an-end" />
                <LevelCount />
                {nut}
              </div>
            )}
            <div className="an-cards">{chat}</div>
          </div>
        </aside>
      </main>
    </>
  )
}
