import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { founderTen, pickBanners, type Reader } from './banners'

const all: Reader = { device: 'android', hasApp: false, founder: true, year: true, appClosed: false, founderClosed: false }

describe('Home’s banners', () => {
  it('put the app first on an Android phone, and last on a computer', () => {
    expect(pickBanners(all)).toEqual(['app', 'founder', 'year'])
    expect(pickBanners({ ...all, device: 'computer' })).toEqual(['founder', 'year', 'app'])
  })

  it('never offer the app on an iPhone, or to someone who has it', () => {
    expect(pickBanners({ ...all, device: 'iphone' })).toEqual(['founder', 'year'])
    expect(pickBanners({ ...all, hasApp: true })).toEqual(['founder', 'year'])
  })

  it('leave out what was closed, claimed or over', () => {
    expect(pickBanners({ ...all, appClosed: true, founderClosed: true })).toEqual(['year'])
    expect(pickBanners({ ...all, founder: false, year: false })).toEqual(['app'])
    expect(pickBanners({ ...all, hasApp: true, founder: false, year: false })).toEqual([])
  })

  it('count the founder numbers in tens from #6', () => {
    expect([6, 15].map(founderTen)).toEqual([1, 1])
    expect([16, 25, 26].map(founderTen)).toEqual([2, 2, 3])
  })

  it('have their place kept on the loading screen', () => {
    expect(readFileSync('index.html', 'utf8')).toContain("localStorage.getItem('rookahead.banners')")
  })
})
