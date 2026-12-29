import { describe, expect, it } from 'vitest'
import type { HostCatalogEntry, HostProfile } from '../host-catalog/host-profile'
import type { ConnectionState } from '../transport/connection/connection-state'
import type { LocalHostState, LocalHostPairingInfo } from './local-host-bridge'
import { LocalAutoConnector } from './local-auto-connect'
import {
  localHostProfileFromPairing,
  type LocalAutoConnectDeps,
  type LocalAutoConnectReason
} from './local-auto-connect-types'
import { getLocalHostTitle, ORCAM_LOCAL_HOST_ID } from './local-mode-config'

function pairing(overrides: Partial<LocalHostPairingInfo> = {}): LocalHostPairingInfo {
  return {
    endpoint: 'ws://127.0.0.1:6768',
    deviceToken: 'owner-token-1',
    publicKeyB64: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=',
    runtimeId: 'runtime-1',
    pairingUrl: 'orca://pair?local=1',
    ...overrides
  }
}

function readyState(info: LocalHostPairingInfo): LocalHostState {
  return {
    phase: 'ready',
    progress: 1,
    message: null,
    errorCode: null,
    errorMessage: null,
    pairing: info,
    runtimeVersion: '1.0.0',
    rootfsReady: true,
    orcadReady: true,
    orcadPid: 4200,
    agents: [],
    defaultProjectsRoot: '/sdcard/Download',
    cliInstall: null,
    updatedAtMs: 100
  }
}

function errorState(code: string, message: string): LocalHostState {
  return {
    phase: 'error',
    progress: null,
    message: null,
    errorCode: code,
    errorMessage: message,
    pairing: null,
    runtimeVersion: null,
    rootfsReady: false,
    orcadReady: false,
    orcadPid: null,
    agents: [],
    defaultProjectsRoot: '/sdcard/Download',
    cliInstall: null,
    updatedAtMs: 100
  }
}

function toEntry(host: HostProfile): HostCatalogEntry {
  const { deviceToken, ...rest } = host
  return {
    ...rest,
    credentialStatus: 'ready',
    profile: { ...rest, deviceToken }
  }
}

function createHarness() {
  let clock = 1_000
  let timerId = 1
  const timers = new Map<number, { fn: () => void; delayMs: number }>()
  let catalog: HostCatalogEntry[] = []
  const saved: HostProfile[] = []
  const saveOptions: Array<{ preserveDeviceKey?: boolean } | undefined> = []
  const restarts: number[] = []
  const connected: {
    host: HostProfile
    reason: LocalAutoConnectReason
    pairing: LocalHostPairingInfo
  }[] = []
  let onEnsureHostConnected: ((reason: LocalAutoConnectReason) => void) | null = null
  let ensureCalls = 0
  let state: LocalHostState = {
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
  const bridgeListeners = new Set<(next: LocalHostState) => void>()
  const hostListeners = new Set<(next: ConnectionState) => void>()
  let ensureImpl: () => Promise<LocalHostState> = async () => {
    state = readyState(pairing())
    emitState(state)
    return state
  }

  const emitState = (next: LocalHostState) => {
    state = next
    for (const listener of bridgeListeners) {
      listener(next)
    }
  }

  const bridge = {
    getState: async () => state,
    ensureRuntimeAndStart: async () => {
      ensureCalls += 1
      return ensureImpl()
    },
    restartOrcad: async () => {
      restarts.push(Date.now())
      return state
    },
    subscribe: (listener: (next: LocalHostState) => void) => {
      bridgeListeners.add(listener)
      return () => {
        bridgeListeners.delete(listener)
      }
    }
  }

  const deps: LocalAutoConnectDeps = {
    bridge,
    loadHostCatalog: async () => catalog,
    savePairedHost: async (host, options) => {
      saved.push({ ...host })
      saveOptions.push(options)
      catalog = [...catalog.filter((entry) => entry.id !== host.id), toEntry(host)]
    },
    ensureHostConnected: (host, info) => {
      connected.push({ host: { ...host }, reason: info.reason, pairing: info.pairing })
      onEnsureHostConnected?.(info.reason)
    },
    subscribeHostConnection: (_hostId, listener) => {
      hostListeners.add(listener)
      return () => {
        hostListeners.delete(listener)
      }
    },
    now: () => clock,
    setTimer: (fn, delayMs) => {
      const id = timerId
      timerId += 1
      timers.set(id, { fn, delayMs })
      return id
    },
    clearTimer: (handle) => {
      timers.delete(handle as number)
    },
    retryBaseDelayMs: 100,
    retryMaxDelayMs: 400,
    maxRetries: 3
  }

  return {
    deps,
    bridge,
    saved,
    saveOptions,
    restarts,
    connected,
    timers,
    emitState,
    emitHostConnection: (next: ConnectionState) => {
      for (const listener of hostListeners) {
        listener(next)
      }
    },
    setEnsureImpl: (impl: () => Promise<LocalHostState>) => {
      ensureImpl = impl
    },
    setOnEnsureHostConnected: (hook: ((reason: LocalAutoConnectReason) => void) | null) => {
      onEnsureHostConnected = hook
    },
    setCatalog: (entries: HostCatalogEntry[]) => {
      catalog = entries
    },
    get state() {
      return state
    },
    setState: (next: LocalHostState) => {
      state = next
    },
    get ensureCalls() {
      return ensureCalls
    },
    advanceClock: (ms: number) => {
      clock += ms
    }
  }
}

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0))

