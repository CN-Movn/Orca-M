import { BotCreate } from '../../../src/shared/rpc-contract/bots-lifecycle-params'
import { botLaunchSeedOptions } from '../../../src/shared/bots/chats/bot-launch'
import { newBotLaunch } from '../bots/create/new-bot-launch'
import { createInstallSnapshot, type InstallItem } from './install-snapshot'
import { orderMobileNewTabAgents } from '../session/agent-launch/mobile-new-tab-agent-options'
import { groupNewBotAgents } from '../bots/create/new-bot-agent-groups'
import { LOCAL_AGENT_IDS } from './local-host-contract'
import { BOT_AGENTS } from '../../../src/shared/bot-types'
import { describe, expect, it } from 'vitest'
import {
  mergeOrcamAgents,
  planAgentCardPress,
  planAgentPrimaryAction,
  type OrcamOrcadAgentSnapshot
} from './orcam-agent-merge'

const orcad: OrcamOrcadAgentSnapshot = {
  installed: ['opencode', 'claude'],
  defaultAgent: 'opencode',
  updates: [
    {
      agent: 'opencode',
      installedVersion: '1.19.0',
      latestVersion: '1.20.0',
      runnable: true
    }
  ]
}

describe('agents single source of truth merge', () => {
  it('takes installed/default/update state from orcad and never trusts local hints for installed state', () => {
    const rows = mergeOrcamAgents({
      orcad,
      local: {
        phase: 'ready',
        agents: [
          { id: 'opencode', updating: true, version: '0.0.1-local' },
          { id: 'codex', updating: false, version: '9.9.9' }
        ]
      }
    })
    const byId = new Map(rows.map((row) => [row.id, row]))
    expect(byId.get('opencode')).toMatchObject({
      installed: true,
      isDefault: true,
      installing: true,
      updateAvailable: true,
      installedVersion: '1.19.0',
      latestVersion: '1.20.0',
      source: 'orcad'
    })
    expect(byId.get('codex')).toMatchObject({
      installed: false,
      isDefault: false,
      installable: true,
      installing: false,
      source: 'installable'
    })
    expect(byId.get('antigravity')).toMatchObject({
      installed: false,
      installable: true
    })
    expect(byId.has('claude')).toBe(false)
    expect(rows[0]?.id).toBe('opencode')
  })

  it('routes missing installable CLIs to the thin PRoot installer and installed actions to orcad', () => {
    const rows = mergeOrcamAgents({ orcad })
    const byId = new Map(rows.map((row) => [row.id, row]))
    const opencode = byId.get('opencode')!
    const codex = byId.get('codex')!

    expect(planAgentCardPress(opencode)).toEqual({ kind: 'none' })
    expect(planAgentCardPress(codex)).toEqual({ kind: 'none' })

    expect(planAgentPrimaryAction(codex)).toEqual({ kind: 'install', agent: 'codex' })
    expect(planAgentPrimaryAction(byId.get('antigravity')!)).toEqual({
      kind: 'install',
      agent: 'antigravity'
    })
    expect(planAgentPrimaryAction(opencode)).toEqual({ kind: 'update', agent: 'opencode' })
  })

  it('lists only the supported mobile installers', () => {
    const rows = mergeOrcamAgents({ orcad: { installed: [], defaultAgent: null, updates: [] } })
    expect(rows.map((row) => row.id)).toEqual(['codex', 'opencode', 'antigravity'])
    const antigravity = rows.find((row) => row.id === 'antigravity')!
    expect(planAgentPrimaryAction(antigravity)).toEqual({ kind: 'install', agent: 'antigravity' })
    expect(antigravity.accountPath).toContain('agent=antigravity')
  })
})

it('keeps newer native progress across unsubscribe and a delayed foreground snapshot', () => {
  const store = createInstallSnapshot()
  const item: InstallItem = {
    agentId: 'codex',
    status: 'downloading',
    downloadedBytes: 2,
    totalBytes: 10,
    progress: 0.2,
    queuePosition: 0,
    errorMessage: null
  }
  const observed: number[] = []
  const listen = () => observed.push(store.get().revision)
  const leave = store.subscribe(listen)
  store.receive({ revision: 3, items: [item] })
  leave()
  store.receive({ revision: 5, items: [{ ...item, downloadedBytes: 8, progress: 0.8 }] })
  const close = store.subscribe(listen)
  store.receive({ revision: 4, items: [] })
  store.receive({ revision: 5, items: [] })
  expect(store.get().items[0]?.progress).toBe(0.8)
  store.receive({ revision: 6, items: [{ ...item, status: 'installed', progress: 1 }] })
  close()
  expect(observed).toEqual([3, 6])
})
it('filters legacy defaults and every host agent across installation, bots and tabs', () => {
  const all = [...BOT_AGENTS]
  const expected = ['antigravity', 'codex', 'opencode']
  expect([...LOCAL_AGENT_IDS].sort()).toEqual(expected)
  expect(groupNewBotAgents({ agents: all }).installed.sort()).toEqual(expected)
  expect(orderMobileNewTabAgents('claude', all).sort()).toEqual(expected)
  const rows = mergeOrcamAgents({ orcad: { installed: all, defaultAgent: 'claude', updates: [] } })
  expect(rows.map((row) => row.id).sort()).toEqual(expected)
  expect(rows.filter((row) => row.isDefault).map((row) => row.id)).toEqual(['codex'])
})

describe('new bot launch', () => {
  const pick = { agent: 'codex', model: 'gpt-5', effort: 'high' }
  const catalog = {
    modelId: 'gpt-5',
    models: [{ id: 'gpt-5' }],
    effort: { option: { kind: { choices: [{ value: 'high' }] } } }
  }
  it('seeds the first conversation through the create contract', () => {
    const bot = BotCreate.parse({
      name: 'Bot',
      agent: 'codex',
      ...newBotLaunch('codex', pick, catalog)
    })
    expect(bot.agent).toBe('codex')
    expect(botLaunchSeedOptions(bot.launch)).toEqual({ model: 'gpt-5', effort: 'high' })
  })
  it('drops stale agent, model and effort selections', () => {
    for (const agent of ['opencode', 'antigravity']) {
      expect(newBotLaunch(agent, pick, catalog)).toEqual({})
    }
    expect(newBotLaunch('codex', pick, { ...catalog, models: [] })).toEqual({})
    expect(newBotLaunch('codex', pick, { ...catalog, effort: undefined })).toEqual({
      launch: { model: 'gpt-5' }
    })
    expect(newBotLaunch('codex', { agent: 'codex' }, catalog)).toEqual({})
  })
})
