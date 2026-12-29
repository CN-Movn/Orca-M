import { describe, expect, it } from 'vitest'
import { extractAuthCode } from './local-auth-panel-helpers'

describe('extractAuthCode', () => {
  it('reads the code query parameter from a Google OAuth callback URL', () => {
    expect(
      extractAuthCode(
        'https://antigravity.google/oauth-callback?state=abc&code=4%2F0AbC-def_123&scope=openid'
      )
    ).toBe('4/0AbC-def_123')
  })

  it('reads the first code parameter and decodes percent escapes', () => {
    expect(extractAuthCode('code=hello%20world&extra=1')).toBe('hello world')
  })

  it('accepts a pasted authorization code and trims surrounding whitespace', () => {
    expect(extractAuthCode('  4/0AbC-def_123  ')).toBe('4/0AbC-def_123')
  })

  it('keeps malformed percent escapes verbatim and treats blank input as empty', () => {
    expect(extractAuthCode('code=bad%ZZvalue')).toBe('bad%ZZvalue')
    expect(extractAuthCode('   ')).toBe('')
  })
})
