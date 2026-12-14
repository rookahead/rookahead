import { afterEach, describe, expect, it, vi } from 'vitest'
import { mergeBell, parseBell, readIdsOf, type Bell } from './bellStore'
import { newsOn, unseenNews, type NewsItem } from './news'

const item = (id: string, date: string): NewsItem => ({ id, kind: 'new', title: id, date, href: `/blog/whats-new#${id}` })
const now = new Date('2026-12-13T15:00:00').getTime()
const items = [item('a', '2026-12-13'), item('b', '2026-11-30'), item('c', '2026-10-22')]

describe('newsOn', () => {
  it('leaves out what you turned off', () => {
    const all: NewsItem[] = [...items, { id: 'x', kind: 'announcement', title: 'x', date: '2026-12-13', text: ['x'] }]
    expect(newsOn(all, [])).toHaveLength(4)
    expect(newsOn(all, ['news']).map((n) => n.id)).toEqual(['x'])
    expect(newsOn(all, ['announcements']).map((n) => n.id)).toEqual(['a', 'b', 'c'])
  })
})

describe('unseenNews', () => {
  it('counts what is not read', () => {
    expect(unseenNews(items, ['b', 'c'], now).map((n) => n.id)).toEqual(['a'])
    expect(unseenNews(items, ['a', 'b', 'c'], now)).toEqual([])
  })
  it('counts only the last two weeks before anything is read', () => {
    expect(unseenNews(items, null, now).map((n) => n.id)).toEqual(['a', 'b'])
    expect(unseenNews(items, null, now + 60 * 86_400_000)).toEqual([])
  })
})

describe('reading', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.resetModules()
  })
  /** The module as a page opens it, with what this device kept. */
  async function page(kept: Record<string, unknown> = {}) {
    const store = new Map(Object.entries(kept).map(([k, v]) => [k, JSON.stringify(v)]))
    vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) })
    vi.resetModules()
    const news = await import('./news')
    const bell = () => JSON.parse(store.get('rookahead.bell.v1') ?? 'null') as Bell | null
    return { news, seen: () => bell() && readIdsOf(bell()!), cleared: () => bell()?.cleared ?? null, store }
  }
  it('reads one without reading the rest', async () => {
    const { news, seen } = await page({ 'rookahead.news.v1': ['b'] })
    news.markRead(['a'])
    expect(seen()).toEqual(['b', 'a'])
    news.markUnread(['b'])
    expect(seen()).toEqual(['a'])
  })
  it('waits for the news when nothing was read here yet', async () => {
    const { news, seen } = await page()
    news.markRead(['public-profiles'])
    expect(seen()).toBeNull()
  })
  it('clears, and what is cleared is read', async () => {
    const { news, seen, cleared } = await page({ 'rookahead.news.v1': ['b'] })
    news.clearNews(['a', 'b'])
    expect(cleared()).toEqual(['a', 'b'])
    expect(seen()).toEqual(['b', 'a'])
  })
  it('moves over what was kept before', async () => {
    const { news, store } = await page({ 'rookahead.news.v1': ['b'], 'rookahead.news.cleared.v1': ['b'] })
    news.markRead(['a'])
    expect(parseBell(JSON.parse(store.get('rookahead.bell.v1')!))).toMatchObject({ cleared: ['b'], marks: { b: 1 } })
    expect(store.has('rookahead.news.v1')).toBe(false)
  })
})

describe('two devices', () => {
  it('keeps what each read, and the later of the two on the same thing', () => {
    const phone: Bell = { marks: { a: 10, b: 20, c: -50 }, cleared: ['x'] }
    const desk: Bell = { marks: { b: -30, c: 40, d: 5 }, cleared: ['y'] }
    const both = mergeBell(phone, desk)
    expect(both.marks).toEqual({ a: 10, b: -30, c: -50, d: 5 })
    expect(readIdsOf(both)).toEqual(expect.arrayContaining(['a', 'd']))
    expect([...both.cleared].sort()).toEqual(['x', 'y'])
    expect(mergeBell(desk, phone).marks).toEqual(both.marks)
  })
  it('takes the other side whole when nothing was marked here', () => {
    const desk: Bell = { marks: { a: 1 }, cleared: [] }
    expect(mergeBell({ marks: null, cleared: [] }, desk)).toEqual(desk)
    expect(mergeBell({ marks: null, cleared: [] }, { marks: null, cleared: [] }).marks).toBeNull()
  })
})
