import { useMobileColorScheme } from '../../../theme/use-mobile-color-scheme'
import Svg, { Path, Rect } from 'react-native-svg'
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

  return (
    <Svg
      width={size}
      height={size}
      viewBox={ORCAM_LOGO.viewBox}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {!monochrome && <Rect width="100%" height="100%" fill={palette.background} />}
      <Path d={ORCAM_LOGO.path} fill={monochrome ? (color ?? ink) : palette.fill} />
    </Svg>
  )
}
