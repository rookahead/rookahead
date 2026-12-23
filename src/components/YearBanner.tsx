import best from '../assets/year/best.webp'
import kind from '../assets/year/kind.webp'
import rating from '../assets/year/rating.webp'
import { Link } from './Link'
import { CROSS } from './PeopleIcons'

/** Home's way in to the year's rewind (/2026): three of its cards coming up over the edge, until it's closed. */
export function YearBanner({ onClose }: { onClose: () => void }) {
  return (
    <section className="year-banner">
      <Link to="/2026" className="year-way">
        <span className="year-way-words">
          Your 2026 <span>rewind</span>
        </span>
        <span className="year-way-cards" aria-hidden>
          {[rating, kind, best].map((src) => (
            <img key={src} src={src} alt="" draggable={false} />
          ))}
        </span>
      </Link>
      <button className="icon-btn" onClick={onClose} aria-label="Not now">
        {CROSS}
      </button>
    </section>
  )
}
