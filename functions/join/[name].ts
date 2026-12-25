import { invitePage, type Context } from '../invitePage'

// An invite's address (/join/<username>), with "<username> invited you" for a chat to show.
export const onRequestGet = (context: Context<{ name: string }>): Promise<Response> => {
  const { name } = context.params
  // As a username can be (src/lib/username.ts).
  const says = /^[A-Za-z0-9][A-Za-z0-9_-]{2,19}$/.test(name) ? { title: `${name} invited you`, description: 'Join, and you two are friends. Free chess reviews, puzzles and games.', path: `/join/${name}` } : null
  return invitePage(context, says)
}
