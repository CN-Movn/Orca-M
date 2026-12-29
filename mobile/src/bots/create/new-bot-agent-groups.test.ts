import { describe, expect, it } from 'vitest'
import { BOT_AGENTS } from '../../../../src/shared/bot-types'
import { groupNewBotAgents } from './new-bot-agent-groups'

describe('New bot agent picker groups', () => {
  it('keeps every Orca bot agent after some are installed and marks the rest uninstalled', () => {
    const groups = groupNewBotAgents({
      agents: ['codex', 'opencode', 'antigravity'],
      defaultAgent: 'codex'
    })
    expect(groups.installed).toEqual(['codex', 'antigravity', 'opencode'])
    expect(groups.uninstalled).toContain('claude')
    expect(groups.uninstalled).toContain('gemini')
    expect(groups.uninstalled).toContain('cursor')
    expect(groups.installed.length + groups.uninstalled.length).toBe(BOT_AGENTS.length)
  })

  it('shows the same full catalog as uninstalled when zero agents are installed', () => {
    const groups = groupNewBotAgents({
      agents: [...BOT_AGENTS],
      unavailable: Object.fromEntries(BOT_AGENTS.map((agent) => [agent, 'not-installed']))
    })
    expect(groups.installed).toEqual([])
    expect(groups.uninstalled).toEqual([...BOT_AGENTS])
  })

  it('keeps installed agents in the installed group even when some are turned off', () => {
    const groups = groupNewBotAgents({
      agents: [...BOT_AGENTS],
      unavailable: {
        claude: 'off',
        gemini: 'not-installed',
        cursor: 'not-installed'
      }
    })
    expect(groups.installed).toContain('claude')
    expect(groups.uninstalled).toContain('gemini')
    expect(groups.uninstalled).toContain('cursor')
  })

  it('does not mistake a failed host read for installed agents', () => {
    const groups = groupNewBotAgents({ agents: [...BOT_AGENTS], failed: true })
    expect(groups.installed).toEqual([])
    expect(groups.uninstalled).toEqual([...BOT_AGENTS])
  })
})
