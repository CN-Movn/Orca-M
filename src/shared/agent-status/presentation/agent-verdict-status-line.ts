import {
  agentMainAgentVerdict,
  agentVerdictDisplayMark,
  type AgentMainAgentVerdictSource
} from '../lifecycle/agent-main-agent-verdict'
import type { AgentStatusEntry } from '../contracts/agent-status-types'
import { isProgramStatusRow } from '../../program-status/program-status-row'

type VerdictLineSource = AgentMainAgentVerdictSource &
  Partial<
    Pick<AgentStatusEntry, 'lastAssistantMessage' | 'agentType' | 'programStatus' | 'observation'>
  >

export type AgentVerdictStatusLabels = {
  failed?: string
  failedWithMessage?: (message: string) => string
  interrupted?: string
  interruptedByUser?: string
  unconfirmed?: string
}

/** Replace previews with the verdict: user Stop, interruption by a newer request, or crash failure. */
export function agentVerdictStatusLine(
  entry: VerdictLineSource,
  labels?: AgentVerdictStatusLabels
): string | null {
  switch (agentVerdictDisplayMark(entry)) {
    case 'failed':
      return failedLine(entry, labels)
    case 'interrupted':
      return agentMainAgentVerdict(entry) === 'cancellation'
        ? (labels?.interruptedByUser ?? 'Interrupted by user')
        : (labels?.interrupted ?? 'Interrupted')
    case 'unconfirmed':
      return labels?.unconfirmed ?? 'Couldn’t confirm'
    case null:
      return null
  }
}

// Only program errors are reliable one-line failure summaries; agent replies may be unrelated prose.
function failedLine(entry: VerdictLineSource, labels?: AgentVerdictStatusLabels): string {
  const failed = labels?.failed ?? 'Failed'
  if (!isProgramStatusRow(entry)) {
    return failed
  }
  const message = entry.lastAssistantMessage?.trim() || entry.programStatus?.message
  if (!message) {
    return failed
  }
  return labels?.failedWithMessage ? labels.failedWithMessage(message) : `Failed: ${message}`
}
