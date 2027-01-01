import { describe, expect, it } from 'vitest'
import type { Bot } from '../../../../src/shared/bot-types'
import { mobileBotAvatarSource } from '../host-bot-row-facts'
import {
  choiceFromAvatarString,
  choiceToAvatarFields,
  defaultMascotChoice,
  previewOfAvatarChoice,
  randomMascotChoice,
  sameAvatarChoice
} from './bot-avatar-choice'

const bot = (
  overrides: Partial<Bot> = {}
): Pick<Bot, 'name' | 'avatar' | 'avatarColor' | 'avatarOutfit'> => ({
  name: 'Reviewer',
  avatar: null,
  avatarColor: null,
  avatarOutfit: null,
  ...overrides
})

describe('Orca native bot avatar choices', () => {
  it('maps legacy minimal, letter and local-image avatars to the default mascot', () => {
    const fallback = { kind: 'mascot', id: 'A1' } as const
    expect(mobileBotAvatarSource(bot({ avatar: 'orcam:fox' }))).toEqual(fallback)
    expect(mobileBotAvatarSource(bot({ avatar: 'letter:AI', avatarColor: '#dce3ea' }))).toEqual(
      fallback
    )
    expect(mobileBotAvatarSource(bot({ avatar: 'upload:3' }))).toEqual(fallback)
    expect(mobileBotAvatarSource(bot({ avatar: 'data:image/png;base64,AAAA' }))).toEqual(fallback)
    expect(mobileBotAvatarSource(bot({ avatar: 'file:///tmp/avatar.png' }))).toEqual(fallback)
  })

  it('keeps native mascots, colors and outfits, and falls back to the default for legacy fields', () => {
    expect(
      mobileBotAvatarSource(
        bot({ avatar: 'mascot:B1', avatarColor: '#c5dfb5', avatarOutfit: 'tie' })
      )
    ).toEqual({ kind: 'mascot', id: 'B1', color: '#c5dfb5', outfit: 'tie' })
    expect(mobileBotAvatarSource(bot({ avatar: 'mascot:B1', avatarOutfit: 'unknown' }))).toEqual({
      kind: 'mascot',
      id: 'B1'
    })
    expect(mobileBotAvatarSource(bot({ name: 'Ada', avatar: null }))).toEqual({
      kind: 'text',
      text: 'A'
    })
  })

  it('round-trips native mascot choices through bot fields and previews', () => {
    const mascot = { kind: 'mascot', id: 'B1', color: '#c5dfb5', outfit: 'tie' } as const
    expect(choiceToAvatarFields(mascot)).toEqual({
      avatar: 'mascot:B1',
      avatarColor: '#c5dfb5',
      avatarOutfit: 'tie'
    })
    expect(previewOfAvatarChoice(mascot)).toEqual({
      kind: 'mascot',
      id: 'B1',
      color: '#c5dfb5',
      outfit: 'tie'
    })
    expect(
      choiceFromAvatarString('mascot:B1', '#c5dfb5', 'tie', previewOfAvatarChoice(mascot))
    ).toEqual(mascot)
    expect(sameAvatarChoice(mascot, { ...mascot })).toBe(true)
    expect(sameAvatarChoice(mascot, defaultMascotChoice())).toBe(false)
  })

  it('opens legacy avatars on the default mascot choice instead of a retired kind', () => {
    expect(choiceFromAvatarString('orcam:fox', null, null)).toEqual(defaultMascotChoice())
    expect(
      choiceFromAvatarString('letter:AI', '#dde5df', null, { kind: 'text', text: 'AI' })
    ).toEqual(defaultMascotChoice())
    expect(
      choiceFromAvatarString('upload:3', null, null, {
        kind: 'upload',
        hostKey: 'orcam-local-host',
        botId: 'bot-1',
        avatar: 'upload:3',
        text: 'R'
      })
    ).toEqual(defaultMascotChoice())
  })

  it('shuffles to a different native mascot choice', () => {
    const first = { kind: 'mascot', id: 'A1', color: '#b3dbf4', outfit: null } as const
    const next = randomMascotChoice(first)
    expect(next.kind).toBe('mascot')
    expect(next.id).not.toBe('A1')
    expect(next.color).toBe('#b3dbf4')
  })
})
