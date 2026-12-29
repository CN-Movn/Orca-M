import type { LocalAgentId } from './local-host-contract'

type MockAuthState = {
  signedIn: boolean
  summary: string | null
  credentials: { providerId: string; type: string; keyHint: string }[]
}

type MockLoginState = {
  flowId: string
  phase: 'idle' | 'starting' | 'awaiting_browser' | 'verifying' | 'signed_in' | 'failed'
  url: string | null
  message: string | null
  detail: string | null
  diagnostic: string | null
}

const idleState = (flowId: string): MockLoginState => ({
  flowId,
  phase: 'idle',
  url: null,
  message: null,
  detail: null,
  diagnostic: null
})

function maskKey(key: string): string {
  const trimmed = key.trim()
  return trimmed.length <= 4 ? '••••' : `••••${trimmed.slice(-4)}`
}

export function createMockAgentAuth() {
  const authAgents: Record<string, MockAuthState> = {
    opencode: { signedIn: true, summary: 'Local workspace', credentials: [] },
    antigravity: { signedIn: false, summary: null, credentials: [] },
    gemini: { signedIn: false, summary: null, credentials: [] },
    copilot: { signedIn: false, summary: null, credentials: [] },
    cline: { signedIn: false, summary: null, credentials: [] }
  }
  let loginFlow: MockLoginState | null = null
  const authSnapshot = () => ({
    agents: Object.fromEntries(
      Object.entries(authAgents).map(([id, state]) => [
        id,
        {
          signedIn: state.signedIn,
          summary: state.summary,
          credentials: state.credentials.map((credential) => ({ ...credential }))
        }
      ])
    )
  })
  const loginSnapshot = (): MockLoginState =>
    loginFlow ? { ...loginFlow } : idleState('mock-idle')

  return {
    readAgentAuth: () => authSnapshot(),
    saveAgentCredential: (
      agentId: LocalAgentId,
      providerId: string,
      apiKey: string,
      baseUrl?: string | null
    ) => {
      const id = agentId === 'gemini' ? 'gemini-api-key' : providerId.trim()
      const entry = authAgents[agentId] ?? { signedIn: false, summary: null, credentials: [] }
      const key = apiKey.trim()
      if (!key) {
        throw new Error('API key is empty')
      }
      entry.credentials = [
        ...entry.credentials.filter((credential) => credential.providerId !== id),
        { providerId: id, type: 'api', keyHint: maskKey(key) }
      ]
      entry.signedIn = true
      entry.summary =
        agentId === 'gemini'
          ? 'Gemini API Key'
          : baseUrl?.trim()
            ? `${id} · ${baseUrl.trim()}`
            : `${entry.credentials.length} providers`
      authAgents[agentId] = entry
      return authSnapshot()
    },
    clearAgentCredential: (agentId: LocalAgentId, providerId: string) => {
      const entry = authAgents[agentId] ?? { signedIn: false, summary: null, credentials: [] }
      const id = agentId === 'gemini' ? 'gemini-api-key' : providerId.trim()
      entry.credentials = entry.credentials.filter((credential) => credential.providerId !== id)
      entry.signedIn = entry.credentials.length > 0 || agentId === 'opencode'
      entry.summary = entry.credentials.length > 0 ? `${entry.credentials.length} providers` : null
      authAgents[agentId] = entry
      return authSnapshot()
    },
    logoutAgent: (agentId: LocalAgentId) => {
      authAgents[agentId] = { signedIn: false, summary: null, credentials: [] }
      if (agentId === 'antigravity') {
        loginFlow = null
      }
      return authSnapshot()
    },
    startAgentLogin: (agentId: LocalAgentId) => {
      if (agentId !== 'antigravity') {
        loginFlow = {
          flowId: `mock-login-${Date.now()}`,
          phase: 'failed',
          url: null,
          message: 'This agent uses API key or CLI login on the phone.',
          detail: null,
          diagnostic: null
        }
        return loginSnapshot()
      }
      loginFlow = {
        flowId: `mock-agy-${Date.now()}`,
        phase: 'awaiting_browser',
        url: 'https://accounts.google.com/o/oauth2/auth?client_id=mock&response_type=code',
        message: null,
        detail: null,
        diagnostic: null
      }
      return loginSnapshot()
    },
    submitAgentLoginCode: (agentId: LocalAgentId, flowId: string, code: string) => {
      if (!loginFlow || loginFlow.flowId !== flowId) {
        loginFlow = {
          flowId,
          phase: 'failed',
          url: null,
          message: 'Sign-in session expired',
          detail: null,
          diagnostic: null
        }
        return loginSnapshot()
      }
      if (!code.trim()) {
        loginFlow = { ...loginFlow, phase: 'failed', message: 'Authorization code is empty' }
        return loginSnapshot()
      }
      loginFlow = { ...loginFlow, phase: 'signed_in', detail: 'Google', message: null }
      authAgents[agentId] = { signedIn: true, summary: 'Google', credentials: [] }
      return loginSnapshot()
    },
    cancelAgentLogin: (_agentId: LocalAgentId, flowId: string) => {
      loginFlow = idleState(flowId)
      return loginSnapshot()
    },
    getAgentLoginState: (_agentId: LocalAgentId, flowId: string) =>
      loginFlow && loginFlow.flowId === flowId ? loginSnapshot() : idleState(flowId)
  }
}
