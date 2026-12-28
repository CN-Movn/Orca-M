import type { ComponentType } from 'react'
import { OrcaMIcon as OrcaMAssetIcon, type OrcaMIconName } from '../assets'

// Single integration point for Orca-M visual assets: every Orca-M screen renders the
// dedicated art worker's unified vector system from mobile/src/orcam/assets.
export {
  OrcaMAppLogo,
  OrcaMBotAvatar,
  OrcaMBrandMark,
  OrcaMEmptyIllustration,
  OrcaMIcon,
  ORCAM_ASSET_SPEC,
  ORCAM_ASSET_SPEC as ORCAM_ICON_SPEC,
  ORCAM_AVATAR_PRESETS,
  ORCAM_AVATARS,
  ORCAM_BRAND_IDS,
  ORCAM_BRANDS,
  ORCAM_CUSTOM_ICONS,
  ORCAM_EMPTY_ILLUSTRATIONS,
  ORCAM_EMPTY_KINDS,
  ORCAM_ICON_GROUPS,
  ORCAM_ICON_NAMES,
  ORCAM_ICON_SOURCES,
  ORCAM_LEGACY_LOGO,
  ORCAM_LEGACY_LOGO_DARK,
  ORCAM_SETTINGS_ENTRIES
} from '../assets'

export type {
  OrcaMAppLogoProps,
  OrcaMAppLogoVariant,
  OrcaMAvatarDef,
  OrcaMAvatarPreset,
  OrcaMBotAvatarProps,
  OrcaMBrandDef,
  OrcaMBrandId,
  OrcaMBrandMarkProps,
  OrcaMBrandTone,
  OrcaMEmptyDef,
  OrcaMEmptyIllustrationProps,
  OrcaMEmptyKind,
  OrcaMIconName,
  OrcaMIconProps,
  OrcaMIconSource
} from '../assets'

export type OrcaMIconComponent = ComponentType<{
  name: OrcaMIconName
  size?: number
  color?: string
  strokeWidth?: number
  active?: boolean
}>

type OrcaMIconButtonProps = {
  size?: number
  color?: string
  strokeWidth?: number
}

/** Adapts an Orca-M icon to components that take a Lucide-style stateless icon prop. */
export function orcaMIconButton(name: OrcaMIconName): ComponentType<OrcaMIconButtonProps> {
  return function OrcaMIconButton({ size, color, strokeWidth }: OrcaMIconButtonProps) {
    return (
      <OrcaMAssetIcon
        name={name}
        size={size}
        color={color}
        {...(strokeWidth !== undefined && { strokeWidth })}
      />
    )
  }
}
