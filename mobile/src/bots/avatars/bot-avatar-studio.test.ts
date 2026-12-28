import { describe, expect, it } from 'vitest'
import type { Bot } from '../../../../src/shared/bot-types'
import {
  cleanLetterAvatarText,
  letterAvatar,
  mobileBotAvatarSource,
  orcamPresetAvatar,
  parseLetterAvatarText,
  parseOrcamPresetAvatar
} from '../host-bot-row-facts'
import {
  choiceFromAvatarString,
  choiceToAvatarFields,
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

describe('Orca-M bot avatar choices', () => {
  it('parses and serializes Orca-M preset marks and letter badges', () => {
    expect(orcamPresetAvatar('fox')).toBe('orcam:fox')
    expect(parseOrcamPresetAvatar('orcam:fox')).toBe('fox')
    expect(parseOrcamPresetAvatar('orcam:unknown')).toBeNull()
    expect(parseOrcamPresetAvatar('mascot:fox')).toBeNull()

    expect(cleanLetterAvatarText('  abcd ')).toBe('ABCD')
    expect(cleanLetterAvatarText('xy')).toBe('XY')
    expect(letterAvatar('xy')).toBe('letter:XY')
    expect(parseLetterAvatarText('letter:xy')).toBe('XY')
    expect(parseLetterAvatarText('letter:')).toBeNull()
    expect(parseLetterAvatarText('mascot:A1')).toBeNull()

    const presetSource = mobileBotAvatarSource(bot({ avatar: 'orcam:crane' }))
    expect(presetSource).toEqual({ kind: 'orcam', preset: 'crane' })
    const letterSource = mobileBotAvatarSource(bot({ avatar: 'letter:AI', avatarColor: '#dce3ea' }))
    expect(letterSource).toEqual({ kind: 'text', text: 'AI', color: '#dce3ea' })
    expect(mobileBotAvatarSource(bot({ name: 'Ada', avatar: null }))).toEqual({
      kind: 'text',
      text: 'A'
    })
  })

  it('round-trips avatar choices through bot fields and previews', () => {
    const preset = { kind: 'orcam', preset: 'tide' } as const
    expect(choiceToAvatarFields(preset)).toEqual({
      avatar: 'orcam:tide',
      avatarColor: null,
      avatarOutfit: null
    })
    expect(previewOfAvatarChoice(preset)).toEqual(preset)

    const letter = { kind: 'letter', text: 'ai', color: '#dde5df' } as const
    expect(choiceToAvatarFields(letter)).toEqual({
      avatar: 'letter:AI',
      avatarColor: '#dde5df',
      avatarOutfit: null
    })
    expect(previewOfAvatarChoice(letter)).toEqual({
      kind: 'text',
      text: 'AI',
      color: '#dde5df'
    })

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
    expect(sameAvatarChoice(mascot, preset)).toBe(false)
  })

  it('keeps an existing upload as a photo choice and preserves new PNGs', () => {
    const upload = {
      kind: 'upload',
      hostKey: 'orcam-local-host',
      botId: 'bot-1',
      avatar: 'upload:3',
      text: 'R'
    } as const
    expect(choiceFromAvatarString('upload:3', null, null, upload)).toEqual({
      kind: 'photo',
      png: null
    })
    const picked = { kind: 'photo', png: 'AAAA' } as const
    expect(previewOfAvatarChoice(picked)).toEqual({
      kind: 'image',
      uri: 'data:image/png;base64,AAAA'
    })
    expect(previewOfAvatarChoice({ kind: 'photo', png: null }, upload)).toEqual(upload)
    expect(choiceToAvatarFields(picked)).toEqual({
      avatar: null,
      avatarColor: null,
      avatarOutfit: null
    })
  })

  it('shuffles to a different native mascot choice', () => {
    const first = { kind: 'mascot', id: 'A1', color: '#b3dbf4', outfit: null } as const
    const next = randomMascotChoice(first)
    expect(next.kind).toBe('mascot')
    expect(next.id).not.toBe('A1')
    expect(next.color).toBe('#b3dbf4')
  })
})
