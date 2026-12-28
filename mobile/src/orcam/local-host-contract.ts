// Unified native contract for OrcaMLocalHost. android-host implements this exact module name,
// event name, state shape, and method set so mobile-local can swap adapters without rewrites.

export const ORCAM_LOCAL_HOST_MODULE_NAME = 'OrcaMLocalHost'
export const ORCAM_LOCAL_HOST_STATE_EVENT = 'orcamLocalHostStateChanged'

export type LocalHostEnv = Record<string, string | undefined>

export type LocalHostPhase =
  | 'uninitialized'
  | 'installing_runtime'
  | 'starting_orcad'
  | 'ready'
  | 'stopping'
  | 'error'

export type LocalAgentId = 'opencode' | 'codex' | 'antigravity'

export type LocalHostPairingInfo = {
  /** "ws://127.0.0.1:<port>" */
  endpoint: string
  deviceToken: string
  publicKeyB64: string
  runtimeId: string
  pairingUrl: string
}

export type LocalAgentInfo = {
  id: LocalAgentId
  installed: boolean
  version: string | null
  signedIn: boolean | null
  accountSummary: string | null
  updating: boolean
}

export type LocalHostState = {
  phase: LocalHostPhase
  progress: number | null
  message: string | null
  errorCode: string | null
  errorMessage: string | null
  pairing: LocalHostPairingInfo | null
  runtimeVersion: string | null
  rootfsReady: boolean
  orcadReady: boolean
  orcadPid: number | null
  agents: LocalAgentInfo[]
  updatedAtMs: number
}

export type LocalHostStoragePaths = {
  filesDir?: string
  runtimeDir?: string
  rootfsDir?: string
  orcadDataDir?: string
  /** OrcaMLocalHost contract: default parent for new/cloned projects, `/sdcard/Download`. */
  defaultProjectsRoot?: string
  /** Legacy alias kept so older native modules still resolve the same root. */
  defaultProjectDir?: string
  [key: string]: string | undefined
}

export type LocalHostNativeAdapter = {
  getState(): Promise<unknown> | unknown
  ensureRuntimeAndStart(): Promise<unknown> | unknown
  stopOrcad(): Promise<unknown> | unknown
  restartOrcad(): Promise<unknown> | unknown
  refreshAgents(): Promise<unknown> | unknown
  installOrUpdateAgent(agentId: LocalAgentId): Promise<unknown> | unknown
  getStoragePaths(): Promise<unknown> | unknown
  peekState?(): unknown
  subscribe(listener: (state: unknown) => void): () => void
}

export const LOCAL_AGENT_IDS: readonly LocalAgentId[] = ['opencode', 'codex', 'antigravity']

export const INITIAL_LOCAL_HOST_STATE: LocalHostState = {
  phase: 'uninitialized',
  progress: null,
  message: null,
  errorCode: null,
  errorMessage: null,
  pairing: null,
  runtimeVersion: null,
  rootfsReady: false,
  orcadReady: false,
  orcadPid: null,
  agents: [],
  updatedAtMs: 0
}

export function createDefaultLocalAgents(): LocalAgentInfo[] {
  return LOCAL_AGENT_IDS.map((id) => ({
    id,
    installed: false,
    version: null,
    signedIn: null,
    accountSummary: null,
    updating: false
  }))
}

export function isLocalAgentId(value: unknown): value is LocalAgentId {
  return typeof value === 'string' && (LOCAL_AGENT_IDS as readonly string[]).includes(value)
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function readNonEmptyString(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null
}

function optionalString(value: unknown, fallback: string | null): string | null {
  if (value === undefined) {
    return fallback
  }
  return typeof value === 'string' ? value : null
}

function normalizePairing(raw: unknown): LocalHostPairingInfo | null {
  if (!isRecord(raw)) {
    return null
  }
  const endpoint = readNonEmptyString(raw.endpoint)
  const deviceToken = readNonEmptyString(raw.deviceToken)
  const publicKeyB64 = readNonEmptyString(raw.publicKeyB64)
  const runtimeId = readNonEmptyString(raw.runtimeId)
  if (!endpoint || !deviceToken || !publicKeyB64 || !runtimeId) {
    return null
  }
  return {
    endpoint,
    deviceToken,
    publicKeyB64,
    runtimeId,
    pairingUrl: typeof raw.pairingUrl === 'string' ? raw.pairingUrl : ''
  }
}

export function normalizeLocalAgent(raw: unknown): LocalAgentInfo | null {
  if (!isRecord(raw) || !isLocalAgentId(raw.id)) {
    return null
  }
  return {
    id: raw.id,
    installed: raw.installed === true,
    version: typeof raw.version === 'string' ? raw.version : null,
    signedIn: typeof raw.signedIn === 'boolean' ? raw.signedIn : null,
    accountSummary: typeof raw.accountSummary === 'string' ? raw.accountSummary : null,
    updating: raw.updating === true
  }
}

export function normalizeLocalAgents(raw: unknown): LocalAgentInfo[] {
  if (!Array.isArray(raw)) {
    return []
  }
  const byId = new Map<LocalAgentId, LocalAgentInfo>()
  for (const item of raw) {
    const agent = normalizeLocalAgent(item)
    if (agent) {
      byId.set(agent.id, agent)
    }
  }
  return [...byId.values()]
}

const VALID_PHASES: readonly LocalHostPhase[] = [
  'uninitialized',
  'installing_runtime',
  'starting_orcad',
  'ready',
  'stopping',
  'error'
]

function normalizePhase(raw: unknown, fallback: LocalHostPhase): LocalHostPhase {
  return typeof raw === 'string' && (VALID_PHASES as readonly string[]).includes(raw)
    ? (raw as LocalHostPhase)
    : fallback
}

export function normalizeLocalHostState(
  raw: unknown,
  previous: LocalHostState = INITIAL_LOCAL_HOST_STATE
): LocalHostState {
  if (!isRecord(raw)) {
    return previous
  }
  const progress =
    typeof raw.progress === 'number' && Number.isFinite(raw.progress) ? raw.progress : null
  const pid =
    typeof raw.orcadPid === 'number' && Number.isFinite(raw.orcadPid) ? raw.orcadPid : null
  return {
    phase: normalizePhase(raw.phase, previous.phase),
    progress: raw.progress === undefined ? previous.progress : progress,
    message: optionalString(raw.message, previous.message),
    errorCode: optionalString(raw.errorCode, previous.errorCode),
    errorMessage: optionalString(raw.errorMessage, previous.errorMessage),
    pairing: raw.pairing === undefined ? previous.pairing : normalizePairing(raw.pairing),
    runtimeVersion: optionalString(raw.runtimeVersion, previous.runtimeVersion),
    rootfsReady: typeof raw.rootfsReady === 'boolean' ? raw.rootfsReady : previous.rootfsReady,
    orcadReady: typeof raw.orcadReady === 'boolean' ? raw.orcadReady : previous.orcadReady,
    orcadPid: raw.orcadPid === undefined ? previous.orcadPid : pid,
    agents: raw.agents === undefined ? previous.agents : normalizeLocalAgents(raw.agents),
    updatedAtMs:
      typeof raw.updatedAtMs === 'number' && Number.isFinite(raw.updatedAtMs)
        ? raw.updatedAtMs
        : previous.updatedAtMs
  }
}
