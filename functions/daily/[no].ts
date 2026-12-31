import { invitePage, type Context } from '../invitePage'

// A daily puzzle's address (/daily/<number>), for a chat to show.
export const onRequestGet = (context: Context<{ no: string }>): Promise<Response> => {
  const { no } = context.params
  const says = /^[1-9]\d{0,5}$/.test(no) ? { title: `Daily puzzle #${no}`, description: 'The same puzzle for everyone. Can you solve it?', path: `/daily/${no}`, image: '/daily.png' } : null
  return invitePage(context, says)
}
