import best from '../assets/year/best.webp'
import kind from '../assets/year/kind.webp'
import rating from '../assets/year/rating.webp'
import { Link } from './Link'

/** Home's way in to the year's rewind (/2026), one of its banners (HomeBanners.tsx): three of its cards coming up over the edge. */
export function YearWay({ onOpen }: { onOpen: () => void }) {
  return (
    <Link to="/2026" className="year-way" onClick={onOpen}>
      <span className="year-way-words">
        Your 2026 <span>rewind</span>
      </span>
      <span className="year-way-cards" aria-hidden>
        {[rating, kind, best].map((src) => (
          <img key={src} src={src} alt="" draggable={false} />
        ))}
      </span>
    </Link>
  )
}
