import { BrowserError } from '../../../browser/browser-error'
import type { RuntimeBrowserCommandHost } from '../../../runtime/browser/commands/browser-command-contracts'
import { notifyRuntimeBrowserEngineTabsChanged } from '../../../runtime/browser/installation/runtime-browser-engine-tab-events'
import { normalizeBrowserNavigationUrl } from '../../../../shared/browser/navigation/browser-url'
import type {
  BrowserTabInfo,
  BrowserTabListResult
} from '../../../../shared/browser/runtime/runtime-browser-contracts'
import { isPlainRecord } from '../../../../shared/validation/plain-record'
import { asString, parseTab, type TrackedPage } from './android-webview-bridge-client'
import type { AndroidWebViewBrowserState } from './android-webview-browser-state'

export class AndroidWebViewTabCommands {
  constructor(
    private readonly state: AndroidWebViewBrowserState,
    private readonly available: () => boolean
  ) {}

  async createTab(
    host: RuntimeBrowserCommandHost,
    params: Record<string, unknown>,
    worktreeId: string | undefined,
    rawCaller: unknown
  ): Promise<unknown> {
    if (typeof params.profileId === 'string' && params.profileId !== 'default') {
      throw new BrowserError(
        'browser_profile_unavailable',
        'Android WebView uses one shared Default profile.'
      )
    }
    const url = normalizeBrowserNavigationUrl(asString(params.url, 'about:blank'))
    if (!url) {
      throw new BrowserError('invalid_argument', `Unsupported browser URL: ${asString(params.url)}`)
    }
    const requestedPageId = asString(params.page)
    const result = await this.state.call('tabCreate', {
      url,
      ...(requestedPageId ? { pageId: requestedPageId } : {})
    })
    const tab = parseTab(result)
    if (!tab) {
      throw new BrowserError('browser_error', 'Android WebView did not return the created tab.')
    }
    const page = this.state.updatePage(tab, worktreeId)
    if (worktreeId) {
      this.state.activeByWorktree.set(worktreeId, page.browserPageId)
      await host.markHeadlessBrowserSessionTabActive?.(worktreeId, page.browserPageId, {
        focusesHost: true
      })
      host.notifyHeadlessBrowserSessionTabsChanged?.(worktreeId)
    }
    notifyRuntimeBrowserEngineTabsChanged()
    // Agent-created pages become visible in Orca-M's built-in browser view.
    await this.state.announceFocus(page.browserPageId, worktreeId, true)
    void rawCaller
    return { browserPageId: page.browserPageId }
  }

  async listTabs(
    host: RuntimeBrowserCommandHost,
    worktreeId: string | undefined
  ): Promise<BrowserTabListResult> {
    const result = await this.state.call('tabList', {})
    const record = isPlainRecord(result) ? result : {}
    const rawTabs = Array.isArray(record.tabs) ? record.tabs : []
    const tabs: BrowserTabInfo[] = []
    for (const raw of rawTabs) {
      const parsed = parseTab(raw)
      if (!parsed) {
        continue
      }
      const existing = this.state.pages.get(parsed.browserPageId)
      if (!existing && worktreeId) {
        // Native tabs created outside the provider cannot be attributed to a workspace safely.
        continue
      }
      const page = this.state.updatePage(parsed, existing?.worktreeId)
      if (worktreeId && page.worktreeId !== worktreeId) {
        continue
      }
      const active = worktreeId
        ? page.browserPageId === this.state.activeByWorktree.get(worktreeId)
        : parsed.active
      if (parsed.active && page.worktreeId) {
        this.state.activeByWorktree.set(page.worktreeId, page.browserPageId)
      }
      tabs.push(this.state.tabInfo(page, tabs.length, active))
    }
    if (worktreeId) {
      host.notifyHeadlessBrowserSessionTabsChanged?.(worktreeId)
    }
    return { tabs }
  }

  async switchTab(
    host: RuntimeBrowserCommandHost,
    params: Record<string, unknown>,
    worktreeId: string | undefined
  ): Promise<unknown> {
    const candidates = [...this.state.pages.values()].filter(
      (page) => !worktreeId || page.worktreeId === worktreeId
    )
    const page =
      typeof params.page === 'string'
        ? this.state.requirePage(params.page, worktreeId)
        : typeof params.index === 'number'
          ? candidates[params.index]
          : undefined
    if (!page) {
      throw new BrowserError('browser_tab_not_found', 'Browser tab was not found in this worktree.')
    }
    await this.state.call('tabSwitch', { browserPageId: page.browserPageId })
    if (page.worktreeId) {
      this.state.activeByWorktree.set(page.worktreeId, page.browserPageId)
    }
    const focus = params.focus === true
    if (page.worktreeId) {
      host.notifyHeadlessBrowserSessionTabsChanged?.(page.worktreeId)
    }
    if (focus) {
      await host.markHeadlessBrowserSessionTabActive?.(page.worktreeId, page.browserPageId, {
        focusesHost: true,
        caller: { navigation: 'all' }
      })
      await this.state.announceFocus(page.browserPageId, page.worktreeId, true)
    }
    notifyRuntimeBrowserEngineTabsChanged()
    return { switched: candidates.indexOf(page), browserPageId: page.browserPageId }
  }

  async closeTab(
    host: RuntimeBrowserCommandHost,
    params: Record<string, unknown>,
    worktreeId: string | undefined
  ): Promise<unknown> {
    let page: TrackedPage | undefined
    if (typeof params.page === 'string') {
      page = this.state.pages.get(params.page)
      if (!page && worktreeId) {
        throw new BrowserError(
          'browser_tab_not_found',
          'Browser tab was not found in this worktree.'
        )
      }
      if (!page) {
        return { closed: false }
      }
    } else if (typeof params.index === 'number') {
      page = [...this.state.pages.values()].filter(
        (candidate) => !worktreeId || candidate.worktreeId === worktreeId
      )[params.index]
    } else {
      const activeId = this.state.activeByWorktree.get(worktreeId ?? '')
      page = activeId ? this.state.pages.get(activeId) : undefined
    }
    if (!page) {
      return { closed: false }
    }
    await this.state.call('tabClose', { browserPageId: page.browserPageId })
    this.state.pages.delete(page.browserPageId)
    if (
      page.worktreeId &&
      this.state.activeByWorktree.get(page.worktreeId) === page.browserPageId
    ) {
      const replacement = [...this.state.pages.values()].find(
        (candidate) => candidate.worktreeId === page.worktreeId
      )
      if (replacement) {
        this.state.activeByWorktree.set(page.worktreeId, replacement.browserPageId)
      } else {
        this.state.activeByWorktree.delete(page.worktreeId)
      }
    }
    if (page.worktreeId) {
      host.notifyHeadlessBrowserSessionTabsChanged?.(page.worktreeId)
    }
    notifyRuntimeBrowserEngineTabsChanged()
    return { closed: true }
  }

  isAvailable(): boolean {
    return this.available()
  }
}
