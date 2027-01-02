import { useMobileColorScheme } from '../../../theme/use-mobile-color-scheme'
import Svg, { G, Path, Rect } from 'react-native-svg'
import { ORCAM_ASSET_SPEC } from '../spec'
import { ORCAM_LOGO, ORCAM_LOGO_DARK, type OrcaMAppLogoProps } from './logo'

export function OrcaMAppLogo({
  size = ORCAM_ASSET_SPEC.logo.defaultSize,
  variant,
  color
}: OrcaMAppLogoProps): React.JSX.Element {
  const scheme = useMobileColorScheme()

  const palette =
    variant === 'dark' || (variant === undefined && scheme === 'dark')
      ? ORCAM_LOGO_DARK
      : ORCAM_LOGO
  const monochrome = variant === 'monochrome'
  const ink = ORCAM_ASSET_SPEC.colors.light.primary
  const viewBoxSize = ORCAM_ASSET_SPEC.logo.viewBox
  const outlined = !monochrome && scheme === 'dark'
  const strokeWidth = outlined ? viewBoxSize / size : 0
  const inset = strokeWidth / 2

  return (
    <Svg
      width={size}
      height={size}
      viewBox={ORCAM_LOGO.viewBox}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {!monochrome && (
        <Rect
          x={inset}
          y={inset}
          width={viewBoxSize - strokeWidth}
          height={viewBoxSize - strokeWidth}
          rx={ORCAM_LOGO.cornerRadius}
          fill={palette.background}
          {...(outlined && {
            stroke: ORCAM_LOGO_DARK.stroke,
            strokeOpacity: ORCAM_LOGO_DARK.strokeOpacity,
            strokeWidth
          })}
        />
      )}
      <G transform={ORCAM_LOGO.transform}>
        {ORCAM_LOGO.paths.map((d) => (
          <Path key={d} d={d} fill={monochrome ? (color ?? ink) : palette.fill} />
        ))}
      </G>
    </Svg>
  )
}
