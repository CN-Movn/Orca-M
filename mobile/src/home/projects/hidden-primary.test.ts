import { describe, expect, it } from 'vitest'
import { decodeHiddenPrimary, encodeHiddenPrimary } from './hidden-primary'

describe('Hidden main branch persistence format', () => {
  it('round-trips project ids and keeps the persisted value deterministic', () => {
    const encoded = encodeHiddenPrimary(new Set(['repo-b', 'repo-a', 'repo-a', '']))
    expect(encoded).toBe('["repo-a","repo-b"]')
    expect([...decodeHiddenPrimary(encoded)]).toEqual(['repo-a', 'repo-b'])
  })

  it('safely ignores empty, malformed and non-string storage values', () => {
    expect([...decodeHiddenPrimary(null)]).toEqual([])
    expect([...decodeHiddenPrimary('')]).toEqual([])
    expect([...decodeHiddenPrimary('not-json')]).toEqual([])
    expect([...decodeHiddenPrimary('{"repo":"repo-a"}')]).toEqual([])
    expect([...decodeHiddenPrimary('["repo-a", null, 2, "  "]')]).toEqual(['repo-a'])
  })
})
