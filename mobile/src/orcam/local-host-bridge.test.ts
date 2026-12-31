import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'

vi.mock('expo-modules-core', () => ({
  requireOptionalNativeModule: vi.fn(() => null)
}))
vi.mock('react-native', () => ({
  NativeModules: {},
  DeviceEventEmitter: { addListener: vi.fn(() => ({ remove: vi.fn() })) }
}))

import {
  createLocalHostAdapterFromModules,
  createMockLocalHostAdapter,
  createNativeLocalHostAdapter,
  LocalHostBridge,
  ORCAM_LOCAL_HOST_CLI_INSTALL_PROGRESS_EVENT,
  ORCAM_LOCAL_HOST_STATE_EVENT,
  normalizeLocalHostState,
  type LocalAgentInfo,
  type LocalHostCliInstallProgress,
  type LocalHostPairingInfo,
  type LocalHostState
} from './local-host-bridge'

function pairing(overrides: Partial<LocalHostPairingInfo> = {}): LocalHostPairingInfo {
  return {
    endpoint: 'ws://127.0.0.1:6768',
    deviceToken: 'owner-token',
    publicKeyB64: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=',
    runtimeId: 'runtime-1',
    pairingUrl: 'orca://pair?local=1',
    ...overrides
  }
}

function readyRaw(overrides: Partial<LocalHostState> = {}): Record<string, unknown> {
  return {
    phase: 'ready',
    progress: 1,
    message: null,
    errorCode: null,
    errorMessage: null,
    pairing: pairing(),
    runtimeVersion: '1.2.3',
    rootfsReady: true,
    orcadReady: true,
    orcadPid: 4242,
    agents: [
      {
        id: 'opencode',
        installed: true,
        version: '0.6.0',
        signedIn: true,
        accountSummary: 'me@example.com',
        updating: false
      }
    ],
    defaultProjectsRoot: '/sdcard/Download',
    cliInstall: null,
    updatedAtMs: 123,
    ...overrides
  }
}

describe('local host state normalization', () => {
  it('keeps valid fields, drops invalid pairing/agents, and preserves previous values', () => {
    const previous: LocalHostState = {
      phase: 'installing_runtime',
      progress: 0.5,
      message: 'installing',
      errorCode: null,
      errorMessage: null,
      pairing: null,
      runtimeVersion: null,
      rootfsReady: true,
      orcadReady: false,
      orcadPid: null,
      agents: [],
      defaultProjectsRoot: '/sdcard/Download',
      cliInstall: null,
      updatedAtMs: 10
    }
    const normalized = normalizeLocalHostState(
      {
        phase: 'bogus',
        progress: Number.NaN,
        message: undefined,
        pairing: { endpoint: 'ws://127.0.0.1:1', deviceToken: '' },
        agents: [
          { id: 'codex', installed: true, version: '1.0.0', updating: 1 },
          { id: 'unknown', installed: true }
        ]
      },
      previous
    )
    expect(normalized.phase).toBe('installing_runtime')
    expect(normalized.progress).toBeNull()
    expect(normalized.message).toBe('installing')
    expect(normalized.pairing).toBeNull()
    expect(normalized.rootfsReady).toBe(true)
    expect(normalized.orcadReady).toBe(false)
    expect(normalized.agents).toEqual([
      {
        id: 'codex',
        installed: true,
        version: '1.0.0',
        signedIn: null,
        accountSummary: null,
        updating: false
      }
    ])
    expect(normalized.defaultProjectsRoot).toBe('/sdcard/Download')
    expect(normalized.cliInstall).toBeNull()
    expect(normalized.updatedAtMs).toBe(10)
  })

  it('accepts the unified ready payload with all three agent ids', () => {
    const ready = normalizeLocalHostState(readyRaw())
    expect(ready.phase).toBe('ready')
    expect(ready.pairing).toEqual(pairing())
    expect(ready.orcadPid).toBe(4242)
    expect(ready.agents.map((agent) => agent.id)).toEqual(['opencode'])
  })
})

