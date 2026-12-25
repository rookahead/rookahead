import { describe, expect, it } from 'vitest'
import { likesId, likesTitle, readLikes } from './likes'

const at = '2026-12-25T10:00:00Z'

describe('likes on your posts', () => {
  it('says who, and how many more', () => {
    const [l] = readLikes([{ post: 4, likes: 1, at, who: { username: 'kate', avatar_url: null } }])!
    expect(likesTitle(l)).toBe('kate liked your post')
    expect(likesTitle({ ...l, likes: 2 })).toBe('kate and 1 other liked your post')
    expect(likesTitle({ ...l, likes: 5 })).toBe('kate and 4 others liked your post')
    expect(likesTitle({ ...l, who: null })).toBe('Someone liked your post')
    expect(likesTitle({ ...l, who: null, likes: 3 })).toBe('3 people liked your post')
  })

  it('is a new row when another comes, so it counts as unread again', () => {
    const [a, b] = readLikes([{ post: 4, likes: 1, at, who: null }, { post: 4, likes: 2, at: '2026-12-25T11:00:00Z', who: null }])!
    expect(likesId(a)).not.toBe(likesId(b))
  })

  it('leaves out what it can’t read', () => {
    expect(readLikes(null)).toBeNull()
    expect(readLikes([null, { post: 'x' }, { post: 1, likes: 0, at }, { post: 1, likes: 1, at: 'no' }])).toEqual([])
  })
})
