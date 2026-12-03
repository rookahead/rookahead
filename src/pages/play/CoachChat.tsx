// The chat with the coach: her messages on the left, a face by each run of them, yours on the right (your moves, and
// the buttons you pressed). Replies to her are buttons under the chat, like a chat's quick replies.
import { useLayoutEffect, useRef, type ReactNode } from 'react'
import type { ChatLine } from '../../lib/playStore'

/** A message on show: one of the chat's, or one of hers still being said, or her typing. */
export type ChatItem = ChatLine | { who: 'typing' }

/** Her messages in a row are one run, with one face. */
function runs(items: ChatItem[]): (ChatItem | ChatLine[])[] {
  const out: (ChatItem | ChatLine[])[] = []
  for (const item of items) {
    const last = out[out.length - 1]
    if (item.who === 'her' && Array.isArray(last)) last.push(item)
    else out.push(item.who === 'her' ? [item] : item)
  }
  return out
}

export function ChatThread({ items, face = true }: { items: ChatItem[]; face?: boolean }) {
  const box = useRef<HTMLDivElement>(null)
  // The latest message in view: the chat opens at its end and keeps up as it grows.
  useLayoutEffect(() => {
    const el = box.current
    if (el) el.scrollTop = el.scrollHeight
  }, [items])
  return (
    <div ref={box} className="cc-thread" role="log" aria-live="polite">
      {runs(items).map((run, i) =>
        Array.isArray(run) ? (
          <div key={i} className="cc-group">
            {face && (
              <span className="cc-face" aria-hidden>
                C
              </span>
            )}
            <div className="cc-col">
              {run.map((line, j) => (
                <p key={j} className="cc-bubble">
                  {line.title && <b>{line.title}</b>}
                  {line.text && <span>{line.text}</span>}
                </p>
              ))}
            </div>
          </div>
        ) : run.who === 'typing' ? (
          <div key={i} className="cc-group">
            {face && (
              <span className="cc-face" aria-hidden>
                C
              </span>
            )}
            <p className="cc-bubble cc-dots" aria-label="Cassie is thinking">
              <i />
              <i />
              <i />
            </p>
          </div>
        ) : (
          <div key={i} className={`cc-you ${run.move ? 'cc-move' : ''}`}>
            {run.text}
          </div>
        ),
      )}
    </div>
  )
}

/** A reply button. `main`: the one in blue; `left`: kept apart at the left end; `side`: White or Black. */
export function Chip({ children, onClick, main, left, side, disabled }: { children: ReactNode; onClick: () => void; main?: boolean; left?: boolean; side?: boolean; disabled?: boolean }) {
  return (
    <button className={`cc-chip ${main ? 'main' : ''} ${left ? 'cc-left' : ''} ${side ? 'side' : ''}`} onClick={onClick} disabled={disabled}>
      {children}
    </button>
  )
}

export function Chips({ children }: { children: ReactNode }) {
  return <div className="cc-chips">{children}</div>
}
