import { useMemo, useState, type ReactNode } from 'react'
import { Pressable, View } from 'react-native'
import { ImageUp, Shuffle } from 'lucide-react-native'
import { PICKABLE_BOT_MASCOT_IDS, type BotMascotId } from '../../../../src/shared/bot-avatar'
import {
  BOT_AVATAR_COLORS,
  DEFAULT_BOT_AVATAR_COLOR
} from '../../../../src/shared/bots/avatars/bot-avatar-color'
import {
  BOT_AVATAR_OUTFITS,
  type BotAvatarOutfit
} from '../../../../src/shared/bots/avatars/bot-avatar-outfit'
import { TextField } from '../../components/composer-input/TextField'
import { groupFieldStylesSheet } from '../../components/composer-input/composer-input-styles'
import { MobileSegmentedControl } from '../../components/controls/MobileSegmentedControl'
import { ListRow } from '../../components/list/ListGroup'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { OrcaMBotAvatar } from '../../orcam/assets/avatars/OrcaMBotAvatar'
import { ORCAM_AVATARS, ORCAM_AVATAR_PRESETS } from '../../orcam/assets/avatars/avatar-presets'
import { pressedStyle, radii, spacing } from '../../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../../theme/themed-styles'
import { useMobileColors } from '../../theme/use-mobile-color-scheme'
import {
  cleanLetterAvatarText,
  MAX_LETTER_AVATAR_LENGTH,
  type MobileBotAvatarSource
} from '../host-bot-row-facts'
import { BOT_HERO_FACE, MobileBotAvatar } from './MobileBotAvatar'
import {
  DEFAULT_LETTER_COLOR,
  ORCAM_LETTER_COLORS,
  previewOfAvatarChoice,
  type BotAvatarChoice
} from './bot-avatar-choice'

export * from './bot-avatar-choice'

type StudioTab = 'mascot' | 'orcam' | 'letter' | 'color' | 'outfit'

const OUTFIT_LABEL_KEYS: Record<BotAvatarOutfit, [string, string]> = {
  tie: ['bots.picture.outfitTie', '领带'],
  detective: ['bots.picture.outfitDetective', '侦探'],
  'hard-hat': ['bots.picture.outfitHardHat', '安全帽'],
  reviewer: ['bots.picture.outfitReviewer', '评审'],
  'night-shift': ['bots.picture.outfitNightShift', '夜班'],
  artist: ['bots.picture.outfitArtist', '画家'],
  scientist: ['bots.picture.outfitScientist', '科学家'],
  party: ['bots.picture.outfitParty', '派对'],
  security: ['bots.picture.outfitSecurity', '保安']
}

const COLOR_LABEL_KEYS: Record<string, [string, string]> = {
  '#b3dbf4': ['bots.picture.colorSky', '天空蓝'],
  '#ffffff': ['bots.picture.colorWhite', '纯白'],
  '#c9b8e8': ['bots.picture.colorLavender', '薰衣草'],
  '#f4c4cf': ['bots.picture.colorPink', '樱粉'],
  '#f8cfa8': ['bots.picture.colorPeach', '蜜桃'],
  '#f6e3a1': ['bots.picture.colorButter', '奶油黄'],
  '#c5dfb5': ['bots.picture.colorSage', '鼠尾草绿'],
  '#b5e3d8': ['bots.picture.colorMint', '薄荷'],
  '#8fa3b8': ['bots.picture.colorSlate', '石板蓝'],
  '#3a3f4b': ['bots.picture.colorGraphite', '石墨'],
  '#1f2126': ['bots.picture.colorInk', '墨黑']
}

const MIN_TILE = 44
const MAX_COLUMNS = 7

