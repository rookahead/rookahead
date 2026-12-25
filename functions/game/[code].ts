import { invitePage, type Context } from '../invitePage'

// A friend's game's address (/game/<code>), for a chat to show.
export const onRequestGet = (context: Context<{ code: string }>): Promise<Response> => {
  const { code } = context.params
  const says = /^[a-z2-7]{16}$/.test(code) ? { title: 'Play me on Rookahead', description: 'Open it and we’re playing. Free, no sign-up.', path: `/game/${code}` } : null
  return invitePage(context, says)
}
