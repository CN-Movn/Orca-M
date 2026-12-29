import AsyncStorage from '@react-native-async-storage/async-storage'
import { useSyncExternalStore } from 'react'

export const ORCAM_PREFERENCES_KEY = 'orca:orcam:preferences:v1'

/** Local preference snapshot. Host-owned settings stay on orcad; these cover phone-side/desktop-parity prefs. */
export type OrcamPreferences = {
  // General / editor / diff
  editorAutoSave: boolean
  editorFormatOnSave: boolean
  editorInsertFinalNewline: boolean
  editorLineEndings: 'auto' | 'lf' | 'crlf'
  editorLigatures: 'off' | 'auto' | 'on'
  editorKeybindings: 'default' | 'vim'
  editorWrapLines: boolean
  editorInlineGitBlame: boolean
  diffView: 'inline' | 'side-by-side'
  diffWrapLines: boolean
  confirmDeleteWorkspace: boolean
  confirmDeleteAutomation: boolean
  confirmDeleteChat: boolean
  confirmDeleteArtifact: boolean
  confirmRunningSession: boolean
  cliRegisterInProot: boolean
  proxyUrl: string
  proxyBypass: string
  nodeMirror: string

  // Agents
  keepScreenOn: boolean
  cliUpdatePolicy: 'off' | 'remind'

  // Bots
  botAskBeforeSwitchAgent: boolean
  botQueueFollowUps: boolean
  botDeleteFinishedWorkspaces: boolean

  // Workspace cleanup rules
  cleanupDeleteMerged: boolean
  cleanupDeleteUnchanged: boolean
  cleanupDeleteInactive: boolean
  cleanupInactiveDays: number
  cleanupDeleteFinishedBots: boolean
  cleanupKeepIgnoredFiles: boolean

  // Features
  experimentIdleSleepEnabled: boolean
  experimentIdleSleepMinutes: number
  experimentTerminalDiagnostics: boolean

  // Integrations
  integrationGithub: boolean
  integrationGitlab: boolean
  integrationBitbucket: boolean
  integrationAzureDevops: boolean
  integrationGitea: boolean
  integrationLinear: boolean
  integrationJira: boolean
  showTasksInTasks: boolean

  // Privacy / search / diagnostics
  telemetryEnabled: boolean
  sessionSearchEnabled: boolean
  sessionSearchOpenInSidebar: boolean
  diagnosticsReviewBeforeShare: boolean

  // Updates
  updateCheckPolicy: 'daily' | 'three-days' | 'weekly' | 'never'

  // Project settings hub local values
  projectDisplayName: string
  projectIconColor: string
  projectHideFromSidebar: boolean
  projectDefaultJiraProject: string
  projectEnvVars: string
  projectHooksSetupScript: string
  projectHooksArchiveScript: string
  projectHooksRunPolicy: 'ask' | 'run' | 'skip'
  projectHooksWait: boolean
  projectHooksSource: 'orca-yaml' | 'local' | 'both'
  projectCleanupMode: 'off' | 'global' | 'custom'
  projectWorktreeLocation: string
  projectFormatterCommand: string
  projectTrustMode: 'trust' | 'ask'
  projectMcpMode: 'inherit' | 'override' | 'off'
  projectSourceControlAi: boolean
  projectForkSync: boolean
  projectPrDraftByDefault: boolean
}

export const ORCAM_DEFAULT_PREFERENCES: OrcamPreferences = {
  editorAutoSave: true,
  editorFormatOnSave: false,
  editorInsertFinalNewline: true,
  editorLineEndings: 'auto',
  editorLigatures: 'auto',
  editorKeybindings: 'default',
  editorWrapLines: true,
  editorInlineGitBlame: true,
  diffView: 'inline',
  diffWrapLines: false,
  confirmDeleteWorkspace: true,
  confirmDeleteAutomation: true,
  confirmDeleteChat: true,
  confirmDeleteArtifact: true,
  confirmRunningSession: true,
  cliRegisterInProot: true,
  proxyUrl: '',
  proxyBypass: 'localhost,127.0.0.1,.internal',
  nodeMirror: '',
  keepScreenOn: false,
  cliUpdatePolicy: 'remind',
  botAskBeforeSwitchAgent: true,
  botQueueFollowUps: true,
  botDeleteFinishedWorkspaces: true,
  cleanupDeleteMerged: true,
  cleanupDeleteUnchanged: false,
  cleanupDeleteInactive: false,
  cleanupInactiveDays: 14,
  cleanupDeleteFinishedBots: true,
  cleanupKeepIgnoredFiles: false,
  experimentIdleSleepEnabled: false,
  experimentIdleSleepMinutes: 30,
  experimentTerminalDiagnostics: false,
  integrationGithub: true,
  integrationGitlab: true,
  integrationBitbucket: false,
  integrationAzureDevops: false,
  integrationGitea: false,
  integrationLinear: true,
  integrationJira: true,
  showTasksInTasks: true,
  telemetryEnabled: false,
  sessionSearchEnabled: true,
  sessionSearchOpenInSidebar: false,
  diagnosticsReviewBeforeShare: true,
  updateCheckPolicy: 'daily',
  projectDisplayName: 'Orca-M',
  projectIconColor: '',
  projectHideFromSidebar: false,
  projectDefaultJiraProject: '',
  projectEnvVars: '',
  projectHooksSetupScript: '',
  projectHooksArchiveScript: '',
  projectHooksRunPolicy: 'ask',
  projectHooksWait: true,
  projectHooksSource: 'both',
  projectCleanupMode: 'global',
  projectWorktreeLocation: '',
  projectFormatterCommand: '',
  projectTrustMode: 'trust',
  projectMcpMode: 'inherit',
  projectSourceControlAi: true,
  projectForkSync: true,
  projectPrDraftByDefault: false
}