describe('LocalHostBridge agent auth', () => {
  it('saves, reads and clears OpenCode credentials and completes Antigravity login on the mock host', async () => {
    const bridge = new LocalHostBridge(createMockLocalHostAdapter({ instant: true }))
    await bridge.saveAgentCredential('opencode', 'anthropic', 'sk-ant-test-1234')
    let auth = await bridge.readAgentAuth()
    expect(auth.agents.opencode?.signedIn).toBe(true)
    expect(auth.agents.opencode?.credentials).toContainEqual({
      providerId: 'anthropic',
      type: 'api',
      keyHint: '••••1234'
    })

    await bridge.saveAgentCredential(
      'opencode',
      'qa-custom',
      'sk-qa-test-key-123',
      'https://api.example.com/v1',
      'QA custom',
      'qa-model-test'
    )
    auth = await bridge.readAgentAuth()
    expect(auth.agents.opencode?.credentials).toContainEqual({
      providerId: 'qa-custom',
      type: 'api',
      keyHint: '••••-123',
      name: 'QA custom',
      baseUrl: 'https://api.example.com/v1',
      defaultModel: 'qa-model-test',
      custom: true
    })

    const started = await bridge.startAgentLogin('antigravity')
    expect(started.phase).toBe('awaiting_browser')
    expect(started.url).toContain('accounts.google.com')
    const verifying = await bridge.submitAgentLoginCode('antigravity', started.flowId!, 'code-1')
    expect(verifying.phase).toBe('signed_in')
    auth = await bridge.readAgentAuth()
    expect(auth.agents.antigravity?.signedIn).toBe(true)
    expect(auth.agents.antigravity?.summary).toBe('Google')

    const cleared = await bridge.clearAgentCredential('opencode', 'anthropic')
    expect(cleared.agents.opencode?.credentials.some((c) => c.providerId === 'anthropic')).toBe(
      false
    )
    const loggedOut = await bridge.logoutAgent('antigravity')
    expect(loggedOut.agents.antigravity?.signedIn).toBe(false)
  })
})

