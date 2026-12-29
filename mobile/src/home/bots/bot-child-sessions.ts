import { chatPaneKey } from '../../../../src/shared/agent-session/view/chat-pane-address'
import type { RuntimeWorktreeAgentRow } from '../../../../src/shared/worktree/catalog/runtime-worktree-contracts'
import { agentStatusGroup, type AgentStatusGroup } from '../../agents/agent-list-rows'
import {
  agentDotState,
  agentRowTimeAt,
  type AgentDotState
} from '../../worktree/agent-lineage/agent-row-display'
import type { HomeAgentEntry, HostWorktreeInfo } from '../../worktree/catalog/home-worktree-info'
import type { Worktree } from '../../worktree/workspace-list/workspace-list-types'
import { botHomeWorktreeId } from '../../bots/core/host-bots-read'
import type { HomeBotRow } from './home-bot-rows'

export type BotChildSessionKind = 'main' | 'chat' | 'worker'

export type BotChildSession = {
  key: string
  kind: BotChildSessionKind
  title: string
  subtitle: string | null
  branch: string | null
  worktreeId: string
  paneKey: string | null
  agentType: string | null
  dotState: AgentDotState | null
  group: AgentStatusGroup | null
  unread: boolean
  activityAt: number
  /** True when the conversation lives in the bot's own home workspace (opens through Bot Home). */
  inBotHome: boolean
}

type BotRow = Extract<HomeBotRow, { kind: 'bot' }>
type BotBot = BotRow['bot']

function agentTitle(agent: RuntimeWorktreeAgentRow, fallback: string): string {
  return (
    agent.conversationName?.trim() ||
    agent.taskTitle?.trim() ||
    agent.displayName?.trim() ||
    agent.prompt?.trim().split('\n')[0]?.slice(0, 48) ||
    agent.agentType ||
    fallback
  )
}

function rowIsOtherBot(row: Worktree, botId: string): boolean {
  const owner = row.botOwner
  if (!owner || owner.released) {
    return false
  }
  return owner.botId !== botId
}

/** Worker workspaces a bot owns or dispatched beneath its home or a stamped/branch parent. */
export function collectBotWorkerRows(
  rows: readonly Worktree[],
  homeId: string,
  botId: string
): Worktree[] {
  const byId = new Map(rows.map((row) => [row.worktreeId, row]))
  const childrenByParent = new Map<string, Worktree[]>()
  for (const row of rows) {
    const parents = new Set<string>()
    if (row.parentWorktreeId) {
      parents.add(row.parentWorktreeId)
    }
    const lineageParent = row.workspaceLineage?.parentWorkspaceKey
    if (typeof lineageParent === 'string' && lineageParent.length > 0) {
      parents.add(lineageParent)
    }
    for (const parent of parents) {
      const list = childrenByParent.get(parent) ?? []
      list.push(row)
      childrenByParent.set(parent, list)
    }
  }
  const found = new Map<string, Worktree>()
  const queue: Worktree[] = []
  const enqueue = (row: Worktree | undefined) => {
    if (
      !row ||
      row.worktreeId === homeId ||
      row.isArchived === true ||
      rowIsOtherBot(row, botId) ||
      found.has(row.worktreeId)
    ) {
      return
    }
    found.set(row.worktreeId, row)
    queue.push(row)
  }
  // A bot-stamped worker includes top-level workspaces and ones parented under a chat/worker.
  for (const row of rows) {
    const owner = row.botOwner
    if (owner && !owner.released && owner.botId === botId) {
      enqueue(byId.get(row.worktreeId))
    }
  }
  // Direct children of the bot home, or of a stamped worker, belong to the bot unless another owns them.
  for (const child of childrenByParent.get(homeId) ?? []) {
    enqueue(child)
  }
  while (queue.length > 0) {
    const current = queue.shift()!
    for (const child of childrenByParent.get(current.worktreeId) ?? []) {
      enqueue(child)
    }
  }
  return [...found.values()]
}

function toSession(args: {
  key: string
  kind: BotChildSessionKind
  title: string
  branch: string | null
  worktreeId: string
  paneKey: string | null
  agent: RuntimeWorktreeAgentRow | null
  inBotHome: boolean
  now: number
  fallbackUnread?: boolean
}): BotChildSession {
  const { agent } = args
  const dotState = agent ? agentDotState(agent, args.now) : null
  const group = dotState ? agentStatusGroup(dotState) : null
  const verdict = agent?.activity?.listed === true ? agent.activity : null
  return {
    key: args.key,
    kind: args.kind,
    title: args.title,
    subtitle: null,
    branch: args.branch,
    worktreeId: args.worktreeId,
    paneKey: args.paneKey,
    agentType: agent?.agentType ?? null,
    dotState,
    group,
    unread: verdict ? verdict.unread : (args.fallbackUnread ?? false),
    activityAt: agent ? Math.max(agentRowTimeAt(agent), verdict?.sortAt ?? 0) : 0,
    inBotHome: args.inBotHome
  }
}

