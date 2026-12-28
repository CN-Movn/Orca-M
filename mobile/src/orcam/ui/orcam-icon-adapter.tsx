// Single integration point for Orca-M visual assets.
// MERGE POINT (r2-art-assets): once mobile/src/orcam/assets/index.ts lands, switch the four
// art primitives below to re-export from '../assets' without touching any screen file.
import type { ComponentType } from 'react'
import { Text, View } from 'react-native'
import Svg, { Path } from 'react-native-svg'
import {
  AVATAR_LABEL,
  AVATAR_TINT,
  BRAND_GLYPH,
  BRAND_LABEL,
  EMPTY_GLYPH,
  FALLBACK_ICON,
  ICON_MAP,
  STROKE_WIDTH,
  type OrcaMAvatarPreset,
  type OrcaMBrandId,
  type OrcaMEmptyKind,
  type OrcaMIconName
} from './orcam-icon-spec'

export type {
  OrcaMAvatarPreset,
  OrcaMBrandId,
  OrcaMEmptyKind,
  OrcaMIconName
} from './orcam-icon-spec'
export {
  ORCAM_AVATAR_PRESETS,
  ORCAM_BRAND_IDS,
  ORCAM_EMPTY_KINDS,
  ORCAM_ICON_NAMES,
  ORCAM_ICON_SPEC
} from './orcam-icon-spec'

export function OrcaMIcon({
  name,
  size = 20,
  color = 'currentColor',
  strokeWidth = STROKE_WIDTH,
  active = false
}: {
  name: OrcaMIconName
  size?: number
  color?: string
  strokeWidth?: number
  active?: boolean
}) {
  const Icon = ICON_MAP[name] ?? FALLBACK_ICON
  return (
    <Icon
      size={size}
      color={color}
      strokeWidth={strokeWidth}
      fill={active && color !== 'currentColor' ? color : 'none'}
    />
  )
}

export function OrcaMBrandMark({
  brand,
  size = 20,
  tone = 'subtle',
  dark = false
}: {
  brand: OrcaMBrandId
  size?: number
  tone?: 'mono' | 'subtle'
  dark?: boolean
}) {
  const label = BRAND_LABEL[brand] ?? brand.slice(0, 2).toUpperCase()
  const color = dark ? '#F4F5F7' : '#111317'
  const background = tone === 'mono' ? 'transparent' : dark ? '#262626' : '#F1F2F5'
  return (
    <OrcaMGlyph
      size={size}
      background={background}
      color={color}
      label={label}
      glyph={BRAND_GLYPH[brand] ?? 'box'}
    />
  )
}

export function OrcaMBotAvatar({
  preset,
  size = 40,
  dark = false
}: {
  preset: OrcaMAvatarPreset
  size?: number
  dark?: boolean
}) {
  const label = AVATAR_LABEL[preset] ?? preset.slice(0, 2).toUpperCase()
  const background = dark ? '#262626' : (AVATAR_TINT[preset] ?? '#EFEFF2')
  const color = dark ? '#F4F5F7' : '#111317'
  const glyph: OrcaMIconName =
    preset === 'orca'
      ? 'sparkles'
      : preset === 'docs'
        ? 'file'
        : preset === 'group'
          ? 'users'
          : preset === 'reviewer'
            ? 'shieldCheck'
            : 'bot'
  return (
    <OrcaMGlyph
      size={size}
      background={background}
      color={color}
      label={label}
      glyph={glyph}
      round
    />
  )
}

export function OrcaMEmptyIllustration({
  kind,
  size = 56,
  color = 'currentColor'
}: {
  kind: OrcaMEmptyKind
  size?: number
  color?: string
}) {
  return <OrcaMIcon name={EMPTY_GLYPH[kind] ?? 'box'} size={size} color={color} strokeWidth={1.5} />
}

/** Uses the existing Orca-M mark; r2-art-assets will swap in the exact monochrome MCode vector. */
export function OrcaMAppLogo({
  size = 32,
  variant = 'square'
}: {
  size?: number
  variant?: 'square' | 'monochrome' | 'dark'
}) {
  const background = variant === 'square' ? '#FFFFFF' : 'transparent'
  const ink = variant === 'dark' ? '#F4F5F7' : '#111317'
  return (
    <Svg width={size} height={size} viewBox="0 0 108 108" fill="none">
      {variant === 'square' ? <Path d="M0 0H108V108H0Z" fill={background} /> : null}
      <Path
        d="M36 68V41L54 57L72 41V68"
        stroke={ink}
        strokeWidth={10.06}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M48.8 65.5L53.6 69.7L48.8 73.9"
        stroke={variant === 'dark' ? '#9CA3AF' : '#68717E'}
        strokeWidth={3.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M55.8 73.9H62.6"
        stroke={variant === 'dark' ? '#6B7280' : '#949DAA'}
        strokeWidth={3.2}
        strokeLinecap="round"
      />
    </Svg>
  )
}

function OrcaMGlyph({
  size,
  background,
  color,
  label,
  glyph,
  round = false
}: {
  size: number
  background: string
  color: string
  label: string
  glyph: OrcaMIconName
  round?: boolean
}) {
  const Icon = ICON_MAP[glyph] ?? FALLBACK_ICON
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: round ? size / 2 : Math.max(6, size * 0.28),
        backgroundColor: background,
        alignItems: 'center',
        justifyContent: 'center'
      }}
    >
      <Text style={{ color, fontSize: Math.max(10, size * 0.34), fontWeight: '700' }}>{label}</Text>
      <View style={{ position: 'absolute', right: 2, bottom: 2, opacity: 0.55 }}>
        <Icon size={Math.max(12, size * 0.52)} color={color} strokeWidth={STROKE_WIDTH} />
      </View>
    </View>
  )
}

export type OrcaMIconComponent = ComponentType<{
  name: OrcaMIconName
  size?: number
  color?: string
  strokeWidth?: number
  active?: boolean
}>
