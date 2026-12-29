import {
  BOT_CREATED_STATUS_LABEL,
  isBotCreatedKickoff
} from '../../../src/shared/bot-created-kickoff'
import type { Translate } from '../i18n/mobile-i18n'

export function localizeAgentPromptText(text: string, t: Translate): string {
  const trimmed = text.trim()
  if (trimmed === BOT_CREATED_STATUS_LABEL || isBotCreatedKickoff(trimmed)) {
    return t('worktree.agentRowDisplay.gettingSetUp', 'Getting set up')
  }
  return text
}
