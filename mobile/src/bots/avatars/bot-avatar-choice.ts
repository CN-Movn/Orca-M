import {
  BOT_MASCOT_IDS,
  randomMascotAvatar,
  type BotMascotId
} from '../../../../src/shared/bot-avatar'
import type { BotAvatarOutfit } from '../../../../src/shared/bots/avatars/bot-avatar-outfit'
import type { MobileBotAvatarSource } from '../host-bot-row-facts'

export type BotAvatarChoice = {
  kind: 'mascot'
  id: BotMascotId
  color: string | null
  outfit: BotAvatarOutfit | null
}

export function defaultMascotChoice(): BotAvatarChoice {
  return { kind: 'mascot', id: 'A1', color: null, outfit: null }
}

export function previewOfAvatarChoice(choice: BotAvatarChoice): MobileBotAvatarSource {
  return {
    kind: 'mascot',
    id: choice.id,
    ...(choice.color ? { color: choice.color } : {}),
    ...(choice.outfit ? { outfit: choice.outfit } : {})
  }
}

export function choiceFromAvatarString(
  avatar: string | null,
  avatarColor: string | null | undefined,
  avatarOutfit: BotAvatarOutfit | null | undefined,
  fallback?: MobileBotAvatarSource
): BotAvatarChoice {
  if (fallback?.kind === 'mascot' && avatar?.startsWith('mascot:')) {
    return {
      kind: 'mascot',
      id: fallback.id,
      color: avatarColor ?? null,
      outfit: avatarOutfit ?? null
    }
  }
  return defaultMascotChoice()
}

export function choiceToAvatarFields(choice: BotAvatarChoice): {
  avatar: string | null
  avatarColor: string | null
  avatarOutfit: BotAvatarOutfit | null
} {
  return {
    avatar: `mascot:${choice.id}`,
    avatarColor: choice.color,
    avatarOutfit: choice.outfit
  }
}

export function sameAvatarChoice(left: BotAvatarChoice, right: BotAvatarChoice): boolean {
  return left.id === right.id && left.color === right.color && left.outfit === right.outfit
}

export function randomMascotChoice(current: BotAvatarChoice): BotAvatarChoice {
  const shuffled = randomMascotAvatar(`mascot:${current.id}`)
  const id = shuffled.slice('mascot:'.length)
  const nextId = (BOT_MASCOT_IDS.find((candidate) => candidate === id) ?? 'A1') as BotMascotId
  return {
    kind: 'mascot',
    id: nextId,
    color: current.color,
    outfit: current.outfit
  }
}
