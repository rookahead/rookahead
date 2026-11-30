import { describe, expect, it } from 'vitest'
import { createIdentity, idOf, loadIdentity, newReader, saveIdentity, seal } from './sealed'

describe('a signed message', () => {
  it('is read back with who sent it', async () => {
    const me = await createIdentity()
    const read = newReader('room1')
    expect(await read(await seal(me, 'room1', { t: 'join', name: 'Maya' }))).toEqual({ from: me.id, message: { t: 'join', name: 'Maya' } })
  })
  it('is ignored when its words or its sender were changed', async () => {
    const me = await createIdentity()
    const other = await createIdentity()
    const sealed = await seal(me, 'room1', { t: 'join', name: 'Maya' })
    expect(await newReader('room1')({ ...sealed, b: sealed.b.replace('Maya', 'Mayb') })).toBeNull()
    // Someone else's key on it: the signature no longer fits.
    expect(await newReader('room1')({ ...sealed, k: (await seal(other, 'room1', {})).k })).toBeNull()
  })
  it('is ignored sent again, or in another room', async () => {
    const me = await createIdentity()
    const read = newReader('room1')
    const first = await seal(me, 'room1', { n: 1 })
    const second = await seal(me, 'room1', { n: 2 })
    expect(await read(first)).not.toBeNull()
    expect(await read(first)).toBeNull()
    expect(await read(second)).not.toBeNull()
    expect(await newReader('room2')(second)).toBeNull()
  })
  it('is ignored when it isn’t one at all', async () => {
    const read = newReader('room1')
    for (const junk of [null, 'hello', {}, { k: 'x', b: 'y', s: 'z' }, { k: 1, b: 2, s: 3 }]) expect(await read(junk)).toBeNull()
  })
})

describe('an identity', () => {
  it('has a short id made from its key, which no one else can have', async () => {
    const me = await createIdentity()
    expect(me.id).toMatch(/^[a-z2-7]{16}$/)
    expect(await idOf(me.publicKey)).toBe(me.id)
    expect((await createIdentity()).id).not.toBe(me.id)
  })
  it('is the same one after a refresh', async () => {
    const me = await createIdentity()
    const back = await loadIdentity(JSON.parse(JSON.stringify(await saveIdentity(me))))
    expect(back?.id).toBe(me.id)
    expect(await newReader('r')(await seal(back!, 'r', { ok: true }))).toEqual({ from: me.id, message: { ok: true } })
    expect(await loadIdentity({ nonsense: true })).toBeNull()
  })
})