export function BotAvatarStudio(props: {
  value: BotAvatarChoice
  onChange: (next: BotAvatarChoice) => void
  /** Shown behind a photo choice that has not picked a new file yet (an existing upload). */
  fallbackPreview?: MobileBotAvatarSource
  disabled?: boolean
  takesColor?: boolean
  takesOutfit?: boolean
  photoBusy?: boolean
  onPickPhoto: () => void
  onRandom?: () => void
  /** Optional content directly below the hero avatar, e.g. the bot name field. */
  afterHero?: ReactNode
}) {
  const t = useMobileTranslation()
  const colors = useMobileColors()
  const styles = useThemedStyles(stylesSheet)
  const fieldStyles = useThemedStyles(groupFieldStylesSheet)
  const { value, onChange } = props
  const disabled = props.disabled === true
  const takesColor = props.takesColor !== false
  const takesOutfit = props.takesOutfit !== false
  const preview = previewOfAvatarChoice(value, props.fallbackPreview)
  const initialTab: StudioTab =
    value.kind === 'orcam'
      ? 'orcam'
      : value.kind === 'letter'
        ? 'letter'
        : value.kind === 'mascot'
          ? 'mascot'
          : 'mascot'
  const [tab, setTab] = useState<StudioTab>(initialTab)
  const [width, setWidth] = useState(0)
  const mascotColor =
    value.kind === 'mascot' ? (value.color ?? DEFAULT_BOT_AVATAR_COLOR) : DEFAULT_BOT_AVATAR_COLOR

  const tabs: { value: StudioTab; label: string }[] = useMemo(() => {
    const base: { value: StudioTab; label: string }[] = [
      { value: 'mascot', label: t('bots.picture.mascot', 'Mascot') },
      { value: 'orcam', label: t('bots.picture.orcamPresets', 'Minimal') },
      { value: 'letter', label: t('bots.picture.letterBadge', 'Initials') }
    ]
    if (value.kind === 'mascot' && takesColor) {
      base.push({ value: 'color', label: t('bots.picture.color', 'Color') })
    }
    if (value.kind === 'mascot' && takesOutfit) {
      base.push({ value: 'outfit', label: t('bots.picture.outfit', 'Outfit') })
    }
    return base
  }, [t, takesColor, takesOutfit, value.kind])
  const shownTab: StudioTab = tabs.some((entry) => entry.value === tab) ? tab : 'mascot'

  const gap = spacing.sm
  const fit = Math.max(1, Math.floor((width + gap) / (MIN_TILE + gap)))
  const columns = fit >= MAX_COLUMNS ? MAX_COLUMNS : Math.min(fit, 5)
  const tile = Math.max(0, Math.floor((width - gap * (columns - 1)) / columns))

  const mascotLook = (
    id: BotMascotId,
    tint: string | null = value.kind === 'mascot' ? value.color : null,
    outfit: BotAvatarOutfit | null = value.kind === 'mascot' ? value.outfit : null
  ): MobileBotAvatarSource => ({
    kind: 'mascot',
    id,
    ...(tint ? { color: tint } : {}),
    ...(outfit ? { outfit } : {})
  })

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
      <MobileSegmentedControl
        segments={tabs}
        selected={shownTab}
        onSelect={setTab}
        fill
        onSheet
        tabs
        style={styles.tabs}
      />
      <View
        style={styles.grid}
        accessibilityRole="radiogroup"
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      >
        {shownTab === 'mascot' || shownTab === 'color' || shownTab === 'outfit' ? (
          shownTab === 'mascot' ? (
            PICKABLE_BOT_MASCOT_IDS.map((id, index) => (
              <Tile
                key={id}
                label={t('bots.picture.mascotN', 'Mascot {{n}} of {{total}}', {
                  n: index + 1,
                  total: PICKABLE_BOT_MASCOT_IDS.length
                })}
                checked={value.kind === 'mascot' && value.id === id}
                disabled={disabled}
                size={tile}
                onPress={() =>
                  onChange({
                    kind: 'mascot',
                    id,
                    color: value.kind === 'mascot' ? value.color : null,
                    outfit: value.kind === 'mascot' ? value.outfit : null
                  })
                }
              >
                <MobileBotAvatar
                  avatar={mascotLook(
                    id,
                    value.kind === 'mascot' ? value.color : null,
                    value.kind === 'mascot' ? value.outfit : null
                  )}
                  size={tile - 6}
                />
              </Tile>
            ))
          ) : shownTab === 'color' && value.kind === 'mascot' ? (
            (() => {
              const swatches: readonly string[] = BOT_AVATAR_COLORS.some(
                (swatch) => swatch === mascotColor
              )
                ? BOT_AVATAR_COLORS
                : [...BOT_AVATAR_COLORS, mascotColor]
              return swatches.map((swatch) => {
                const [key, fallback] = COLOR_LABEL_KEYS[swatch] ?? [swatch, swatch]
                return (
                  <Tile
                    key={swatch}
                    label={t(key, fallback)}
                    checked={swatch === mascotColor}
                    disabled={disabled}
                    size={tile}
                    onPress={() =>
                      onChange({
                        kind: 'mascot',
                        id: value.id,
                        color: swatch === DEFAULT_BOT_AVATAR_COLOR ? null : swatch,
                        outfit: value.outfit
                      })
                    }
                  >
                    <MobileBotAvatar
                      avatar={mascotLook(value.id, swatch, value.outfit)}
                      size={tile - 6}
                    />
                  </Tile>
                )
              })
            })()
          ) : value.kind === 'mascot' ? (
            [null, ...BOT_AVATAR_OUTFITS].map((worn) => {
              const [key, fallback] = worn
                ? OUTFIT_LABEL_KEYS[worn]
                : ['bots.picture.outfitNone', '不穿戴']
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
            })
          ) : null
        ) : shownTab === 'orcam' ? (
          ORCAM_AVATAR_PRESETS.map((preset) => {
            const def = ORCAM_AVATARS[preset]
            return (
              <Tile
                key={preset}
                label={t(`bots.picture.orcamPreset.${preset}`, def.labelZh)}
                checked={value.kind === 'orcam' && value.preset === preset}
                disabled={disabled}
                size={tile}
                onPress={() => onChange({ kind: 'orcam', preset })}
              >
                <OrcaMBotAvatar preset={preset} size={tile - 6} />
              </Tile>
            )
          })
        ) : shownTab === 'letter' ? (
          <View style={styles.letterPanel}>
            <TextField
              value={value.kind === 'letter' ? value.text : ''}
              onChangeText={(next) =>
                onChange({
                  kind: 'letter',
                  text: cleanLetterAvatarText(next),
                  color: value.kind === 'letter' ? value.color : DEFAULT_LETTER_COLOR
                })
              }
              label={t('bots.picture.letterLabel', 'Initials or short name (up to 4 characters)')}
              placeholder="AI"
              maxLength={MAX_LETTER_AVATAR_LENGTH}
              autoCapitalize="characters"
              autoCorrect={false}
              editable={!disabled}
              style={fieldStyles.line}
            />
            <View style={styles.swatchGrid} accessibilityRole="radiogroup">
              {ORCAM_LETTER_COLORS.map((swatch) => {
                const selected =
                  (value.kind === 'letter' ? value.color : DEFAULT_LETTER_COLOR) === swatch.hex
                return (
                  <Pressable
                    key={swatch.hex}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: selected, disabled }}
                    accessibilityLabel={t(`bots.picture.letterColor.${swatch.zh}`, swatch.zh)}
                    disabled={disabled}
                    onPress={() =>
                      onChange({
                        kind: 'letter',
                        text: value.kind === 'letter' ? value.text : '',
                        color: swatch.hex
                      })
                    }
                    style={({ pressed }) => [
                      styles.swatch,
                      { backgroundColor: swatch.hex },
                      selected && styles.swatchOn,
                      pressed && pressedStyle
                    ]}
                  />
                )
              })}
            </View>
          </View>
        ) : null}
      </View>
      <View style={styles.photos}>
        <ListRow
          leading={<ImageUp size={18} color={colors.textSecondary} />}
          title={t('bots.picture.choosePhoto', 'Choose from Photos')}
          busy={props.photoBusy}
          disabled={disabled || props.photoBusy}
          onPress={props.onPickPhoto}
        />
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
  tabs: { marginTop: spacing.sm, marginBottom: spacing.sm },
  grid: {
    width: '100%',
    maxWidth: MAX_COLUMNS * BOT_HERO_FACE + (MAX_COLUMNS - 1) * spacing.sm,
    alignSelf: 'center',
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
  letterPanel: { width: '100%', gap: spacing.md },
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
  },
  photos: { marginTop: spacing.lg }
}))
