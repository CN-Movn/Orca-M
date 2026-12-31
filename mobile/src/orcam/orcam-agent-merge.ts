import { TUI_AGENT_DISPLAY_NAMES } from '../../../src/shared/agent-launch/catalog/tui-agent-display-names'
import { ORCAM_LOCAL_HOST_ID } from './local-mode-config'

export type OrcamInstallableAgentId = 'codex' | 'opencode' | 'antigravity'

export const ORCAM_INSTALLABLE_AGENT_IDS: readonly OrcamInstallableAgentId[] = [
  'codex',
  'opencode',
  'antigravity'
]

export const ORCAM_INSTALLABLE_AGENT_NAMES: Record<OrcamInstallableAgentId, string> = {
  codex: 'Codex',
  opencode: 'OpenCode',
  antigravity: 'Antigravity'
}

export type OrcamOrcadUpdate = {
  agent: string
  installedVersion?: string
  latestVersion?: string
  runnable?: boolean
}

/** What orcad reports: the single source of truth for installed agents and default selection. */
export type OrcamOrcadAgentSnapshot = {
  installed: readonly string[]
  defaultAgent: string | null
  updates: readonly OrcamOrcadUpdate[]
}

export type OrcamLocalHostHint = {
  phase?: string
  /** Only used to reflect installer progress/version for installable CLIs. */
  agents?: readonly {
    id: string
    updating?: boolean
    version?: string | null
  }[]
}

export type OrcamAgentRow = {
  id: string
  name: string
  installed: boolean
  isDefault: boolean
  installable: boolean
  installing: boolean
  updateAvailable: boolean
  updateRunnable: boolean
  installedVersion: string | null
  latestVersion: string | null
  accountPath: string
  source: 'orcad' | 'installable'
}

export type OrcamAgentAction =
  | { kind: 'none' }
  | { kind: 'set-default'; agent: string }
  | { kind: 'update'; agent: string }
  | { kind: 'install'; agent: OrcamInstallableAgentId }

export function orcamAgentDisplayName(id: string): string {
  if (id in ORCAM_INSTALLABLE_AGENT_NAMES) {
    return ORCAM_INSTALLABLE_AGENT_NAMES[id as OrcamInstallableAgentId]
  }
  return TUI_AGENT_DISPLAY_NAMES[id as keyof typeof TUI_AGENT_DISPLAY_NAMES] ?? id
}

export function orcamAccountsRoute(agentId?: string): string {
  const base = `/orcam-accounts?hostId=${encodeURIComponent(ORCAM_LOCAL_HOST_ID)}`
  return agentId ? `${base}&agent=${encodeURIComponent(agentId)}` : base
}

export function isOrcamInstallableAgent(id: string): id is OrcamInstallableAgentId {
  return (ORCAM_INSTALLABLE_AGENT_IDS as readonly string[]).includes(id)
}

/** Usage/account provider ids limited to the agents Orca-M ships and their quota providers. */
export function isOrcamAllowedProvider(provider: string): boolean {
  return (
    provider === 'codex' ||
    provider === 'opencode' ||
    provider === 'opencode-go' ||
    provider === 'deepseek' ||
    provider === 'antigravity'
  )
}

/**
 * Merges orcad's installed/default/update state with the thin PRoot installer catalog.
 * Installed agents always come from orcad; local host only adds in-flight install state.
 */
export function mergeOrcamAgents(args: {
  orcad: OrcamOrcadAgentSnapshot
  local?: OrcamLocalHostHint
}): OrcamAgentRow[] {
  const { orcad, local } = args
  const installed = new Set(orcad.installed)
  const updates = new Map(orcad.updates.map((update) => [update.agent, update]))
  const localAgents = new Map((local?.agents ?? []).map((agent) => [agent.id, agent]))
  const selected =
    orcad.defaultAgent &&
    installed.has(orcad.defaultAgent) &&
    isOrcamInstallableAgent(orcad.defaultAgent)
      ? orcad.defaultAgent
      : ORCAM_INSTALLABLE_AGENT_IDS.find((id) => installed.has(id))
  const ids = new Set<string>(ORCAM_INSTALLABLE_AGENT_IDS)
  const rows = [...ids].map((id): OrcamAgentRow => {
    const isInstalled = installed.has(id)
    const update = updates.get(id)
    const localAgent = localAgents.get(id)
    const installable = isOrcamInstallableAgent(id)
    return {
      id,
      name: orcamAgentDisplayName(id),
      installed: isInstalled,
      isDefault: isInstalled && selected === id,
      installable,
      installing: localAgent?.updating === true,
      updateAvailable: update !== undefined,
      updateRunnable: update?.runnable === true,
      installedVersion: update?.installedVersion ?? localAgent?.version ?? null,
      latestVersion: update?.latestVersion ?? null,
      accountPath: orcamAccountsRoute(id),
      source: isInstalled ? 'orcad' : 'installable'
    }
  })
  return rows.sort((left, right) => {
    if (left.isDefault !== right.isDefault) {
      return left.isDefault ? -1 : 1
    }
    if (left.installed !== right.installed) {
      return left.installed ? -1 : 1
    }
    const leftIndex = ORCAM_INSTALLABLE_AGENT_IDS.indexOf(left.id as OrcamInstallableAgentId)
    const rightIndex = ORCAM_INSTALLABLE_AGENT_IDS.indexOf(right.id as OrcamInstallableAgentId)
    if (leftIndex !== -1 || rightIndex !== -1) {
      return (
        (leftIndex === -1 ? Number.MAX_SAFE_INTEGER : leftIndex) -
        (rightIndex === -1 ? Number.MAX_SAFE_INTEGER : rightIndex)
      )
    }
    return left.name.localeCompare(right.name)
  })
}

/** Tapping a card: installed cards select the default agent; uninstalled cards do nothing. */
export function planAgentCardPress(row: OrcamAgentRow): OrcamAgentAction {
  if (!row.installed || row.isDefault) {
    return { kind: 'none' }
  }
  return { kind: 'set-default', agent: row.id }
}

/**
 * Primary trailing action: installed outdated CLIs use orcad's agentCliUpdate.run; missing
 * installable CLIs call the thin OrcaMLocalHost installer; otherwise the card itself is the action.
 */
export function planAgentPrimaryAction(row: OrcamAgentRow): OrcamAgentAction {
  if (!row.installed) {
    return row.installable
      ? { kind: 'install', agent: row.id as OrcamInstallableAgentId }
      : { kind: 'none' }
  }
  if (row.updateAvailable && row.updateRunnable) {
    return { kind: 'update', agent: row.id }
  }
  return { kind: 'none' }
}
