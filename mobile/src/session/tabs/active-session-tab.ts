import type { MobileNativeChatTab } from '../native-chat/conversation/mobile-native-chat-eligibility'
import { isLocalOnlyMode } from '../../orcam/local-mode-config'
import { isBareShellTerminalTab, preferredLocalChatTab } from '../local-session-guide'

type SessionTabLike = {
  id: string
  isActive: boolean
} & Partial<MobileNativeChatTab>

export type ActiveSessionTabSelectionSource =
  | 'snapshot'
  | 'pending-tab'
  | 'selected-tab'
  | 'navigation-intent'

export type ResolveActiveSessionTabResult<T extends SessionTabLike> = {
  activeTab: T | null
  selectionSource: ActiveSessionTabSelectionSource
  clearPendingActiveSessionTabId: boolean
  retainSelectedSessionTabId: boolean
}

/** The tab a strip marks active, else its first; local mode prefers a chat over a default bare shell. */
export function activeSessionTabOf<T extends SessionTabLike>(tabs: readonly T[]): T | null {
  const active = tabs.find((tab) => tab.isActive) ?? tabs[0] ?? null
  if (isLocalOnlyMode() && isBareShellTerminalTab(active)) {
    const chat = preferredLocalChatTab(tabs)
    if (chat) {
      return chat
    }
  }
  return active
}

export function resolveActiveSessionTab<T extends SessionTabLike>(
  tabs: readonly T[],
  opts: {
    pendingActiveSessionTabId: string | null
    selectedSessionTabId: string | null
    navigationIntent?: 'follow'
  }
): ResolveActiveSessionTabResult<T> {
  const rawSnapshotActive = tabs.find((tab) => tab.isActive) ?? tabs[0] ?? null
  const snapshotActive = activeSessionTabOf(tabs)
  const localChatPreferred =
    isLocalOnlyMode() &&
    isBareShellTerminalTab(rawSnapshotActive) &&
    snapshotActive !== null &&
    snapshotActive !== rawSnapshotActive
  const pendingActiveSessionTabId = opts.pendingActiveSessionTabId
  // Why: targeted follow is the only host action allowed to supersede phone-local intent.
  if (opts.navigationIntent === 'follow') {
    return {
      activeTab: snapshotActive,
      selectionSource: 'navigation-intent',
      clearPendingActiveSessionTabId: pendingActiveSessionTabId !== null,
      retainSelectedSessionTabId: false
    }
  }
  if (pendingActiveSessionTabId) {
    if (snapshotActive?.id === pendingActiveSessionTabId) {
      return {
        activeTab: snapshotActive,
        selectionSource: 'snapshot',
        clearPendingActiveSessionTabId: true,
        retainSelectedSessionTabId: false
      }
    }
    const pendingTab = tabs.find((tab) => tab.id === pendingActiveSessionTabId) ?? null
    if (pendingTab) {
      return {
        activeTab: pendingTab,
        selectionSource: 'pending-tab',
        clearPendingActiveSessionTabId: false,
        retainSelectedSessionTabId: false
      }
    }
  }
  const clearPendingActiveSessionTabId = pendingActiveSessionTabId !== null
  const selectedTab = opts.selectedSessionTabId
    ? (tabs.find((tab) => tab.id === opts.selectedSessionTabId) ?? null)
    : null
  return {
    activeTab: selectedTab ?? snapshotActive,
    selectionSource: selectedTab ? 'selected-tab' : 'snapshot',
    clearPendingActiveSessionTabId,
    // Why: transient browser guest swaps must not erase the device's explicit pick; a local chat pick locks its id.
    retainSelectedSessionTabId:
      !localChatPreferred && Boolean(opts.selectedSessionTabId) && !selectedTab
  }
}