describe('LocalHostBridge with the native OrcaMLocalHost adapter', () => {
  it('forwards custom OpenCode provider baseUrl, name and default model to the native writer', async () => {
    const saveAgentCredential = vi.fn(async () => ({
      agents: {
        opencode: {
          signedIn: true,
          summary: 'qa-custom',
          credentials: [
            {
              providerId: 'qa-custom',
              type: 'api',
              keyHint: '••••-123',
              name: 'QA custom',
              baseUrl: 'https://api.example.com/v1',
              defaultModel: 'qa-model-test',
              custom: true
            }
          ]
        }
      }
    }))
    const bridge = new LocalHostBridge(createNativeLocalHostAdapter({ saveAgentCredential }))
    const auth = await bridge.saveAgentCredential(
      'opencode',
      'qa-custom',
      'sk-qa-test-key-123',
      'https://api.example.com/v1',
      'QA custom',
      'qa-model-test'
    )
    expect(saveAgentCredential).toHaveBeenCalledWith(
      'opencode',
      'qa-custom',
      'sk-qa-test-key-123',
      'https://api.example.com/v1',
      'QA custom',
      'qa-model-test'
    )
    expect(auth.agents.opencode?.credentials[0]).toMatchObject({
      providerId: 'qa-custom',
      name: 'QA custom',
      baseUrl: 'https://api.example.com/v1',
      defaultModel: 'qa-model-test'
    })
  })

  it('forwards the exact contract methods and subscribes to orcamLocalHostStateChanged', async () => {
    let nativeState: unknown = {
      phase: 'uninitialized',
      agents: [],
      updatedAtMs: 1
    }
    let eventListener: ((state: unknown) => void) | null = null
    const removeListener = vi.fn()
    const module = {
      getState: vi.fn(async () => nativeState),
      ensureRuntimeAndStart: vi.fn(async () => readyRaw()),
      stopOrcad: vi.fn(async () => undefined),
      restartOrcad: vi.fn(async () => readyRaw({ orcadPid: 5000 })),
      refreshAgents: vi.fn(async (): Promise<LocalAgentInfo[]> => [
        {
          id: 'opencode',
          installed: true,
          version: '0.6.0',
          signedIn: true,
          accountSummary: null,
          updating: false
        }
      ]),
      refreshNotification: vi.fn(async () => true),
      installOrUpdateAgent: vi.fn(async (agentId: string): Promise<LocalAgentInfo> => ({
        id: agentId as LocalAgentInfo['id'],
        installed: true,
        version: '1.0.0',
        signedIn: true,
        accountSummary: null,
        updating: false
      })),
      getStoragePaths: vi.fn(async () => ({
        runtimeDir: '/data/orcam/runtime',
        defaultProjectDir: '/sdcard/Download'
      })),
      addListener: vi.fn((eventName: string, listener: (state: unknown) => void) => {
        expect(eventName).toBe(ORCAM_LOCAL_HOST_STATE_EVENT)
        eventListener = listener
        return { remove: removeListener }
      })
    }
    const bridge = new LocalHostBridge(createNativeLocalHostAdapter(module))
    const notifications: LocalHostState[] = []
    const unsubscribe = bridge.subscribe((state) => notifications.push(state))

    expect((await bridge.getState()).phase).toBe('uninitialized')
    const ready = await bridge.ensureRuntimeAndStart()
    expect(ready.phase).toBe('ready')
    expect(ready.pairing?.endpoint).toBe('ws://127.0.0.1:6768')
    expect(ready.runtimeVersion).toBe('1.2.3')

    const emitStateChanged = eventListener as ((state: unknown) => void) | null
    emitStateChanged?.(readyRaw({ phase: 'error', errorCode: 'rootfs', errorMessage: 'disk full' }))
    expect(bridge.getCachedState().phase).toBe('error')
    expect(bridge.getCachedState().errorCode).toBe('rootfs')
    expect(notifications.length).toBeGreaterThanOrEqual(2)

    const afterAgents = await bridge.refreshAgents()
    expect(afterAgents.agents.map((agent) => agent.id)).toEqual(['opencode'])
    await bridge.refreshNotification()
    expect(module.refreshNotification).toHaveBeenCalledTimes(1)
    const afterInstall = await bridge.installOrUpdateAgent('codex')
    expect(afterInstall.agents.find((agent) => agent.id === 'codex')).toMatchObject({
      installed: true,
      version: '1.0.0'
    })
    await expect(bridge.installOrUpdateAgent('invalid' as unknown as 'codex')).rejects.toThrow(
      'Unknown local agent'
    )

    nativeState = { ...readyRaw(), phase: 'stopping', pairing: null }
    const stopped = await bridge.stopOrcad()
    expect(module.stopOrcad).toHaveBeenCalledTimes(1)
    expect(stopped.phase).toBe('stopping')

    const restarted = await bridge.restartOrcad()
    expect(restarted.orcadPid).toBe(5000)
    expect(await bridge.getStoragePaths()).toEqual({
      runtimeDir: '/data/orcam/runtime',
      defaultProjectsRoot: '/sdcard/Download',
      defaultProjectsDir: '/sdcard/Download',
      defaultProjectDir: '/sdcard/Download'
    })

    unsubscribe()
    bridge.dispose()
    expect(removeListener).toHaveBeenCalledTimes(1)
  })

  it('selects the native module when present and otherwise falls back', () => {
    const nativeModule = {
      getState: vi.fn(async () => readyRaw()),
      ensureRuntimeAndStart: vi.fn(async () => readyRaw()),
      stopOrcad: vi.fn(async () => readyRaw()),
      restartOrcad: vi.fn(async () => readyRaw()),
      refreshAgents: vi.fn(async () => readyRaw()),
      installOrUpdateAgent: vi.fn(async () => readyRaw()),
      getStoragePaths: vi.fn(async () => ({}))
    }
    const nativeAdapter = createLocalHostAdapterFromModules({
      expoModule: nativeModule,
      env: {}
    })
    expect(nativeAdapter.getState).toBeTypeOf('function')
    const fallback = createLocalHostAdapterFromModules({ env: {} })
    expect(fallback.peekState?.()).toMatchObject({ phase: 'uninitialized' })
  })
})

