import { describe, expect, it } from 'vitest'
import type { RuntimeWorktreeAgentRow } from '../../../../src/shared/worktree/catalog/runtime-worktree-contracts'
import type { HomeAgentEntry } from '../../worktree/catalog/home-worktree-info'
import { projectSpinnerGlyph, projectWorktreeActivities } from './project-activity'

function agent(overrides: Partial<RuntimeWorktreeAgentRow>): RuntimeWorktreeAgentRow {
  return {
    paneKey: 'pane-1',
    parentPaneKey: null,
    state: 'working',
    agentType: 'codex',
    prompt: '',
    taskTitle: null,
    displayName: null,
    lastAssistantMessage: null,
    toolName: null,
    toolInput: null,
    interrupted: false,
    stateStartedAt: 1000,
    updatedAt: 1000,
    ...overrides
  }
}

function entry(worktreeId: string, row: RuntimeWorktreeAgentRow): HomeAgentEntry {
  return {
    worktreeId,
    workspaceName: 'demo',
    repo: 'demo',
    branch: 'main',
    agent: row
  }
}

describe('Project worktree activity', () => {
  it('rolls up working and needs-you agent states per worktree', () => {
    const now = 10_000
    const activities = projectWorktreeActivities(
      {
        hostId: 'orcam-local-host',
        totalWorktrees: 2,
        activeCount: 2,
        agents: [
          entry(
            'main',
            agent({ paneKey: 'a', state: 'working', agentType: 'codex', updatedAt: now })
          ),
          entry(
            'main',
            agent({ paneKey: 'b', state: 'done', agentType: 'claude', updatedAt: now })
          ),
          entry(
            'feature',
            agent({ paneKey: 'c', state: 'waiting', agentType: 'antigravity', updatedAt: now })
          )
        ]
      },
      now
    )
    const main = activities.get('main')!
    expect(main.group).toBe('working')
    expect(main.agentTypes).toEqual(['codex'])
    expect(main.count).toBe(2)
    expect(projectSpinnerGlyph(main)).toEqual({ status: 'working' })

    const feature = activities.get('feature')!
    expect(feature.group).toBe('needs-you')
    expect(feature.agentTypes).toEqual(['antigravity'])
    expect(projectSpinnerGlyph(feature)).toEqual({ status: 'permission' })
  })

  it('reports monitoring and idle states honestly', () => {
    const now = 10_000
    const activities = projectWorktreeActivities(
      {
        hostId: 'orcam-local-host',
        totalWorktrees: 2,
        activeCount: 1,
        agents: [
          entry('main', agent({ state: 'working', workingMode: 'monitoring', updatedAt: now })),
          entry('idle', agent({ state: 'done', updatedAt: now, stateStartedAt: now }))
        ]
      },
      now
    )
    expect(projectSpinnerGlyph(activities.get('main')!)).toEqual({
      status: 'monitoring',
      workingMode: 'monitoring'
    })
    expect(projectSpinnerGlyph(activities.get('idle')!).status).toBe('done')
  })

  it('gives each agent its notification dot signal: red > yellow > green > none', () => {
    const now = 10_000
    const verdict = (status: 'failed' | 'waiting' | 'done' | 'working', unread = false) =>
      ({
        listed: true,
        status,
        unread,
        clearable: false,
        sortAt: now,
        title: status
      }) as const
    const activities = projectWorktreeActivities(
      {
        hostId: 'orcam-local-host',
        totalWorktrees: 1,
        activeCount: 1,
        agents: [
          entry(
            'main',
            agent({
              paneKey: 'red',
              state: 'working',
              agentType: 'codex',
              activity: verdict('failed')
            })
          ),
          entry('main', agent({ paneKey: 'yellow', state: 'waiting', agentType: 'claude' })),
          entry(
            'main',
            agent({
              paneKey: 'green',
              state: 'done',
              agentType: 'antigravity',
              activity: verdict('done', true)
            })
          ),
          entry(
            'main',
            agent({
              paneKey: 'none',
              state: 'working',
              agentType: 'opencode',
              activity: verdict('working', true)
            })
          )
        ]
      },
      now
    )
    const signals = Object.fromEntries(
      activities.get('main')!.agents.map((agent) => [agent.key.split(':')[0], agent.signal])
    )
    expect(signals).toEqual({
      red: 'red',
      yellow: 'yellow',
      green: 'green',
      none: 'none'
    })
  })
})
