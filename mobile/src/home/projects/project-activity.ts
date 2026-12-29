import type { RuntimeWorktreeAgentRow } from '../../../../src/shared/worktree/catalog/runtime-worktree-contracts'
import { agentStatusGroup, type AgentStatusGroup } from '../../agents/agent-list-rows'
import {
  agentDotState,
  agentRowTimeAt,
  type AgentDotState
} from '../../worktree/agent-lineage/agent-row-display'
import type { HomeAgentEntry, HostWorktreeInfo } from '../../worktree/catalog/home-worktree-info'

export type ProjectWorktreeActivity = {
  worktreeId: string
  group: AgentStatusGroup
  dotState: AgentDotState
  agentTypes: readonly string[]
  count: number
  updatedAt: number
}

const GROUP_PRIORITY: Record<AgentStatusGroup, number> = {
  'needs-you': 0,
  working: 1,
  failed: 2,
  done: 3,
  idle: 4
}

const ACTIVE_GROUPS = new Set<AgentStatusGroup>(['needs-you', 'working'])

export function groupLiveEntries(
  entries: readonly HomeAgentEntry[]
): Map<string, HomeAgentEntry[]> {
  const byWorktree = new Map<string, HomeAgentEntry[]>()
  for (const entry of entries) {
    const list = byWorktree.get(entry.worktreeId) ?? []
    list.push(entry)
    byWorktree.set(entry.worktreeId, list)
  }
  return byWorktree
}

/** Each worktree's live rollup from the same agent facts the Activity tab reads. */
export function projectWorktreeActivities(
  info: HostWorktreeInfo | undefined,
  now: number
): Map<string, ProjectWorktreeActivity> {
  const activities = new Map<string, ProjectWorktreeActivity>()
  for (const [worktreeId, entries] of groupLiveEntries(info?.agents ?? [])) {
    let best: { group: AgentStatusGroup; dotState: AgentDotState; at: number } | null = null
    let updatedAt = 0
    for (const { agent } of entries) {
      const dotState = agentDotState(agent, now)
      const group = agentStatusGroup(dotState)
      updatedAt = Math.max(updatedAt, agentRowTimeAt(agent))
      if (
        !best ||
        GROUP_PRIORITY[group] < GROUP_PRIORITY[best.group] ||
        (GROUP_PRIORITY[group] === GROUP_PRIORITY[best.group] && agentRowTimeAt(agent) > best.at)
      ) {
        best = { group, dotState, at: agentRowTimeAt(agent) }
      }
    }
    if (!best) {
      continue
    }
    const activeTypes = entries
      .filter(({ agent }) => ACTIVE_GROUPS.has(agentStatusGroup(agentDotState(agent, now))))
      .map(({ agent }) => agent.agentType ?? '')
      .filter(Boolean)
    const allTypes = entries.map(({ agent }) => agent.agentType ?? '').filter(Boolean)
    const agentTypes = [...new Set(activeTypes.length > 0 ? activeTypes : allTypes)]
    activities.set(worktreeId, {
      worktreeId,
      group: best.group,
      dotState: best.dotState,
      agentTypes,
      count: entries.length,
      updatedAt
    })
  }
  return activities
}

export type ProjectSpinnerGlyph = {
  status: 'working' | 'monitoring' | 'permission' | 'failed' | 'done' | 'inactive' | 'unconfirmed'
  workingMode?: 'monitoring'
}

export function projectSpinnerGlyph(activity: ProjectWorktreeActivity): ProjectSpinnerGlyph {
  if (activity.group === 'needs-you') {
    return { status: 'permission' }
  }
  if (activity.dotState === 'monitoring' || activity.dotState === 'working') {
    return {
      status: activity.dotState === 'monitoring' ? 'monitoring' : 'working',
      ...(activity.dotState === 'monitoring' ? { workingMode: 'monitoring' as const } : {})
    }
  }
  if (activity.group === 'working') {
    return { status: 'working' }
  }
  if (activity.group === 'failed') {
    return { status: 'failed' }
  }
  if (activity.group === 'done') {
    return { status: 'done' }
  }
  if (activity.dotState === 'unconfirmed' || activity.dotState === 'unverifiable') {
    return { status: 'unconfirmed' }
  }
  return { status: 'inactive' }
}

export function agentTypeForIcon(agent: RuntimeWorktreeAgentRow): string {
  return agent.agentType ?? 'unknown'
}
