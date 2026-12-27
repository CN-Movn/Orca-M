import { requireOptionalNativeModule } from 'expo-modules-core'

export type MCodeLocalHostPhase =
  | 'uninitialized'
  | 'installing_runtime'
  | 'starting_orcad'
  | 'ready'
  | 'stopping'
  | 'error'

export type MCodeLocalHostAgentId = 'opencode' | 'codex' | 'antigravity'

export type MCodeLocalHostPairing = {
  endpoint: string
  deviceToken: string
  publicKeyB64: string
  runtimeId: string
  pairingUrl: string
}

export type MCodeLocalHostAgent = {
  id: MCodeLocalHostAgentId
  installed: boolean
  version: string | null
  signedIn: boolean | null
  accountSummary: string | null
  updating: boolean
}

export type MCodeLocalHostState = {
  phase: MCodeLocalHostPhase
  progress: number | null
  message: string | null
  errorCode: string | null
  errorMessage: string | null
  pairing: MCodeLocalHostPairing | null
  runtimeVersion: string | null
  rootfsReady: boolean
  orcadReady: boolean
  orcadPid: number | null
  agents: MCodeLocalHostAgent[]
  updatedAtMs: number
}

export type MCodeLocalHostStoragePaths = {
  defaultProjectsDir: string
  privateDataDir: string
}

export type MCodeLocalHostModule = {
  getState(): Promise<MCodeLocalHostState>
  ensureRuntimeAndStart(): Promise<MCodeLocalHostState>
  stopOrcad(): Promise<MCodeLocalHostState>
  restartOrcad(): Promise<MCodeLocalHostState>
  refreshAgents(): Promise<MCodeLocalHostState>
  installOrUpdateAgent(agentId: MCodeLocalHostAgentId): Promise<MCodeLocalHostState>
  getStoragePaths(): Promise<MCodeLocalHostStoragePaths>
}

export const MCODE_LOCAL_HOST_STATE_CHANGED_EVENT = 'mcodeLocalHostStateChanged'
export const MCODE_LOCAL_HOST_DEFAULT_PROJECTS_DIR = '/sdcard/Download'
export const MCODE_LOCAL_HOST_AGENT_IDS: readonly MCodeLocalHostAgentId[] = [
  'opencode',
  'codex',
  'antigravity'
]

/** Null on non-Android platforms or in a binary built before the module existed. */
export const MCodeLocalHost = requireOptionalNativeModule<MCodeLocalHostModule>('MCodeLocalHost')

export type MCodeLocalHostEventSubscription = {
  remove(): void
}

/** Subscribes to state snapshots; returns null when the native module is unavailable. */
export function subscribeMCodeLocalHostState(
  listener: (state: MCodeLocalHostState) => void
): MCodeLocalHostEventSubscription | null {
  if (!MCodeLocalHost) return null
  return MCodeLocalHost.addListener(
    MCODE_LOCAL_HOST_STATE_CHANGED_EVENT,
    listener as (event: unknown) => void
  )
}
