import { useMobileColorScheme } from '../../../theme/use-mobile-color-scheme'
import Svg, { Path, Rect } from 'react-native-svg'
import { ORCAM_ASSET_SPEC } from '../spec'
import { ORCAM_AVATARS, type OrcaMBotAvatarProps } from './avatar-presets'

export function OrcaMBotAvatar({
  preset,
  size = ORCAM_ASSET_SPEC.avatar.defaultSize,
  dark: override
}: OrcaMBotAvatarProps): React.JSX.Element {
  const scheme = useMobileColorScheme()
  const dark = override ?? scheme === 'dark'
  const def = ORCAM_AVATARS[preset]
  const ink = dark ? def.ink.dark : def.ink.light
  const accent = dark ? def.accent.dark : def.accent.light

  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Rect
        width={48}
        height={48}
        rx={ORCAM_ASSET_SPEC.avatar.cornerRadius}
        fill={dark ? def.background.dark : def.background.light}
      />
      {def.shapes.map((shape, index) => {
        const color = shape.role === 'accent' ? accent : ink
        return shape.fill ? (
          <Path key={index} d={shape.d} fill={color} fillRule={shape.fillRule ?? 'nonzero'} />
        ) : (
          <Path
            key={index}
            d={shape.d}
            fill="none"
            stroke={color}
            strokeWidth={shape.strokeWidth ?? ORCAM_ASSET_SPEC.avatar.strokeWidth}
            strokeLinecap={ORCAM_ASSET_SPEC.strokeLinecap}
            strokeLinejoin={ORCAM_ASSET_SPEC.strokeLinejoin}
          />
        )
      })}
    </Svg>
  )
}
