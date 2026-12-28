import { describe, expect, it } from 'vitest'
import {
  hasVisibleNotificationDot,
  isNotificationDotSuppressed,
  markNotificationTabSeen,
  NOTIFICATION_DOT_SUPPRESSED_TABS,
  resolveNotificationDot,
  resolveTabNotificationDot
} from './notification-dots'

describe('four-state notification dots', () => {
  it('applies strict priority red > yellow > green > none', () => {
    expect(resolveNotificationDot({ problems: 1, needsYou: 2, unread: 3 })).toBe('red')
    expect(resolveNotificationDot({ needsYou: 2, unread: 3 })).toBe('yellow')
    expect(resolveNotificationDot({ unread: 3 })).toBe('green')
    expect(resolveNotificationDot({})).toBe('none')
    expect(resolveNotificationDot({ problems: 0, needsYou: 0, unread: 0 })).toBe('none')
  })

  it('keeps normal running and read idle completely silent', () => {
    expect(resolveNotificationDot({ running: 4 })).toBe('none')
    expect(resolveNotificationDot({ running: 4, seen: true })).toBe('none')
    expect(resolveNotificationDot({ unread: 0, seen: true })).toBe('none')
  })

  it('clears green when opened while red and yellow stay until resolved', () => {
    expect(resolveNotificationDot({ unread: 2, seen: true })).toBe('none')
    expect(resolveNotificationDot({ needsYou: 1, unread: 2, seen: true })).toBe('yellow')
    expect(resolveNotificationDot({ problems: 1, needsYou: 1, unread: 2, seen: true })).toBe('red')
    expect(markNotificationTabSeen({ unread: 2 })).toEqual({ unread: 2, seen: true })
    expect(resolveNotificationDot(markNotificationTabSeen({ unread: 2 }))).toBe('none')
  })

  it('never shows any dot on Projects or More, even with every signal pending', () => {
    expect(NOTIFICATION_DOT_SUPPRESSED_TABS).toEqual(['projects', 'more'])
    const allSignals = { problems: 9, needsYou: 9, unread: 9 }
    for (const tab of NOTIFICATION_DOT_SUPPRESSED_TABS) {
      expect(isNotificationDotSuppressed(tab)).toBe(true)
      expect(resolveTabNotificationDot(tab, allSignals)).toBe('none')
    }
    expect(resolveTabNotificationDot('agents', allSignals)).toBe('red')
    expect(hasVisibleNotificationDot('none')).toBe(false)
    expect(hasVisibleNotificationDot('green')).toBe(true)
  })
})