let current: OrcamPreferences = { ...ORCAM_DEFAULT_PREFERENCES }
let hydrated = false
let hydration: Promise<void> | null = null
let writeChain: Promise<void> = Promise.resolve()
const listeners = new Set<() => void>()

function notify(): void {
  for (const listener of listeners) {
    listener()
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function sanitizePreferences(raw: unknown): OrcamPreferences {
  if (!isPlainObject(raw)) {
    return { ...ORCAM_DEFAULT_PREFERENCES }
  }
  const next = { ...ORCAM_DEFAULT_PREFERENCES } as Record<string, unknown>
  for (const key of Object.keys(ORCAM_DEFAULT_PREFERENCES)) {
    const value = raw[key]
    if (
      value !== undefined &&
      typeof value === typeof ORCAM_DEFAULT_PREFERENCES[key as keyof OrcamPreferences]
    ) {
      next[key] = value
    }
  }
  if (!['daily', 'three-days', 'weekly', 'never'].includes(String(next.updateCheckPolicy))) {
    next.updateCheckPolicy = 'daily'
  }
  if (next.cliUpdatePolicy !== 'off') {
    next.cliUpdatePolicy = 'remind'
  }
  return next as unknown as OrcamPreferences
}

export function hydrateOrcamPreferences(): Promise<void> {
  if (hydrated) {
    return Promise.resolve()
  }
  if (hydration) {
    return hydration
  }
  hydration = AsyncStorage.getItem(ORCAM_PREFERENCES_KEY)
    .then((raw) => {
      if (raw && !hydrated) {
        try {
          current = { ...sanitizePreferences(JSON.parse(raw)), ...beforeHydration }
        } catch {
          current = { ...ORCAM_DEFAULT_PREFERENCES }
        }
        notify()
      }
    })
    .catch(() => undefined)
    .finally(() => {
      hydrated = true
    })
  return hydration
}

const beforeHydration: Partial<OrcamPreferences> = {}
void hydrateOrcamPreferences()

export function getOrcamPreferencesSnapshot(): OrcamPreferences {
  return current
}

export function subscribeOrcamPreferences(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function getOrcamPreference<K extends keyof OrcamPreferences>(key: K): OrcamPreferences[K] {
  return current[key]
}

export function setOrcamPreference<K extends keyof OrcamPreferences>(
  key: K,
  value: OrcamPreferences[K]
): void {
  if (!hydrated) {
    beforeHydration[key] = value
  }
  if (hydrated && current[key] === value) {
    return
  }
  const next = { ...current, [key]: value }
  current = next
  notify()
  writeChain = writeChain
    .then(() => hydrateOrcamPreferences())
    .then(() =>
      AsyncStorage.setItem(ORCAM_PREFERENCES_KEY, JSON.stringify(current)).catch(() => undefined)
    )
}

export function useOrcamPreference<K extends keyof OrcamPreferences>(key: K): OrcamPreferences[K] {
  return useSyncExternalStore(
    subscribeOrcamPreferences,
    () => current[key],
    () => current[key]
  )
}

/** Test seam: reset the in-memory store without touching AsyncStorage. */
export function resetOrcamPreferencesForTests(next?: Partial<OrcamPreferences>): void {
  hydrated = true
  hydration = Promise.resolve()
  current = { ...ORCAM_DEFAULT_PREFERENCES, ...next }
  notify()
}
