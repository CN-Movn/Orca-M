import { describe, expect, it } from 'vitest'
import { botDeleteConfirmMessage, botDeviceLabel } from './bot-settings-local-copy'

const copy = new Map<string, string>([
  ['orcam.bot.device', '设备'],
  ['bots.settings.computer', '设备'],
  ['orcam.bot.keepFiles', '它的本地资料（灵魂与记忆）仍会保留在本机存储中。'],
  ['bots.settings.deleteDetail', '它的文件夹会保留在 {{path}}，其中包含它的灵魂与记忆'],
  ['bots.settings.deleteDetailNoPath', '它的文件夹会保留在 {{host}} 上，连同其灵魂与记忆']
])
const t = (key: string, fallback: string, options?: Record<string, unknown>): string => {
  const value = copy.get(key) ?? fallback
  return value.replace(/\{\{(\w+)\}\}/g, (_match, name: string) => String(options?.[name] ?? ''))
}

describe('bot settings local copy', () => {
  it('uses the device label in local mode and hides internal PRoot paths on delete', () => {
    expect(botDeviceLabel(true, t)).toBe('设备')
    expect(
      botDeleteConfirmMessage({
        localOnly: true,
        folderPath: '/root/orca-data/bots/qa-bot',
        hostName: '本机',
        t
      })
    ).toBe('它的本地资料（灵魂与记忆）仍会保留在本机存储中。')
    expect(
      botDeleteConfirmMessage({
        localOnly: true,
        folderPath: '/root/orca-data/bots/qa-bot',
        hostName: '本机',
        t
      })
    ).not.toContain('/root/')
  })

  it('keeps the remote computer wording outside local mode', () => {
    expect(
      botDeleteConfirmMessage({
        localOnly: false,
        folderPath: '/srv/orca/bots/qa-bot',
        hostName: 'Build Mac',
        t
      })
    ).toContain('/srv/orca/bots/qa-bot')
  })
})
