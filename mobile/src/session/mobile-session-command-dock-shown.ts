type SessionCommandDockTab = { type: string; terminal?: string | null } | null

export type SessionCommandDockVisibilityState = {
  tabState: { activeHandle: string | null }
  selection: { activeSessionTab: SessionCommandDockTab }
  nativeChat: { showNativeChat: boolean }
}

// Only an active terminal surface gets the dock and its keys; loading, empty, offline, pending and non-terminal views do not.
export function sessionCommandDockShown(
  state: SessionCommandDockVisibilityState,
  options?: { localGuideShown?: boolean }
): boolean {
  if (options?.localGuideShown) {
    return false
  }
  if (!state.tabState.activeHandle || state.nativeChat.showNativeChat) {
    return false
  }
  if (state.selection.activeSessionTab === null) {
    return true
  }
  return (
    state.selection.activeSessionTab.type === 'terminal' &&
    typeof state.selection.activeSessionTab.terminal === 'string' &&
    state.selection.activeSessionTab.terminal.length > 0
  )
}
