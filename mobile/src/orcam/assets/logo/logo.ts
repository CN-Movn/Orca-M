import { ORCAM_ASSET_SPEC } from '../spec'

const { logo } = ORCAM_ASSET_SPEC

const LOGO_BLACK = '#000000'
const LOGO_WHITE = '#FFFFFF'

// M silhouette occupies 56% of the badge side, centered on the path's optical bbox (51, 54.73875).
const LOGO_SCALE = 56 / 90
const LOGO_TRANSLATE_X = 50 - 51 * LOGO_SCALE
const LOGO_TRANSLATE_Y = 50 - 54.73875 * LOGO_SCALE

export const ORCAM_LOGO = {
  viewBox: `0 0 ${logo.viewBox} ${logo.viewBox}`,
  path: 'M6 81V29C6 19 17 15 24 22L48 46C58 30 70 19 93 19H96C93 25 86 31 78 35C66 41 60 53 55 64Q50 74 42 67L26 51V81A10 10 0 0 1 6 81ZM74 81V62Q74 48 94 38V81A10 10 0 0 1 74 81Z',
  background: LOGO_BLACK,
  fill: LOGO_WHITE,
  cornerRadius: 23,
  transform: `translate(${LOGO_TRANSLATE_X} ${LOGO_TRANSLATE_Y}) scale(${LOGO_SCALE})`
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
