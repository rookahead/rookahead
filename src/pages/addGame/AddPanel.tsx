import type { ReactNode } from 'react'
import { BackButton } from '../bootcamp/parts'

interface Props {
  title: string
  onBack: () => void
  /** The one thing to do here, level with the board's top. */
  action?: ReactNode
  foot: ReactNode
  children: ReactNode
}

/** A page beside the board: Back and its name, its cards, and the board's buttons. */
export function AddPanel({ title, onBack, action, foot, children }: Props) {
  return (
    <aside className="panel">
      <div className="an ag">
        <div className="an-top">
          <BackButton label="Back" onClick={onBack} />
          <h1 className="bc-title">{title}</h1>
        </div>
        {action && <div className="rv-start">{action}</div>}
        <div className="an-cards">{children}</div>
        <div className="an-foot">{foot}</div>
      </div>
    </aside>
  )
}
