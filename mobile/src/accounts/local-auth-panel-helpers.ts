import type { LocalAgentAuthSnapshot, LocalAgentLoginState } from '../orcam/local-host-bridge'

export function emptyAuth(): LocalAgentAuthSnapshot {
  return { agents: {} }
}

export function idleLoginState(): LocalAgentLoginState {
  return { flowId: null, phase: 'idle', url: null, message: null, detail: null, diagnostic: null }
}

export function extractAuthCode(input: string): string {
  const trimmed = input.trim()
  if (!trimmed) {
    return ''
  }
  const match = /(?:^|[?&])code=([^&\s]+)/.exec(trimmed)
  if (match?.[1]) {
    try {
      return decodeURIComponent(match[1])
    } catch {
      return match[1]
    }
  }
  return trimmed
}
