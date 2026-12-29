// Unified native contract for OrcaMLocalHost. android-host implements this exact module name,
// event names, state shape and method set so mobile-local can swap adapters without rewrites.

export const ORCAM_LOCAL_HOST_MODULE_NAME = 'OrcaMLocalHost'
export const ORCAM_LOCAL_HOST_STATE_EVENT = 'orcamLocalHostStateChanged'
export const ORCAM_LOCAL_HOST_STATE_CHANGED_EVENT = ORCAM_LOCAL_HOST_STATE_EVENT
export const ORCAM_LOCAL_HOST_CLI_INSTALL_PROGRESS_EVENT = 'orcamLocalHostCliInstallProgress'
export const ORCAM_LOCAL_HOST_DEFAULT_PROJECTS_ROOT = '/sdcard/Download'
/** @deprecated use ORCAM_LOCAL_HOST_DEFAULT_PROJECTS_ROOT */
export const ORCAM_LOCAL_HOST_DEFAULT_PROJECTS_DIR = ORCAM_LOCAL_HOST_DEFAULT_PROJECTS_ROOT

export type LocalHostEnv = Record<string, string | undefined>

export type LocalHostPhase =
  | 'uninitialized'
  | 'installing_runtime'
  | 'starting_orcad'
  | 'ready'
  | 'stopping'
  | 'error'

export type LocalAgentId = 'opencode' | 'codex' | 'antigravity'

export type LocalAgentAuthCredential = {
  providerId: string
  type: string
  keyHint: string
  name?: string | null
  baseUrl?: string | null
  defaultModel?: string | null
  custom?: boolean
}

export type LocalAgentAuthState = {
  signedIn: boolean
  summary: string | null
  credentials: LocalAgentAuthCredential[]
}

export type LocalAgentAuthSnapshot = {
  agents: Record<string, LocalAgentAuthState>
}

export type LocalAgentLoginPhase =
  | 'idle'
  | 'starting'
  | 'awaiting_browser'
  | 'verifying'
  | 'signed_in'
  | 'failed'

export type LocalAgentLoginState = {
  flowId: string | null
  phase: LocalAgentLoginPhase
  url: string | null
  message: string | null
  detail: string | null
  diagnostic: string | null
}

export type LocalHostErrorCode =
  | 'agent_unknown'
  | 'rootfs_not_ready'
  | 'agent_install_failed'
  | 'agent_uninstall_failed'
  | 'agent_release_failed'
  | 'download_failed'
  | 'checksum_mismatch'
  | 'agent_archive_invalid'
  | 'unsupported_abi'
  | 'network_error'
  | 'rootfs_missing'
  | 'rootfs_invalid'
  | 'rootfs_install_failed'
  | 'rootfs_token_failed'
  | 'rootfs_apt_failed'
  | 'runtime_missing'
  | 'runtime_invalid'
  | 'runtime_install_failed'
  | 'orcad_start_failed'
  | 'orcad_restart_failed'
  | 'orcad_exited_before_ready'
  | 'orcad_readiness_timeout'
  | 'manifest_missing'
  | 'manifest_invalid'
  | 'pairing_missing'
  | 'proot_missing'
  | (string & {})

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

export type LocalHostInstalledBinary = {
  id: LocalAgentId
  installed: boolean
  /** Guest path under /usr/local/bin, already on the Debian PRoot PATH. */
  path: string
  version: string | null
}

export type LocalHostCliInstallPhase =
  | 'resolving'
  | 'downloading'
  | 'installing'
  | 'done'
  | 'failed'

export type LocalHostCliInstallProgress = {
  agentId: LocalAgentId
  phase: LocalHostCliInstallPhase
  /** 0..1; resets to 0 on failure. */
  progress: number
  message: string | null
  errorCode: LocalHostErrorCode | null
}

export type LocalHostState = {
  phase: LocalHostPhase
  progress: number | null
  message: string | null
  errorCode: LocalHostErrorCode | null
  errorMessage: string | null
  pairing: LocalHostPairingInfo | null
  runtimeVersion: string | null
  rootfsReady: boolean
  orcadReady: boolean
  orcadPid: number | null
  agents: LocalAgentInfo[]
  /** Parent folder for new projects inside the PRoot guest: /sdcard/Download. */
  defaultProjectsRoot: string
  cliInstall: LocalHostCliInstallProgress | null
  updatedAtMs: number
}

