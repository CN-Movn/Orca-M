import { BrowserError } from '../../../browser/browser-error'
import type { RuntimeBrowserCommandHost } from '../../../runtime/browser/commands/browser-command-contracts'
import { normalizeBrowserNavigationUrl } from '../../../../shared/browser/navigation/browser-url'
import { isPlainRecord } from '../../../../shared/validation/plain-record'
import { asString } from './android-webview-bridge-client'
import type { AndroidWebViewBrowserState } from './android-webview-browser-state'

const UNSUPPORTED = new Set([
  'browserExec',
  'browserDrag',
  'browserUpload',
  'browserDropFiles',
  'browserSetViewport',
  'browserSetGeolocation',
  'browserSetDevice',
  'browserSetOffline',
  'browserSetHeaders',
  'browserSetCredentials',
  'browserSetMedia',
  'browserInterceptEnable',
  'browserInterceptDisable',
  'browserInterceptList',
  'browserCaptureStart',
  'browserCaptureStop',
  'browserGrabSetMode',
  'browserGrabAwait',
  'browserGrabCancel',
  'browserGrabPickedPresent',
  'browserGrabCaptureSelection',
  'browserGrabExtractHover',
  'browserGrabNavigate',
  'browserGrabViewportBridge',
  'browserGrabWatch',
  'browserZoom',
  'browserSiteDisplay',
  'browserSetSiteColorScheme',
  'browserSetSiteFitWidth',
  'browserSetAudioMuted',
  'browserFindInPage',
  'browserStopFindInPage',
  'browserReplaceMisspelling',
  'browserAddWordToDictionary',
  'browserSaveImage',
  'browserReadImage',
  'browserClipboardRead',
  'browserClipboardWrite',
  'browserHighlight',
  'browserTabAnnotations'
])

function unsupported(method: string): BrowserError {
  return new BrowserError(
    'browser_command_unavailable',
    `The Android WebView built-in browser does not support ${method}.`
  )
}