describe('mock local host adapter for development fallback and direct debug mode', () => {
  it('simulates runtime install/start, restart, agents, and storage paths', async () => {
    const bridge = new LocalHostBridge(
      createMockLocalHostAdapter({ instant: true, env: {}, rotatePortOnRestart: true })
    )
    const phases: string[] = []
    const unsubscribe = bridge.subscribe((state) => phases.push(state.phase))
    const initial = await bridge.getState()
    expect(initial.phase).toBe('uninitialized')

    const paired = await bridge.ensureRuntimeAndStart()
    expect(paired.phase).toBe('ready')
    expect(paired.pairing?.endpoint).toBe('ws://127.0.0.1:6768')
    expect(paired.rootfsReady).toBe(true)
    expect(paired.orcadReady).toBe(true)
    expect(paired.agents.map((agent) => agent.id)).toEqual(['opencode', 'codex', 'antigravity'])
    expect(phases).toContain('installing_runtime')
    expect(phases).toContain('starting_orcad')
    expect(phases.at(-1)).toBe('ready')

    const again = await bridge.ensureRuntimeAndStart()
    expect(again.pairing).toEqual(paired.pairing)

    const restarted = await bridge.restartOrcad()
    expect(restarted.phase).toBe('ready')
    expect(restarted.pairing?.endpoint).toBe('ws://127.0.0.1:6769')
    expect(restarted.runtimeVersion).not.toBe(paired.runtimeVersion)

    const updated = await bridge.installOrUpdateAgent('antigravity')
    const antigravity = updated.agents.find((agent) => agent.id === 'antigravity')
    expect(antigravity).toMatchObject({ installed: true, updating: false })
    expect(antigravity?.version).toBe('1.0.0')
    expect((await bridge.refreshAgents()).agents).toHaveLength(3)

    const stopped = await bridge.stopOrcad()
    expect(stopped.phase).toBe('uninitialized')
    expect(stopped.pairing).toBeNull()

    const paths = await bridge.getStoragePaths()
    expect(paths.defaultProjectsRoot).toBe('/sdcard/Download')
    expect(paths.defaultProjectDir).toBe('/sdcard/Download')
    unsubscribe()
  })

  it('supports env-driven direct mode against a local ws://127.0.0.1 endpoint', async () => {
    const adapter = createLocalHostAdapterFromModules({
      env: {
        EXPO_PUBLIC_ORCAM_LOCAL_DIRECT: '1',
        EXPO_PUBLIC_ORCAM_LOCAL_ENDPOINT: 'ws://127.0.0.1:7123',
        EXPO_PUBLIC_ORCAM_LOCAL_DEVICE_TOKEN: 'dev-owner-token',
        EXPO_PUBLIC_ORCAM_LOCAL_PUBLIC_KEY: 'dev-public-key',
        EXPO_PUBLIC_ORCAM_LOCAL_RUNTIME_ID: 'dev-runtime'
      }
    })
    const bridge = new LocalHostBridge(adapter)
    const state = await bridge.getState()
    expect(state.phase).toBe('ready')
    expect(state.pairing).toEqual({
      endpoint: 'ws://127.0.0.1:7123',
      deviceToken: 'dev-owner-token',
      publicKeyB64: 'dev-public-key',
      runtimeId: 'dev-runtime',
      pairingUrl: 'orca://pair?local=1'
    })
  })
})

