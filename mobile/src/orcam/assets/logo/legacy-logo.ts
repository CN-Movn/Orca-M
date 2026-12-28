// Verbatim extraction of the legacy MCode adaptive icon (drawable/mcode_icon_mono.xml + mcode_icon_bg.xml).
export const ORCAM_LEGACY_LOGO = {
  viewBox: '0 0 108 108',
  viewBoxSize: 108,
  background: '#FFFFFF',
  paths: {
    mark: {
      d: 'M36,68 L36,41 L54,57 L72,41 L72,68',
      stroke: '#111317',
      strokeWidth: 10.06
    },
    prompt: {
      d: 'M48.8,65.5 L53.6,69.7 L48.8,73.9',
      stroke: '#68717E',
      strokeWidth: 3.2
    },
    cursor: {
      d: 'M55.8,73.9 L62.6,73.9',
      stroke: '#949DAA',
      strokeWidth: 3.2
    }
  }
} as const

export const ORCAM_LEGACY_LOGO_DARK = {
  background: '#18181B',
  strokes: {
    mark: '#F4F5F7',
    prompt: '#9CA3AF',
    cursor: '#68717E'
  }
} as const

export type OrcaMAppLogoVariant = 'square' | 'monochrome' | 'dark'

export type OrcaMAppLogoProps = {
  size?: number
  variant?: OrcaMAppLogoVariant
  color?: string
}
