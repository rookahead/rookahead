import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const sent: [string, RequestInit][] = []
const at = (hostname: string) => vi.stubGlobal('location', { hostname })
const load = async () => (await import('./yearCount')).yearCounter()

beforeEach(() => {
  sent.length = 0
  vi.resetModules()
  vi.stubEnv('VITE_SUPABASE_URL', 'https://db.example')
  vi.stubEnv('VITE_SUPABASE_KEY', 'public-key')
  vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
    sent.push([url, init])
    return Promise.reject(new Error('offline'))
  })
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('the rewind’s totals', () => {
  it('sends one word, once a story, and nothing else', async () => {
    at('rookahead.com')
    const count = await load()
    for (const what of ['started', 'shared', 'shared', 'finished', 'started'] as const) count(what)
    expect(sent.map(([, init]) => init.body)).toEqual(['{"what":"started"}', '{"what":"shared"}', '{"what":"finished"}'])
    expect(sent[0]).toEqual([
      'https://db.example/rest/v1/rpc/count_rewind',
      expect.objectContaining({ headers: { apikey: 'public-key', 'content-type': 'application/json' }, credentials: 'omit', referrerPolicy: 'no-referrer' }),
    ])
  })

  it('counts on the real site only', async () => {
    for (const host of ['localhost', 'preview-year.rookahead.pages.dev']) {
      at(host)
      ;(await load())('started')
    }
    expect(sent).toEqual([])
  })
})
