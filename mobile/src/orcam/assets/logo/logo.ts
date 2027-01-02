import { ORCAM_ASSET_SPEC } from '../spec'

const { logo } = ORCAM_ASSET_SPEC

const LOGO_BLACK = '#000000'
const LOGO_WHITE = '#FFFFFF'

// D1-b2 (optical equal-weight whale-fluke M) from proposal-c1.svg (geometrically centered), mapped to 100 units.
export const ORCAM_LOGO = {
  viewBox: `0 0 ${logo.viewBox} ${logo.viewBox}`,
  paths: [
    'M-135 86V-53C-135 -90 -108 -99 -81 -70L-8 5C25 -60 67 -82 119 -74C104 -46 78 -59 44 2C27 32.5 14 55 1 73C-25 59 -51 25 -75.3 -5L-79.3 44Q-82.3 78 -135 86Z',
    'M80 86V32C80 -5 102.9 -14 128.9 -33V44Q128.9 78 80 86Z'
  ] as const,
  background: LOGO_BLACK,
  fill: LOGO_WHITE,
  cornerRadius: 23,
  transform: 'translate(50.5838486328125 50.114939945703125) scale(0.19142578125)'
} as const

export const ORCAM_LOGO_DARK = {
  background: LOGO_BLACK,
  fill: LOGO_WHITE,
  stroke: LOGO_WHITE,
  strokeOpacity: 0.12
} as const

export type OrcaMAppLogoVariant = 'square' | 'monochrome' | 'dark'

export type OrcaMAppLogoProps = {
  size?: number
  variant?: OrcaMAppLogoVariant
  color?: string
}
