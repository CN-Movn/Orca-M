import Svg, { Path, Rect } from 'react-native-svg'
import { ORCAM_ASSET_SPEC } from '../spec'
import { ORCAM_LEGACY_LOGO, ORCAM_LEGACY_LOGO_DARK, type OrcaMAppLogoProps } from './legacy-logo'

const STROKE = {
  fill: 'none',
  strokeLinecap: 'round',
  strokeLinejoin: 'round'
} as const

export function OrcaMAppLogo({
  size = ORCAM_ASSET_SPEC.logo.defaultSize,
  variant = 'square',
  color
}: OrcaMAppLogoProps): React.JSX.Element {
  const { mark, prompt, cursor } = ORCAM_LEGACY_LOGO.paths
  const isDark = variant === 'dark'
  const isMonochrome = variant === 'monochrome'
  const ink = isMonochrome ? (color ?? ORCAM_ASSET_SPEC.colors.light.primary) : undefined

  return (
    <Svg
      width={size}
      height={size}
      viewBox={ORCAM_LEGACY_LOGO.viewBox}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {variant === 'square' ? (
        <Rect width={108} height={108} fill={ORCAM_LEGACY_LOGO.background} />
      ) : null}
      {isDark ? <Rect width={108} height={108} fill={ORCAM_LEGACY_LOGO_DARK.background} /> : null}
      <Path
        {...STROKE}
        d={mark.d}
        stroke={isMonochrome ? ink : isDark ? ORCAM_LEGACY_LOGO_DARK.strokes.mark : mark.stroke}
        strokeOpacity={isMonochrome ? 1 : undefined}
        strokeWidth={mark.strokeWidth}
      />
      <Path
        {...STROKE}
        d={prompt.d}
        stroke={isMonochrome ? ink : isDark ? ORCAM_LEGACY_LOGO_DARK.strokes.prompt : prompt.stroke}
        strokeOpacity={isMonochrome ? 0.7 : 1}
        strokeWidth={prompt.strokeWidth}
      />
      <Path
        {...STROKE}
        d={cursor.d}
        stroke={isMonochrome ? ink : isDark ? ORCAM_LEGACY_LOGO_DARK.strokes.cursor : cursor.stroke}
        strokeOpacity={isMonochrome ? 0.45 : 1}
        strokeWidth={cursor.strokeWidth}
      />
    </Svg>
  )
}
