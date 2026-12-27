import { describe, expect, it } from 'vitest'
import { isDue, type Phone } from './appNews'

const phone: Phone = { android: true, hasApp: false, told: false }

describe('Rookahead is getting an app', () => {
  it('is told on an Android phone without the app, once', () => {
    expect(isDue(phone)).toBe(true)
    expect(isDue({ ...phone, told: true })).toBe(false)
  })

  it('is never told on an iPhone or a computer, or to someone who has the app', () => {
    expect(isDue({ ...phone, android: false })).toBe(false)
    expect(isDue({ ...phone, hasApp: true })).toBe(false)
  })
})
