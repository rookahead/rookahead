import { Link } from './Link'
import { RookLogo } from './RookLogo'
import { StackedWordmark } from './Wordmark'

/** The bar over a page with the window to itself (the account page, an invite): the Get started page's, the logo a way home. */
export const BrandHead = () => (
  <header className="gs">
    <div className="gs-head">
      <Link to="/" className="gs-brand" aria-label="Rookahead home">
        <RookLogo />
        <StackedWordmark />
      </Link>
    </div>
  </header>
)
