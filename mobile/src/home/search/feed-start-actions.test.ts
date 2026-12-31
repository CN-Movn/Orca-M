import { describe, expect, it } from 'vitest'
import { feedSearchPlusAvailable, feedStartActions } from './feed-start-actions'

const t = ((key: string, fallback?: string) => fallback ?? key) as Parameters<
  typeof feedStartActions
>[0]

describe('Feed + start menu', () => {
  it('stays available with zero bots when the menu can start a workspace or bot', () => {
    expect(feedSearchPlusAvailable({ hasBots: false, onNewWorkspace: () => {} })).toBe(true)
    expect(feedSearchPlusAvailable({ hasBots: false, onNewBot: () => {} })).toBe(true)
    expect(feedSearchPlusAvailable({ hasBots: false })).toBe(false)
  })

  it('lists new workspace and new bot actions without any bots', () => {
    const actions = feedStartActions(t, { onNewWorkspace: () => {}, onNewBot: () => {} })
    expect(actions.map((action) => action.key)).toEqual(['workspace', 'bot'])
  })
})
