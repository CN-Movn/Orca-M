import type { ConnectionState } from '../transport/connection/connection-state'
import type { LocalHostPairingInfo, LocalHostState } from './local-host-bridge'
import { ORCAM_LOCAL_HOST_ID } from './local-mode-config'
import {
  errorMessageOf,
  initialLocalAutoConnectSnapshot,
  localSyncReason,
  pairingSignature,
  patchLocalAutoConnectSnapshot,
  planLocalHostSync,
  subscribeLocalAutoConnect,
  type LocalAutoConnectDeps,
  type LocalAutoConnectSnapshot,
  type LocalAutoConnectTimer
} from './local-auto-connect-types'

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
  private reconcileInFlight: Promise<void> | null = null
  private authRecoveryTimerActive = false
  private authRecoveryAttempts = 0
  private authRecoveryRestartUsed = false

  constructor(private readonly deps: LocalAutoConnectDeps) {
    this.now = deps.now ?? Date.now
    this.setTimer = deps.setTimer ?? ((callback, delay) => setTimeout(callback, delay))
    this.clearTimer =
      deps.clearTimer ?? ((handle) => clearTimeout(handle as ReturnType<typeof setTimeout>))
    this.retryBaseDelayMs = deps.retryBaseDelayMs ?? 1_000
    this.retryMaxDelayMs = deps.retryMaxDelayMs ?? 15_000
    this.maxRetries = deps.maxRetries ?? 5
  }

  getSnapshot = (): LocalAutoConnectSnapshot => this.snapshot

  subscribe(listener: (snapshot: LocalAutoConnectSnapshot) => void): () => void {
    return subscribeLocalAutoConnect(this.listeners, listener)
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
          this.reportHostConnectionState(state)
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
    this.authRecoveryAttempts = 0
    this.authRecoveryRestartUsed = false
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

  /**
   * Re-read the native host state and rebind the saved local profile/client without discarding
   * the registered device key. Used by Reconnect and auth-failure recovery.
   */
  reconcileAndReconnect(): Promise<void> {
    if (this.stopped) {
      return Promise.resolve()
    }
    if (this.reconcileInFlight) {
      return this.reconcileInFlight
    }
    const gen = this.generation
    const task = (async () => {
      this.clearRetryTimer()
      this.attempts = 0
      this.reconnectPending = true
      this.patch({
        status: 'syncing',
        attempts: 0,
        lastError: null,
        errorCode: null,
        nextRetryAtMs: null
      })
      try {
        let state = await this.deps.bridge.getState()
        if (!this.isCurrent(gen)) {
          return
        }
        if (state.phase !== 'ready' || !state.pairing) {
          state = await this.deps.bridge.ensureRuntimeAndStart()
          if (!this.isCurrent(gen)) {
            return
          }
        }
        await this.applyBridgeState(state, gen)
      } catch (error) {
        if (this.isCurrent(gen)) {
          this.handleFailure(error)
        }
      }
    })()
    this.reconcileInFlight = task
    const clear = () => {
      if (this.reconcileInFlight === task) {
        this.reconcileInFlight = null
      }
    }
    task.then(clear, clear)
    return task
  }

  /** Reconcile when foregrounding, and always recover an unhealthy local connection. */
  handleAppForeground(): void {
    if (this.stopped || this.authRecoveryTimerActive || this.reconcileInFlight) {
      return
    }
    if (
      this.snapshot.status !== 'connected' ||
      this.hostConnectionState === 'auth-failed' ||
      this.hostConnectionState === 'disconnected' ||
      !this.hostSynced
    ) {
      void this.reconcileAndReconnect()
      return
    }
    const gen = this.generation
    void this.deps.bridge
      .getState()
      .then((state) => {
        if (!this.isCurrent(gen) || state.phase !== 'ready' || !state.pairing) {
          return
        }
        if (pairingSignature(state.pairing) === this.syncedSignature) {
          return
        }
        this.reconnectPending = true
        return this.applyBridgeState(state, gen)
      })
      .catch(() => undefined)
  }

  private readonly isCurrent = (gen: number): boolean => !this.stopped && gen === this.generation

  private patch(partial: Partial<LocalAutoConnectSnapshot>): void {
    this.snapshot = patchLocalAutoConnectSnapshot({
      snapshot: this.snapshot,
      partial,
      listeners: this.listeners,
      onSnapshot: this.deps.onSnapshot
    })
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
      return this.syncInFlight.then(() => {
        if (this.isCurrent(gen) && this.pendingPairing) {
          return this.syncCurrent(gen)
        }
      })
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
    const plan = planLocalHostSync({ existingProfile, pairing, now: this.now() })
    const host = plan.host
    if (plan.changed) {
      await this.deps.savePairedHost(host, { preserveDeviceKey: plan.preserveDeviceKey })
      if (!this.isCurrent(gen)) {
        return
      }
    }
    const reason = localSyncReason({
      existingProfile,
      changed: plan.changed,
      hostSynced: this.hostSynced,
      sameSignature: signature === this.syncedSignature,
      reconnectPending: this.reconnectPending
    })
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
      this.authRecoveryTimerActive = false
      return
    }
    this.hasRetryTimer = false
    this.authRecoveryTimerActive = false
    const handle = this.retryTimer
    this.retryTimer = null
    this.clearTimer(handle)
  }

  /** Host client lifecycle feeds disconnects and auth failures back into the reconnect loop. */
  reportHostConnectionState(state: ConnectionState): void {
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
      this.authRecoveryAttempts = 0
      this.authRecoveryRestartUsed = false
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
    if (state === 'auth-failed') {
      this.patch({ hostConnectionState: state })
      this.scheduleAuthRecovery()
      return
    }
    if (state === 'disconnected') {
      if (this.hasRetryTimer || this.attemptInFlight) {
        this.patch({ hostConnectionState: state })
        return
      }
      if (!this.reconnectPending) {
        this.reconnectPending = true
        this.patch({ hostConnectionState: state })
        this.handleFailure(new Error('Local host connection was lost'), 'connection_lost')
        return
      }
    }
    this.patch({ hostConnectionState: state })
  }

  private scheduleAuthRecovery(): void {
    if (this.stopped || this.authRecoveryTimerActive) {
      return
    }
    this.clearRetryTimer()
    this.reconnectPending = true
    this.authRecoveryAttempts += 1
    const delay = Math.min(250 * 2 ** Math.min(this.authRecoveryAttempts - 1, 5), 8_000)
    this.authRecoveryTimerActive = true
    this.retryTimer = this.setTimer(() => {
      this.hasRetryTimer = false
      this.retryTimer = null
      this.authRecoveryTimerActive = false
      void this.runAuthRecovery()
    }, delay)
    this.hasRetryTimer = true
    this.patch({
      status: 'retrying',
      attempts: this.authRecoveryAttempts,
      lastFailure: {
        message: 'Local host rejected the pairing credentials',
        code: 'auth_failed',
        at: this.now()
      },
      lastError: 'Local host rejected the pairing credentials',
      errorCode: 'auth_failed',
      nextRetryAtMs: this.now() + delay
    })
  }

  private async runAuthRecovery(): Promise<void> {
    if (this.stopped) {
      return
    }
    const gen = this.generation
    try {
      if (
        this.authRecoveryAttempts >= 2 &&
        !this.authRecoveryRestartUsed &&
        this.deps.bridge.restartOrcad
      ) {
        this.authRecoveryRestartUsed = true
        await this.deps.bridge.restartOrcad()
      } else {
        await this.deps.bridge.getState()
      }
      if (!this.isCurrent(gen)) {
        return
      }
      await this.reconcileAndReconnect()
    } catch (error) {
      if (this.isCurrent(gen)) {
        this.handleFailure(error, 'auth_recovery_failed')
      }
    }
  }
}
