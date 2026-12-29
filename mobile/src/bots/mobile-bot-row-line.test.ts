import { describe, expect, it } from 'vitest'
import { agentVerdictStatusLine } from '../../../src/shared/agent-status/presentation/agent-verdict-status-line'
import type { Translate } from '../i18n/mobile-i18n'
import { mobileBotVerdictLabels } from './mobile-bot-row-line'

const zh: Translate = (key, fallback) =>
  (
    {
      'worktree.agentRowDisplay.failed': '失败',
      'chat.mcp.status.failedReason': '失败：{{error}}',
      'worktree.agentRowDisplay.interrupted': '已中断',
      'worktree.agentRowDisplay.unconfirmed': '无法确认'
    } as Record<string, string>
  )[key] ?? fallback

describe('mobileBotVerdictLabels', () => {
  it('localizes failed agent verdicts instead of leaving Failed in English', () => {
    const failed = {
      state: 'done',
      agentType: 'opencode',
      mainAgent: { state: 'done', outcome: 'failure' }
    } as Parameters<typeof agentVerdictStatusLine>[0]
    expect(agentVerdictStatusLine(failed)).toBe('Failed')
    expect(agentVerdictStatusLine(failed, mobileBotVerdictLabels(zh))).toBe('失败')
  })

  it('localizes interrupted and unconfirmed verdicts', () => {
    const interrupted = {
      state: 'done',
      agentType: 'opencode',
      mainAgent: { state: 'done', outcome: 'cancellation' }
    } as Parameters<typeof agentVerdictStatusLine>[0]
    const unconfirmed = {
      state: 'done',
      agentType: 'opencode',
      mainAgent: { state: 'done', outcome: 'unconfirmed' }
    } as Parameters<typeof agentVerdictStatusLine>[0]
    expect(agentVerdictStatusLine(interrupted, mobileBotVerdictLabels(zh))).toBe('已中断')
    expect(agentVerdictStatusLine(unconfirmed, mobileBotVerdictLabels(zh))).toBe('无法确认')
  })
})
