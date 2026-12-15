import { describe, expect, it } from 'vitest'
import { answerTitle, placeOf, type Feedback } from './feedback'

describe('placeOf', () => {
  it('names the page a report starts on', () => {
    expect(placeOf('/')).toBe('Home')
    expect(placeOf('/puzzles/sprint')).toBe('Puzzles · Sprint')
    expect(placeOf('/puzzles/rated')).toBe('Puzzles')
    expect(placeOf('/profile/games')).toBe('My games')
    expect(placeOf('/profile')).toBe('Profile')
    expect(placeOf('/messages/someone')).toBe('Messages')
    expect(placeOf('/feedback')).toBe('Somewhere else')
  })
})

describe('answerTitle', () => {
  const f = (over: Partial<Feedback>): Feedback => ({ id: 'x', kind: 'bug', what: 'w', steps: 's', expected: '', place: '', shots: [], at: 0, status: 'read', reply: '', answeredAt: 1, ...over })
  it('says what changed', () => {
    expect(answerTitle(f({ status: 'fixed' }))).toBe('Your bug report is fixed')
    expect(answerTitle(f({ kind: 'idea', status: 'planned' }))).toBe('Your idea is planned')
    expect(answerTitle(f({ reply: 'Thanks' }))).toBe('A reply to your bug report')
    expect(answerTitle(f({}))).toBe('Your bug report was read')
  })
})
