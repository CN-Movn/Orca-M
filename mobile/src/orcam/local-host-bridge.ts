import { requireOptionalNativeModule } from 'expo-modules-core'
import { DeviceEventEmitter, NativeModules } from 'react-native'
import { getLocalBrandConfig } from './local-mode-config'
import {
  isLocalAgentId,
  isRecord,
  ORCAM_LOCAL_HOST_MODULE_NAME,
  ORCAM_LOCAL_HOST_STATE_EVENT,
  normalizeLocalAgent,
  normalizeLocalAgents,
  normalizeLocalHostState,
  type LocalAgentId,
  type LocalHostEnv,
  type LocalHostNativeAdapter,
  type LocalHostState,
  type LocalHostStoragePaths
} from './local-host-contract'
import { createMockLocalHostAdapter } from './local-host-mock-adapter'

export * from './local-host-contract'
export * from './local-host-mock-adapter'

type NativeModuleLike = Record<string, unknown> & {
  addListener?: (eventName: string, listener: (payload: unknown) => void) => { remove?: () => void }
}

function hasNativeMethods(candidate: unknown): candidate is NativeModuleLike {
  if (!isRecord(candidate)) {
    return false
  }
  return ['getState', 'ensureRuntimeAndStart', 'stopOrcad', 'restartOrcad', 'refreshAgents'].every(
    (method) => typeof candidate[method] === 'function'
  )
}

function clearSubscription(subscription: { remove?: () => void } | undefined): void {
  subscription?.remove?.()
}

export function createNativeLocalHostAdapter(module: NativeModuleLike): LocalHostNativeAdapter {
  const call = (method: string, ...args: unknown[]): Promise<unknown> | unknown => {
    const fn = module[method]
    if (typeof fn !== 'function') {
      return Promise.reject(new Error(`OrcaMLocalHost.${method} is unavailable`))
    }
    return fn.apply(module, args)
  }
  const subscribe = (listener: (state: unknown) => void): (() => void) => {
    if (typeof module.addListener === 'function') {
      const subscription = module.addListener(ORCAM_LOCAL_HOST_STATE_EVENT, listener)
      return () => clearSubscription(subscription)
    }
    const emitter = DeviceEventEmitter as
      | { addListener?: (event: string, cb: (payload: unknown) => void) => { remove?: () => void } }
      | undefined
    const subscription = emitter?.addListener?.(ORCAM_LOCAL_HOST_STATE_EVENT, listener)
    return () => clearSubscription(subscription)
  }
  return {
    getState: () => call('getState'),
    ensureRuntimeAndStart: () => call('ensureRuntimeAndStart'),
    stopOrcad: () => call('stopOrcad'),
    restartOrcad: () => call('restartOrcad'),
    refreshAgents: () => call('refreshAgents'),
    installOrUpdateAgent: (agentId) => call('installOrUpdateAgent', agentId),
    getStoragePaths: () => call('getStoragePaths'),
    subscribe
  }
}

export function createLocalHostAdapterFromModules(args: {
  expoModule?: unknown
  classicModule?: unknown
  env?: LocalHostEnv
}): LocalHostNativeAdapter {
  if (hasNativeMethods(args.expoModule) || hasNativeMethods(args.classicModule)) {
    return createNativeLocalHostAdapter(
      (hasNativeMethods(args.expoModule) ? args.expoModule : args.classicModule) as NativeModuleLike
    )
  }
  return createMockLocalHostAdapter({ env: args.env })
}

export function resolveLocalHostAdapter(env?: LocalHostEnv): LocalHostNativeAdapter {
  let expoModule: unknown = null
  try {
    expoModule = requireOptionalNativeModule(ORCAM_LOCAL_HOST_MODULE_NAME)
  } catch {
    expoModule = null
  }
  const nativeModules = NativeModules as Record<string, unknown> | undefined
  return createLocalHostAdapterFromModules({
    expoModule,
    classicModule: nativeModules?.[ORCAM_LOCAL_HOST_MODULE_NAME],
    env
  })
}

function normalizeStoragePaths(raw: unknown): LocalHostStoragePaths {
  const fallback = getLocalBrandConfig().defaultProjectDir
  if (!isRecord(raw)) {
    return { defaultProjectsRoot: fallback, defaultProjectDir: fallback }
  }
  const paths: LocalHostStoragePaths = {
    defaultProjectsRoot: fallback,
    defaultProjectDir: fallback
  }
  for (const [key, value] of Object.entries(raw)) {
    if (typeof value === 'string') {
      paths[key] = value
    }
  }
  const root =
    (typeof raw.defaultProjectsRoot === 'string' && raw.defaultProjectsRoot.trim()) ||
    (typeof raw.defaultProjectDir === 'string' && raw.defaultProjectDir.trim()) ||
    fallback
  paths.defaultProjectsRoot = root
  paths.defaultProjectDir = paths.defaultProjectDir?.trim() || root
  return paths
}

