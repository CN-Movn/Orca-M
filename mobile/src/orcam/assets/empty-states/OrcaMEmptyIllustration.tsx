import { useMobileColorScheme } from '../../../theme/use-mobile-color-scheme'
import Svg, { Path } from 'react-native-svg'
import { ORCAM_ASSET_SPEC } from '../spec'
import { ORCAM_EMPTY_ILLUSTRATIONS, type OrcaMEmptyIllustrationProps } from './empty-illustrations'

export function OrcaMEmptyIllustration({
  kind,
  size = ORCAM_ASSET_SPEC.empty.defaultSize,
  color: override
}: OrcaMEmptyIllustrationProps): React.JSX.Element {
  const scheme = useMobileColorScheme()
  const color = override ?? ORCAM_ASSET_SPEC.colors[scheme].secondary
  const def = ORCAM_EMPTY_ILLUSTRATIONS[kind]

  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {def.shapes.map((shape, index) => (
        <Path
          key={index}
          d={shape.d}
          fill={shape.fill ? color : 'none'}
          fillRule={shape.fillRule ?? 'nonzero'}
          stroke={shape.fill ? 'none' : color}
          strokeWidth={shape.fill ? 0 : ORCAM_ASSET_SPEC.empty.strokeWidth}
          strokeLinecap={ORCAM_ASSET_SPEC.strokeLinecap}
          strokeLinejoin={ORCAM_ASSET_SPEC.strokeLinejoin}
        />
      ))}
    </Svg>
  )
}