async function runNextTimer(timers: Map<number, { fn: () => void; delayMs: number }>) {
  const next = timers.entries().next()
  if (next.done) {
    throw new Error('expected a retry timer')
  }
  const [id, timer] = next.value
  timers.delete(id)
  timer.fn()
  await flush()
}

describe('LocalAutoConnector', () => {
  it('auto-pairs the single local host on startup and stays idempotent on duplicate ready events', async () => {
    const h = createHarness()
    const connector = new LocalAutoConnector(h.deps)
    await connector.start()

    expect(h.ensureCalls).toBe(1)
    expect(h.saved).toHaveLength(1)
    expect(h.saved[0]).toMatchObject({
      id: ORCAM_LOCAL_HOST_ID,
      name: getLocalHostTitle(),
      endpoint: 'ws://127.0.0.1:6768',
      deviceToken: 'owner-token-1',
      publicKeyB64: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=',
      directEndpointOrigin: 'manual'
    })
    expect(h.connected).toHaveLength(1)
    expect(h.connected[0]?.reason).toBe('initial')
    expect(h.connected[0]?.host.id).toBe(ORCAM_LOCAL_HOST_ID)
    expect(connector.getSnapshot()).toMatchObject({
      status: 'connecting',
      hostSynced: true,
      hostId: ORCAM_LOCAL_HOST_ID
    })

    await connector.start()
    h.emitState(readyState(pairing()))
    await flush()
    expect(h.ensureCalls).toBe(1)
    expect(h.saved).toHaveLength(1)
    expect(h.connected).toHaveLength(1)

    connector.reportHostConnectionState('connected')
    expect(connector.getSnapshot().status).toBe('connected')
    connector.stop()
  })

  it('rebinds the local host profile and client when the orcad port or token changes', async () => {
    const h = createHarness()
    const connector = new LocalAutoConnector(h.deps)
    await connector.start()
    connector.reportHostConnectionState('connected')
    h.setOnEnsureHostConnected((reason) => {
      if (reason === 'pairing-updated') {
        h.emitHostConnection('disconnected')
        h.emitHostConnection('connecting')
      }
    })

    const nextPairing = pairing({
      endpoint: 'ws://127.0.0.1:6799',
      deviceToken: 'owner-token-2',
      runtimeId: 'runtime-2'
    })
    h.emitState(readyState(nextPairing))
    await flush()

    expect(h.timers.size).toBe(0)
    expect(h.saved).toHaveLength(2)
    expect(h.saved[1]).toMatchObject({
      id: ORCAM_LOCAL_HOST_ID,
      endpoint: 'ws://127.0.0.1:6799',
      deviceToken: 'owner-token-2'
    })
    expect(h.connected).toHaveLength(2)
    expect(h.connected[1]?.reason).toBe('pairing-updated')
    expect(h.connected[1]?.host.endpoint).toBe('ws://127.0.0.1:6799')
    expect(connector.getSnapshot()).toMatchObject({
      status: 'connecting',
      pairing: nextPairing,
      hostId: ORCAM_LOCAL_HOST_ID
    })

    h.emitState(readyState(nextPairing))
    await flush()
    expect(h.saved).toHaveLength(2)
    expect(h.connected).toHaveLength(2)
    connector.stop()
  })

  it('retries runtime errors with exponential backoff and recovers when the runtime becomes ready', async () => {
    const h = createHarness()
    h.setEnsureImpl(async () => errorState('rootfs', 'disk full'))
    const connector = new LocalAutoConnector(h.deps)
    await connector.start()

    expect(connector.getSnapshot()).toMatchObject({
      status: 'retrying',
      attempts: 1,
      lastError: 'disk full',
      errorCode: 'rootfs',
      nextRetryAtMs: 1_100
    })
    expect(h.saved).toHaveLength(0)
    expect([...h.timers.values()].map((timer) => timer.delayMs)).toEqual([100])

    h.setEnsureImpl(async () => {
      const ready = readyState(pairing())
      h.emitState(ready)
      return ready
    })
    await runNextTimer(h.timers)
    expect(h.ensureCalls).toBe(2)
    expect(h.saved).toHaveLength(1)
    expect(h.connected).toHaveLength(1)
    expect(connector.getSnapshot()).toMatchObject({
      status: 'connecting',
      attempts: 0,
      lastError: null,
      errorCode: null,
      hostSynced: true
    })
    connector.stop()
  })

  it('stops automatic retries at the cap and lets a manual retry recover', async () => {
    const h = createHarness()
    h.setEnsureImpl(async () => errorState('install_failed', 'cannot install runtime'))
    const connector = new LocalAutoConnector(h.deps)
    await connector.start()
    expect(h.timers.values().next().value?.delayMs).toBe(100)

    await runNextTimer(h.timers)
    expect(h.timers.values().next().value?.delayMs).toBe(200)
    expect(connector.getSnapshot().attempts).toBe(2)

    await runNextTimer(h.timers)
    expect(h.timers.size).toBe(0)
    expect(connector.getSnapshot()).toMatchObject({
      status: 'error',
      attempts: 3,
      lastError: 'cannot install runtime',
      nextRetryAtMs: null
    })

    h.setEnsureImpl(async () => {
      const ready = readyState(pairing())
      h.emitState(ready)
      return ready
    })
    await connector.retryNow()
    expect(h.ensureCalls).toBe(4)
    expect(h.saved).toHaveLength(1)
    expect(connector.getSnapshot()).toMatchObject({
      status: 'connecting',
      attempts: 0,
      lastError: null
    })
    connector.stop()
  })

  it('reconnects through the host client after a connection loss, without rewriting the saved pairing', async () => {
    const h = createHarness()
    const connector = new LocalAutoConnector(h.deps)
    await connector.start()
    connector.reportHostConnectionState('connected')
    expect(connector.getSnapshot().status).toBe('connected')

    connector.reportHostConnectionState('disconnected')
    expect(connector.getSnapshot()).toMatchObject({
      status: 'retrying',
      lastError: 'Local host connection was lost',
      errorCode: 'connection_lost'
    })
    expect(h.timers.size).toBe(1)

    await runNextTimer(h.timers)
    expect(h.ensureCalls).toBe(2)
    expect(h.saved).toHaveLength(1)
    expect(h.connected).toHaveLength(2)
    expect(h.connected[1]?.reason).toBe('reconnect')
    expect(connector.getSnapshot().status).toBe('connecting')

    connector.reportHostConnectionState('connected')
    expect(connector.getSnapshot()).toMatchObject({
      status: 'connected',
      attempts: 0,
      lastError: null,
      errorCode: null
    })
    connector.stop()
  })

  it('reuses an existing matching local host without rewriting credentials or duplicating connection opens', async () => {
    const h = createHarness()
    const info = pairing()
    const existing = localHostProfileFromPairing(info, 123)
    h.setCatalog([toEntry(existing)])
    h.setEnsureImpl(async () => {
      const ready = readyState(info)
      h.emitState(ready)
      return ready
    })
    const connector = new LocalAutoConnector(h.deps)
    await connector.start()
    await flush()

    expect(h.saved).toHaveLength(0)
    expect(h.connected).toHaveLength(1)
    expect(h.connected[0]?.reason).toBe('initial')
    expect(h.connected[0]?.host.lastConnected).toBe(123)
    connector.stop()
  })

  it('rebinds a stale local host profile on cold start instead of keeping the old endpoint', async () => {
    const h = createHarness()
    const stale = localHostProfileFromPairing(
      pairing({
        endpoint: 'ws://127.0.0.1:65535',
        deviceToken: 'stale-token',
        runtimeId: 'runtime-old'
      }),
      123
    )
    h.setCatalog([toEntry(stale)])
    const connector = new LocalAutoConnector(h.deps)
    await connector.start()
    await flush()

    expect(h.saved).toHaveLength(1)
    expect(h.connected).toHaveLength(1)
    expect(h.connected[0]?.reason).toBe('pairing-updated')
    expect(h.connected[0]?.host.endpoint).toBe('ws://127.0.0.1:6768')
    expect(connector.getSnapshot()).toMatchObject({
      status: 'connecting',
      hostSynced: true,
      pairing: pairing()
    })
    connector.stop()
  })

  it('treats a ready state without pairing info as a retryable error and ignores late events after stop', async () => {
    const h = createHarness()
    h.setEnsureImpl(async () => ({ ...readyState(pairing()), pairing: null }))
    const connector = new LocalAutoConnector(h.deps)
    await connector.start()
    expect(connector.getSnapshot()).toMatchObject({
      status: 'retrying',
      errorCode: 'pairing_missing'
    })
    connector.stop()
    expect(connector.getSnapshot().status).toBe('stopped')

    h.emitState(readyState(pairing()))
    await flush()
    expect(h.saved).toHaveLength(0)
    expect(h.timers.size).toBe(0)
  })

  it('keeps the migrated token sentinel and registered device key when rebinding the same local host', async () => {
    const h = createHarness()
    const existing = localHostProfileFromPairing(
      pairing({ endpoint: 'ws://127.0.0.1:65535', deviceToken: 'migrated:device-1' }),
      123
    )
    h.setCatalog([toEntry(existing)])
    const connector = new LocalAutoConnector(h.deps)
    await connector.start()

    expect(h.saved).toHaveLength(1)
    expect(h.saved[0]).toMatchObject({
      id: ORCAM_LOCAL_HOST_ID,
      endpoint: 'ws://127.0.0.1:6768',
      deviceToken: 'migrated:device-1'
    })
    expect(h.saveOptions[0]).toEqual({ preserveDeviceKey: true })
    expect(h.connected[0]?.reason).toBe('pairing-updated')
    connector.stop()
  })

  it('reconciles native pairing and reconnects when auth is rejected without locking', async () => {
    const h = createHarness()
    const connector = new LocalAutoConnector(h.deps)
    await connector.start()
    connector.reportHostConnectionState('connected')
    expect(h.connected).toHaveLength(1)

    connector.reportHostConnectionState('auth-failed')
    expect(connector.getSnapshot()).toMatchObject({
      status: 'retrying',
      errorCode: 'auth_failed'
    })
    await runNextTimer(h.timers)
    await flush()
    await flush()

    expect(h.connected).toHaveLength(2)
    expect(h.connected[1]?.reason).toBe('reconnect')
    connector.stop()
  })

  it('re-reads the running host pairing on explicit reconnect', async () => {
    const h = createHarness()
    const connector = new LocalAutoConnector(h.deps)
    await connector.start()
    connector.reportHostConnectionState('connected')
    const next = pairing({
      endpoint: 'ws://127.0.0.1:6799',
      deviceToken: 'owner-token-2',
      runtimeId: 'runtime-2'
    })
    h.setState(readyState(next))

    await connector.reconcileAndReconnect()
    await flush()

    expect(h.saved).toHaveLength(2)
    expect(h.saved[1]).toMatchObject({
      endpoint: 'ws://127.0.0.1:6799',
      deviceToken: 'owner-token-2'
    })
    expect(h.saveOptions[1]).toEqual({ preserveDeviceKey: true })
    expect(h.connected).toHaveLength(2)
    expect(h.connected[1]?.reason).toBe('pairing-updated')
    connector.stop()
  })
})

describe('localHostProfileFromPairing', () => {
  it('builds the fixed local owner host profile', () => {
    const profile = localHostProfileFromPairing(pairing(), 777)
    expect(profile).toEqual({
      id: ORCAM_LOCAL_HOST_ID,
      name: getLocalHostTitle(),
      endpoint: 'ws://127.0.0.1:6768',
      directEndpointOrigin: 'manual',
      deviceToken: 'owner-token-1',
      publicKeyB64: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=',
      lastConnected: 777
    })
  })
})
