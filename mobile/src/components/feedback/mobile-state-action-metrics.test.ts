import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { MOBILE_STATE_ACTION_METRICS } from './mobile-state-action-metrics'

describe('Empty-state primary action metrics', () => {
  it('uses the same >=44dp primary button geometry as the Projects empty state', () => {
    expect(MOBILE_STATE_ACTION_METRICS.minHeight).toBeGreaterThanOrEqual(44)
    expect(MOBILE_STATE_ACTION_METRICS.minWidth).toBeGreaterThanOrEqual(180)
    expect(MOBILE_STATE_ACTION_METRICS.fontWeight).toBe('600')
    const stateView = readFileSync(join(__dirname, 'MobileStateView.tsx'), 'utf8')
    expect(stateView).toContain('MOBILE_STATE_ACTION_METRICS.minHeight')
    expect(stateView).toContain('MOBILE_STATE_ACTION_METRICS.minWidth')
    expect(stateView).toContain('styles.actionPrimary')
    const projectsStyles = readFileSync(
      join(__dirname, '../../home/tabs/mobile-home-projects-styles.ts'),
      'utf8'
    )
    expect(projectsStyles).toContain('MOBILE_STATE_ACTION_METRICS.minHeight')
    expect(projectsStyles).toContain('MOBILE_STATE_ACTION_METRICS.minWidth')
  })
})