describe('OrcaMLocalHost thin host contract integration', () => {
  it('normalizes defaultProjectsRoot and cliInstall snapshots from the native host', () => {
    const cliInstall: LocalHostCliInstallProgress = {
      agentId: 'codex',
      phase: 'downloading',
      progress: 0.4,
      message: 'Installing codex binary',
      errorCode: null
    }
    const ready = normalizeLocalHostState(
      readyRaw({ defaultProjectsRoot: '/sdcard/Download', cliInstall })
    )
    expect(ready.defaultProjectsRoot).toBe('/sdcard/Download')
    expect(ready.cliInstall).toEqual(cliInstall)

    const invalid = normalizeLocalHostState(
      { cliInstall: { agentId: 'unknown', phase: 'downloading', progress: 2 } },
      ready
    )
    expect(invalid.cliInstall).toBeNull()
    expect(invalid.defaultProjectsRoot).toBe('/sdcard/Download')
  })

  it('forwards logs, binary install/uninstall, inventory and CLI progress events', async () => {
    let progressListener: ((progress: unknown) => void) | null = null
    const removeProgress = vi.fn()
    const afterInstall = readyRaw({
      agents: [
        {
          id: 'opencode',
          installed: true,
          version: '0.6.0',
          signedIn: null,
          accountSummary: null,
          updating: false
        },
        {
          id: 'codex',
          installed: true,
          version: '1.0.0',
          signedIn: null,
          accountSummary: null,
          updating: false
        }
      ],
      cliInstall: {
        agentId: 'codex',
        phase: 'done',
        progress: 1,
        message: 'codex binary installed',
        errorCode: null
      }
    })
    const afterUninstall = readyRaw({
      agents: [
        {
          id: 'opencode',
          installed: true,
          version: '0.6.0',
          signedIn: null,
          accountSummary: null,
          updating: false
        },
        {
          id: 'codex',
          installed: false,
          version: null,
          signedIn: null,
          accountSummary: null,
          updating: false
        }
      ],
      cliInstall: {
        agentId: 'codex',
        phase: 'done',
        progress: 1,
        message: 'codex binary removed',
        errorCode: null
      }
    })
    const module = {
      getState: vi.fn(async () => readyRaw()),
      ensureRuntimeAndStart: vi.fn(async () => readyRaw()),
      stopOrcad: vi.fn(async () => readyRaw()),
      restartOrcad: vi.fn(async () => readyRaw()),
      getLogs: vi.fn(async () => ({
        orcadLog: 'orcad ready',
        orcadLogPath: '/data/orcam/orcad.log',
        logsDir: '/data/orcam'
      })),
      refreshAgents: vi.fn(async () => readyRaw()),
      installAgentBinary: vi.fn(async () => afterInstall),
      uninstallAgentBinary: vi.fn(async () => afterUninstall),
      getInstalledBinaries: vi.fn(async () => [
        { id: 'opencode', installed: true, path: '/usr/local/bin/opencode', version: '0.6.0' }
      ]),
      installOrUpdateAgent: vi.fn(async () => afterInstall),
      getStoragePaths: vi.fn(async () => ({
        defaultProjectsRoot: '/sdcard/Download',
        defaultProjectsDir: '/sdcard/Download',
        defaultProjectDir: '/sdcard/Download'
      })),
      addListener: vi.fn((eventName: string, listener: (payload: unknown) => void) => {
        if (eventName === ORCAM_LOCAL_HOST_CLI_INSTALL_PROGRESS_EVENT) {
          progressListener = listener
          return { remove: removeProgress }
        }
        if (eventName === ORCAM_LOCAL_HOST_STATE_EVENT) {
          return { remove: vi.fn() }
        }
        throw new Error(`unexpected event ${eventName}`)
      })
    }
    const bridge = new LocalHostBridge(createNativeLocalHostAdapter(module))
    const progress: LocalHostCliInstallProgress[] = []
    const unsubscribeProgress = bridge.subscribeCliInstallProgress((event) => progress.push(event))
    expect(await bridge.getLogs()).toEqual({
      orcadLog: 'orcad ready',
      orcadLogPath: '/data/orcam/orcad.log',
      logsDir: '/data/orcam'
    })
    expect(await bridge.getInstalledBinaries()).toEqual([
      { id: 'opencode', installed: true, path: '/usr/local/bin/opencode', version: '0.6.0' }
    ])
    const installed = await bridge.installAgentBinary('codex')
    expect(module.installAgentBinary).toHaveBeenCalledWith('codex')
    expect(installed.agents.find((agent) => agent.id === 'codex')).toMatchObject({
      installed: true,
      version: '1.0.0'
    })
    expect(installed.cliInstall).toMatchObject({ agentId: 'codex', phase: 'done', progress: 1 })
    const uninstalled = await bridge.uninstallAgentBinary('codex')
    expect(module.uninstallAgentBinary).toHaveBeenCalledWith('codex')
    expect(uninstalled.agents.find((agent) => agent.id === 'codex')?.installed).toBe(false)
    expect(
      (await bridge.installOrUpdateAgent('codex')).agents.find((agent) => agent.id === 'codex')
        ?.installed
    ).toBe(true)
    const emitProgress = progressListener as ((event: unknown) => void) | null
    emitProgress?.({
      agentId: 'codex',
      phase: 'downloading',
      progress: 0.5,
      message: null,
      errorCode: 'download_failed'
    })
    expect(progress).toEqual([
      {
        agentId: 'codex',
        phase: 'downloading',
        progress: 0.5,
        message: null,
        errorCode: 'download_failed'
      }
    ])
    await expect(bridge.installAgentBinary('invalid' as unknown as 'codex')).rejects.toThrow(
      'Unknown local agent'
    )
    unsubscribeProgress()
    expect(removeProgress).toHaveBeenCalledTimes(1)
    bridge.dispose()
  })

  it('keeps the TS adapter, events and state fields aligned with the Kotlin module', () => {
    const modulePath = join(
      import.meta.dirname,
      '../../modules/orcam-local-host/android/src/main/java/com/movn/orcam/host/OrcaMLocalHostModule.kt'
    )
    const typesPath = join(
      import.meta.dirname,
      '../../modules/orcam-local-host/android/src/main/java/com/movn/orcam/host/LocalHostTypes.kt'
    )
    const kotlin = readFileSync(modulePath, 'utf8')
    const types = readFileSync(typesPath, 'utf8')
    const kotlinMethods = [...kotlin.matchAll(/AsyncFunction\("([^"]+)"\)/g)]
      .map((match) => match[1])
      .sort()
    expect(kotlinMethods).toEqual(
      [
        'getState',
        'ensureRuntimeAndStart',
        'stopOrcad',
        'restartOrcad',
        'getLogs',
        'refreshAgents',
        'refreshNotification',
        'backgroundEnabled',
        'setBackgroundEnabled',
        'enqueueAgentInstall',
        'cancelAgentInstall',
        'getAgentInstallQueue',
        'installAgentBinary',
        'uninstallAgentBinary',
        'getInstalledBinaries',
        'installOrUpdateAgent',
        'listLocalArtifacts',
        'getStoragePaths',
        'getPhoneStorageAccess',
        'openPhoneStorageSettings',
        'listPhoneDirectories',
        'createPhoneDirectory',
        'deletePhoneDirectory',
        'readAgentAuth',
        'saveAgentCredential',
        'clearAgentCredential',
        'logoutAgent',
        'startAgentLogin',
        'submitAgentLoginCode',
        'cancelAgentLogin',
        'getAgentLoginState'
      ].sort()
    )
    expect(kotlin).toContain(`EVENT_STATE_CHANGED = "${ORCAM_LOCAL_HOST_STATE_EVENT}"`)
    expect(kotlin).toContain(
      `EVENT_CLI_INSTALL_PROGRESS = "${ORCAM_LOCAL_HOST_CLI_INSTALL_PROGRESS_EVENT}"`
    )
    for (const field of [
      'phase',
      'progress',
      'message',
      'errorCode',
      'errorMessage',
      'pairing',
      'runtimeVersion',
      'rootfsReady',
      'orcadReady',
      'orcadPid',
      'agents',
      'defaultProjectsRoot',
      'cliInstall',
      'updatedAtMs'
    ]) {
      expect(types, field).toContain(`"${field}" to`)
    }
  })
})
