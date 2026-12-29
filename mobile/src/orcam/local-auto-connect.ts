import type { HostCatalogEntry, HostProfile } from '../host-catalog/host-profile'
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

type LocalAutoConnectTimer = (callback: () => void, delayMs: number) => unknown

export type LocalAutoConnectDeps = {
  bridge: Pick<LocalHostBridge, 'getState' | 'ensureRuntimeAndStart' | 'subscribe'>
  loadHostCatalog: () => Promise<HostCatalogEntry[]>
  savePairedHost: (host: HostProfile) => Promise<void>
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

function errorMessageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

export class LocalAutoConnector {
  private snapshot = initialLocalAutoConnectSnapshot()
  private readonly listeners = new Set<(snapshot: LocalAutoConnectSnapshot) => void>()
  private readonly now: () => number
  private readonly setTimer: LocalAutoConnectTimer
  private readonly clearTimer: (handle: unknown) => void
  private readonly retryBaseDelayMs: number
  private readonly retryMaxDelayMs: number
  private readonly maxRetries: number
  private started = false
  private stopped = true
  private generation = 0
  private startPromise: Promise<void> | null = null
  private unsubBridge: (() => void) | null = null
  private unsubHostConnection: (() => void) | null = null
  private attemptInFlight: Promise<void> | null = null
  private syncInFlight: Promise<void> | null = null
  private pendingPairing: LocalHostPairingInfo | null = null
  private syncedSignature: string | null = null
  private reconnectPending = false
  private retryTimer: unknown = null
  private hasRetryTimer = false
  private attempts = 0
  private hostSynced = false
  private hostConnectionState: ConnectionState | null = null

  constructor(private readonly deps: LocalAutoConnectDeps) {
    this.now = deps.now ?? Date.now
    this.setTimer = deps.setTimer ?? ((callback, delay) => setTimeout(callback, delay))
    this.clearTimer =
      deps.clearTimer ?? ((handle) => clearTimeout(handle as ReturnType<typeof setTimeout>))
    this.retryBaseDelayMs = deps.retryBaseDelayMs ?? 1_000
    this.retryMaxDelayMs = deps.retryMaxDelayMs ?? 15_000
    this.maxRetries = deps.maxRetries ?? 5
  }

  getSnapshot(): LocalAutoConnectSnapshot {
    return this.snapshot
  }

  subscribe(listener: (snapshot: LocalAutoConnectSnapshot) => void): () => void {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  /** Idempotent boot: one ensureRuntimeAndStart and one pairing sync at a time. */
  start(): Promise<void> {
    if (this.started && this.startPromise) {
      return this.startPromise
    }
    this.stopped = false
    this.started = true
    const gen = ++this.generation
    this.unsubBridge?.()
    this.unsubHostConnection?.()
    this.unsubBridge = this.deps.bridge.subscribe((state) => {
      if (!this.isCurrent(gen)) {
        return
      }
      void this.applyBridgeState(state, gen).catch((error) => {
        if (this.isCurrent(gen)) {
          this.handleFailure(error)
        }
      })
    })
    this.unsubHostConnection =
      this.deps.subscribeHostConnection?.(ORCAM_LOCAL_HOST_ID, (state) => {
        if (this.isCurrent(gen)) {
          this.handleHostConnectionState(state)
        }
      }) ?? null
    this.startPromise = this.attemptNow()
    return this.startPromise
  }

  stop(): void {
    this.stopped = true
    this.started = false
    this.startPromise = null
    this.generation += 1
    this.clearRetryTimer()
    this.unsubBridge?.()
    this.unsubBridge = null
    this.unsubHostConnection?.()
    this.unsubHostConnection = null
    this.pendingPairing = null
    this.patch({ status: 'stopped', nextRetryAtMs: null })
  }

  /** Manual one-tap retry from the setup/error state resets backoff and runs immediately. */
  retryNow(): Promise<void> {
    if (!this.started) {
      return this.start()
    }
    this.clearRetryTimer()
    this.attempts = 0
    this.patch({ attempts: 0, lastError: null, errorCode: null, nextRetryAtMs: null })
    return this.attemptNow()
  }

  /** Host client lifecycle feeds disconnects and auth failures back into the reconnect loop. */
  reportHostConnectionState(state: ConnectionState): void {
    this.handleHostConnectionState(state)
  }

  private isCurrent(gen: number): boolean {
    return !this.stopped && gen === this.generation
  }

  private patch(partial: Partial<LocalAutoConnectSnapshot>): void {
    const next = { ...this.snapshot, ...partial }
    const changed = JSON.stringify(next) !== JSON.stringify(this.snapshot)
    if (!changed) {
      return
    }
    this.snapshot = next
    this.deps.onSnapshot?.(next)
    for (const listener of this.listeners) {
      listener(next)
    }
  }

  private attemptNow(): Promise<void> {
    if (this.stopped) {
      return Promise.resolve()
    }
    if (this.attemptInFlight) {
      return this.attemptInFlight
    }
    const gen = this.generation
    const task = (async () => {
      this.clearRetryTimer()
      this.patch({ status: 'starting', nextRetryAtMs: null })
      try {
        const state = await this.deps.bridge.ensureRuntimeAndStart()
        if (!this.isCurrent(gen)) {
          return
        }
        await this.applyBridgeState(state, gen)
      } catch (error) {
        if (this.isCurrent(gen)) {
          this.handleFailure(error)
        }
      }
    })()
    this.attemptInFlight = task
    const clear = () => {
      if (this.attemptInFlight === task) {
        this.attemptInFlight = null
      }
    }
    task.then(clear, clear)
    return task
  }

  private async applyBridgeState(state: LocalHostState, gen: number): Promise<void> {
    if (!this.isCurrent(gen)) {
      return
    }
    this.patch({ hostState: state, pairing: state.pairing, hostId: ORCAM_LOCAL_HOST_ID })
    if (state.phase === 'error') {
      this.handleFailure(
        new Error(state.errorMessage ?? 'Local host runtime failed'),
        state.errorCode ?? undefined
      )
      return
    }
    if (state.phase !== 'ready') {
      this.patch({ status: 'starting' })
      return
    }
    if (!state.pairing) {
      this.handleFailure(
        new Error('Local host reported ready without pairing information'),
        'pairing_missing'
      )
      return
    }
    this.pendingPairing = state.pairing
    await this.syncCurrent(gen)
  }

  private syncCurrent(gen: number): Promise<void> {
    if (this.syncInFlight) {
      return this.syncInFlight
    }
    const task = (async () => {
      while (this.isCurrent(gen) && this.pendingPairing) {
        const pairing = this.pendingPairing
        this.pendingPairing = null
        await this.syncPairing(pairing, gen)
      }
    })()
    this.syncInFlight = task
    const clear = () => {
      if (this.syncInFlight === task) {
        this.syncInFlight = null
      }
    }
    task.then(clear, clear)
    return task
  }

  private async syncPairing(pairing: LocalHostPairingInfo, gen: number): Promise<void> {
    if (!this.isCurrent(gen)) {
      return
    }
    this.patch({ status: 'syncing' })
    const signature = pairingSignature(pairing)
    const catalog = await this.deps.loadHostCatalog()
    if (!this.isCurrent(gen)) {
      return
    }
    const existingEntry = catalog.find((entry) => entry.id === ORCAM_LOCAL_HOST_ID)
    const existingProfile =
      existingEntry?.credentialStatus === 'ready' ? existingEntry.profile : null
    const desired = localHostProfileFromPairing(pairing, this.now())
    let host: HostProfile = existingProfile ?? desired
    let changed = false
    if (!existingProfile || !isSameLocalHostProfile(existingProfile, desired)) {
      changed = true
      host = mergeLocalHostProfile(existingProfile, desired)
      await this.deps.savePairedHost(host)
      if (!this.isCurrent(gen)) {
        return
      }
    }
    const sameSignature = signature === this.syncedSignature
    const shouldReconnect = this.reconnectPending
    let reason: LocalAutoConnectReason | null = null
    if (changed) {
      reason = existingProfile ? 'pairing-updated' : 'initial'
    } else if (!this.hostSynced) {
      reason = 'initial'
    } else if (shouldReconnect || !sameSignature) {
      reason = 'reconnect'
    }
    if (reason) {
      this.reconnectPending = false
      await this.deps.ensureHostConnected(host, { reason, pairing })
      if (!this.isCurrent(gen)) {
        return
      }
    }
    this.syncedSignature = signature
    this.hostSynced = true
    this.attempts = 0
    this.reconnectPending = false
    const rebinding = reason === 'pairing-updated' || reason === 'reconnect'
    const connectionState = rebinding
      ? null
      : (this.deps.getHostConnectionState?.(host.id) ?? this.hostConnectionState)
    this.hostConnectionState = connectionState
    this.patch({
      status: connectionState === 'connected' ? 'connected' : 'connecting',
      hostSynced: true,
      hostId: host.id,
      pairing,
      attempts: 0,
      lastError: null,
      errorCode: null,
      nextRetryAtMs: null,
      hostConnectionState: connectionState
    })
  }

  private handleFailure(error: unknown, code?: string): void {
    if (this.stopped) {
      return
    }
    const attempts = this.attempts + 1
    this.attempts = attempts
    const message = errorMessageOf(error)
    const errorCode = code ?? null
    const lastFailure = { message, code: errorCode, at: this.now() }
    if (this.hostSynced) {
      this.reconnectPending = true
    }
    if (attempts >= this.maxRetries) {
      this.clearRetryTimer()
      this.patch({
        status: 'error',
        attempts,
        lastFailure,
        lastError: message,
        errorCode,
        nextRetryAtMs: null
      })
      return
    }
    const delay = Math.min(this.retryBaseDelayMs * 2 ** (attempts - 1), this.retryMaxDelayMs)
    this.clearRetryTimer()
    this.retryTimer = this.setTimer(() => {
      this.hasRetryTimer = false
      this.retryTimer = null
      void this.attemptNow()
    }, delay)
    this.hasRetryTimer = true
    const nextRetryAtMs = this.now() + delay
    this.patch({
      status: 'retrying',
      attempts,
      lastFailure,
      lastError: message,
      errorCode,
      nextRetryAtMs
    })
  }

  private clearRetryTimer(): void {
    if (!this.hasRetryTimer) {
      return
    }
    this.hasRetryTimer = false
    const handle = this.retryTimer
    this.retryTimer = null
    this.clearTimer(handle)
  }

  private handleHostConnectionState(state: ConnectionState): void {
    this.hostConnectionState = state
    if (this.stopped) {
      return
    }
    if (this.syncInFlight && state !== 'connected') {
      this.patch({ hostConnectionState: state })
      return
    }
    if (state === 'connected') {
      this.attempts = 0
      this.reconnectPending = false
      this.clearRetryTimer()
      this.patch({
        hostConnectionState: state,
        ...(this.hostSynced
          ? {
              status: 'connected' as const,
              attempts: 0,
              lastError: null,
              errorCode: null,
              nextRetryAtMs: null
            }
          : {})
      })
      return
    }
    if (!this.hostSynced) {
      this.patch({ hostConnectionState: state })
      return
    }
    if (state === 'connecting' || state === 'handshaking' || state === 'reconnecting') {
      this.patch({
        hostConnectionState: state,
        status: this.snapshot.status === 'connected' ? 'connecting' : this.snapshot.status
      })
      return
    }
    if (state === 'disconnected' || state === 'auth-failed') {
      if (this.hasRetryTimer || this.attemptInFlight) {
        this.patch({ hostConnectionState: state })
        return
      }
      if (!this.reconnectPending) {
        this.reconnectPending = true
        this.patch({ hostConnectionState: state })
        this.handleFailure(
          new Error(
            state === 'auth-failed'
              ? 'Local host rejected the pairing credentials'
              : 'Local host connection was lost'
          ),
          state === 'auth-failed' ? 'auth_failed' : 'connection_lost'
        )
        return
      }
    }
    this.patch({ hostConnectionState: state })
  }
}
