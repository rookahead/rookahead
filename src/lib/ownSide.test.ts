import { describe, expect, it } from 'vitest'
import { ownSide, withUsername } from './ownSide'

describe('your side of a game', () => {
  const cassie = { White: 'Cassie Level 4', Black: 'You' }

  it('is "You" in a game played here, shown as your username', () => {
    expect(ownSide(cassie, [])).toBe('black')
    expect(withUsername(cassie, 'black', 'rook_lift')).toEqual({ White: 'Cassie Level 4', Black: 'rook_lift' })
  })

  it('stays "You" without an account', () => expect(withUsername(cassie, 'black', null)).toBe(cassie))

  it('isn’t the "You" of a game somebody shared', () => {
    expect(ownSide(cassie, ['rook_lift'], true)).toBeNull()
    expect(withUsername(cassie, null, 'rook_lift')).toBe(cassie)
  })

  it('is your name on another site, kept as the game has it', () => {
    const game = { White: 'Rook_Lift', Black: 'slowrook' }
    expect(ownSide(game, ['', 'rook_lift'])).toBe('white')
    expect(withUsername(game, 'white', 'berry')).toBe(game)
  })

  it('is nobody’s in a game between two others, or one with no names', () => {
    expect(ownSide({ White: 'a', Black: 'b' }, ['c', ''])).toBeNull()
    expect(ownSide({}, [''])).toBeNull()
  })
})