export type LocalHostStoragePaths = {
  filesDir?: string
  runtimeDir?: string
  rootfsDir?: string
  orcadDataDir?: string
  privateDataDir?: string
  logsDir?: string
  /** OrcaMLocalHost contract: default parent for new/cloned projects, `/sdcard/Download`. */
  defaultProjectsRoot?: string
  /** R1 alias kept so older native modules still resolve the same root. */
  defaultProjectsDir?: string
  /** mobile-local alias kept so older callers still resolve the same root. */
  defaultProjectDir?: string
  [key: string]: string | undefined
}

export type LocalHostLogs = {
  orcadLog: string
  orcadLogPath: string
  logsDir: string
}

export type LocalHostPhoneStorageAccess = {
  granted: boolean
  root: string
  defaultPath: string
}

export type LocalHostPhoneDirectoryEntry = {
  name: string
  isDirectory: boolean
  isGitRepo: boolean
}

export type LocalHostPhoneDirectory = {
  path: string
  entries: LocalHostPhoneDirectoryEntry[]
  isGitRepo?: boolean
}

export type LocalHostEventSubscription = {
  remove(): void
}

export type LocalHostNativeAdapter = {
  getState(): Promise<unknown> | unknown
  ensureRuntimeAndStart(): Promise<unknown> | unknown
  stopOrcad(): Promise<unknown> | unknown
  restartOrcad(): Promise<unknown> | unknown
  getLogs(): Promise<unknown> | unknown
  refreshAgents(): Promise<unknown> | unknown
  installAgentBinary(agentId: LocalAgentId): Promise<unknown> | unknown
  uninstallAgentBinary(agentId: LocalAgentId): Promise<unknown> | unknown
  getInstalledBinaries(): Promise<unknown> | unknown
  installOrUpdateAgent(agentId: LocalAgentId): Promise<unknown> | unknown
  getStoragePaths(): Promise<unknown> | unknown
  getPhoneStorageAccess?(): Promise<unknown> | unknown
  openPhoneStorageSettings?(): Promise<unknown> | unknown
  listPhoneDirectories?(path: string): Promise<unknown> | unknown
  createPhoneDirectory?(parentPath: string, name: string): Promise<unknown> | unknown
  readAgentAuth?(): Promise<unknown> | unknown
  saveAgentCredential?(
    agentId: LocalAgentId,
    providerId: string,
    apiKey: string,
    baseUrl?: string | null,
    name?: string | null,
    defaultModel?: string | null
  ): Promise<unknown> | unknown
  clearAgentCredential?(agentId: LocalAgentId, providerId: string): Promise<unknown> | unknown
  logoutAgent?(agentId: LocalAgentId): Promise<unknown> | unknown
  startAgentLogin?(agentId: LocalAgentId): Promise<unknown> | unknown
  submitAgentLoginCode?(
    agentId: LocalAgentId,
    flowId: string,
    code: string
  ): Promise<unknown> | unknown
  cancelAgentLogin?(agentId: LocalAgentId, flowId: string): Promise<unknown> | unknown
  getAgentLoginState?(agentId: LocalAgentId, flowId: string): Promise<unknown> | unknown
  peekState?(): unknown
  subscribe(listener: (state: unknown) => void): () => void
  subscribeCliInstallProgress?(listener: (progress: unknown) => void): () => void
}

export const LOCAL_AGENT_IDS: readonly LocalAgentId[] = ['opencode', 'codex', 'antigravity']

export const LOCAL_CLI_INSTALL_PHASES: readonly LocalHostCliInstallPhase[] = [
  'resolving',
  'downloading',
  'installing',
  'done',
  'failed'
]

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
  defaultProjectsRoot: ORCAM_LOCAL_HOST_DEFAULT_PROJECTS_ROOT,
  cliInstall: null,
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

export function normalizeCliInstallProgress(raw: unknown): LocalHostCliInstallProgress | null {
  if (!isRecord(raw) || !isLocalAgentId(raw.agentId)) {
    return null
  }
  const phase = LOCAL_CLI_INSTALL_PHASES.includes(raw.phase as LocalHostCliInstallPhase)
    ? (raw.phase as LocalHostCliInstallPhase)
    : 'failed'
  const progress =
    typeof raw.progress === 'number' && Number.isFinite(raw.progress)
      ? Math.min(1, Math.max(0, raw.progress))
      : 0
  return {
    agentId: raw.agentId,
    phase,
    progress,
    message: typeof raw.message === 'string' ? raw.message : null,
    errorCode: typeof raw.errorCode === 'string' ? raw.errorCode : null
  }
}

