export type OrcaMThemeMode = 'light' | 'dark'
export type OrcaMSignalName = 'error' | 'needsYou' | 'delivered' | 'running' | 'idle'
export type OrcaMSignalPriority = 'error' | 'needsYou' | 'delivered' | 'idle'

// Single source of truth for Orca-M's quiet-paper art direction.
export const ORCAM_ASSET_SPEC = {
  viewBox: 24,
  viewBoxSize: 24,
  opticalSafeFrame: 20,
  safeInset: 2,
  strokeWidth: 1.75,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  activeFillOpacity: 0.12,
  colors: {
    light: {
      primary: '#111317',
      secondary: '#525866',
      background: '#F6F6F7',
      surface: '#FFFFFF'
    },
    dark: {
      primary: '#F4F5F7',
      secondary: '#9CA3AF',
      background: '#0E0E10',
      surface: '#18181B'
    }
  },
  signals: {
    error: '#E5484D',
    needsYou: '#E5A000',
    delivered: '#2E9E5B',
    running: '#525866',
    idle: '#9CA3AF'
  },
  signalPriority: ['error', 'needsYou', 'delivered', 'idle'] as readonly OrcaMSignalPriority[],
  brand: {
    viewBox: 24,
    opticalSafeFrame: 20,
    safeInset: 2,
    defaultTone: 'mono'
  },
  avatar: {
    viewBox: 48,
    defaultSize: 40,
    strokeWidth: 2,
    cornerRadius: 11
  },
  empty: {
    viewBox: 64,
    defaultSize: 64,
    strokeWidth: 1.5
  },
  logo: {
    viewBox: 100,
    defaultSize: 40
  }
} as const

export type OrcaMAssetSpec = typeof ORCAM_ASSET_SPEC
