import { describe, expect, it } from 'vitest'
import { chatPaneKey } from '../../../../src/shared/agent-session/view/chat-pane-address'
import type { RuntimeWorktreeAgentRow } from '../../../../src/shared/worktree/catalog/runtime-worktree-contracts'
import type { Worktree } from '../../worktree/workspace-list/workspace-list-types'
import type { HomeAgentEntry, HostWorktreeInfo } from '../../worktree/catalog/home-worktree-info'
import type { HomeBotRow } from './home-bot-rows'
import { botChildSessions, collectBotWorkerRows, hasRunningBotChild } from './bot-child-sessions'

function agent(overrides: Partial<RuntimeWorktreeAgentRow>): RuntimeWorktreeAgentRow {
  return {
    paneKey: 'pane',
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
    updatedAt: 5000,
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

function worktree(overrides: Partial<Worktree> & Pick<Worktree, 'worktreeId'>): Worktree {
  return {
    repoId: 'repo-a',
    repo: 'demo',
    branch: 'feature',
    displayName: 'feature',
    path: '/sdcard/Download/demo',
    liveTerminalCount: 0,
    hasAttachedPty: false,
    unread: false,
    isPinned: false,
    linkedPR: null,
    ...overrides
  } as Worktree
}

const homeId = 'folder-workspace:bot-home'
const bot = {
  id: 'bot-1',
  name: '生活助理',
  folderWorkspaceId: 'bot-home',
  chatSessionId: 'chat-1',
  paused: false
}
const row = {
  kind: 'bot',
  key: 'host\nbot:bot-1',
  pairedHostId: 'orcam-local-host',
  executionHost: 'local',
  title: '生活助理',
  bot,
  dot: 'working',
  unread: false
} as unknown as HomeBotRow

describe('Bots tab bot hierarchy', () => {
  const now = 10_000
  const info: HostWorktreeInfo = {
    hostId: 'orcam-local-host',
    totalWorktrees: 4,
    activeCount: 2,
    rows: [
      worktree({ worktreeId: homeId, workspaceKind: 'folder-workspace', botHome: true }),
      worktree({
        worktreeId: 'worker-1',
        branch: 'feature-worker',
        displayName: 'worker',
        parentWorktreeId: homeId,
        botOwner: { installationId: 'install-1', botId: 'bot-1', how: 'created' }
      }),
      worktree({
        worktreeId: 'other-1',
        branch: 'other',
        parentWorktreeId: homeId,
        botOwner: { installationId: 'install-1', botId: 'bot-2', how: 'created' }
      })
    ],
    agents: [
      entry(homeId, agent({ paneKey: chatPaneKey('chat-1'), state: 'working' })),
      entry(homeId, agent({ paneKey: 'sub-chat-1', agentType: 'claude', state: 'done' })),
      entry(
        'worker-1',
        agent({
          paneKey: 'worker-pane',
          agentType: 'antigravity',
          state: 'working',
          taskTitle: '修复登录'
        })
      ),
      entry('other-1', agent({ paneKey: 'other-pane', state: 'working' }))
    ]
  }

  it('lists main chat first, then sub chats and bot-dispatched worker workspaces with live status', () => {
    const sessions = botChildSessions(row as never, info, now)
    expect(sessions[0]?.kind).toBe('main')
    expect(sessions[0]?.inBotHome).toBe(true)
    expect(sessions[0]?.paneKey).toBe(chatPaneKey('chat-1'))
    expect(sessions[0]?.dotState).toBe('working')
    const worker = sessions.find((session) => session.key.includes('worker-1'))
    expect(worker).toMatchObject({
      kind: 'worker',
      title: '修复登录',
      branch: 'feature-worker',
      worktreeId: 'worker-1',
      paneKey: 'worker-pane',
      agentType: 'antigravity',
      inBotHome: false
    })
    expect(worker?.dotState).toBe('working')
    expect(sessions.some((session) => session.worktreeId === 'other-1')).toBe(false)
    expect(
      collectBotWorkerRows(info.rows ?? [], homeId, 'bot-1').map((item) => item.worktreeId)
    ).toEqual(['worker-1'])
    expect(hasRunningBotChild(sessions)).toBe(true)
  })
})
