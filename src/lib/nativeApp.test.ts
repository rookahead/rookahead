import { afterEach, describe, expect, it, vi } from 'vitest'
import { appReturnTarget } from './nativeApp'

/** The app a sign-in coming back to this address, in the browser, is handed on to. */
const target = (address: string, userAgent = 'Mozilla/5.0 (Linux; Android 15) Chrome/140 Mobile') => {
  const { pathname, search, hash } = new URL(address, 'https://rookahead.com')
  vi.stubGlobal('navigator', { userAgent })
  vi.stubGlobal('location', { pathname, search, hash })
  return appReturnTarget()
}

describe('a sign-in started in the Android app', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('goes back from Lichess, which keeps only its code and our state in the address', () => {
    expect(target('/connect/lichess?code=lio_1&state=abc.app-release')).toBe('com.rookahead.app://return/connect/lichess?code=lio_1&state=abc.app-release')
    expect(target('/connect/lichess?error=access_denied&state=abc.app-preview')).toBe('com.rookahead.app.preview://return/connect/lichess?error=access_denied&state=abc.app-preview')
  })

  it('goes back from Google and from an email link', () => {
    expect(target('/auth/google#id_token=t&state=abc.app-release')).toBe('com.rookahead.app://return/auth/google#id_token=t&state=abc.app-release')
    expect(target('/?app=release&code=1')).toBe('com.rookahead.app://return/?app=release&code=1')
  })

  it('stays put when it was started on the website, or is in the app already', () => {
    expect(target('/connect/lichess?code=lio_1&state=abc')).toBeNull()
    expect(target('/connect/lichess?code=lio_1&state=abc.app-other')).toBeNull()
    expect(target('/connect/lichess?code=lio_1&state=abc.app-release', 'Chrome/140 RookaheadApp')).toBeNull()
  })
})
