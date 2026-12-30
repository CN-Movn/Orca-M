import { afterEach, describe, expect, it } from 'vitest'
import { setLocalOnlyModeOverride } from '../orcam/local-mode-config'
import { activeSessionTabOf, resolveActiveSessionTab } from './tabs/active-session-tab'
import {
  isBareShellTerminalTab,
  isChatSessionTab,
  shouldShowLocalSessionGuide
} from './local-session-guide'
import { sessionCommandDockShown } from './mobile-session-command-dock-shown'
import { shouldAutoCreateInitialSessionTerminal } from '../terminal/session/creation/initial-session-terminal'
import { getMobileTerminalActionSheetActions } from '../terminal/session/tab-actions/mobile-terminal-action-sheet-actions'

const bareShell = {
  id: 'terminal-1',
  type: 'terminal',
  isActive: true,
  terminal: 'pty-1'
}
const workerChat = {
  id: 'worker-chat-1',
  type: 'agent-session',
  isActive: false,
  sessionId: 'session-1',
  agent: 'opencode'
}
const agentTerminal = {
  id: 'terminal-agent',
  type: 'terminal',
  isActive: true,
  terminal: 'pty-2',
  launchAgent: 'codex'
}

afterEach(() => {
  setLocalOnlyModeOverride(null)
})

describe('local session tab preference and guide', () => {
  it('prefers a chat/Worker tab over the host-marked bare shell in local mode', () => {
    expect(activeSessionTabOf([bareShell, workerChat])).toBe(workerChat)
    expect(
      resolveActiveSessionTab([bareShell, workerChat], {
        pendingActiveSessionTabId: null,
        selectedSessionTabId: null
      })
    ).toMatchObject({
      activeTab: workerChat,
      selectionSource: 'snapshot',
      retainSelectedSessionTabId: false
    })
    expect(activeSessionTabOf([bareShell, agentTerminal])).toBe(agentTerminal)

    setLocalOnlyModeOverride(false)
    expect(activeSessionTabOf([bareShell, workerChat])).toBe(bareShell)
  })

  it('keeps an explicit phone pick while locking a preferred chat on the next snapshot', () => {
    const resolved = resolveActiveSessionTab([bareShell, workerChat], {
      pendingActiveSessionTabId: null,
      selectedSessionTabId: null
    })
    expect(resolved.activeTab?.id).toBe('worker-chat-1')
    expect(resolved.retainSelectedSessionTabId).toBe(false)

    const explicitTerminal = resolveActiveSessionTab([bareShell, workerChat], {
      pendingActiveSessionTabId: null,
      selectedSessionTabId: 'terminal-1'
    })
    expect(explicitTerminal.activeTab).toBe(bareShell)
    expect(explicitTerminal.selectionSource).toBe('selected-tab')
  })

  it('classifies chat evidence and shows the clean guide only for a bare shell without chats', () => {
    expect(isChatSessionTab(workerChat)).toBe(true)
    expect(isChatSessionTab(agentTerminal)).toBe(true)
    expect(isBareShellTerminalTab(bareShell)).toBe(true)
    expect(shouldShowLocalSessionGuide([bareShell], bareShell)).toBe(true)
    expect(shouldShowLocalSessionGuide([bareShell, workerChat], bareShell)).toBe(false)
    expect(shouldShowLocalSessionGuide([agentTerminal], agentTerminal)).toBe(false)
    expect(shouldShowLocalSessionGuide([bareShell], bareShell, false)).toBe(false)
  })

  it('hides the command dock on the guide and blocks the local bare-terminal auto-create', () => {
    const state = {
      tabState: { activeHandle: 'pty-1' },
      selection: { activeSessionTab: bareShell },
      nativeChat: { showNativeChat: false }
    }
    expect(sessionCommandDockShown(state)).toBe(true)
    expect(sessionCommandDockShown(state, { localGuideShown: true })).toBe(false)

    const autoCreate = {
      newlyCreatedWorkspace: true,
      connected: true,
      tabsLoaded: true,
      visibleTabCount: 0,
      hasActiveTerminalHandle: false,
      createInFlight: false,
      sawSessionTabs: false,
      autoCreatedForWorktree: false
    }
    expect(shouldAutoCreateInitialSessionTerminal(autoCreate)).toBe(false)
    expect(shouldAutoCreateInitialSessionTerminal(autoCreate, { localOnly: false })).toBe(true)
  })
})

describe('local terminal action sheet', () => {
  const build = () =>
    getMobileTerminalActionSheetActions({
      target: { handle: 'pty-1' },
      tabs: [bareShell],
      isTabChatView: () => false,
      nativeChatTranscriptIsLocalReadable: true,
      onToggleChat: () => undefined,
      chatContinuationActions: [],
      isPhoneMode: () => false,
      onToggleDisplayMode: () => undefined,
      onRename: () => undefined,
      onClear: () => undefined,
      t: (key: string, fallback: string) => fallback
    })

  it('removes the headless-host-incompatible display mode switch in local mode', () => {
    expect(build().map((action) => action.id)).not.toContain('toggleDisplayMode')

    setLocalOnlyModeOverride(false)
    expect(build().map((action) => action.id)).toContain('toggleDisplayMode')
  })
})
