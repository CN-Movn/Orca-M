import {
  BOT_MASCOT_IDS,
  randomMascotAvatar,
  type BotMascotId
} from '../../../../src/shared/bot-avatar'
import type { BotAvatarOutfit } from '../../../../src/shared/bots/avatars/bot-avatar-outfit'
import type { OrcaMAvatarPreset } from '../../orcam/assets/avatars/avatar-presets'
import { cleanLetterAvatarText, type MobileBotAvatarSource } from '../host-bot-row-facts'

export type BotAvatarChoice =
  | {
      kind: 'mascot'
      id: BotMascotId
      color: string | null
      outfit: BotAvatarOutfit | null
    }
  | { kind: 'orcam'; preset: OrcaMAvatarPreset }
  | { kind: 'letter'; text: string; color: string }
  | { kind: 'photo'; png: string | null }

export const ORCAM_LETTER_COLORS = [
  { hex: '#e7e1d8', zh: '暖纸', en: 'Warm paper' },
  { hex: '#e6dcd4', zh: '陶土', en: 'Clay' },
  { hex: '#e7d9d8', zh: '灰玫瑰', en: 'Rose ash' },
  { hex: '#e4dae2', zh: '雾紫', en: 'Lavender haze' },
  { hex: '#dce1e8', zh: '雾蓝', en: 'Fog blue' },
  { hex: '#d8e2e4', zh: '潮汐', en: 'Tide' },
  { hex: '#dde5df', zh: '鼠尾草', en: 'Sage mist' },
  { hex: '#dee3d2', zh: '苔纸', en: 'Moss paper' },
  { hex: '#eee5ce', zh: '奶油纸', en: 'Butter paper' },
  { hex: '#e3ded5', zh: '石灰', en: 'Stone' },
  { hex: '#d6d9de', zh: '岩灰', en: 'Slate' },
  { hex: '#30353a', zh: '墨黑', en: 'Ink' }
] as const

export const DEFAULT_LETTER_COLOR = ORCAM_LETTER_COLORS[0].hex

export function previewOfAvatarChoice(
  choice: BotAvatarChoice,
  fallback?: MobileBotAvatarSource
): MobileBotAvatarSource {
  switch (choice.kind) {
    case 'mascot':
      return {
        kind: 'mascot',
        id: choice.id,
        ...(choice.color ? { color: choice.color } : {}),
        ...(choice.outfit ? { outfit: choice.outfit } : {})
      }
    case 'orcam':
      return { kind: 'orcam', preset: choice.preset }
    case 'letter':
      return {
        kind: 'text',
        text: cleanLetterAvatarText(choice.text) || 'A',
        color: choice.color
      }
    case 'photo':
      return choice.png
        ? { kind: 'image', uri: `data:image/png;base64,${choice.png}` }
        : (fallback ?? { kind: 'mascot', id: 'A1' })
  }
}

export function choiceFromAvatarString(
  avatar: string | null,
  avatarColor: string | null | undefined,
  avatarOutfit: BotAvatarOutfit | null | undefined,
  fallback: MobileBotAvatarSource
): BotAvatarChoice {
  if (fallback.kind === 'upload' || fallback.kind === 'image') {
    return {
      kind: 'photo',
      png:
        fallback.kind === 'image' && fallback.uri.startsWith('data:image/png;base64,')
          ? fallback.uri.slice('data:image/png;base64,'.length)
          : null
    }
  }
  if (fallback.kind === 'orcam') {
    return { kind: 'orcam', preset: fallback.preset }
  }
  if (fallback.kind === 'text' && fallback.text && avatar?.startsWith('letter:')) {
    return {
      kind: 'letter',
      text: fallback.text,
      color: fallback.color ?? avatarColor ?? DEFAULT_LETTER_COLOR
    }
  }
  if (fallback.kind === 'mascot') {
    return {
      kind: 'mascot',
      id: fallback.id,
      color: avatarColor ?? null,
      outfit: avatarOutfit ?? null
    }
  }
  if (fallback.kind === 'text' && fallback.text && avatar && !avatar.startsWith('mascot:')) {
    return {
      kind: 'letter',
      text: cleanLetterAvatarText(fallback.text) || 'A',
      color: avatarColor ?? DEFAULT_LETTER_COLOR
    }
  }
  return {
    kind: 'mascot',
    id: 'A1',
    color: avatarColor ?? null,
    outfit: avatarOutfit ?? null
  }
}

export function choiceToAvatarFields(choice: BotAvatarChoice): {
  avatar: string | null
  avatarColor: string | null
  avatarOutfit: BotAvatarOutfit | null
} {
  switch (choice.kind) {
    case 'mascot':
      return {
        avatar: `mascot:${choice.id}`,
        avatarColor: choice.color,
        avatarOutfit: choice.outfit
      }
    case 'orcam':
      return { avatar: `orcam:${choice.preset}`, avatarColor: null, avatarOutfit: null }
    case 'letter':
      return {
        avatar: `letter:${cleanLetterAvatarText(choice.text) || 'A'}`,
        avatarColor: choice.color,
        avatarOutfit: null
      }
    case 'photo':
      return { avatar: null, avatarColor: null, avatarOutfit: null }
  }
}

export function sameAvatarChoice(left: BotAvatarChoice, right: BotAvatarChoice): boolean {
  return JSON.stringify(left) === JSON.stringify(right)
}

export function randomMascotChoice(
  current: BotAvatarChoice
): Extract<BotAvatarChoice, { kind: 'mascot' }> {
  const currentAvatar = current.kind === 'mascot' ? `mascot:${current.id}` : null
  const shuffled = randomMascotAvatar(currentAvatar)
  const id = shuffled.slice('mascot:'.length)
  const nextId = (BOT_MASCOT_IDS.find((candidate) => candidate === id) ?? 'A1') as BotMascotId
  return {
    kind: 'mascot',
    id: nextId,
    color: current.kind === 'mascot' ? current.color : null,
    outfit: current.kind === 'mascot' ? current.outfit : null
  }
}