/**
 * A bot's main chat plus every sub-chat and worker workspace it dispatched, from live agent rows.
 * Main chat always leads; sub-chats/workers keep any live status so the Bots tab can show spinners.
 */
export function botChildSessions(
  row: BotRow,
  info: HostWorktreeInfo | undefined,
  now: number
): BotChildSession[] {
  if (!info) {
    return []
  }
  const homeId = botHomeWorktreeId(row.bot as Pick<BotBot, 'folderWorkspaceId'>)
  const entries = info.agents ?? []
  const byWorktree = new Map<string, HomeAgentEntry[]>()
  for (const entry of entries) {
    const list = byWorktree.get(entry.worktreeId) ?? []
    list.push(entry)
    byWorktree.set(entry.worktreeId, list)
  }
  const homeEntries = byWorktree.get(homeId) ?? []
  const mainPane = row.bot.chatSessionId ? chatPaneKey(row.bot.chatSessionId) : null
  const mainEntry =
    homeEntries.find((entry) => mainPane !== null && entry.agent.paneKey === mainPane) ??
    homeEntries.find((entry) => entry.bot?.id === row.bot.id && !entry.agent.parentPaneKey) ??
    homeEntries[0] ??
    null
  const sessions: BotChildSession[] = []
  const fallbackDot: AgentDotState | null =
    row.dot === 'working' ? 'working' : row.dot === 'permission' ? 'permission' : null
  if (mainEntry || mainPane) {
    const main = toSession({
      key: `${row.key}>main`,
      kind: 'main',
      title: mainEntry ? agentTitle(mainEntry.agent, 'Home Chat') : 'Home Chat',
      branch: null,
      worktreeId: homeId,
      paneKey: mainEntry?.agent.paneKey ?? mainPane,
      agent: mainEntry?.agent ?? null,
      inBotHome: true,
      now,
      fallbackUnread: row.unread
    })
    sessions.push({
      ...main,
      dotState: main.dotState ?? fallbackDot,
      group: main.group ?? (fallbackDot ? agentStatusGroup(fallbackDot) : null),
      unread: main.unread || row.unread
    })
  } else {
    sessions.push({
      key: `${row.key}>main`,
      kind: 'main',
      title: 'Home Chat',
      subtitle: null,
      branch: null,
      worktreeId: homeId,
      paneKey: null,
      agentType: null,
      dotState: fallbackDot,
      group: fallbackDot ? agentStatusGroup(fallbackDot) : null,
      unread: row.unread,
      activityAt: 0,
      inBotHome: true
    })
  }
  // Other agents/chats living in the bot's home workspace are its sub-chats.
  for (const entry of homeEntries) {
    if (mainEntry && entry.agent.paneKey === mainEntry.agent.paneKey) {
      continue
    }
    sessions.push(
      toSession({
        key: `${row.key}>chat:${entry.agent.paneKey}`,
        kind: entry.agent.parentPaneKey ? 'worker' : 'chat',
        title: agentTitle(entry.agent, 'Chat'),
        branch: null,
        worktreeId: homeId,
        paneKey: entry.agent.paneKey,
        agent: entry.agent,
        inBotHome: true,
        now
      })
    )
  }
  // Bot-dispatched worker workspaces and their agents.
  const workerRows = collectBotWorkerRows(info.rows ?? [], homeId, row.bot.id)
  for (const worker of workerRows) {
    const branch = worker.branch?.trim() || null
    const workerAgents = byWorktree.get(worker.worktreeId) ?? []
    if (workerAgents.length === 0) {
      sessions.push({
        key: `${row.key}>worker:${worker.worktreeId}`,
        kind: 'worker',
        title: worker.displayName?.trim() || branch || worker.worktreeId,
        subtitle: null,
        branch,
        worktreeId: worker.worktreeId,
        paneKey: null,
        agentType: null,
        dotState: null,
        group: null,
        unread: false,
        activityAt: worker.lastActivityAt ?? 0,
        inBotHome: false
      })
      continue
    }
    for (const entry of workerAgents) {
      sessions.push(
        toSession({
          key: `${row.key}>worker:${worker.worktreeId}:${entry.agent.paneKey}`,
          kind: 'worker',
          title: agentTitle(entry.agent, worker.displayName?.trim() || branch || 'Worker'),
          branch,
          worktreeId: worker.worktreeId,
          paneKey: entry.agent.paneKey,
          agent: entry.agent,
          inBotHome: false,
          now
        })
      )
    }
  }
  const rest = sessions.slice(1).sort((left, right) => {
    const leftRank = left.group === 'needs-you' ? 0 : left.group === 'working' ? 1 : 2
    const rightRank = right.group === 'needs-you' ? 0 : right.group === 'working' ? 1 : 2
    return leftRank - rightRank || right.activityAt - left.activityAt
  })
  return [sessions[0], ...rest].filter(
    (session): session is BotChildSession => session !== undefined
  )
}

export function hasRunningBotChild(sessions: readonly BotChildSession[]): boolean {
  return sessions.some((session) => session.group === 'working' || session.group === 'needs-you')
}
