import { useMobileColorScheme } from '../../../theme/use-mobile-color-scheme'
import Svg, { G, Path } from 'react-native-svg'
import { ORCAM_ASSET_SPEC } from '../spec'
import { ORCAM_BRANDS, type OrcaMBrandMarkProps } from './brand-marks'

export function OrcaMBrandMark({
  brand,
  size = 24,
  tone = ORCAM_ASSET_SPEC.brand.defaultTone,
  dark: override
}: OrcaMBrandMarkProps): React.JSX.Element {
  const scheme = useMobileColorScheme()
  const dark = override ?? scheme === 'dark'
  const def = ORCAM_BRANDS[brand]
  const color =
    tone === 'subtle'
      ? dark
        ? def.accent.dark
        : def.accent.light
      : dark
        ? ORCAM_ASSET_SPEC.colors.dark.primary
        : ORCAM_ASSET_SPEC.colors.light.primary

  return (
    <Svg
      width={size}
      height={size}
      viewBox={`0 0 ${ORCAM_ASSET_SPEC.brand.viewBox} ${ORCAM_ASSET_SPEC.brand.viewBox}`}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <G transform={def.transform}>
        {def.shapes.map((shape, index) => (
          <Path
            key={index}
            d={shape.d}
            fill={color}
            fillOpacity={shape.opacity ?? 1}
            fillRule={shape.fillRule ?? 'nonzero'}
          />
        ))}
      </G>
    </Svg>
  )
}
