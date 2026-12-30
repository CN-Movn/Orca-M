import { describe, expect, it } from 'vitest'
import {
  filterOrcamSettings,
  ORCAM_SETTINGS_GROUPS,
  ORCAM_SETTINGS_ITEM_COUNT,
  ORCAM_SETTINGS_ITEMS,
  ORCAM_SETTINGS_ROUTES
} from './settings-tree'

const flatten = (groups: ReturnType<typeof filterOrcamSettings>) =>
  groups.flatMap((group) => group.items.map((item) => item.id))

describe('full Orca-M settings tree', () => {
  it('has 6 groups and exactly 20 locally applicable entries with unique ids and routes', () => {
    expect(ORCAM_SETTINGS_GROUPS).toHaveLength(6)
    expect(ORCAM_SETTINGS_ITEM_COUNT).toBe(20)
    expect(ORCAM_SETTINGS_ITEMS).toHaveLength(20)
    const ids = ORCAM_SETTINGS_ITEMS.map((item) => item.id)
    expect(new Set(ids).size).toBe(20)
    const routes = Object.values(ORCAM_SETTINGS_ROUTES)
    expect(Object.keys(ORCAM_SETTINGS_ROUTES)).toHaveLength(20)
    expect(new Set(routes).size).toBe(20)
    expect(ids).not.toContain('terminal')
    for (const route of routes) {
      expect(route.startsWith('/')).toBe(true)
      expect(route).not.toContain('#')
      expect(route.trim()).toBe(route)
    }
    for (const item of ORCAM_SETTINGS_ITEMS) {
      expect(ORCAM_SETTINGS_ROUTES[item.id]).toBe(item.route)
      expect(item.titleZh.length).toBeGreaterThan(0)
      expect(item.titleEn.length).toBeGreaterThan(0)
      expect(item.descriptionZh.length).toBeGreaterThan(0)
      expect(item.descriptionEn.length).toBeGreaterThan(0)
    }
    expect(ids).toEqual([
      'general',
      'appearance',
      'agents',
      'bots',
      'chat-voice',
      'orchestration',
      'automations',
      'skills-mcp',
      'stats',
      'workspace',
      'git',
      'projects',
      'account',
      'integrations',
      'browser',
      'notifications',
      'privacy',
      'experimental',
      'engine',
      'about'
    ])
  })

  it('matches Chinese, English and synonyms in real time', () => {
    expect(flatten(filterOrcamSettings('智能体'))).toContain('agents')
    expect(flatten(filterOrcamSettings('关于'))).toContain('about')
    expect(flatten(filterOrcamSettings('外观'))).toEqual(['appearance'])
    expect(flatten(filterOrcamSettings('仓库'))).toEqual(['projects'])
    expect(flatten(filterOrcamSettings('antigravity'))).toEqual(expect.arrayContaining(['agents']))
    expect(flatten(filterOrcamSettings('MCP'))).toEqual(['skills-mcp', 'projects'])
    expect(flatten(filterOrcamSettings('git'))).toEqual(
      expect.arrayContaining(['git', 'projects', 'integrations'])
    )
    expect(flatten(filterOrcamSettings('hooks'))).toEqual(['account'])
    expect(flatten(filterOrcamSettings('GitHub Release'))).toEqual(['engine'])
    expect(flatten(filterOrcamSettings('自动清理'))).toEqual([])
    expect(flatten(filterOrcamSettings('隐私 诊断'))).toEqual(['privacy'])
    expect(flatten(filterOrcamSettings('skill'))).toEqual(expect.arrayContaining(['skills-mcp']))
    expect(flatten(filterOrcamSettings('project'))).toEqual(expect.arrayContaining(['projects']))
    for (const retired of ['terminal', 'shell', 'claude', 'gemini', 'copilot', 'cline']) {
      expect(flatten(filterOrcamSettings(retired))).toEqual([])
    }
  })

  it('returns all groups for an empty query and an empty result for no match', () => {
    const all = filterOrcamSettings('   ')
    expect(all).toHaveLength(6)
    expect(all.reduce((sum, group) => sum + group.items.length, 0)).toBe(20)
    expect(filterOrcamSettings('zzzz-no-such-setting')).toEqual([])
  })
})
