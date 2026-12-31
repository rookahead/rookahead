import { describe, expect, it } from 'vitest'
import { playerCode, puzzleNumber } from './puzzleId'

describe('playerCode', () => {
  it('takes the first letter and the last four', () => {
    expect(playerCode('MelonLord-009')).toBe('MLORD')
    expect(playerCode('karim_dz')).toBe('KIMDZ')
  })
  it('is always five letters, and the same for the same name', () => {
    for (const name of ['ab', 'x', '12345', '', 'Élodie', 'магнус']) {
      expect(playerCode(name)).toMatch(/^[A-Z]{5}$/)
      expect(playerCode(name)).toBe(playerCode(name))
    }
    expect(playerCode('12345')).not.toBe(playerCode('54321'))
  })
})

describe('puzzleNumber', () => {
  it('starts at 1, counts up, and stays', () => {
    expect(puzzleNumber(undefined, 'a')).toBe(1)
    expect(puzzleNumber(['a', 'b'], 'b')).toBe(2)
    expect(puzzleNumber(['a', 'b'], 'c')).toBe(3)
  })
})
