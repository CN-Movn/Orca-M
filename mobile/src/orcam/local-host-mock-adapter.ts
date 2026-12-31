import { createMockAgentAuth } from './local-host-mock-auth'
import { getLocalBrandConfig } from './local-mode-config'
import {
  createDefaultLocalAgents,
  INITIAL_LOCAL_HOST_STATE,
  isLocalAgentId,
  ORCAM_LOCAL_HOST_DEFAULT_PROJECTS_ROOT,
  type LocalAgentId,
  type LocalAgentInfo,
  type LocalHostCliInstallProgress,
  type LocalHostEnv,
  type LocalHostInstalledBinary,
  type LocalHostLogs,
  type LocalHostNativeAdapter,
  type LocalHostPairingInfo,
  type LocalHostState,
  type LocalHostStoragePaths
} from './local-host-contract'

type LocalEnvKey =
  | 'EXPO_PUBLIC_ORCAM_LOCAL_DIRECT'
  | 'EXPO_PUBLIC_ORCAM_LOCAL_ENDPOINT'
  | 'EXPO_PUBLIC_ORCAM_LOCAL_DEVICE_TOKEN'
  | 'EXPO_PUBLIC_ORCAM_LOCAL_PUBLIC_KEY'
  | 'EXPO_PUBLIC_ORCAM_LOCAL_RUNTIME_ID'
  | 'EXPO_PUBLIC_ORCAM_LOCAL_PAIRING_URL'

// Read literal process.env keys so Metro inlines EXPO_PUBLIC_* values in release bundles.
function readLocalEnv(key: LocalEnvKey, env?: LocalHostEnv): string | undefined {
  if (env) {
    return env[key]
  }
  switch (key) {
    case 'EXPO_PUBLIC_ORCAM_LOCAL_DIRECT':
      return process.env.EXPO_PUBLIC_ORCAM_LOCAL_DIRECT
    case 'EXPO_PUBLIC_ORCAM_LOCAL_ENDPOINT':
      return process.env.EXPO_PUBLIC_ORCAM_LOCAL_ENDPOINT
    case 'EXPO_PUBLIC_ORCAM_LOCAL_DEVICE_TOKEN':
      return process.env.EXPO_PUBLIC_ORCAM_LOCAL_DEVICE_TOKEN
    case 'EXPO_PUBLIC_ORCAM_LOCAL_PUBLIC_KEY':
      return process.env.EXPO_PUBLIC_ORCAM_LOCAL_PUBLIC_KEY
    case 'EXPO_PUBLIC_ORCAM_LOCAL_RUNTIME_ID':
      return process.env.EXPO_PUBLIC_ORCAM_LOCAL_RUNTIME_ID
    case 'EXPO_PUBLIC_ORCAM_LOCAL_PAIRING_URL':
      return process.env.EXPO_PUBLIC_ORCAM_LOCAL_PAIRING_URL
  }
}

export type MockLocalHostAdapterOptions = {
  /** Instant transitions for tests; otherwise simulated install/start delays run. */
  instant?: boolean
  /** Start already ready against a local endpoint (dev direct mode). */
  directReady?: boolean
  endpoint?: string
  deviceToken?: string
  publicKeyB64?: string
  runtimeId?: string
  pairingUrl?: string
  port?: number
  rotatePortOnRestart?: boolean
  installStepMs?: number
  startDelayMs?: number
  agentUpdateMs?: number
  initialAgents?: LocalAgentInfo[]
  env?: LocalHostEnv
}

const DEV_PUBLIC_KEY_B64 = 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA='
const DEV_RUNTIME_ID = 'orcam-local-dev-runtime'

const AGENT_BINARY_PATHS: Record<LocalAgentId, string> = {
  opencode: '/usr/local/bin/opencode',
  codex: '/usr/local/bin/codex',
  antigravity: '/usr/local/bin/agy'
}

function defaultAgents(): LocalAgentInfo[] {
  return createDefaultLocalAgents().map((agent) => {
    if (agent.id === 'opencode') {
      return {
        ...agent,
        installed: true,
        version: '0.6.0',
        signedIn: true,
        accountSummary: 'Local workspace'
      }
    }
    if (agent.id === 'codex') {
      return { ...agent, installed: true, version: '0.42.0' }
    }
    return agent
  })
}

