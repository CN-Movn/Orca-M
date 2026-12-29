import { BOT_AGENTS, type BotAgent } from '../../../../src/shared/bot-types'
import type { NewBotAgentChoices } from './new-bot-host-reads'

export type NewBotAgentGroups = {
  installed: BotAgent[]
  uninstalled: BotAgent[]
  unavailable: Partial<Record<BotAgent, string>>
}

/**
 * The picker always shows the same complete catalog: installed agents first, then every other
 * Orca-supported agent marked not installed, so installing three never hides the rest.
 */
function isMissingAgent(reason: string | undefined): boolean {
  return reason === 'not-installed' || reason === 'check-failed'
}

export function groupNewBotAgents(
  choices: NewBotAgentChoices | null,
  catalog: readonly BotAgent[] = BOT_AGENTS
): NewBotAgentGroups {
  catalog = catalog.filter((id) => ['codex', 'opencode', 'antigravity'].includes(id))
  const known = choices && !choices.failed ? choices.agents : []
  // orcad lists install-first agents in `agents` too; its `unavailable` map marks them not-installed.
  const installedSet = new Set<string>(
    known.filter((agent) => !isMissingAgent(choices?.unavailable?.[agent]))
  )
  return {
    installed: catalog.filter((agent) => installedSet.has(agent)),
    uninstalled: catalog.filter((agent) => !installedSet.has(agent)),
    unavailable: choices?.unavailable ?? {}
  }
}
