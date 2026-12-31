import { BrowserError } from '../../../browser/browser-error'
import type { RuntimeBrowserCommandHost } from '../../../runtime/browser/commands/browser-command-contracts'
import type { RuntimeBrowserCommands } from '../../../runtime/browser/commands/browser-commands'
import { notifyRuntimeBrowserEngineTabsChanged } from '../../../runtime/browser/installation/runtime-browser-engine-tab-events'
import type { RuntimeMobileSessionBrowserTab } from '../../../../shared/remote-runtime/session-graph/runtime-mobile-session-tab-contracts'
import { isPlainRecord } from '../../../../shared/validation/plain-record'
import {
  asString,
  callAndroidWebViewBridge,
  DEFAULT_PROFILE
} from './android-webview-bridge-client'
import { AndroidWebViewBrowserState } from './android-webview-browser-state'
import { runAndroidWebViewPageCommand } from './android-webview-page-commands'
import { AndroidWebViewTabCommands } from './android-webview-tab-commands'

export class AndroidWebViewBrowserProcess {
  private available = false
  private readonly state: AndroidWebViewBrowserState
  private readonly tabs: AndroidWebViewTabCommands
  private readonly hosts = new Set<RuntimeBrowserCommandHost>()

  constructor(
    private readonly bridgeUrl: string,
    private readonly bridgeToken: string
  ) {
    this.state = new AndroidWebViewBrowserState(this.call.bind(this))
    this.tabs = new AndroidWebViewTabCommands(this.state, () => this.available)
  }

  async start(signal?: AbortSignal): Promise<void> {
    signal?.throwIfAborted()
    const result = await this.call('ping', {}, signal)
    if (!isPlainRecord(result)) {
      throw new Error('Android WebView bridge did not answer ping')
    }
    this.available = true
  }

  isAvailable(): boolean {
    return this.available
  }

  getWorktreeIdForTab(browserPageId: string): string | undefined {
    return this.state.pages.get(browserPageId)?.worktreeId
  }

  listEngineSessionTabs(worktreeId: string): readonly RuntimeMobileSessionBrowserTab[] {
    if (!this.available) {
      return []
    }
    const activeId = this.state.activeByWorktree.get(worktreeId)
    const rows: RuntimeMobileSessionBrowserTab[] = []
    for (const page of this.state.pages.values()) {
      if (page.worktreeId !== worktreeId) {
        continue
      }
      rows.push({
        type: 'browser',
        id: page.browserPageId,
        title: page.title || page.url || 'Browser',
        browserWorkspaceId: page.browserPageId,
        browserPageId: page.browserPageId,
        url: page.url || 'about:blank',
        loading: page.loading,
        canGoBack: page.canGoBack,
        canGoForward: page.canGoForward,
        isActive: page.browserPageId === activeId
      })
    }
    return rows
  }

  createEngineSessionTabsReader(): (
    worktreeId: string
  ) => readonly RuntimeMobileSessionBrowserTab[] {
    return (worktreeId) => (this.available ? this.listEngineSessionTabs(worktreeId) : [])
  }

  async stop(): Promise<void> {
    this.available = false
    this.state.pages.clear()
    this.state.activeByWorktree.clear()
    notifyRuntimeBrowserEngineTabsChanged()
  }

  createCommands(host: RuntimeBrowserCommandHost): RuntimeBrowserCommands {
    this.hosts.add(host)
    return new Proxy({} as RuntimeBrowserCommands, {
      has: (_target, property) => typeof property === 'string' && property !== 'then',
      get: (_target, property) => {
        if (property === 'then' || typeof property !== 'string') {
          return undefined
        }
        return (...args: unknown[]) => this.invoke(host, property, args)
      }
    })
  }

  private call(
    action: string,
    params: Record<string, unknown>,
    signal?: AbortSignal,
    timeoutMs = 45_000
  ): Promise<unknown> {
    return callAndroidWebViewBridge(
      this.bridgeUrl,
      this.bridgeToken,
      action,
      params,
      signal,
      timeoutMs
    )
  }

  private async invoke(
    host: RuntimeBrowserCommandHost,
    method: string,
    args: unknown[]
  ): Promise<unknown> {
    if (!this.available) {
      throw new BrowserError(
        'browser_unavailable',
        'The Android WebView browser bridge is not running.'
      )
    }
    const params = isPlainRecord(args[0]) ? args[0] : {}
    const signal = args.find((value): value is AbortSignal => value instanceof AbortSignal)
    const worktreeId =
      typeof params.worktree === 'string' && params.worktree.length > 0
        ? (await host.resolveBrowserWorkspace(params.worktree)).id
        : undefined

    if (method === 'browserTabCreate') {
      return this.tabs.createTab(host, params, worktreeId, args[1])
    }
    if (method === 'browserTabList' || method === 'browserOwnListTabs') {
      return this.tabs.listTabs(host, worktreeId)
    }
    if (method === 'browserTabShow' || method === 'browserTabCurrent') {
      const page =
        method === 'browserTabShow'
          ? this.state.requirePage(asString(params.page), worktreeId)
          : this.state.resolveTargetPage({}, worktreeId)
      const active = page.browserPageId === this.state.activeByWorktree.get(page.worktreeId ?? '')
      return { tab: this.state.tabInfo(page, 0, active) }
    }
    if (method === 'browserTabSwitch') {
      return this.tabs.switchTab(host, params, worktreeId)
    }
    if (method === 'browserTabClose') {
      return this.tabs.closeTab(host, params, worktreeId)
    }
    if (method === 'browserTabProfileShow') {
      const page = this.state.resolveTargetPage(params, worktreeId)
      return {
        browserPageId: page.browserPageId,
        worktreeId: page.worktreeId ?? null,
        ...DEFAULT_PROFILE
      }
    }
    if (method === 'browserTabSetProfile' && params.profileId === 'default') {
      const page = this.state.resolveTargetPage(params, worktreeId)
      return { browserPageId: page.browserPageId, ...DEFAULT_PROFILE }
    }
    if (
      method.startsWith('browserProfile') ||
      method === 'browserTabSetProfile' ||
      method === 'browserTabProfileClone' ||
      method === 'browserCloseServerPagesOfMissingProfiles'
    ) {
      throw new BrowserError(
        'browser_profile_unavailable',
        'Android WebView uses one shared Default profile; profile import and switching need the desktop app.'
      )
    }
    if (method === 'browserScreencast') {
      throw new BrowserError(
        'browser_screencast_unavailable',
        'Android WebView pages appear in Orca-M’s built-in browser view instead of a screencast stream.'
      )
    }
    if (method === 'browserProceedCertificate') {
      throw new BrowserError(
        'browser_certificate_trust_unavailable',
        'Android WebView cannot override certificate failures.'
      )
    }
    if (method === 'browserPdf') {
      throw new BrowserError(
        'browser_command_unavailable',
        'PDF export is not supported by the Android WebView built-in browser.'
      )
    }
    return runAndroidWebViewPageCommand(this.state, host, method, params, signal, worktreeId)
  }
}
