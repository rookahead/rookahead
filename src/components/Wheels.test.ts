import { expect, test } from 'vitest'
import { wheel } from './Wheels'

const shown = (from: string, to: string, up: boolean) => {
  const { digits, start, end } = wheel(from, to, up)
  return [digits.join(''), digits[start], digits[end]]
}

test('a wheel rolls from the old digit to the new, past those between', () => {
  expect(shown('0', '1', true)).toEqual(['012', '0', '1'])
  expect(shown('9', '0', true)).toEqual(['901', '9', '0'])
  expect(shown('5', '0', false)).toEqual(['9012345', '5', '0'])
})

test('a new place comes from nothing, and one that stays doesn’t roll', () => {
  expect(shown(' ', '1', true)).toEqual([' 12', ' ', '1'])
  expect(wheel('4', '4', true)).toEqual({ digits: ['4'], start: 0, end: 0 })
})