function isAgentLike(raw: unknown): boolean {
  return isRecord(raw) && isLocalAgentId(raw.id) && 'installed' in raw
}

export class LocalHostBridge {
  private state: LocalHostState
  private readonly listeners = new Set<(state: LocalHostState) => void>()
  private readonly unsubscribeAdapter: () => void

  constructor(private readonly adapter: LocalHostNativeAdapter) {
    const peek = adapter.peekState?.()
    this.state = normalizeLocalHostState(peek ?? {})
    this.unsubscribeAdapter = adapter.subscribe((raw) => {
      this.update(normalizeLocalHostState(raw, this.state))
    })
  }

  getCachedState(): LocalHostState {
    return this.state
  }

  subscribe(listener: (state: LocalHostState) => void): () => void {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  dispose(): void {
    this.unsubscribeAdapter()
    this.listeners.clear()
  }

  async getState(): Promise<LocalHostState> {
    const raw = await this.adapter.getState()
    this.update(normalizeLocalHostState(raw, this.state))
    return this.state
  }

  ensureRuntimeAndStart(): Promise<LocalHostState> {
    return this.runStateMethod(() => this.adapter.ensureRuntimeAndStart())
  }

  stopOrcad(): Promise<LocalHostState> {
    return this.runStateMethod(() => this.adapter.stopOrcad())
  }

  restartOrcad(): Promise<LocalHostState> {
    return this.runStateMethod(() => this.adapter.restartOrcad())
  }

  async refreshAgents(): Promise<LocalHostState> {
    const result = await this.adapter.refreshAgents()
    this.update(this.coerceStateResult(result, 'agents'))
    return this.state
  }

  async installOrUpdateAgent(agentId: LocalAgentId): Promise<LocalHostState> {
    if (!isLocalAgentId(agentId)) {
      throw new Error(`Unknown local agent: ${String(agentId)}`)
    }
    const result = await this.adapter.installOrUpdateAgent(agentId)
    this.update(this.coerceStateResult(result, 'agent'))
    return this.state
  }

  async getStoragePaths(): Promise<LocalHostStoragePaths> {
    return normalizeStoragePaths(await this.adapter.getStoragePaths())
  }

  private async runStateMethod(call: () => Promise<unknown> | unknown): Promise<LocalHostState> {
    const result = await call()
    const next =
      result === undefined || result === null
        ? normalizeLocalHostState(await this.adapter.getState(), this.state)
        : this.coerceStateResult(result, 'state')
    this.update(next)
    return this.state
  }

  private coerceStateResult(result: unknown, kind: 'state' | 'agents' | 'agent'): LocalHostState {
    if (kind === 'agents' && Array.isArray(result)) {
      return { ...this.state, agents: normalizeLocalAgents(result), updatedAtMs: Date.now() }
    }
    if (kind === 'agent' && isAgentLike(result)) {
      const agent = normalizeLocalAgent(result)
      if (agent) {
        const exists = this.state.agents.some((item) => item.id === agent.id)
        const agents = exists
          ? this.state.agents.map((item) => (item.id === agent.id ? agent : item))
          : [...this.state.agents, agent]
        return { ...this.state, agents, updatedAtMs: Date.now() }
      }
    }
    if (isRecord(result) && !('phase' in result) && 'agents' in result) {
      return { ...this.state, agents: normalizeLocalAgents(result.agents), updatedAtMs: Date.now() }
    }
    return normalizeLocalHostState(result, this.state)
  }

  private update(next: LocalHostState): void {
    if (sameLocalHostState(this.state, next)) {
      return
    }
    this.state = next
    for (const listener of this.listeners) {
      listener(next)
    }
  }
}

function sameLocalHostState(left: LocalHostState, right: LocalHostState): boolean {
  return JSON.stringify(left) === JSON.stringify(right)
}

let defaultBridge: LocalHostBridge | null = null

export function getLocalHostBridge(): LocalHostBridge {
  if (!defaultBridge) {
    defaultBridge = new LocalHostBridge(resolveLocalHostAdapter())
  }
  return defaultBridge
}

export function resetLocalHostBridgeForTests(adapter?: LocalHostNativeAdapter): void {
  defaultBridge?.dispose()
  defaultBridge = adapter ? new LocalHostBridge(adapter) : null
}
