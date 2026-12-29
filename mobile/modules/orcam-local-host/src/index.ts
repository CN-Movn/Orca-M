import { requireOptionalNativeModule } from 'expo-modules-core'

export const ORCAM_LOCAL_HOST_MODULE_NAME = 'OrcaMLocalHost'
export const ORCAM_LOCAL_HOST_STATE_CHANGED_EVENT = 'orcamLocalHostStateChanged'
export const ORCAM_LOCAL_HOST_CLI_INSTALL_PROGRESS_EVENT = 'orcamLocalHostCliInstallProgress'
export const ORCAM_LOCAL_HOST_DEFAULT_PROJECTS_ROOT = '/sdcard/Download'
/** @deprecated use ORCAM_LOCAL_HOST_DEFAULT_PROJECTS_ROOT */
export const ORCAM_LOCAL_HOST_DEFAULT_PROJECTS_DIR = ORCAM_LOCAL_HOST_DEFAULT_PROJECTS_ROOT

export type OrcaMLocalHostPhase =
  | 'uninitialized'
  | 'installing_runtime'
  | 'starting_orcad'
  | 'ready'
  | 'stopping'
  | 'error'

export type OrcaMLocalHostAgentId =
  | 'opencode'
  | 'codex'
  | 'antigravity'
  | 'claude'
  | 'gemini'
  | 'copilot'
  | 'cline'

export type OrcaMLocalHostPairing = {
  endpoint: string
  deviceToken: string
  publicKeyB64: string
  runtimeId: string
  pairingUrl: string
}

/**
 * Binary presence snapshot kept for R1 / mobile-local compatibility. The native host only tracks
 * what it installed under /usr/local/bin; `signedIn` and `accountSummary` stay null because
 * orcad's preflight.installedAgents and provider accounts are the single source of truth.
 */
export type OrcaMLocalHostAgent = {
  id: OrcaMLocalHostAgentId
  installed: boolean
  version: string | null
  signedIn: boolean | null
  accountSummary: string | null
  updating: boolean
}

export type OrcaMLocalHostInstalledBinary = {
  id: OrcaMLocalHostAgentId
  installed: boolean
  /** Guest path under /usr/local/bin, already on the Debian PRoot PATH. */
  path: string
  version: string | null
}

export type OrcaMLocalHostCliInstallPhase =
  | 'resolving'
  | 'downloading'
  | 'installing'
  | 'done'
  | 'failed'

export type OrcaMLocalHostErrorCode =
  | 'agent_unknown'
  | 'rootfs_not_ready'
  | 'agent_install_failed'
  | 'agent_uninstall_failed'
  | 'agent_release_failed'
  | 'download_failed'
  | 'checksum_mismatch'
  | 'offline_asset_missing'
  | 'offline_asset_failed'
  | 'agent_archive_invalid'
  | 'unsupported_abi'
  | 'network_error'
  | 'rootfs_missing'
  | 'runtime_missing'
  | 'orcad_start_failed'
  | 'orcad_exited_before_ready'
  | 'orcad_readiness_timeout'
  | 'manifest_missing'
  | 'manifest_invalid'
  | 'pairing_missing'
  | 'proot_missing'
  | (string & {})

export type OrcaMLocalHostCliInstallProgress = {
  agentId: OrcaMLocalHostAgentId
  phase: OrcaMLocalHostCliInstallPhase
  /** 0..1; resets to 0 on failure. */
  progress: number
  message: string | null
  errorCode: OrcaMLocalHostErrorCode | null
}

export type OrcaMLocalHostState = {
  phase: OrcaMLocalHostPhase
  progress: number | null
  message: string | null
  errorCode: OrcaMLocalHostErrorCode | null
  errorMessage: string | null
  pairing: OrcaMLocalHostPairing | null
  runtimeVersion: string | null
  rootfsReady: boolean
  orcadReady: boolean
  orcadPid: number | null
  agents: OrcaMLocalHostAgent[]
  /** Parent folder for new projects inside the PRoot guest: /sdcard/Download. */
  defaultProjectsRoot: string
  cliInstall: OrcaMLocalHostCliInstallProgress | null
  updatedAtMs: number
}

export type OrcaMLocalHostStoragePaths = {
  /** Canonical field consumed by Orca-M mobile. */
  defaultProjectsRoot: string
  /** R1 alias and mobile-local alias retained for backward compatibility. */
  defaultProjectsDir: string
  defaultProjectDir: string
  filesDir: string
  privateDataDir: string
  orcadDataDir: string
  rootfsDir: string
  runtimeDir: string
  logsDir: string
  [key: string]: string | undefined
}

export type OrcaMLocalHostLogs = {
  orcadLog: string
  orcadLogPath: string
  logsDir: string
}

export type OrcaMLocalHostPhoneStorageAccess = {
  granted: boolean
  root: string
  defaultPath: string
}

export type OrcaMLocalHostPhoneDirectoryEntry = {
  name: string
  isDirectory: boolean
  isGitRepo: boolean
}

export type OrcaMLocalHostPhoneDirectory = {
  path: string
  entries: OrcaMLocalHostPhoneDirectoryEntry[]
  isGitRepo?: boolean
}

