import { requireOptionalNativeModule } from 'expo-modules-core'
import { DeviceEventEmitter, NativeModules } from 'react-native'
import { getLocalBrandConfig } from './local-mode-config'
import {
  isLocalAgentId,
  isRecord,
  normalizeCliInstallProgress,
  normalizeInstalledBinaries,
  normalizeLocalAgent,
  normalizeLocalAgentAuthSnapshot,
  normalizeLocalAgentLoginState,
  normalizeLocalAgents,
  normalizeLocalHostLogs,
  normalizeLocalHostState,
  ORCAM_LOCAL_HOST_CLI_INSTALL_PROGRESS_EVENT,
  ORCAM_LOCAL_HOST_DEFAULT_PROJECTS_ROOT,
  ORCAM_LOCAL_HOST_MODULE_NAME,
  ORCAM_LOCAL_HOST_STATE_EVENT,
  type LocalAgentAuthSnapshot,
  type LocalAgentId,
  type LocalAgentLoginState,
  type LocalHostCliInstallProgress,
  type LocalHostEnv,
  type LocalHostInstalledBinary,
  type LocalHostLogs,
  type LocalHostNativeAdapter,
  type LocalHostPhoneDirectory,
  type LocalHostPhoneDirectoryEntry,
  type LocalHostPhoneStorageAccess,
  type LocalHostState,
  type LocalHostStoragePaths
} from './local-host-contract'
import { createMockLocalHostAdapter } from './local-host-mock-adapter'

export * from './local-host-contract'
export * from './local-host-mock-adapter'

type EventSubscriptionLike = { remove?: () => void }

type NativeModuleLike = Record<string, unknown> & {
  addListener?: (eventName: string, listener: (payload: unknown) => void) => EventSubscriptionLike
}

function hasNativeMethods(candidate: unknown): candidate is NativeModuleLike {
  if (!isRecord(candidate)) {
    return false
  }
  return ['getState', 'ensureRuntimeAndStart', 'stopOrcad', 'restartOrcad', 'refreshAgents'].every(
    (method) => typeof candidate[method] === 'function'
  )
}

function clearSubscription(subscription: EventSubscriptionLike | undefined): void {
  subscription?.remove?.()
}

function subscribeModuleEvent(
  module: NativeModuleLike,
  eventName: string,
  listener: (payload: unknown) => void
): () => void {
  if (typeof module.addListener === 'function') {
    const subscription = module.addListener(eventName, listener)
    return () => clearSubscription(subscription)
  }
  const emitter = DeviceEventEmitter as
    | {
        addListener?: (event: string, cb: (payload: unknown) => void) => EventSubscriptionLike
      }
    | undefined
  const subscription = emitter?.addListener?.(eventName, listener)
  return () => clearSubscription(subscription)
}

