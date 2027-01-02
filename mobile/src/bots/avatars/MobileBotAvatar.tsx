import { Image, StyleSheet, Text, View } from 'react-native'
import { themedStyleSheet, useThemedStyles } from '../../theme/themed-styles'
import type { MobileBotAvatarSource } from '../host-bot-row-facts'
import { useBotAvatarUpload } from './bot-avatar-uploads'
import { mobileBotMascotAsset, mobileBotMascotRimAsset } from './mobile-bot-mascot-assets'
import {
  mobileBotOutfitAsset,
  mobileBotOutfitReplacesPicture,
  OUTFIT_SHEET_COLUMNS,
  OUTFIT_SHEET_ROWS
} from './mobile-bot-outfit-assets'
import type { BotMascotId } from '../../../../src/shared/bot-avatar'
import type { BotAvatarOutfit } from '../../../../src/shared/bots/avatars/bot-avatar-outfit'
import {
  DEFAULT_BOT_AVATAR_COLOR,
  isDarkBotAvatarColor
} from '../../../../src/shared/bots/avatars/bot-avatar-color'

/** A bot at the top of a page (create, identity, import, share); an inline one, beside rows, takes 48. */
export const BOT_HERO_FACE = 72
export const BOT_INLINE_FACE = 48

/** The bot's picture as the desktop sidebar draws it: a mascot, its upload, or its emoji or initial. */
export function MobileBotAvatar({
  avatar,
  size = 16,
  circular = false
}: {
  avatar: MobileBotAvatarSource
  size?: number
  circular?: boolean
}) {
  const styles = useThemedStyles(stylesSheet)
  const upload = useBotAvatarUpload(
    avatar.kind === 'upload' ? avatar.botId : null,
    avatar.kind === 'upload' ? avatar.avatar : null,
    avatar.kind === 'upload' ? avatar.hostKey : undefined
  )
  const frame = { width: size, height: size, borderRadius: circular ? size / 2 : size / 4 }
  const picture = (uri: string) => (
    <Image source={{ uri }} style={[styles.tile, frame]} accessibilityIgnoresInvertColors />
  )
  if (avatar.kind === 'image') {
    return picture(avatar.uri)
  }
  if (avatar.kind === 'upload' && upload) {
    return picture(upload)
  }
  if (avatar.kind === 'text') {
    const text = avatar.text
    const color = avatar.color
    const dark = color !== undefined && isDarkBotAvatarColor(color)
    const letterColor = color === undefined ? undefined : dark ? '#FFFFFF' : '#111317'
    return (
      <View style={[styles.tile, frame, color !== undefined && { backgroundColor: color }]}>
        <Text
          style={[
            styles.letter,
            {
              fontSize: Math.round(size * (Array.from(text).length > 2 ? 0.36 : 0.52)),
              ...(letterColor ? { color: letterColor } : {})
            }
          ]}
          numberOfLines={1}
        >
          {text}
        </Text>
      </View>
    )
  }
  const mascot: Extract<MobileBotAvatarSource, { kind: 'mascot' }> =
    avatar.kind === 'mascot' ? avatar : { kind: 'mascot', id: 'A1' }
  const color = mascot.color ?? DEFAULT_BOT_AVATAR_COLOR
  // A bundled picture keeps its own pixel size unless told otherwise.
  const layer = { width: size, height: size }
  return (
    <View style={[styles.tile, frame, { backgroundColor: color }]}>
      {isDarkBotAvatarColor(color) ? (
        <Image
          source={mobileBotMascotRimAsset(mascot.id)}
          style={[StyleSheet.absoluteFill, layer]}
          accessibilityIgnoresInvertColors
        />
      ) : null}
      {mascot.outfit && mobileBotOutfitReplacesPicture(mascot.outfit) ? null : (
        <Image
          source={mobileBotMascotAsset(mascot.id)}
          style={[StyleSheet.absoluteFill, layer]}
          accessibilityIgnoresInvertColors
        />
      )}
      {mascot.outfit ? <OutfitLayer outfit={mascot.outfit} id={mascot.id} size={size} /> : null}
    </View>
  )
}

/** The mascot's cell of its outfit's sheet: the sheet drawn at `size` per cell, shifted under a `size` window. */
function OutfitLayer({
  outfit,
  id,
  size
}: {
  outfit: BotAvatarOutfit
  id: BotMascotId
  size: number
}) {
  const styles = useThemedStyles(stylesSheet)
  const { sheet, left, top } = mobileBotOutfitAsset(outfit, id)
  return (
    <View style={[StyleSheet.absoluteFill, styles.window]}>
      <Image
        source={sheet}
        style={{
          position: 'absolute',
          left: left * size,
          top: top * size,
          width: size * OUTFIT_SHEET_COLUMNS,
          height: size * OUTFIT_SHEET_ROWS
        }}
        accessibilityIgnoresInvertColors
      />
    </View>
  )
}

const stylesSheet = themedStyleSheet((colors) => ({
  tile: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.translucentFill,
    overflow: 'hidden'
  },
  window: {
    overflow: 'hidden'
  },
  letter: {
    color: colors.textSecondary,
    fontWeight: '600'
  }
}))