export function isDirectLocalDebugConfigured(env?: LocalHostEnv): boolean {
  const direct = readLocalEnv('EXPO_PUBLIC_ORCAM_LOCAL_DIRECT', env)
  if (direct !== undefined && ['1', 'true', 'yes', 'on'].includes(direct.trim().toLowerCase())) {
    return true
  }
  return readLocalEnv('EXPO_PUBLIC_ORCAM_LOCAL_ENDPOINT', env) !== undefined
}

export function createMockLocalHostAdapter(
  options: MockLocalHostAdapterOptions = {}
): LocalHostNativeAdapter {
  const instant = options.instant === true
  const installStepMs = instant ? 0 : (options.installStepMs ?? 90)
  const startDelayMs = instant ? 0 : (options.startDelayMs ?? 160)
  const agentUpdateMs = instant ? 0 : (options.agentUpdateMs ?? 350)
  const endpoint =
    options.endpoint ??
    readLocalEnv('EXPO_PUBLIC_ORCAM_LOCAL_ENDPOINT', options.env) ??
    `ws://127.0.0.1:${options.port ?? 6768}`
  const deviceToken =
    options.deviceToken ??
    readLocalEnv('EXPO_PUBLIC_ORCAM_LOCAL_DEVICE_TOKEN', options.env) ??
    'orcam-local-dev-token'
  const publicKeyB64 =
    options.publicKeyB64 ??
    readLocalEnv('EXPO_PUBLIC_ORCAM_LOCAL_PUBLIC_KEY', options.env) ??
    DEV_PUBLIC_KEY_B64
  const runtimeId =
    options.runtimeId ??
    readLocalEnv('EXPO_PUBLIC_ORCAM_LOCAL_RUNTIME_ID', options.env) ??
    DEV_RUNTIME_ID
  const pairingUrl =
    options.pairingUrl ??
    readLocalEnv('EXPO_PUBLIC_ORCAM_LOCAL_PAIRING_URL', options.env) ??
    'orca://pair?local=1'
  const directReady = options.directReady ?? isDirectLocalDebugConfigured(options.env)
  const rotatePort = options.rotatePortOnRestart === true
  let port = options.port ?? 6768
  let version = 1
  const listeners = new Set<(state: unknown) => void>()
  const progressListeners = new Set<(progress: unknown) => void>()
  let state: LocalHostState = {
    ...INITIAL_LOCAL_HOST_STATE,
    phase: directReady ? 'ready' : 'uninitialized',
    progress: directReady ? 1 : null,
    runtimeVersion: directReady ? '0.1.0-dev' : null,
    rootfsReady: directReady,
    orcadReady: directReady,
    orcadPid: directReady ? 4100 : null,
    pairing: directReady ? { endpoint, deviceToken, publicKeyB64, runtimeId, pairingUrl } : null,
    agents: options.initialAgents ?? defaultAgents(),
    defaultProjectsRoot:
      getLocalBrandConfig().defaultProjectDir ?? ORCAM_LOCAL_HOST_DEFAULT_PROJECTS_ROOT,
    updatedAtMs: Date.now()
  }
  let ensuring: Promise<LocalHostState> | null = null
  let agentUpdate: Promise<LocalHostState> | null = null
  const agentAuth = createMockAgentAuth()
  const snapshot = (): LocalHostState => ({
    ...state,
    pairing: state.pairing ? { ...state.pairing } : null,
    cliInstall: state.cliInstall ? { ...state.cliInstall } : null,
    agents: state.agents.map((agent) => ({ ...agent }))
  })
  const notifyProgress = (previous: LocalHostCliInstallProgress | null): void => {
    const current = state.cliInstall
    if (!current || JSON.stringify(previous) === JSON.stringify(current)) {
      return
    }
    const payload = { ...current }
    for (const listener of progressListeners) {
      listener(payload)
    }
  }
  const publish = (patch: Partial<LocalHostState>): LocalHostState => {
    const previousCli = state.cliInstall ? { ...state.cliInstall } : null
    state = { ...state, ...patch, updatedAtMs: Date.now() }
    const next = snapshot()
    for (const listener of listeners) {
      listener(next)
    }
    notifyProgress(previousCli)
    return next
  }
  const wait = (ms: number): Promise<void> =>
    instant || ms <= 0 ? Promise.resolve() : new Promise((resolve) => setTimeout(resolve, ms))
  const currentPairing = (): LocalHostPairingInfo => ({
    endpoint: `ws://127.0.0.1:${port}`,
    deviceToken,
    publicKeyB64,
    runtimeId,
    pairingUrl
  })
  const waitIfEnsuring = async (): Promise<void> => {
    if (ensuring) {
      await ensuring.catch(() => undefined)
    }
  }

  const start = async (): Promise<LocalHostState> => {
    if (state.phase === 'ready' && state.pairing) {
      return snapshot()
    }
    publish({
      phase: 'installing_runtime',
      progress: 0,
      message: 'Preparing local runtime',
      errorCode: null,
      errorMessage: null,
      rootfsReady: false,
      orcadReady: false,
      orcadPid: null,
      pairing: null,
      cliInstall: null
    })
    const steps = 4
    for (let step = 1; step <= steps; step += 1) {
      await wait(installStepMs)
      publish({ progress: step / steps, message: `Installing runtime files (${step}/${steps})` })
    }
    publish({
      phase: 'starting_orcad',
      progress: null,
      message: 'Starting local engine',
      rootfsReady: true,
      runtimeVersion: `0.1.${version}-dev`,
      orcadReady: false
    })
    await wait(startDelayMs)
    publish({
      phase: 'ready',
      progress: 1,
      message: null,
      pairing: currentPairing(),
      rootfsReady: true,
      orcadReady: true,
      orcadPid: 4100 + version
    })
    return snapshot()
  }

  const ensureRuntimeAndStart = (): Promise<LocalHostState> => {
    if (ensuring) {
      return ensuring
    }
    ensuring = start().finally(() => {
      ensuring = null
    })
    return ensuring
  }

  const refreshAgents = async (): Promise<LocalHostState> => {
    await waitIfEnsuring()
    return publish({ agents: state.agents.map((agent) => ({ ...agent })) })
  }

  const installAgentBinary = (agentId: LocalAgentId): Promise<LocalHostState> => {
    if (!isLocalAgentId(agentId)) {
      return Promise.reject(new Error(`Unknown local agent: ${String(agentId)}`))
    }
    if (agentUpdate) {
      return agentUpdate
    }
    const target = state.agents.find((agent) => agent.id === agentId)
    if (!target || target.updating) {
      return Promise.resolve(snapshot())
    }
    publish({
      cliInstall: {
        agentId,
        phase: 'resolving',
        progress: 0,
        message: `Resolving ${agentId} binary`,
        errorCode: null
      },
      agents: state.agents.map((agent) =>
        agent.id === agentId ? { ...agent, updating: true } : agent
      )
    })
    agentUpdate = (async (): Promise<LocalHostState> => {
      await wait(agentUpdateMs / 3)
      publish({
        cliInstall: {
          agentId,
          phase: 'downloading',
          progress: 0.5,
          message: `Installing ${agentId} binary`,
          errorCode: null
        }
      })
      await wait(agentUpdateMs / 3)
      const current = state.agents.find((agent) => agent.id === agentId)
      if (!current) {
        return snapshot()
      }
      const currentVersion = current.version ? Number.parseFloat(current.version) : null
      const nextVersion =
        currentVersion !== null && Number.isFinite(currentVersion)
          ? (currentVersion + 0.1).toFixed(1)
          : '1.0.0'
      const next = publish({
        cliInstall: {
          agentId,
          phase: 'done',
          progress: 1,
          message: `${agentId} binary installed`,
          errorCode: null
        },
        agents: state.agents.map((agent) =>
          agent.id === agentId
            ? {
                ...agent,
                installed: true,
                version: nextVersion,
                signedIn: agent.signedIn ?? true,
                updating: false
              }
            : agent
        )
      })
      await wait(agentUpdateMs / 3)
      return next
    })().finally(() => {
      agentUpdate = null
    })
    return agentUpdate
  }

  const installOrUpdateAgent = (agentId: LocalAgentId): Promise<LocalHostState> =>
    installAgentBinary(agentId)

  const uninstallAgentBinary = (agentId: LocalAgentId): Promise<LocalHostState> => {
    if (!isLocalAgentId(agentId)) {
      return Promise.reject(new Error(`Unknown local agent: ${String(agentId)}`))
    }
    if (agentUpdate) {
      return agentUpdate
    }
    publish({
      cliInstall: {
        agentId,
        phase: 'installing',
        progress: 0.5,
        message: `Removing ${agentId} binary`,
        errorCode: null
      },
      agents: state.agents.map((agent) =>
        agent.id === agentId ? { ...agent, updating: true } : agent
      )
    })
    agentUpdate = (async (): Promise<LocalHostState> => {
      await wait(agentUpdateMs)
      return publish({
        cliInstall: {
          agentId,
          phase: 'done',
          progress: 1,
          message: `${agentId} binary removed`,
          errorCode: null
        },
        agents: state.agents.map((agent) =>
          agent.id === agentId
            ? { ...agent, installed: false, version: null, updating: false }
            : agent
        )
      })
    })().finally(() => {
      agentUpdate = null
    })
    return agentUpdate
  }

  return {
    peekState: snapshot,
    getState: () => snapshot(),
    ensureRuntimeAndStart,
    stopOrcad: async (): Promise<LocalHostState> => {
      await waitIfEnsuring()
      if (state.phase === 'uninitialized') {
        return snapshot()
      }
      publish({ phase: 'stopping', message: 'Stopping local engine', progress: null })
      await wait(startDelayMs)
      return publish({
        phase: 'uninitialized',
        progress: null,
        message: null,
        pairing: null,
        orcadReady: false,
        orcadPid: null,
        cliInstall: null
      })
    },
    restartOrcad: async (): Promise<LocalHostState> => {
      await waitIfEnsuring()
      publish({ phase: 'stopping', message: 'Restarting local engine', progress: null })
      await wait(startDelayMs)
      version += 1
      if (rotatePort) {
        port += 1
      }
      publish({
        phase: 'starting_orcad',
        message: 'Starting local engine',
        rootfsReady: true,
        orcadReady: false,
        orcadPid: null,
        pairing: null
      })
      await wait(startDelayMs)
      return publish({
        phase: 'ready',
        progress: 1,
        message: null,
        pairing: currentPairing(),
        orcadReady: true,
        orcadPid: 4100 + version,
        runtimeVersion: `0.1.${version}-dev`
      })
    },
    getLogs: (): LocalHostLogs => ({
      orcadLog: '[mock] orcad ready',
      orcadLogPath: '/data/user/0/com.movn.orcam/files/orcam-local-host/logs/orcad.log',
      logsDir: '/data/user/0/com.movn.orcam/files/orcam-local-host/logs'
    }),
    refreshAgents,
    refreshNotification: () => Promise.resolve(true),
    installAgentBinary,
    uninstallAgentBinary,
    getInstalledBinaries: (): LocalHostInstalledBinary[] =>
      state.agents.map((agent) => ({
        id: agent.id,
        installed: agent.installed,
        path: AGENT_BINARY_PATHS[agent.id],
        version: agent.version
      })),
    installOrUpdateAgent,
    getStoragePaths: (): LocalHostStoragePaths => ({
      filesDir: '/data/user/0/com.movn.orcam/files',
      privateDataDir: '/data/user/0/com.movn.orcam/files/orcam-local-host',
      runtimeDir: '/data/user/0/com.movn.orcam/files/orcam-local-host/orcad-runtime-slots',
      rootfsDir: '/data/user/0/com.movn.orcam/files/orcam-local-host/rootfs-slots',
      orcadDataDir: '/data/user/0/com.movn.orcam/files/orcam-local-host/orcad-data',
      logsDir: '/data/user/0/com.movn.orcam/files/orcam-local-host/logs',
      defaultProjectsRoot: getLocalBrandConfig().defaultProjectDir,
      defaultProjectsDir: getLocalBrandConfig().defaultProjectDir,
      defaultProjectDir: getLocalBrandConfig().defaultProjectDir
    }),
    getPhoneStorageAccess: () => ({
      granted: true,
      root: '/sdcard',
      defaultPath: '/sdcard/Download'
    }),
    openPhoneStorageSettings: () => Promise.resolve(),
    listPhoneDirectories: (path: string) => {
      const normalized = path.replace(/\/+$/, '') || '/sdcard'
      const known: Record<string, { name: string; isDirectory: boolean; isGitRepo: boolean }[]> = {
        '/sdcard': [
          { name: 'Download', isDirectory: true, isGitRepo: false },
          { name: 'Documents', isDirectory: true, isGitRepo: false }
        ],
        '/sdcard/Download': [],
        '/sdcard/Documents': []
      }
      return Promise.resolve({
        path: normalized,
        entries: known[normalized] ?? [],
        isGitRepo: false
      })
    },
    createPhoneDirectory: (parentPath: string, name: string) =>
      Promise.resolve({ path: `${parentPath.replace(/\/+$/, '')}/${name}`, name }),
    deletePhoneDirectory: (path: string) => Promise.resolve({ path, deleted: true }),
    ...agentAuth,
    subscribe: (listener) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    subscribeCliInstallProgress: (listener) => {
      progressListeners.add(listener)
      return () => {
        progressListeners.delete(listener)
      }
    }
  }
}
