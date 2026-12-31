import { requireOptionalNativeModule } from 'expo-modules-core'
import { DeviceEventEmitter } from 'react-native'

export const ORCAM_LOCAL_BROWSER_MODULE_NAME = 'OrcaMLocalBrowser'
export const ORCAM_LOCAL_BROWSER_STATE_EVENT = 'orcamLocalBrowserStateChanged'
export const ORCAM_LOCAL_BROWSER_FOCUS_EVENT = 'orcamLocalBrowserFocus'
export const ORCAM_LOCAL_BROWSER_OPEN_EVENT = 'orcamLocalBrowserOpenRequest'

export type LocalBrowserTab = {
  browserPageId: string
  url: string
  title: string
  loading: boolean
  canGoBack: boolean
  canGoForward: boolean
  active: boolean
  index: number
}

export type LocalBrowserPendingDialog = {
  type: 'alert' | 'confirm' | 'prompt' | string
  message: string
  defaultValue?: string | null
}

export type LocalBrowserState = {
  tabs: LocalBrowserTab[]
  activeTabId: string | null
  pendingDialog: LocalBrowserPendingDialog | null
}

export type LocalBrowserFocusEvent = {
  browserPageId?: string | null
  worktreeId?: string | null
  url?: string | null
  show?: boolean
}

type NativeBrowserModule = {
  getBrowserState(): Promise<LocalBrowserState>
  openTab(url: string): Promise<LocalBrowserState>
  navigate(url: string): Promise<LocalBrowserState>
  goBack(): Promise<void>
  goForward(): Promise<void>
  reload(): Promise<void>
  stop(): Promise<void>
  switchTab(id: string): Promise<void>
  closeTab(id: string): Promise<void>
  answerDialog(accept: boolean, text: string): Promise<void>
  addListener?: (eventName: string, listener: (payload: unknown) => void) => { remove?: () => void }
}

export const EMPTY_LOCAL_BROWSER_STATE: LocalBrowserState = {
  tabs: [],
  activeTabId: null,
  pendingDialog: null
}

export function getLocalBrowserModule(): NativeBrowserModule | null {
  try {
    return requireOptionalNativeModule<NativeBrowserModule>(ORCAM_LOCAL_BROWSER_MODULE_NAME)
  } catch {
    return null
  }
}

function normalizeTab(raw: unknown): LocalBrowserTab | null {
  if (typeof raw !== 'object' || raw === null) {
    return null
  }
  const record = raw as Record<string, unknown>
  if (typeof record.browserPageId !== 'string') {
    return null
  }
  return {
    browserPageId: record.browserPageId,
    url: typeof record.url === 'string' ? record.url : 'about:blank',
    title: typeof record.title === 'string' ? record.title : '',
    loading: record.loading === true,
    canGoBack: record.canGoBack === true,
    canGoForward: record.canGoForward === true,
    active: record.active === true,
    index: typeof record.index === 'number' ? record.index : 0
  }
}

export function normalizeLocalBrowserState(raw: unknown): LocalBrowserState {
  if (typeof raw !== 'object' || raw === null) {
    return EMPTY_LOCAL_BROWSER_STATE
  }
  const record = raw as Record<string, unknown>
  const tabs = Array.isArray(record.tabs)
    ? record.tabs.flatMap((entry) => {
        const tab = normalizeTab(entry)
        return tab ? [tab] : []
      })
    : []
  const dialogRaw = record.pendingDialog
  const pendingDialog =
    typeof dialogRaw === 'object' && dialogRaw !== null
      ? {
          type: String((dialogRaw as Record<string, unknown>).type ?? 'alert'),
          message: String((dialogRaw as Record<string, unknown>).message ?? ''),
          defaultValue:
            typeof (dialogRaw as Record<string, unknown>).defaultValue === 'string'
              ? String((dialogRaw as Record<string, unknown>).defaultValue)
              : null
        }
      : null
  return {
    tabs,
    activeTabId: typeof record.activeTabId === 'string' ? record.activeTabId : null,
    pendingDialog
  }
}

export function subscribeLocalBrowserEvent(
  eventName: string,
  listener: (payload: unknown) => void
): () => void {
  const module = getLocalBrowserModule()
  if (module && typeof module.addListener === 'function') {
    const subscription = module.addListener(eventName, listener)
    return () => subscription.remove?.()
  }
  const emitter = DeviceEventEmitter as {
    addListener?: (event: string, cb: (payload: unknown) => void) => { remove?: () => void }
  }
  const subscription = emitter?.addListener?.(eventName, listener)
  return () => subscription?.remove?.()
}

export async function loadLocalBrowserState(): Promise<LocalBrowserState> {
  const module = getLocalBrowserModule()
  if (!module) {
    return EMPTY_LOCAL_BROWSER_STATE
  }
  try {
    return normalizeLocalBrowserState(await module.getBrowserState())
  } catch {
    return EMPTY_LOCAL_BROWSER_STATE
  }
}
