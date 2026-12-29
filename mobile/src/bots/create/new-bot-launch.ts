import type { BotLaunch } from '../../../../src/shared/bots/chats/bot-launch'

export type NewBotPick = { agent: string; model?: string; effort?: string }
export function newBotLaunch(
  agent: string,
  pick: NewBotPick | undefined,
  catalog: {
    modelId?: string
    models: { id: string }[]
    effort?: { option: { kind: { choices: readonly { value: string }[] } } }
  } | null
): { launch?: BotLaunch } {
  if (!pick || !catalog || pick.agent !== agent) {
    return {}
  }
  const { model, effort } = pick
  if (model && (model !== catalog.modelId || !catalog.models.some((row) => row.id === model))) {
    return {}
  }
  const valid = effort && catalog.effort?.option.kind.choices.some((row) => row.value === effort)
  return model || valid
    ? { launch: { ...(model ? { model } : {}), ...(valid ? { options: { effort } } : {}) } }
    : {}
}
