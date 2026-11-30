import { hasUnsynced } from './account'
import { isHosting } from './bootcamp/hosting'

/** What logging out now would lose, to ask about first; nothing to ask when it's empty. */
export const logOutWarnings = (): string[] => [
  ...(isHosting() ? ['You’re hosting a bootcamp. Logging out ends it for everyone, and its games aren’t kept.'] : []),
  ...(hasUnsynced() ? ['Some changes haven’t reached your account yet (you seem to be offline). Logging out now loses them.'] : []),
]
