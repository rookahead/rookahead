import { describe, expect, it } from 'vitest'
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
  it('counts what came after the list was last opened', () => {
    expect(unseenNews(items, ['b', 'c'], now).map((n) => n.id)).toEqual(['a'])
    expect(unseenNews(items, ['a', 'b', 'c'], now)).toEqual([])
  })
  it('counts only the last two weeks before it was ever opened', () => {
    expect(unseenNews(items, null, now).map((n) => n.id)).toEqual(['a', 'b'])
    expect(unseenNews(items, null, now + 60 * 86_400_000)).toEqual([])
  })
})
