import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  filterLocalModeHosts,
  getLocalBrandConfig,
  isLocalFeatureEnabled,
  isLocalOnlyMode,
  isRemoteOnlyFeatureHidden,
  ORCAM_LOCAL_HOST_ID,
  setLocalOnlyModeOverride,
  type LocalModeFeature
} from './local-mode-config'

const REMOTE_FEATURES: LocalModeFeature[] = [
  'qrPairing',
  'multiHostPicker',
  'cloudRelay',
  'remoteOfflineWake',
  'remoteDesktopUpdate'
]

describe('local mode config', () => {
  afterEach(() => {
    setLocalOnlyModeOverride(null)
    vi.unstubAllEnvs()
  })

  it('defaults to local-only and honors explicit env switches', () => {
    expect(isLocalOnlyMode()).toBe(true)
    vi.stubEnv('EXPO_PUBLIC_ORCAM_LOCAL_ONLY', '0')
    expect(isLocalOnlyMode()).toBe(false)
    vi.stubEnv('EXPO_PUBLIC_ORCAM_LOCAL_ONLY', 'true')
    expect(isLocalOnlyMode()).toBe(true)
    vi.stubEnv('EXPO_PUBLIC_ORCAM_LOCAL_ONLY', '')
    vi.stubEnv('ORCAM_LOCAL_ONLY', 'false')
    expect(isLocalOnlyMode()).toBe(false)
  })

  it('keeps the Orca-M brand and single local host title centralized', () => {
    expect(getLocalBrandConfig()).toEqual({
      appName: 'Orca-M',
      localHostTitle: '本机 / This Phone',
      defaultProjectDir: '/sdcard/Download'
    })
  })

  it('hides every remote-only entry point in local mode and restores it upstream', () => {
    for (const feature of REMOTE_FEATURES) {
      expect(isRemoteOnlyFeatureHidden(feature)).toBe(true)
    }
    expect(isLocalFeatureEnabled('localHost')).toBe(true)
    expect(isLocalFeatureEnabled('localAgents')).toBe(true)
    expect(isRemoteOnlyFeatureHidden('localHost')).toBe(false)

    setLocalOnlyModeOverride(false)
    for (const feature of REMOTE_FEATURES) {
      expect(isRemoteOnlyFeatureHidden(feature)).toBe(false)
    }
    expect(isLocalFeatureEnabled('localHost')).toBe(false)
    expect(isLocalFeatureEnabled('localAgents')).toBe(false)
  })

  it('filters leftover remote hosts to the single local host only in local mode', () => {
    const hosts = [{ id: ORCAM_LOCAL_HOST_ID }, { id: 'remote-desktop' }]
    expect(filterLocalModeHosts(hosts).map((host) => host.id)).toEqual([ORCAM_LOCAL_HOST_ID])

    setLocalOnlyModeOverride(false)
    expect(filterLocalModeHosts(hosts).map((host) => host.id)).toEqual([
      ORCAM_LOCAL_HOST_ID,
      'remote-desktop'
    ])
  })
})
