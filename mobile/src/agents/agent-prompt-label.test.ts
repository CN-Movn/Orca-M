import { describe, expect, it } from 'vitest'
import {
  BOT_CREATED_KICKOFF,
  BOT_CREATED_STATUS_LABEL
} from '../../../src/shared/bot-created-kickoff'
import type { Translate } from '../i18n/mobile-i18n'
import { localizeAgentPromptText } from './agent-prompt-label'
import { agentListPreview } from './agent-list-row-text'

const zhT: Translate = (key, fallback) =>
  key === 'worktree.agentRowDisplay.gettingSetUp' ? '准备中' : fallback

describe('agent prompt label localization', () => {
  it('translates the bot-created kickoff label and raw kickoff text', () => {
    expect(localizeAgentPromptText(BOT_CREATED_STATUS_LABEL, zhT)).toBe('准备中')
    expect(localizeAgentPromptText(`${BOT_CREATED_KICKOFF} Keep going.`, zhT)).toBe('准备中')
    expect(localizeAgentPromptText('Fix the failing test', zhT)).toBe('Fix the failing test')
  })

  it('uses the localized label in agent list previews', () => {
    expect(agentListPreview({ prompt: BOT_CREATED_STATUS_LABEL }, 'failed', 'QA Bot', zhT)).toBe(
      '准备中'
    )
    expect(agentListPreview({ prompt: 'Fix the failing test' }, 'failed', 'QA Bot', zhT)).toBe(
      'Fix the failing test'
    )
  })
})
