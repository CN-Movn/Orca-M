import { requireOptionalNativeModule } from 'expo-modules-core'

export type OrcaMLocalHostPhase =
  | 'uninitialized'
  | 'installing_runtime'
  | 'starting_orcad'
  | 'ready'
  | 'stopping'
  | 'error'

export type OrcaMLocalHostAgentId = 'opencode' | 'codex' | 'antigravity'

export type OrcaMLocalHostPairing = {
  endpoint: string
  deviceToken: string
  publicKeyB64: string
  runtimeId: string
  pairingUrl: string
}

export type OrcaMLocalHostAgent = {
  id: OrcaMLocalHostAgentId
  installed: boolean
  version: string | null
  signedIn: boolean | null
  accountSummary: string | null
  updating: boolean
}

export type OrcaMLocalHostState = {
  phase: OrcaMLocalHostPhase
  progress: number | null
  message: string | null
  errorCode: string | null
  errorMessage: string | null
  pairing: OrcaMLocalHostPairing | null
  runtimeVersion: string | null
  rootfsReady: boolean
  orcadReady: boolean
  orcadPid: number | null
  agents: OrcaMLocalHostAgent[]
  updatedAtMs: number
}

export type OrcaMLocalHostStoragePaths = {
  defaultProjectsDir: string
  privateDataDir: string
}

export type OrcaMLocalHostModule = {
  getState(): Promise<OrcaMLocalHostState>
  ensureRuntimeAndStart(): Promise<OrcaMLocalHostState>
  stopOrcad(): Promise<OrcaMLocalHostState>
  restartOrcad(): Promise<OrcaMLocalHostState>
  refreshAgents(): Promise<OrcaMLocalHostState>
  installOrUpdateAgent(agentId: OrcaMLocalHostAgentId): Promise<OrcaMLocalHostState>
  getStoragePaths(): Promise<OrcaMLocalHostStoragePaths>
}

export const ORCAM_LOCAL_HOST_STATE_CHANGED_EVENT = 'orcamLocalHostStateChanged'
export const ORCAM_LOCAL_HOST_DEFAULT_PROJECTS_DIR = '/sdcard/Download'
export const ORCAM_LOCAL_HOST_AGENT_IDS: readonly OrcaMLocalHostAgentId[] = [
  'opencode',
  'codex',
  'antigravity'
]

/** Null on non-Android platforms or in a binary built before the module existed. */
export const OrcaMLocalHost = requireOptionalNativeModule<OrcaMLocalHostModule>('OrcaMLocalHost')

export type OrcaMLocalHostEventSubscription = {
  remove(): void
}

/** Subscribes to state snapshots; returns null when the native module is unavailable. */
export function subscribeOrcaMLocalHostState(
  listener: (state: OrcaMLocalHostState) => void
): OrcaMLocalHostEventSubscription | null {
  if (!OrcaMLocalHost) return null
  return OrcaMLocalHost.addListener(
    ORCAM_LOCAL_HOST_STATE_CHANGED_EVENT,
    listener as (event: unknown) => void
  )
}
