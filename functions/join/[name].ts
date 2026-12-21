// An invite's address (/join/<username>): the app's own page, with "<username> invited you" and the invite's picture in its
// head, for the chat it's sent in. A chat's preview reads only the page as it's sent, never what the app does after.
// public/_routes.json sends these addresses here.

interface Context {
  request: Request
  env: { ASSETS: { fetch(url: URL): Promise<Response> } }
  params: { name: string }
}

interface Rewriter {
  on(selector: string, handler: { element(el: { setAttribute(name: string, value: string): void; setInnerContent(text: string): void }): void }): Rewriter
  transform(response: Response): Response
}
declare const HTMLRewriter: new () => Rewriter

const DESCRIPTION = 'Join, and you two are friends. Free chess reviews, puzzles and games.'

export async function onRequestGet({ request, env, params }: Context): Promise<Response> {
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
  // As a username can be (src/lib/username.ts); anything else is the page as it is.
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]{2,19}$/.test(params.name)) return sent

  const title = `${params.name} invited you`
  const content = (value: string) => ({ element: (el: { setAttribute(name: string, value: string): void }) => el.setAttribute('content', value) })
  return new HTMLRewriter()
    .on('title', { element: (el) => el.setInnerContent(`${title} · Rookahead`) })
    .on('meta[name="description"]', content(DESCRIPTION))
    .on('meta[property="og:title"]', content(title))
    .on('meta[property="og:description"]', content(DESCRIPTION))
    .on('meta[property="og:url"]', content(`${origin}/join/${params.name}`))
    .on('meta[property="og:image"]', content(`${origin}/join.png`))
    .transform(sent)
}