export function normalizeInstalledBinaries(raw: unknown): LocalHostInstalledBinary[] {
  if (!Array.isArray(raw)) {
    return []
  }
  const binaries: LocalHostInstalledBinary[] = []
  for (const item of raw) {
    if (!isRecord(item) || !isLocalAgentId(item.id)) {
      continue
    }
    binaries.push({
      id: item.id,
      installed: item.installed === true,
      path: typeof item.path === 'string' ? item.path : '',
      version: typeof item.version === 'string' ? item.version : null
    })
  }
  return binaries
}

const LOGIN_PHASES: readonly LocalAgentLoginPhase[] = [
  'idle',
  'starting',
  'awaiting_browser',
  'verifying',
  'signed_in',
  'failed'
]

export function normalizeLocalAgentAuthSnapshot(raw: unknown): LocalAgentAuthSnapshot {
  if (!isRecord(raw) || !isRecord(raw.agents)) {
    return { agents: {} }
  }
  const agents: Record<string, LocalAgentAuthState> = {}
  for (const [agentId, value] of Object.entries(raw.agents)) {
    if (!isRecord(value)) {
      continue
    }
    const credentials: LocalAgentAuthCredential[] = Array.isArray(value.credentials)
      ? value.credentials.flatMap((entry) => {
          if (!isRecord(entry) || typeof entry.providerId !== 'string') {
            return []
          }
          return [
            {
              providerId: entry.providerId,
              type: typeof entry.type === 'string' ? entry.type : 'api',
              keyHint: typeof entry.keyHint === 'string' ? entry.keyHint : '',
              ...(typeof entry.name === 'string' && entry.name ? { name: entry.name } : {}),
              ...(typeof entry.baseUrl === 'string' && entry.baseUrl
                ? { baseUrl: entry.baseUrl }
                : {}),
              ...(typeof entry.defaultModel === 'string' && entry.defaultModel
                ? { defaultModel: entry.defaultModel }
                : {}),
              ...(entry.custom === true ? { custom: true } : {})
            }
          ]
        })
      : []
    agents[agentId] = {
      signedIn: value.signedIn === true,
      summary: typeof value.summary === 'string' ? value.summary : null,
      credentials
    }
  }
  return { agents }
}

export function normalizeLocalAgentLoginState(raw: unknown): LocalAgentLoginState {
  const record = isRecord(raw) ? raw : {}
  const phase = LOGIN_PHASES.includes(record.phase as LocalAgentLoginPhase)
    ? (record.phase as LocalAgentLoginPhase)
    : 'failed'
  const text = (value: unknown): string | null =>
    typeof value === 'string' && value.length > 0 ? value : null
  return {
    flowId: text(record.flowId),
    phase,
    url: text(record.url),
    message: text(record.message),
    detail: text(record.detail),
    diagnostic: text(record.diagnostic)
  }
}

export function normalizeLocalHostLogs(raw: unknown): LocalHostLogs {
  const record = isRecord(raw) ? raw : {}
  return {
    orcadLog: typeof record.orcadLog === 'string' ? record.orcadLog : '',
    orcadLogPath: typeof record.orcadLogPath === 'string' ? record.orcadLogPath : '',
    logsDir: typeof record.logsDir === 'string' ? record.logsDir : ''
  }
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
  const defaultProjectsRoot =
    typeof raw.defaultProjectsRoot === 'string' && raw.defaultProjectsRoot.trim()
      ? raw.defaultProjectsRoot.trim()
      : previous.defaultProjectsRoot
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
    defaultProjectsRoot,
    cliInstall:
      raw.cliInstall === undefined
        ? previous.cliInstall
        : normalizeCliInstallProgress(raw.cliInstall),
    updatedAtMs:
      typeof raw.updatedAtMs === 'number' && Number.isFinite(raw.updatedAtMs)
        ? raw.updatedAtMs
        : previous.updatedAtMs
  }
}
