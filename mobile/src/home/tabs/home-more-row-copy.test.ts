import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { HOME_DESTINATIONS } from './home-tab-order'
import { homeMoreDestinationDescription } from './home-more-row-copy'
import type { HomeBarItemId } from './home-tabs'

describe('More sheet rows have zero description subtitles', () => {
  it('keeps every destination subtitle empty', () => {
    for (const id of ['feed', ...HOME_DESTINATIONS] as HomeBarItemId[]) {
      expect(homeMoreDestinationDescription(id)).toBeUndefined()
    }
  })

  it('does not wire any subtitle or description map into HomeMoreSheet', () => {
    const source = readFileSync(join(__dirname, 'HomeMoreSheet.tsx'), 'utf8')
    expect(source).not.toContain('DESTINATION_DESCRIPTIONS')
    expect(source).not.toContain('subtitle=')
  })
})
