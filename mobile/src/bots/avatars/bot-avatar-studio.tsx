import { useState, type ReactNode } from 'react'
import { Pressable, Text, View } from 'react-native'
import { Shuffle } from 'lucide-react-native'
import { PICKABLE_BOT_MASCOT_IDS, type BotMascotId } from '../../../../src/shared/bot-avatar'
import {
  BOT_AVATAR_COLORS,
  DEFAULT_BOT_AVATAR_COLOR
} from '../../../../src/shared/bots/avatars/bot-avatar-color'
import {
  BOT_AVATAR_OUTFITS,
  type BotAvatarOutfit
} from '../../../../src/shared/bots/avatars/bot-avatar-outfit'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { pressedStyle, radii, spacing, type } from '../../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../../theme/themed-styles'
import { useMobileColors } from '../../theme/use-mobile-color-scheme'
import type { MobileBotAvatarSource } from '../host-bot-row-facts'
import { BOT_HERO_FACE, MobileBotAvatar } from './MobileBotAvatar'
import { previewOfAvatarChoice, type BotAvatarChoice } from './bot-avatar-choice'

export * from './bot-avatar-choice'

const OUTFIT_LABEL_KEYS: Record<BotAvatarOutfit, [string, string]> = {
  tie: ['bots.picture.outfitTie', 'Tie'],
  detective: ['bots.picture.outfitDetective', 'Detective'],
  'hard-hat': ['bots.picture.outfitHardHat', 'Hard hat'],
  reviewer: ['bots.picture.outfitReviewer', 'Reviewer'],
  'night-shift': ['bots.picture.outfitNightShift', 'Night shift'],
  artist: ['bots.picture.outfitArtist', 'Artist'],
  scientist: ['bots.picture.outfitScientist', 'Scientist'],
  party: ['bots.picture.outfitParty', 'Party'],
  security: ['bots.picture.outfitSecurity', 'Security']
}

const COLOR_LABEL_KEYS: Record<string, [string, string]> = {
  '#b3dbf4': ['bots.picture.colorSky', 'Sky'],
  '#ffffff': ['bots.picture.colorWhite', 'White'],
  '#c9b8e8': ['bots.picture.colorLavender', 'Lavender'],
  '#f4c4cf': ['bots.picture.colorPink', 'Pink'],
  '#f8cfa8': ['bots.picture.colorPeach', 'Peach'],
  '#f6e3a1': ['bots.picture.colorButter', 'Butter'],
  '#c5dfb5': ['bots.picture.colorSage', 'Sage'],
  '#b5e3d8': ['bots.picture.colorMint', 'Mint'],
  '#8fa3b8': ['bots.picture.colorSlate', 'Slate'],
  '#3a3f4b': ['bots.picture.colorGraphite', 'Graphite'],
  '#1f2126': ['bots.picture.colorInk', 'Ink']
}

const MIN_TILE = 44
const MAX_COLUMNS = 7

