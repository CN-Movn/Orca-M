import { BrowserError } from '../../../browser/browser-error'
import type { RuntimeBrowserCommandHost } from '../../../runtime/browser/commands/browser-command-contracts'
import { notifyRuntimeBrowserEngineTabsChanged } from '../../../runtime/browser/installation/runtime-browser-engine-tab-events'
import type { BrowserTabInfo } from '../../../../shared/browser/runtime/runtime-browser-contracts'
import { isPlainRecord } from '../../../../shared/validation/plain-record'
import {
  asString,
  DEFAULT_PROFILE,
  parseTab,
  type BridgeCall,
  type BridgeTab,
  type TrackedPage
} from './android-webview-bridge-client'

export class AndroidWebViewBrowserState {
  readonly pages = new Map<string, TrackedPage>()
  readonly activeByWorktree = new Map<string, string>()

  constructor(readonly call: BridgeCall) {}

  requirePage(browserPageId: string, worktreeId?: string): TrackedPage {
    const page = this.pages.get(browserPageId)
    if (!page || (worktreeId && page.worktreeId !== worktreeId)) {
      throw new BrowserError(
        'browser_tab_not_found',
        `Browser page ${browserPageId} was not found${worktreeId ? ' in this worktree' : ''}.`
      )
    }
    return page
  }

  resolveTargetPage(params: Record<string, unknown>, worktreeId: string | undefined): TrackedPage {
    if (typeof params.page === 'string' && params.page.length > 0) {
      return this.requirePage(params.page, worktreeId)
    }
    const activeId = this.activeByWorktree.get(worktreeId ?? '')
    const active = activeId ? this.pages.get(activeId) : undefined
    if (active && (!worktreeId || active.worktreeId === worktreeId)) {
      return active
    }
    if (!worktreeId) {
      const firstActive = [...this.pages.values()].find((page) => page.browserPageId === activeId)
      if (firstActive) {
        return firstActive
      }
    }
    throw new BrowserError('browser_no_tab', 'No browser tab is open in this worktree.')
  }

  updatePage(tab: BridgeTab, worktreeId?: string): TrackedPage {
    const existing = this.pages.get(tab.browserPageId)
    const page: TrackedPage = {
      browserPageId: tab.browserPageId,
      worktreeId: existing?.worktreeId ?? worktreeId,
      url: tab.url || 'about:blank',
      title: tab.title || tab.url || 'Browser',
      loading: tab.loading,
      canGoBack: tab.canGoBack,
      canGoForward: tab.canGoForward
    }
    this.pages.set(page.browserPageId, page)
    if (page.worktreeId && tab.active) {
      this.activeByWorktree.set(page.worktreeId, page.browserPageId)
    }
    return page
  }

  tabInfo(page: TrackedPage, index: number, active: boolean): BrowserTabInfo {
    return {
      browserPageId: page.browserPageId,
      index,
      url: page.url,
      title: page.title,
      active,
      worktreeId: page.worktreeId ?? null,
      ...DEFAULT_PROFILE,
      loaded: true
    }
  }

  async notifyTabsChanged(host: RuntimeBrowserCommandHost, worktreeId?: string): Promise<void> {
    notifyRuntimeBrowserEngineTabsChanged()
    if (worktreeId) {
      host.notifyHeadlessBrowserSessionTabsChanged?.(worktreeId)
    }
  }

  async announceFocus(
    browserPageId: string,
    worktreeId: string | undefined,
    show: boolean
  ): Promise<void> {
    await this.call('focusTab', {
      browserPageId,
      worktreeId: worktreeId ?? '',
      show
    }).catch(() => undefined)
  }

  applyNavigationResult(page: TrackedPage, result: unknown): void {
    if (!isPlainRecord(result)) {
      return
    }
    if (typeof result.url === 'string' && result.url.length > 0) {
      page.url = result.url
    }
    if (typeof result.title === 'string' && result.title.length > 0) {
      page.title = result.title
    }
    if (typeof result.loading === 'boolean') {
      page.loading = result.loading
    }
  }

  async syncPage(
    host: RuntimeBrowserCommandHost,
    page: TrackedPage,
    worktreeId: string | undefined
  ): Promise<void> {
    const info = await this.call('pageInfo', { browserPageId: page.browserPageId }).catch(
      () => null
    )
    if (!isPlainRecord(info)) {
      return
    }
    const parsed = parseTab(info)
    if (!parsed) {
      return
    }
    this.updatePage(parsed, page.worktreeId)
    await this.notifyTabsChanged(host, worktreeId ?? page.worktreeId)
  }

  async getPageValue(page: TrackedPage, params: Record<string, unknown>): Promise<unknown> {
    const what = asString(params.what)
    const selector = asString(params.selector)
    if (what === 'url') {
      return { value: page.url }
    }
    if (what === 'title') {
      return { value: page.title }
    }
    const expression =
      what === 'count'
        ? `document.querySelectorAll(${JSON.stringify(selector)}).length`
        : what === 'value'
          ? `(document.querySelector(${JSON.stringify(selector)}) || {}).value`
          : what === 'html'
            ? `(document.querySelector(${JSON.stringify(selector)}) || {}).outerHTML`
            : what === 'text'
              ? `((document.querySelector(${JSON.stringify(selector)}) || document.body || {}).innerText || '')`
              : `null`
    const result = await this.call('eval', { browserPageId: page.browserPageId, expression })
    const record = isPlainRecord(result) ? result : {}
    return { value: record.result ?? null }
  }

  async isPageValue(page: TrackedPage, params: Record<string, unknown>): Promise<unknown> {
    const what = asString(params.what)
    const selector = asString(params.selector)
    const expression = `(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; if (${JSON.stringify(what)} === 'visible') { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; } if (${JSON.stringify(what)} === 'checked') return !!el.checked; if (${JSON.stringify(what)} === 'disabled') return !!el.disabled; if (${JSON.stringify(what)} === 'enabled') return !el.disabled; return !!el; })()`
    const result = await this.call('eval', { browserPageId: page.browserPageId, expression })
    const record = isPlainRecord(result) ? result : {}
    return { value: record.result === 'true' }
  }
}
