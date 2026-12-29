import { useMobileColorScheme } from '../../../theme/use-mobile-color-scheme'
import Svg, { Path } from 'react-native-svg'
import { ORCAM_ASSET_SPEC } from '../spec'
import {
  ORCAM_CUSTOM_ICONS,
  type OrcaMCustomIconDef,
  type OrcaMCustomIconName
} from './custom-icons'
import { ORCAM_LUCIDE_ICONS } from './lucide-icons'
import { ORCAM_ICON_SOURCES, type OrcaMIconName } from './icon-sources'

export type OrcaMIconProps = {
  name: OrcaMIconName
  size?: number
  color?: string
  strokeWidth?: number
  active?: boolean
}

const CUSTOM_ICONS: Record<OrcaMCustomIconName, OrcaMCustomIconDef> = ORCAM_CUSTOM_ICONS

export function OrcaMIcon({
  name,
  size = 24,
  color,
  strokeWidth = ORCAM_ASSET_SPEC.strokeWidth,
  active = false
}: OrcaMIconProps): React.JSX.Element {
  const scheme = useMobileColorScheme()

  const source = ORCAM_ICON_SOURCES[name]

  if (source.kind === 'lucide') {
    const LucideComponent = ORCAM_LUCIDE_ICONS[source.icon]
    const resolvedColor = color ?? ORCAM_ASSET_SPEC.colors[scheme].primary
    return (
      <LucideComponent
        size={size}
        color={resolvedColor}
        strokeWidth={strokeWidth}
        fill={active ? resolvedColor : 'none'}
        fillOpacity={active ? ORCAM_ASSET_SPEC.activeFillOpacity : undefined}
        absoluteStrokeWidth={false}
      />
    )
  }

  const glyph = CUSTOM_ICONS[source.glyph]
  const shapes = active && glyph.active ? glyph.active : glyph.idle
  const resolvedColor = color ?? source.defaultColor ?? ORCAM_ASSET_SPEC.colors[scheme].primary

  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {shapes.map((shape, index) => {
        const mode = shape.fill ?? 'stroke'
        return (
          <Path
            key={index}
            d={shape.d}
            fill={mode === 'stroke' ? 'none' : resolvedColor}
            fillOpacity={mode === 'soft' ? ORCAM_ASSET_SPEC.activeFillOpacity : 1}
            fillRule={shape.fillRule ?? 'nonzero'}
            stroke={mode === 'solid' ? 'none' : resolvedColor}
            strokeWidth={mode === 'solid' ? 0 : strokeWidth}
            strokeLinecap={ORCAM_ASSET_SPEC.strokeLinecap}
            strokeLinejoin={ORCAM_ASSET_SPEC.strokeLinejoin}
          />
        )
      })}
    </Svg>
  )
}