export function createNativeLocalHostAdapter(module: NativeModuleLike): LocalHostNativeAdapter {
  const call = (method: string, ...args: unknown[]): Promise<unknown> | unknown => {
    const fn = module[method]
    if (typeof fn !== 'function') {
      return Promise.reject(new Error(`OrcaMLocalHost.${method} is unavailable`))
    }
    return fn.apply(module, args)
  }
  return {
    getState: () => call('getState'),
    ensureRuntimeAndStart: () => call('ensureRuntimeAndStart'),
    stopOrcad: () => call('stopOrcad'),
    restartOrcad: () => call('restartOrcad'),
    getLogs: () => call('getLogs'),
    refreshAgents: () => call('refreshAgents'),
    ...(typeof module.refreshNotification === 'function'
      ? { refreshNotification: () => call('refreshNotification') }
      : {}),
    installAgentBinary: (agentId) => call('installAgentBinary', agentId),
    uninstallAgentBinary: (agentId) => call('uninstallAgentBinary', agentId),
    getInstalledBinaries: () => call('getInstalledBinaries'),
    installOrUpdateAgent: (agentId) => call('installOrUpdateAgent', agentId),
    getStoragePaths: () => call('getStoragePaths'),
    getPhoneStorageAccess: () => call('getPhoneStorageAccess'),
    openPhoneStorageSettings: () => call('openPhoneStorageSettings'),
    listPhoneDirectories: (path) => call('listPhoneDirectories', path),
    createPhoneDirectory: (parentPath, name) => call('createPhoneDirectory', parentPath, name),
    deletePhoneDirectory: (path) => call('deletePhoneDirectory', path),
    readAgentAuth: () => call('readAgentAuth'),
    saveAgentCredential: (agentId, providerId, apiKey, baseUrl, name, defaultModel) =>
      call(
        'saveAgentCredential',
        agentId,
        providerId,
        apiKey,
        baseUrl ?? '',
        name ?? '',
        defaultModel ?? ''
      ),
    clearAgentCredential: (agentId, providerId) =>
      call('clearAgentCredential', agentId, providerId),
    logoutAgent: (agentId) => call('logoutAgent', agentId),
    startAgentLogin: (agentId) => call('startAgentLogin', agentId),
    submitAgentLoginCode: (agentId, flowId, code) =>
      call('submitAgentLoginCode', agentId, flowId, code),
    cancelAgentLogin: (agentId, flowId) => call('cancelAgentLogin', agentId, flowId),
    getAgentLoginState: (agentId, flowId) => call('getAgentLoginState', agentId, flowId),
    subscribe: (listener) => subscribeModuleEvent(module, ORCAM_LOCAL_HOST_STATE_EVENT, listener),
    subscribeCliInstallProgress: (listener) =>
      subscribeModuleEvent(module, ORCAM_LOCAL_HOST_CLI_INSTALL_PROGRESS_EVENT, listener)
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

function normalizePhoneStorageAccess(raw: unknown): LocalHostPhoneStorageAccess {
  if (!isRecord(raw)) {
    return { granted: true, root: '/sdcard', defaultPath: ORCAM_LOCAL_HOST_DEFAULT_PROJECTS_ROOT }
  }
  return {
    granted: raw.granted !== false,
    root: typeof raw.root === 'string' && raw.root.trim() ? raw.root.trim() : '/sdcard',
    defaultPath:
      typeof raw.defaultPath === 'string' && raw.defaultPath.trim()
        ? raw.defaultPath.trim()
        : ORCAM_LOCAL_HOST_DEFAULT_PROJECTS_ROOT
  }
}

function normalizePhoneDirectory(raw: unknown, fallbackPath: string): LocalHostPhoneDirectory {
  if (!isRecord(raw)) {
    return { path: fallbackPath, entries: [] }
  }
  const entries = Array.isArray(raw.entries)
    ? raw.entries.flatMap((entry): LocalHostPhoneDirectoryEntry[] => {
        if (!isRecord(entry) || typeof entry.name !== 'string') {
          return []
        }
        return [
          {
            name: entry.name,
            isDirectory: entry.isDirectory !== false,
            isGitRepo: entry.isGitRepo === true
          }
        ]
      })
    : []
  return {
    path: typeof raw.path === 'string' && raw.path.trim() ? raw.path.trim() : fallbackPath,
    entries,
    ...(typeof raw.isGitRepo === 'boolean' ? { isGitRepo: raw.isGitRepo } : {})
  }
}

function normalizeStoragePaths(raw: unknown): LocalHostStoragePaths {
  const fallback = getLocalBrandConfig().defaultProjectDir
  if (!isRecord(raw)) {
    return {
      defaultProjectsRoot: fallback,
      defaultProjectsDir: fallback,
      defaultProjectDir: fallback
    }
  }
  const paths: LocalHostStoragePaths = {
    defaultProjectsRoot: fallback,
    defaultProjectsDir: fallback,
    defaultProjectDir: fallback
  }
  for (const [key, value] of Object.entries(raw)) {
    if (typeof value === 'string') {
      paths[key] = value
    }
  }
  const root =
    (typeof raw.defaultProjectsRoot === 'string' && raw.defaultProjectsRoot.trim()) ||
    (typeof raw.defaultProjectsDir === 'string' && raw.defaultProjectsDir.trim()) ||
    (typeof raw.defaultProjectDir === 'string' && raw.defaultProjectDir.trim()) ||
    fallback
  paths.defaultProjectsRoot = root
  paths.defaultProjectsDir = paths.defaultProjectsDir?.trim() || root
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

  subscribeCliInstallProgress(
    listener: (progress: LocalHostCliInstallProgress) => void
  ): () => void {
    const subscribe = this.adapter.subscribeCliInstallProgress
    if (!subscribe) {
      return () => {}
    }
    return subscribe((raw) => {
      const progress = normalizeCliInstallProgress(raw)
      if (progress) {
        listener(progress)
      }
    })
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

  async getLogs(): Promise<LocalHostLogs> {
    return normalizeLocalHostLogs(await this.adapter.getLogs())
  }

  async refreshAgents(): Promise<LocalHostState> {
    const result = await this.adapter.refreshAgents()
    this.update(this.coerceStateResult(result, 'agents'))
    return this.state
  }

  async refreshNotification(): Promise<void> {
    await this.adapter.refreshNotification?.()
  }

  installAgentBinary(agentId: LocalAgentId): Promise<LocalHostState> {
    return this.runAgentMethod(agentId, () => this.adapter.installAgentBinary(agentId), 'agent')
  }

  uninstallAgentBinary(agentId: LocalAgentId): Promise<LocalHostState> {
    return this.runAgentMethod(agentId, () => this.adapter.uninstallAgentBinary(agentId), 'state')
  }

  installOrUpdateAgent(agentId: LocalAgentId): Promise<LocalHostState> {
    return this.runAgentMethod(agentId, () => this.adapter.installOrUpdateAgent(agentId), 'agent')
  }

  async getInstalledBinaries(): Promise<LocalHostInstalledBinary[]> {
    return normalizeInstalledBinaries(await this.adapter.getInstalledBinaries())
  }

  async readAgentAuth(): Promise<LocalAgentAuthSnapshot> {
    if (!this.adapter.readAgentAuth) {
      return { agents: {} }
    }
    return normalizeLocalAgentAuthSnapshot(await this.adapter.readAgentAuth())
  }

  async saveAgentCredential(
    agentId: LocalAgentId,
    providerId: string,
    apiKey: string,
    baseUrl?: string | null,
    name?: string | null,
    defaultModel?: string | null
  ): Promise<LocalAgentAuthSnapshot> {
    if (!this.adapter.saveAgentCredential) {
      throw new Error('Agent credential storage is unavailable')
    }
    return normalizeLocalAgentAuthSnapshot(
      await this.adapter.saveAgentCredential(
        agentId,
        providerId,
        apiKey,
        baseUrl ?? null,
        name ?? null,
        defaultModel ?? null
      )
    )
  }

  async clearAgentCredential(
    agentId: LocalAgentId,
    providerId: string
  ): Promise<LocalAgentAuthSnapshot> {
    if (!this.adapter.clearAgentCredential) {
      throw new Error('Agent credential storage is unavailable')
    }
    return normalizeLocalAgentAuthSnapshot(
      await this.adapter.clearAgentCredential(agentId, providerId)
    )
  }

  async logoutAgent(agentId: LocalAgentId): Promise<LocalAgentAuthSnapshot> {
    if (!this.adapter.logoutAgent) {
      throw new Error('Agent sign-out is unavailable')
    }
    return normalizeLocalAgentAuthSnapshot(await this.adapter.logoutAgent(agentId))
  }

  async startAgentLogin(agentId: LocalAgentId): Promise<LocalAgentLoginState> {
    if (!this.adapter.startAgentLogin) {
      throw new Error('Agent sign-in is unavailable')
    }
    return normalizeLocalAgentLoginState(await this.adapter.startAgentLogin(agentId))
  }

  async submitAgentLoginCode(
    agentId: LocalAgentId,
    flowId: string,
    code: string
  ): Promise<LocalAgentLoginState> {
    if (!this.adapter.submitAgentLoginCode) {
      throw new Error('Agent sign-in is unavailable')
    }
    return normalizeLocalAgentLoginState(
      await this.adapter.submitAgentLoginCode(agentId, flowId, code)
    )
  }

  async cancelAgentLogin(agentId: LocalAgentId, flowId: string): Promise<LocalAgentLoginState> {
    if (!this.adapter.cancelAgentLogin) {
      return { flowId, phase: 'idle', url: null, message: null, detail: null, diagnostic: null }
    }
    return normalizeLocalAgentLoginState(await this.adapter.cancelAgentLogin(agentId, flowId))
  }

  async getAgentLoginState(agentId: LocalAgentId, flowId: string): Promise<LocalAgentLoginState> {
    if (!this.adapter.getAgentLoginState) {
      return { flowId, phase: 'idle', url: null, message: null, detail: null, diagnostic: null }
    }
    return normalizeLocalAgentLoginState(await this.adapter.getAgentLoginState(agentId, flowId))
  }

  async getStoragePaths(): Promise<LocalHostStoragePaths> {
    return normalizeStoragePaths(await this.adapter.getStoragePaths())
  }

  async getPhoneStorageAccess(): Promise<LocalHostPhoneStorageAccess> {
    if (!this.adapter.getPhoneStorageAccess) {
      return normalizePhoneStorageAccess(null)
    }
    return normalizePhoneStorageAccess(await this.adapter.getPhoneStorageAccess())
  }

  async openPhoneStorageSettings(): Promise<void> {
    await this.adapter.openPhoneStorageSettings?.()
  }

  async listPhoneDirectories(path: string): Promise<LocalHostPhoneDirectory> {
    if (!this.adapter.listPhoneDirectories) {
      throw new Error('Phone storage browsing is unavailable')
    }
    return normalizePhoneDirectory(await this.adapter.listPhoneDirectories(path), path)
  }

  async createPhoneDirectory(
    parentPath: string,
    name: string
  ): Promise<{ path: string; name: string }> {
    if (!this.adapter.createPhoneDirectory) {
      throw new Error('Phone storage folder creation is unavailable')
    }
    const raw = await this.adapter.createPhoneDirectory(parentPath, name)
    if (isRecord(raw) && typeof raw.path === 'string' && typeof raw.name === 'string') {
      return { path: raw.path, name: raw.name }
    }
    return { path: `${parentPath.replace(/\/+$/, '')}/${name}`, name }
  }

  async deletePhoneDirectory(path: string): Promise<{ path: string; deleted: boolean }> {
    if (!this.adapter.deletePhoneDirectory) {
      throw new Error('Phone storage folder deletion is unavailable')
    }
    const raw = await this.adapter.deletePhoneDirectory(path)
    if (isRecord(raw) && typeof raw.path === 'string') {
      return { path: raw.path, deleted: raw.deleted === true }
    }
    return { path, deleted: true }
  }

  private async runAgentMethod(
    agentId: LocalAgentId,
    call: () => Promise<unknown> | unknown,
    kind: 'state' | 'agent'
  ): Promise<LocalHostState> {
    if (!isLocalAgentId(agentId)) {
      throw new Error(`Unknown local agent: ${String(agentId)}`)
    }
    const result = await call()
    if (result === undefined || result === null) {
      this.update(normalizeLocalHostState(await this.adapter.getState(), this.state))
    } else {
      this.update(this.coerceStateResult(result, kind))
    }
    return this.state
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
