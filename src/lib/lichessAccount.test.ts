import { describe, expect, it } from 'vitest'
import { nextStep } from './lichessAccount'

const ME = 'account-1'
const play = ['board:play']
const saved = { username: 'Rookie', token: 'tokenA', scopes: play }

describe('what a device does with the connection on the account', () => {
  it('takes it when it has none of its own', () => {
    expect(nextStep(null, saved, ME)).toBe('take')
    expect(nextStep(null, null, ME)).toBe('nothing')
  })

  it('saves one just made here, in place of the one there', () => {
    expect(nextStep({ ...saved, token: 'tokenB', fresh: true }, null, ME)).toBe('save')
    expect(nextStep({ ...saved, token: 'tokenB', fresh: true }, saved, ME)).toBe('save')
  })

  it('never saves one from before without being asked', () => {
    expect(nextStep({ ...saved, token: 'old' }, null, ME)).toBe('nothing')
  })

  it('keeps its own for the same player, so two devices don’t share one stream', () => {
    expect(nextStep({ ...saved, username: 'rookie', token: 'old' }, saved, ME)).toBe('follow')
    expect(nextStep({ ...saved, token: 'old', account: ME }, saved, ME)).toBe('nothing')
  })

  it('takes the account’s when its own can’t play, or is another player’s by now', () => {
    expect(nextStep({ ...saved, token: 'old', scopes: [] }, saved, ME)).toBe('take')
    expect(nextStep({ ...saved, username: 'Before', account: ME }, saved, ME)).toBe('take')
  })

  it('leaves another player’s, connected only here, alone', () => {
    expect(nextStep({ ...saved, username: 'Someone', token: 'x' }, saved, ME)).toBe('nothing')
  })

  it('lets go of one disconnected elsewhere, or left by another account', () => {
    expect(nextStep({ ...saved, account: ME }, null, ME)).toBe('drop')
    expect(nextStep({ ...saved, account: 'account-2' }, null, ME)).toBe('drop')
    expect(nextStep({ ...saved, account: 'account-2' }, saved, ME)).toBe('take')
  })
})