export type OrcaMLocalHostEventSubscription = {
  remove(): void
}

export type OrcaMLocalHostAuthCredential = {
  providerId: string
  type: string
  keyHint: string
  name?: string | null
  baseUrl?: string | null
  defaultModel?: string | null
  custom?: boolean
}

export type OrcaMLocalHostAuthState = {
  signedIn: boolean
  summary: string | null
  credentials: OrcaMLocalHostAuthCredential[]
}

export type OrcaMLocalHostLoginState = {
  flowId: string | null
  phase: 'idle' | 'starting' | 'awaiting_browser' | 'verifying' | 'signed_in' | 'failed'
  url: string | null
  message: string | null
  detail: string | null
  diagnostic: string | null
}

export type OrcaMLocalHostModule = {
  getState(): Promise<OrcaMLocalHostState>
  ensureRuntimeAndStart(): Promise<OrcaMLocalHostState>
  stopOrcad(): Promise<OrcaMLocalHostState>
  restartOrcad(): Promise<OrcaMLocalHostState>
  getLogs(): Promise<OrcaMLocalHostLogs>
  refreshAgents(): Promise<OrcaMLocalHostState>
  installAgentBinary(agentId: OrcaMLocalHostAgentId): Promise<OrcaMLocalHostState>
  uninstallAgentBinary(agentId: OrcaMLocalHostAgentId): Promise<OrcaMLocalHostState>
  getInstalledBinaries(): Promise<OrcaMLocalHostInstalledBinary[]>
  /** @deprecated alias of installAgentBinary kept for R1 callers. */
  installOrUpdateAgent(agentId: OrcaMLocalHostAgentId): Promise<OrcaMLocalHostState>
  listLocalArtifacts(
    workspaces: string[]
  ): Promise<{ path: string; name: string; folder: string }[]>
  getStoragePaths(): Promise<OrcaMLocalHostStoragePaths>
  getPhoneStorageAccess(): Promise<OrcaMLocalHostPhoneStorageAccess>
  openPhoneStorageSettings(): Promise<void>
  listPhoneDirectories(path: string): Promise<OrcaMLocalHostPhoneDirectory>
  createPhoneDirectory(parentPath: string, name: string): Promise<{ path: string; name: string }>
  readAgentAuth(): Promise<{ agents: Record<string, OrcaMLocalHostAuthState> }>
  saveAgentCredential(
    agentId: OrcaMLocalHostAgentId,
    providerId: string,
    apiKey: string,
    baseUrl?: string | null,
    name?: string | null,
    defaultModel?: string | null
  ): Promise<{ agents: Record<string, OrcaMLocalHostAuthState> }>
  clearAgentCredential(
    agentId: OrcaMLocalHostAgentId,
    providerId: string
  ): Promise<{ agents: Record<string, OrcaMLocalHostAuthState> }>
  logoutAgent(
    agentId: OrcaMLocalHostAgentId
  ): Promise<{ agents: Record<string, OrcaMLocalHostAuthState> }>
  startAgentLogin(agentId: OrcaMLocalHostAgentId): Promise<OrcaMLocalHostLoginState>
  submitAgentLoginCode(
    agentId: OrcaMLocalHostAgentId,
    flowId: string,
    code: string
  ): Promise<OrcaMLocalHostLoginState>
  cancelAgentLogin(
    agentId: OrcaMLocalHostAgentId,
    flowId: string
  ): Promise<OrcaMLocalHostLoginState>
  getAgentLoginState(
    agentId: OrcaMLocalHostAgentId,
    flowId: string
  ): Promise<OrcaMLocalHostLoginState>
  addListener(
    eventName: string,
    listener: (event: unknown) => void
  ): OrcaMLocalHostEventSubscription
}

export const ORCAM_LOCAL_HOST_AGENT_IDS: readonly OrcaMLocalHostAgentId[] = [
  'opencode',
  'codex',
  'antigravity',
  'claude',
  'gemini',
  'copilot',
  'cline'
]

/** Null on non-Android platforms or in a binary built before the module existed. */
export const OrcaMLocalHost = requireOptionalNativeModule<OrcaMLocalHostModule>(
  ORCAM_LOCAL_HOST_MODULE_NAME
)

/** Subscribes to state snapshots; returns null when the native module is unavailable. */
export function subscribeOrcaMLocalHostState(
  listener: (state: OrcaMLocalHostState) => void
): OrcaMLocalHostEventSubscription | null {
  if (!OrcaMLocalHost) {
    return null
  }
  return OrcaMLocalHost.addListener(
    ORCAM_LOCAL_HOST_STATE_CHANGED_EVENT,
    listener as (event: unknown) => void
  )
}

/** Subscribes to CLI binary install progress; returns null when the module is unavailable. */
export function subscribeOrcaMLocalHostCliInstallProgress(
  listener: (progress: OrcaMLocalHostCliInstallProgress) => void
): OrcaMLocalHostEventSubscription | null {
  if (!OrcaMLocalHost) {
    return null
  }
  return OrcaMLocalHost.addListener(
    ORCAM_LOCAL_HOST_CLI_INSTALL_PROGRESS_EVENT,
    listener as (event: unknown) => void
  )
}
