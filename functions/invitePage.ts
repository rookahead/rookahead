// The app's own page with an invite's words and picture in its head, for the chat its link is sent in: a chat's preview
// reads only the page as it's sent, never what the app does after. public/_routes.json sends these addresses here.

export interface Context<P> {
  request: Request
  env: { ASSETS: { fetch(url: URL): Promise<Response> } }
  params: P
}

interface Rewriter {
  on(selector: string, handler: { element(el: { setAttribute(name: string, value: string): void; setInnerContent(text: string): void }): void }): Rewriter
  transform(response: Response): Response
}
declare const HTMLRewriter: new () => Rewriter

/** `says`: null for an address that isn't an invite's, which gets the page as it is. `image`: its picture, when it isn't an invite's. */
export async function invitePage({ request, env }: Context<unknown>, says: { title: string; description: string; path: string; image?: string } | null): Promise<Response> {
  const { origin } = new URL(request.url)
  const page = await env.ASSETS.fetch(new URL('/', origin))
  const headers = new Headers(page.headers)
  // public/_headers isn't used for a page sent from here: the engine's two, and kept out of search results.
  headers.set('Cross-Origin-Opener-Policy', 'same-origin')
  headers.set('Cross-Origin-Embedder-Policy', 'require-corp')
  headers.set('X-Robots-Tag', 'noindex')
  headers.set('Cache-Control', 'public, max-age=0, must-revalidate')
  headers.delete('ETag')
  const sent = new Response(page.body, { status: page.status, headers })
  if (!says) return sent

  const content = (value: string) => ({ element: (el: { setAttribute(name: string, value: string): void }) => el.setAttribute('content', value) })
  return new HTMLRewriter()
    .on('title', { element: (el) => el.setInnerContent(`${says.title} · Rookahead`) })
    .on('meta[name="description"]', content(says.description))
    .on('meta[property="og:title"]', content(says.title))
    .on('meta[property="og:description"]', content(says.description))
    .on('meta[property="og:url"]', content(origin + says.path))
    .on('meta[property="og:image"]', content(origin + (says.image ?? '/join.png')))
    .transform(sent)
}
