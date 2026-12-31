import { BrowserError } from '../../../browser/browser-error'
import { isPlainRecord } from '../../../../shared/validation/plain-record'

export type BridgeTab = {
  browserPageId: string
  url: string
  title: string
  loading: boolean
  canGoBack: boolean
  canGoForward: boolean
  active: boolean
  index: number
}

export type TrackedPage = {
  browserPageId: string
  worktreeId?: string
  url: string
  title: string
  loading: boolean
  canGoBack: boolean
  canGoForward: boolean
}

export const DEFAULT_PROFILE = { profileId: 'default', profileLabel: 'Default' } as const

export function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback
}

function asBoolean(value: unknown, fallback = false): boolean {
  return typeof value === 'boolean' ? value : fallback
}

export function parseTab(value: unknown): BridgeTab | null {
  if (!isPlainRecord(value) || typeof value.browserPageId !== 'string') {
    return null
  }
  return {
    browserPageId: value.browserPageId,
    url: asString(value.url, 'about:blank'),
    title: asString(value.title, value.url ? String(value.url) : 'Browser'),
    loading: asBoolean(value.loading),
    canGoBack: asBoolean(value.canGoBack),
    canGoForward: asBoolean(value.canGoForward),
    active: asBoolean(value.active),
    index: typeof value.index === 'number' ? value.index : 0
  }
}

export type BridgeCall = (
  action: string,
  params: Record<string, unknown>,
  signal?: AbortSignal,
  timeoutMs?: number
) => Promise<unknown>

export async function callAndroidWebViewBridge(
  bridgeUrl: string,
  bridgeToken: string,
  action: string,
  params: Record<string, unknown>,
  signal?: AbortSignal,
  timeoutMs = 45_000
): Promise<unknown> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  const abort = (): void => controller.abort()
  signal?.addEventListener('abort', abort, { once: true })
  try {
    const response = await fetch(`${bridgeUrl}/v1/command`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${bridgeToken}`
      },
      body: JSON.stringify({ action, params }),
      signal: controller.signal
    })
    const payload: unknown = await response.json()
    if (!isPlainRecord(payload)) {
      throw new BrowserError(
        'browser_error',
        'Android WebView bridge returned an invalid response.'
      )
    }
    if (payload.ok !== true) {
      const error = isPlainRecord(payload.error) ? payload.error : {}
      throw new BrowserError(
        asString(error.code, 'browser_error'),
        asString(error.message, 'Android WebView command failed.')
      )
    }
    return payload.result
  } catch (error) {
    if (error instanceof BrowserError) {
      throw error
    }
    throw new BrowserError(
      'browser_error',
      `Android WebView bridge request failed: ${error instanceof Error ? error.message : String(error)}`
    )
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', abort)
  }
}