export async function runAndroidWebViewPageCommand(
  state: AndroidWebViewBrowserState,
  host: RuntimeBrowserCommandHost,
  method: string,
  params: Record<string, unknown>,
  signal: AbortSignal | undefined,
  worktreeId: string | undefined
): Promise<unknown> {
  if (UNSUPPORTED.has(method)) {
    throw unsupported(method)
  }
  if (method === 'browserConsoleLog' || method === 'browserNetworkLog') {
    return { entries: [], truncated: false }
  }

  const page = state.resolveTargetPage(params, worktreeId)
  const pageId = page.browserPageId

  if (method === 'browserGoto') {
    const url = normalizeBrowserNavigationUrl(asString(params.url))
    if (!url) {
      throw new BrowserError('invalid_argument', `Unsupported browser URL: ${asString(params.url)}`)
    }
    const result = await state.call('goto', { browserPageId: pageId, url }, signal, 55_000)
    state.applyNavigationResult(page, result)
    await state.notifyTabsChanged(host, worktreeId)
    return { url: page.url, title: page.title }
  }
  if (method === 'browserBack' || method === 'browserForward') {
    const result = await state.call(
      method === 'browserBack' ? 'back' : 'forward',
      { browserPageId: pageId },
      signal
    )
    state.applyNavigationResult(page, result)
    await state.notifyTabsChanged(host, worktreeId)
    return { url: page.url, title: page.title }
  }
  if (method === 'browserReload') {
    const result = await state.call(
      'reload',
      { browserPageId: pageId, ignoreCache: params.ignoreCache === true },
      signal,
      55_000
    )
    state.applyNavigationResult(page, result)
    await state.notifyTabsChanged(host, worktreeId)
    return { url: page.url, title: page.title }
  }
  if (method === 'browserStop') {
    const result = await state.call('stop', { browserPageId: pageId }, signal)
    state.applyNavigationResult(page, result)
    return { url: page.url, title: page.title }
  }
  if (method === 'browserSnapshot') {
    const result = await state.call(
      'snapshot',
      {
        browserPageId: pageId,
        interactive: params.interactive === true,
        selector: asString(params.selector)
      },
      signal
    )
    const record = isPlainRecord(result) ? result : {}
    const refs = Array.isArray(record.refs)
      ? record.refs.map((entry) => {
          const ref = isPlainRecord(entry) ? entry : {}
          return {
            ref: asString(ref.ref),
            role: asString(ref.role, 'generic'),
            name: asString(ref.name)
          }
        })
      : []
    page.url = asString(record.url, page.url)
    page.title = asString(record.title, page.title)
    return {
      browserPageId: pageId,
      snapshot: asString(record.tree),
      refs,
      url: page.url,
      title: page.title
    }
  }
  if (method === 'browserScreenshot' || method === 'browserFullScreenshot') {
    const result = await state.call(
      method === 'browserFullScreenshot' ? 'fullScreenshot' : 'screenshot',
      { browserPageId: pageId, format: asString(params.format, 'png') },
      signal
    )
    const record = isPlainRecord(result) ? result : {}
    return {
      data: asString(record.data),
      format: record.format === 'jpeg' ? 'jpeg' : 'png'
    }
  }
  if (method === 'browserEval') {
    const result = await state.call(
      'eval',
      { browserPageId: pageId, expression: asString(params.expression) },
      signal
    )
    const record = isPlainRecord(result) ? result : {}
    return { result: asString(record.result, 'null'), origin: asString(record.origin) }
  }
  if (method === 'browserWait') {
    await state.call(
      'wait',
      {
        browserPageId: pageId,
        selector: asString(params.selector),
        text: asString(params.text),
        url: asString(params.url),
        fn: asString(params.fn),
        state: asString(params.state),
        timeout: typeof params.timeout === 'number' ? params.timeout : 25_000
      },
      signal,
      65_000
    )
    return { waited: true }
  }
  if (method === 'browserClick' || method === 'browserDblclick') {
    await state.call(
      method === 'browserClick' ? 'click' : 'dblclick',
      { browserPageId: pageId, element: asString(params.element) },
      signal
    )
    await state.syncPage(host, page, worktreeId)
    return { clicked: asString(params.element) }
  }
  if (method === 'browserFill') {
    await state.call(
      'fill',
      { browserPageId: pageId, element: asString(params.element), value: asString(params.value) },
      signal
    )
    return { filled: asString(params.element) }
  }
  if (method === 'browserType' || method === 'browserKeyboardInsertText') {
    await state.call(
      'type',
      {
        browserPageId: pageId,
        input: asString(method === 'browserType' ? params.input : params.text)
      },
      signal
    )
    return { typed: true }
  }
  if (method === 'browserKeypress') {
    await state.call('keypress', { browserPageId: pageId, key: asString(params.key) }, signal)
    await state.syncPage(host, page, worktreeId)
    return { pressed: asString(params.key) }
  }
  if (method === 'browserSelect') {
    const result = await state.call(
      'select',
      { browserPageId: pageId, element: asString(params.element), value: asString(params.value) },
      signal
    )
    const record = isPlainRecord(result) ? result : {}
    return { selected: asString(record.selected, asString(params.value)) }
  }
  if (method === 'browserCheck') {
    const checked = params.checked !== false
    const result = await state.call(
      checked ? 'check' : 'uncheck',
      { browserPageId: pageId, element: asString(params.element), checked },
      signal
    )
    const record = isPlainRecord(result) ? result : {}
    return { checked: record.checked === true }
  }
  if (method === 'browserFocus') {
    await state.call('focus', { browserPageId: pageId, element: asString(params.element) }, signal)
    return { focused: asString(params.element) }
  }
  if (method === 'browserClear') {
    await state.call('clear', { browserPageId: pageId, element: asString(params.element) }, signal)
    return { cleared: asString(params.element) }
  }
  if (method === 'browserSelectAll') {
    await state.call(
      'selectAll',
      { browserPageId: pageId, element: asString(params.element) },
      signal
    )
    return { selected: asString(params.element) }
  }
  if (method === 'browserHover') {
    await state.call('hover', { browserPageId: pageId, element: asString(params.element) }, signal)
    return { hovered: asString(params.element) }
  }
  if (method === 'browserScroll') {
    const direction = params.direction === 'up' ? 'up' : 'down'
    await state.call(
      'scroll',
      {
        browserPageId: pageId,
        direction,
        amount: typeof params.amount === 'number' ? params.amount : 0
      },
      signal
    )
    return { scrolled: direction }
  }
  if (method === 'browserScrollIntoView') {
    await state.call(
      'scrollIntoView',
      { browserPageId: pageId, element: asString(params.element) },
      signal
    )
    return { scrolled: asString(params.element) }
  }
  if (method === 'browserCookieGet') {
    return state.call('cookieGet', { browserPageId: pageId, url: asString(params.url) }, signal)
  }
  if (method === 'browserCookieSet') {
    return state.call('cookieSet', { browserPageId: pageId, ...params }, signal)
  }
  if (method === 'browserCookieDelete') {
    return state.call('cookieDelete', { browserPageId: pageId, ...params }, signal)
  }
  if (method === 'browserStorageLocalGet' || method === 'browserStorageSessionGet') {
    return state.call(
      'storageGet',
      {
        browserPageId: pageId,
        area: method.includes('Session') ? 'session' : 'local',
        key: asString(params.key)
      },
      signal
    )
  }
  if (method === 'browserStorageLocalSet' || method === 'browserStorageSessionSet') {
    return state.call(
      'storageSet',
      {
        browserPageId: pageId,
        area: method.includes('Session') ? 'session' : 'local',
        key: asString(params.key),
        value: asString(params.value)
      },
      signal
    )
  }
  if (method === 'browserStorageLocalClear' || method === 'browserStorageSessionClear') {
    return state.call(
      'storageClear',
      {
        browserPageId: pageId,
        area: method.includes('Session') ? 'session' : 'local'
      },
      signal
    )
  }
  if (method === 'browserDialogAccept' || method === 'browserDialogDismiss') {
    const accept = method === 'browserDialogAccept'
    await state.call(
      accept ? 'dialogAccept' : 'dialogDismiss',
      accept ? { browserPageId: pageId, text: asString(params.text) } : { browserPageId: pageId },
      signal
    )
    void state.syncPage(host, page, worktreeId)
    return { accepted: accept }
  }
  if (method === 'browserDownload') {
    await state.call(
      'download',
      {
        browserPageId: pageId,
        selector: asString(params.selector),
        filename: asString(params.filename, 'download')
      },
      signal
    )
    return { downloaded: true }
  }
  if (method === 'browserGet') {
    return state.getPageValue(page, params)
  }
  if (method === 'browserIs') {
    return state.isPageValue(page, params)
  }
  if (
    method === 'browserMouseClick' ||
    method === 'browserMouseMove' ||
    method === 'browserMouseDown' ||
    method === 'browserMouseUp'
  ) {
    if (method !== 'browserMouseClick') {
      return { ok: true }
    }
    const x = typeof params.x === 'number' ? params.x : 0
    const y = typeof params.y === 'number' ? params.y : 0
    const result = await state.call(
      'eval',
      {
        browserPageId: pageId,
        expression: `(() => { const el = document.elementFromPoint(${x}, ${y}); if (!el) return false; el.click(); return true; })()`
      },
      signal
    )
    const record = isPlainRecord(result) ? result : {}
    return { clicked: record.result !== 'false' }
  }
  if (method === 'browserMouseWheel') {
    const dy = typeof params.dy === 'number' ? params.dy : 0
    await state.call(
      'scroll',
      {
        browserPageId: pageId,
        direction: dy < 0 ? 'up' : 'down',
        amount: Math.abs(dy)
      },
      signal
    )
    return { scrolled: dy < 0 ? 'up' : 'down' }
  }
  throw unsupported(method)
}
