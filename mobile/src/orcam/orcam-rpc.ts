import * as z from 'zod'
import type { RpcSendParams } from '../../../src/shared/rpc-contract/rpc-send-params'
import { settingsRead } from '../settings/mobile-settings-read-operations'
import { bindDeferredRpcOperation, defineRpcOperation } from '../transport/rpc/rpc-operation'
import { rpcResultVariant } from '../transport/rpc/rpc-operation-result-reader'
import type { RpcClient } from '../transport/rpc/rpc-client-contract'

const installedAgentsSchema = z
  .looseObject({
    agents: z.array(z.string()),
    settings: z
      .looseObject({
        defaultTuiAgent: z.string().nullable().optional(),
        disabledTuiAgents: z.array(z.string()).optional()
      })
      .nullable()
      .optional()
  })
  .transform(({ agents, settings }) => ({
    installed: [...new Set(agents)],
    defaultAgent: settings?.defaultTuiAgent ?? null,
    disabledAgents: settings?.disabledTuiAgents ?? []
  }))

export type OrcamInstalledAgentsReply = z.output<typeof installedAgentsSchema>

export const orcamInstalledAgentsRead = bindDeferredRpcOperation(
  defineRpcOperation({
    name: 'orcam.installed-agents',
    method: 'preflight.installedAgents',
    acceptance: 'require-result-or-throw-message',
    barrier: 'after-caller-barrier',
    read: rpcResultVariant('orcam-installed-agents', installedAgentsSchema)
  })
)

export const orcamSettingsUpdateWrite = bindDeferredRpcOperation(
  defineRpcOperation({
    name: 'orcam.settings-update',
    method: 'settings.update',
    acceptance: 'success-result-or-skip',
    barrier: 'after-caller-barrier',
    read: rpcResultVariant('orcam-settings-written', z.unknown())
  })
)

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export async function readOrcamHostSettings(client: RpcClient): Promise<Record<string, unknown>> {
  const reply = await settingsRead.request(client)
  const verdict = settingsRead.interpret(reply)
  return verdict.accepted && isRecord(verdict.value) ? verdict.value : {}
}

export async function writeOrcamHostSettings(
  client: RpcClient,
  patch: Record<string, unknown>
): Promise<boolean> {
  const params = patch as RpcSendParams<'settings.update'>
  const reply = await orcamSettingsUpdateWrite.request(client, params)
  const verdict = orcamSettingsUpdateWrite.interpret(reply)
  return verdict.accepted
}

export async function readOrcamInstalledAgents(
  client: RpcClient
): Promise<OrcamInstalledAgentsReply> {
  const reply = await orcamInstalledAgentsRead.request(client, {})
  return orcamInstalledAgentsRead.interpret(reply)
}
