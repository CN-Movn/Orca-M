import { DeviceEventEmitter } from 'react-native'
import {
  localBrowserParamsSchema,
  type BridgeLocalBrowserState
} from '../mobile-web-shell/bridge/native-capabilities/bridge-local-browser-verbs'
import {
  getLocalBrowserModule,
  normalizeLocalBrowserState,
  ORCAM_LOCAL_BROWSER_OPEN_EVENT
} from './local-browser-bridge'

function bridgeState(raw: unknown): BridgeLocalBrowserState {
  const state = normalizeLocalBrowserState(raw)
  return { tabs: state.tabs, activeTabId: state.activeTabId }
}

export async function serveLocalBrowserVerb(params: unknown): Promise<BridgeLocalBrowserState> {
  const parsed = localBrowserParamsSchema.safeParse(params)
  if (!parsed.success) {
    return { tabs: [], activeTabId: null }
  }
  const module = getLocalBrowserModule()
  if (!module) {
    return { tabs: [], activeTabId: null }
  }
  const call = parsed.data
  try {
    if (call.action === 'openTab') {
      await module.openTab(call.url)
    } else if (call.action === 'navigate') {
      await module.navigate(call.url)
    } else if (call.action === 'switch') {
      await module.switchTab(call.browserPageId)
    } else if (call.action === 'close') {
      await module.closeTab(call.browserPageId)
    }
    if (
      call.action === 'open' ||
      call.action === 'openTab' ||
      call.action === 'navigate' ||
      call.action === 'switch'
    ) {
      DeviceEventEmitter.emit(ORCAM_LOCAL_BROWSER_OPEN_EVENT)
    }
    return bridgeState(await module.getBrowserState())
  } catch {
    return { tabs: [], activeTabId: null }
  }
}
