import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test } from 'vitest'
import { XpIcon } from './Xp'

test('everything that earns XP has its icon, in the sidebar or not', () => {
  for (const icon of ['review', 'puzzle', 'game', 'visit'] as const) expect(renderToStaticMarkup(createElement(XpIcon, { icon }))).toContain('<path')
})
