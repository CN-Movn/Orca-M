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
    expect(byId.get('claude')).toMatchObject({
      installed: true,
      isDefault: false,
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
    expect(rows[0]?.id).toBe('opencode')
  })

  it('routes missing installable CLIs to the thin PRoot installer and installed actions to orcad', () => {
    const rows = mergeOrcamAgents({ orcad })
    const byId = new Map(rows.map((row) => [row.id, row]))
    const opencode = byId.get('opencode')!
    const claude = byId.get('claude')!
    const codex = byId.get('codex')!

    expect(planAgentCardPress(opencode)).toEqual({ kind: 'none' })
    expect(planAgentCardPress(claude)).toEqual({ kind: 'set-default', agent: 'claude' })
    expect(planAgentCardPress(codex)).toEqual({ kind: 'none' })

    expect(planAgentPrimaryAction(codex)).toEqual({ kind: 'install', agent: 'codex' })
    expect(planAgentPrimaryAction(byId.get('antigravity')!)).toEqual({
      kind: 'install',
      agent: 'antigravity'
    })
    expect(planAgentPrimaryAction(opencode)).toEqual({ kind: 'update', agent: 'opencode' })
    expect(planAgentPrimaryAction(claude)).toEqual({ kind: 'none' })
    expect(claude.accountPath).toContain('/orcam-accounts?hostId=orcam-local-host&agent=claude')
  })

  it('exposes the expanded installable catalog for both agent families', () => {
    const rows = mergeOrcamAgents({ orcad: { installed: [], defaultAgent: null, updates: [] } })
    expect(rows.map((row) => row.id)).toEqual([
      'claude',
      'codex',
      'opencode',
      'antigravity',
      'gemini',
      'copilot',
      'cline'
    ])
    const gemini = rows.find((row) => row.id === 'gemini')!
    const antigravity = rows.find((row) => row.id === 'antigravity')!
    expect(planAgentPrimaryAction(gemini)).toEqual({ kind: 'install', agent: 'gemini' })
    expect(planAgentPrimaryAction(antigravity)).toEqual({ kind: 'install', agent: 'antigravity' })
    expect(gemini.accountPath).toContain('agent=gemini')
    expect(antigravity.accountPath).toContain('agent=antigravity')
  })
})
