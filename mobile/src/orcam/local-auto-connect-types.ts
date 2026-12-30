import type { HostCatalogEntry, HostProfile } from '../host-catalog/host-profile'
import { isMigratedDeviceToken } from '../host-credentials/mobile-device-token'
import type { ConnectionState } from '../transport/connection/connection-state'
import type { LocalHostBridge, LocalHostPairingInfo, LocalHostState } from './local-host-bridge'
import { ORCAM_LOCAL_HOST_ID, getLocalHostTitle } from './local-mode-config'

export type LocalAutoConnectStatus =
  | 'idle'
  | 'starting'
  | 'syncing'
  | 'connecting'
  | 'connected'
  | 'retrying'
  | 'error'
  | 'stopped'

export type LocalAutoConnectReason = 'initial' | 'pairing-updated' | 'reconnect'

export type LocalAutoConnectSnapshot = {
  status: LocalAutoConnectStatus
  hostState: LocalHostState
  hostSynced: boolean
  pairing: LocalHostPairingInfo | null
  hostId: string | null
  hostConnectionState: ConnectionState | null
  attempts: number
  lastFailure: { message: string; code: string | null; at: number } | null
  lastError: string | null
  errorCode: string | null
  nextRetryAtMs: number | null
}

export type LocalAutoConnectTimer = (callback: () => void, delayMs: number) => unknown

export type LocalAutoConnectBridge = Pick<
  LocalHostBridge,
  'getState' | 'ensureRuntimeAndStart' | 'subscribe'
> & {
  restartOrcad?: () => Promise<unknown>
}

export type LocalAutoConnectDeps = {
  bridge: LocalAutoConnectBridge
  loadHostCatalog: () => Promise<HostCatalogEntry[]>
  savePairedHost: (host: HostProfile, options?: { preserveDeviceKey?: boolean }) => Promise<void>
  ensureHostConnected: (
    host: HostProfile,
    info: { reason: LocalAutoConnectReason; pairing: LocalHostPairingInfo }
  ) => void | Promise<void>
  subscribeHostConnection?: (
    hostId: string,
    listener: (state: ConnectionState) => void
  ) => () => void
  getHostConnectionState?: (hostId: string) => ConnectionState | null
  now?: () => number
  setTimer?: LocalAutoConnectTimer
  clearTimer?: (handle: unknown) => void
  retryBaseDelayMs?: number
  retryMaxDelayMs?: number
  maxRetries?: number
  onSnapshot?: (snapshot: LocalAutoConnectSnapshot) => void
}

const EMPTY_HOST_STATE: LocalHostState = {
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
  defaultProjectsRoot: '/sdcard/Download',
  cliInstall: null,
  updatedAtMs: 0
}

export function initialLocalAutoConnectSnapshot(): LocalAutoConnectSnapshot {
  return {
    status: 'idle',
    hostState: EMPTY_HOST_STATE,
    hostSynced: false,
    pairing: null,
    hostId: null,
    hostConnectionState: null,
    attempts: 0,
    lastFailure: null,
    lastError: null,
    errorCode: null,
    nextRetryAtMs: null
  }
}

export function localHostProfileFromPairing(
  pairing: LocalHostPairingInfo,
  now: number = Date.now()
): HostProfile {
  return {
    id: ORCAM_LOCAL_HOST_ID,
    name: getLocalHostTitle(),
    endpoint: pairing.endpoint,
    directEndpointOrigin: 'manual',
    deviceToken: pairing.deviceToken,
    publicKeyB64: pairing.publicKeyB64,
    lastConnected: now
  }
}

export function pairingSignature(pairing: LocalHostPairingInfo): string {
  return [pairing.endpoint, pairing.deviceToken, pairing.publicKeyB64, pairing.runtimeId].join('\n')
}

export function isSameLocalHostProfile(existing: HostProfile, desired: HostProfile): boolean {
  return (
    existing.id === desired.id &&
    existing.name === desired.name &&
    existing.endpoint === desired.endpoint &&
    existing.deviceToken === desired.deviceToken &&
    existing.publicKeyB64 === desired.publicKeyB64
  )
}

function mergeLocalHostProfile(existing: HostProfile | null, desired: HostProfile): HostProfile {
  if (!existing) {
    return desired
  }
  const merged: HostProfile = { ...existing, ...desired }
  delete merged.personalName
  delete merged.relay
  delete merged.openedBy
  return merged
}

export function errorMessageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

export function subscribeLocalAutoConnect(
  listeners: Set<(snapshot: LocalAutoConnectSnapshot) => void>,
  listener: (snapshot: LocalAutoConnectSnapshot) => void
): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function patchLocalAutoConnectSnapshot(args: {
  snapshot: LocalAutoConnectSnapshot
  partial: Partial<LocalAutoConnectSnapshot>
  listeners: Set<(snapshot: LocalAutoConnectSnapshot) => void>
  onSnapshot?: (snapshot: LocalAutoConnectSnapshot) => void
}): LocalAutoConnectSnapshot {
  const next = { ...args.snapshot, ...args.partial }
  if (JSON.stringify(next) === JSON.stringify(args.snapshot)) {
    return args.snapshot
  }
  args.onSnapshot?.(next)
  for (const listener of args.listeners) {
    listener(next)
  }
  return next
}

export function planLocalHostSync(args: {
  existingProfile: HostProfile | null
  pairing: LocalHostPairingInfo
  now: number
}): { host: HostProfile; changed: boolean; preserveDeviceKey: boolean } {
  const { existingProfile, pairing, now } = args
  const sameIdentity = existingProfile?.publicKeyB64 === pairing.publicKeyB64
  const desired = localHostProfileFromPairing(pairing, now)
  // Once key auth migrated the host, its stored bearer token is a non-secret sentinel. Keep it
  // instead of restoring the raw ticket, which cannot match the keyed device row.
  if (sameIdentity && existingProfile && isMigratedDeviceToken(existingProfile.deviceToken)) {
    desired.deviceToken = existingProfile.deviceToken
  }
  const changed = !existingProfile || !isSameLocalHostProfile(existingProfile, desired)
  const host = changed ? mergeLocalHostProfile(existingProfile, desired) : existingProfile
  return { host, changed, preserveDeviceKey: Boolean(sameIdentity) }
}

export function localSyncReason(args: {
  existingProfile: HostProfile | null
  changed: boolean
  hostSynced: boolean
  sameSignature: boolean
  reconnectPending: boolean
}): LocalAutoConnectReason | null {
  if (args.changed) {
    return args.existingProfile ? 'pairing-updated' : 'initial'
  }
  if (!args.hostSynced) {
    return 'initial'
  }
  return args.reconnectPending || !args.sameSignature ? 'reconnect' : null
}
