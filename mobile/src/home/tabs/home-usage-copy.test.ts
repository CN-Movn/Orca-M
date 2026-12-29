import { describe, expect, it } from 'vitest'
import type { Translate } from '../../i18n/mobile-i18n'
import en from '../../i18n/locales/en.json'
import zh from '../../i18n/locales/zh.json'
import { homeUsageDisconnectedCopy, homeUsageEmptyCopy } from './home-usage-copy'

const echoT: Translate = (key, fallback) => `${key}:${fallback}`

describe('local-only usage empty state', () => {
  it('shows the local agent prompt and action instead of the desktop accounts hint', () => {
    const copy = homeUsageEmptyCopy(echoT, true)
    expect(copy).toEqual({
      message: 'home.usage.localAgentsPrompt:Sign in or configure an agent in Settings → Agents.',
      actionLabel: 'home.usage.openAgents:Open Agents'
    })
    expect(copy.message).not.toContain('computer')
    expect(copy.message).not.toContain('电脑')
  })

  it('keeps the desktop accounts hint outside local-only mode', () => {
    const copy = homeUsageEmptyCopy(echoT, false)
    expect(copy.message).toBe(
      'home.usage.addAccountsOnComputer:Add accounts in Orca on your computer, in Settings → Accounts.'
    )
    expect(copy.actionLabel).toBeNull()
  })

  it('uses the exact localized copy in the shipped catalogs', () => {
    expect(en.home.usage.localAgentsPrompt).toBe(
      'Sign in or configure an agent in Settings → Agents.'
    )
    expect(zh.home.usage.localAgentsPrompt).toBe('请在“设置 → 智能体”中登录或配置智能体账户')
    expect(en.home.usage.openAgents).toBe('Open Agents')
    expect(zh.home.usage.openAgents).toBe('前往智能体')
  })

  it('uses a local connection message when local-only engine is offline', () => {
    expect(homeUsageDisconnectedCopy(echoT, true, 'This device')).toBe(
      'home.usage.connectLocal:Waiting for the local engine to connect.'
    )
    expect(homeUsageDisconnectedCopy(echoT, false, 'Desk')).toBe(
      'home.usage.connectDesktop:Connect {{desktop}} to see agent account usage.'
    )
  })
})
