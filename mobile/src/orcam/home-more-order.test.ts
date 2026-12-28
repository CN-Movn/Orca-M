import { describe, expect, it } from 'vitest'
import {
  decodeHomeTabOrder,
  HOME_BAR_SLOTS,
  HOME_DESTINATIONS,
  isDefaultHomeTabOrder,
  moveHomeDestination,
  withListedOrder
} from '../home/tabs/home-tab-order'

describe('Home More slot customization', () => {
  it('keeps Feed locked first, gives three bar slots and lists the full tool set in More', () => {
    expect(HOME_BAR_SLOTS).toBe(3)
    expect(HOME_DESTINATIONS).toContain('projects')
    expect(HOME_DESTINATIONS).toContain('skills')
    expect(HOME_DESTINATIONS).toContain('tasks')
    expect(HOME_DESTINATIONS).toContain('automations')
    expect(HOME_DESTINATIONS).toContain('artifacts')
    expect(HOME_DESTINATIONS).toContain('usage')
    expect(HOME_DESTINATIONS).toContain('activity')
    expect(HOME_DESTINATIONS).toContain('agents')
    expect(HOME_DESTINATIONS).toHaveLength(9)
  })

  it('decodes old saved orders by dropping unknown ids, deduping and appending new destinations', () => {
    expect(decodeHomeTabOrder(JSON.stringify(['usage', 'bots', 'usage', 'legacy']))).toEqual([
      'usage',
      'bots',
      ...HOME_DESTINATIONS.filter((id) => id !== 'usage' && id !== 'bots')
    ])
    expect(decodeHomeTabOrder('not-json')).toEqual(HOME_DESTINATIONS)
    expect(isDefaultHomeTabOrder(decodeHomeTabOrder(null))).toBe(true)
  })

  it('supports moving destinations up and down with clamped bounds', () => {
    const moved = moveHomeDestination(HOME_DESTINATIONS, 'skills', -8)
    expect(moved[0]).toBe('skills')
    expect(isDefaultHomeTabOrder(moved)).toBe(false)
    const backDown = moveHomeDestination(HOME_DESTINATIONS, 'bots', 1)
    expect(backDown.slice(0, 2)).toEqual(['projects', 'bots'])
    expect(moveHomeDestination(HOME_DESTINATIONS, 'skills', 1)).toEqual(HOME_DESTINATIONS)
  })

  it('preserves the hidden artifacts slot when reordering only listed destinations', () => {
    const listed = HOME_DESTINATIONS.filter((id) => id !== 'artifacts')
    const movedListed = [listed[1]!, listed[0]!, ...listed.slice(2)]
    const next = withListedOrder(HOME_DESTINATIONS, movedListed)
    expect(next.indexOf('artifacts')).toBe(HOME_DESTINATIONS.indexOf('artifacts'))
    expect(next.slice(0, 2)).toEqual([listed[1], listed[0]])
  })
})
