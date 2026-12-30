import type { MobileNativeChatTab } from './native-chat/conversation/mobile-native-chat-eligibility'
import { resolveMobileNativeChat } from './native-chat/conversation/mobile-native-chat-eligibility'
import { isLocalOnlyMode } from '../orcam/local-mode-config'

export type SessionTabChatView = Partial<MobileNativeChatTab> & { type?: string }

export function isChatSessionTab(tab: SessionTabChatView | null | undefined): boolean {
  if (!tab?.type) {
    return false
  }
  if (tab.type === 'agent-session') {
    return true
  }
  if (tab.type !== 'terminal') {
    return false
  }
  return Boolean(
    tab.launchAgent ||
    tab.agentStatus?.agentType ||
    tab.nativeChatIdentity ||
    resolveMobileNativeChat({ ...tab, type: tab.type }, true)
  )
}

export function isBareShellTerminalTab(tab: SessionTabChatView | null | undefined): boolean {
  return tab?.type === 'terminal' && !isChatSessionTab(tab)
}

/** The workspace's chat/Worker tab a local phone should land on instead of a default bare shell. */
export function preferredLocalChatTab<
  T extends SessionTabChatView & { id: string; isActive: boolean }
>(tabs: readonly T[]): T | null {
  return (
    tabs.find((tab) => tab.isActive && isChatSessionTab(tab)) ??
    tabs.find((tab) => tab.type === 'agent-session' && isChatSessionTab(tab)) ??
    tabs.find((tab) => isChatSessionTab(tab)) ??
    null
  )
}

export function hasLocalChatTab(tabs: readonly SessionTabChatView[]): boolean {
  return tabs.some((tab) => isChatSessionTab(tab))
}

/** Local mode replaces a bare-shell landing with a clean start-chat guide when the branch has no chats. */
export function shouldShowLocalSessionGuide(
  tabs: readonly SessionTabChatView[],
  activeTab: SessionTabChatView | null | undefined,
  localOnly = isLocalOnlyMode()
): boolean {
  if (!localOnly || !activeTab) {
    return false
  }
  return isBareShellTerminalTab(activeTab) && !hasLocalChatTab(tabs)
}