/** Native Orca bot picture studio: mascot presets, their tile color and what they wear. */
export function BotAvatarStudio(props: {
  value: BotAvatarChoice
  onChange: (next: BotAvatarChoice) => void
  disabled?: boolean
  takesColor?: boolean
  takesOutfit?: boolean
  onRandom?: () => void
  /** Optional content directly below the hero avatar, e.g. the bot name field. */
  afterHero?: ReactNode
}) {
  const t = useMobileTranslation()
  const colors = useMobileColors()
  const styles = useThemedStyles(stylesSheet)
  const { value, onChange } = props
  const disabled = props.disabled === true
  const takesColor = props.takesColor !== false
  const takesOutfit = props.takesOutfit !== false
  const preview = previewOfAvatarChoice(value)
  const [width, setWidth] = useState(0)
  const mascotColor = value.color ?? DEFAULT_BOT_AVATAR_COLOR

  const gap = spacing.sm
  const fit = Math.max(1, Math.floor((width + gap) / (MIN_TILE + gap)))
  const columns = fit >= MAX_COLUMNS ? MAX_COLUMNS : Math.min(fit, 5)
  const tile = Math.max(0, Math.floor((width - gap * (columns - 1)) / columns))

  const mascotLook = (
    id: BotMascotId,
    tint: string | null = value.color,
    outfit: BotAvatarOutfit | null = value.outfit
  ): MobileBotAvatarSource => ({
    kind: 'mascot',
    id,
    ...(tint ? { color: tint } : {}),
    ...(outfit ? { outfit } : {})
  })

  const swatches: readonly string[] = BOT_AVATAR_COLORS.some((swatch) => swatch === mascotColor)
    ? BOT_AVATAR_COLORS
    : [...BOT_AVATAR_COLORS, mascotColor]

  return (
    <>
      <View style={styles.hero}>
        <MobileBotAvatar avatar={preview} size={BOT_HERO_FACE} />
        {props.onRandom ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('bots.new.shuffle', 'Another picture')}
            disabled={disabled}
            onPress={props.onRandom}
            style={({ pressed }) => [styles.randomButton, pressed && pressedStyle]}
          >
            <Shuffle size={15} color={colors.textSecondary} />
          </Pressable>
        ) : null}
      </View>
      {props.afterHero}
      <View style={styles.studio} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
        <View
          style={styles.grid}
          accessibilityRole="radiogroup"
          accessibilityLabel={t('bots.picture.mascot', 'Mascot')}
        >
          {PICKABLE_BOT_MASCOT_IDS.map((id, index) => (
            <Tile
              key={id}
              label={t('bots.picture.mascotN', 'Mascot {{n}} of {{total}}', {
                n: index + 1,
                total: PICKABLE_BOT_MASCOT_IDS.length
              })}
              checked={value.id === id}
              disabled={disabled}
              size={tile}
              onPress={() =>
                onChange({ kind: 'mascot', id, color: value.color, outfit: value.outfit })
              }
            >
              <MobileBotAvatar avatar={mascotLook(id)} size={tile - 6} />
            </Tile>
          ))}
        </View>
        {takesColor ? (
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>{t('bots.picture.color', 'Color')}</Text>
            <View
              style={styles.swatchGrid}
              accessibilityRole="radiogroup"
              accessibilityLabel={t('bots.picture.color', 'Color')}
            >
              {swatches.map((swatch) => {
                const [key, fallback] = COLOR_LABEL_KEYS[swatch] ?? [swatch, swatch]
                const selected = swatch === mascotColor
                return (
                  <Pressable
                    key={swatch}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: selected, disabled }}
                    accessibilityLabel={t(key, fallback)}
                    disabled={disabled}
                    onPress={() =>
                      onChange({
                        kind: 'mascot',
                        id: value.id,
                        color: swatch === DEFAULT_BOT_AVATAR_COLOR ? null : swatch,
                        outfit: value.outfit
                      })
                    }
                    style={({ pressed }) => [
                      styles.swatch,
                      { backgroundColor: swatch },
                      selected && styles.swatchOn,
                      pressed && pressedStyle
                    ]}
                  />
                )
              })}
            </View>
          </View>
        ) : null}
        {takesOutfit ? (
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>{t('bots.picture.outfit', 'Outfit')}</Text>
            <View
              style={styles.grid}
              accessibilityRole="radiogroup"
              accessibilityLabel={t('bots.picture.outfit', 'Outfit')}
            >
              {[null, ...BOT_AVATAR_OUTFITS].map((worn) => {
                const [key, fallback] = worn
                  ? OUTFIT_LABEL_KEYS[worn]
                  : ['bots.picture.outfitNone', 'No outfit']
                return (
                  <Tile
                    key={worn ?? 'none'}
                    label={t(key, fallback)}
                    checked={worn === value.outfit}
                    disabled={disabled}
                    size={tile}
                    onPress={() =>
                      onChange({
                        kind: 'mascot',
                        id: value.id,
                        color: value.color,
                        outfit: worn
                      })
                    }
                  >
                    <MobileBotAvatar
                      avatar={mascotLook(value.id, value.color, worn)}
                      size={tile - 6}
                    />
                  </Tile>
                )
              })}
            </View>
          </View>
        ) : null}
      </View>
    </>
  )
}

function Tile(props: {
  label: string
  checked: boolean
  disabled: boolean
  size: number
  onPress: () => void
  children: ReactNode
}) {
  const styles = useThemedStyles(stylesSheet)
  if (props.size <= 0) {
    return null
  }
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: props.checked, disabled: props.disabled }}
      accessibilityLabel={props.label}
      disabled={props.disabled}
      onPress={props.onPress}
      style={({ pressed }) => [
        styles.tile,
        props.checked && styles.tileOn,
        pressed && pressedStyle
      ]}
    >
      {props.children}
    </Pressable>
  )
}

const stylesSheet = themedStyleSheet((colors) => ({
  hero: { alignItems: 'center', paddingTop: spacing.sm, paddingBottom: spacing.md },
  randomButton: {
    position: 'absolute',
    right: '38%',
    bottom: spacing.xs,
    padding: spacing.xs,
    borderRadius: radii.pill,
    backgroundColor: colors.sheetGroup,
    borderWidth: 1,
    borderColor: colors.borderSubtle
  },
  studio: {
    width: '100%',
    maxWidth: MAX_COLUMNS * BOT_HERO_FACE + (MAX_COLUMNS - 1) * spacing.sm,
    alignSelf: 'center',
    gap: spacing.lg
  },
  grid: {
    width: '100%',
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignContent: 'flex-start',
    gap: spacing.sm
  },
  tile: {
    padding: 1,
    borderRadius: radii.control,
    borderWidth: 2,
    borderColor: 'transparent'
  },
  tileOn: { borderColor: colors.textPrimary },
  section: { gap: spacing.sm },
  sectionLabel: { ...type.meta, color: colors.textSecondary, fontWeight: '600' },
  swatchGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    paddingHorizontal: spacing.xs
  },
  swatch: {
    width: 34,
    height: 34,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.borderSubtle
  },
  swatchOn: {
    borderWidth: 3,
    borderColor: colors.textPrimary
  }
}))
