import { createAppUpdateChecker, undismissedAppUpdate } from '../app-update/app-update-checker'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { isOrcamRelease, orcamReleaseSource, updateInterval } from './orcam-update-policy'
import { isRemoteOnlyFeatureHidden } from './local-mode-config'
vi.mock('@react-native-async-storage/async-storage', () => ({ default: {} }))
afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('Orca-M releases', () => {
  it.each([
    ['daily', 86400000],
    ['three-days', 259200000],
    ['weekly', 604800000],
    ['never', Infinity]
  ] as const)('uses %s cadence', (policy, ms) => expect(updateInterval(policy)).toBe(ms))
  it('keeps cached and early manual results off home, then honors the next interval and dismissal', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(1000)
    const latest = {
      version: '1.1.0',
      url: 'https://github.com/CN-Movn/Orca-M/releases/tag/v1.1.0'
    }
    let checks = 0
    const checker = createAppUpdateChecker({
      installedVersion: '1.0.0',
      source: {
        async check() {
          checks++
          return { kind: 'available', ...latest }
        }
      },
      now: () => Date.now(),
      interval: () => updateInterval('three-days'),
      setTimer: (fn, ms) => setTimeout(fn, ms),
      clearTimer: (timer) => clearTimeout(timer),
      subscribeForeground: () => () => {},
      loadPreferences: async () => ({ lastCheckedAt: 1000, latest, dismissedVersion: null }),
      saveCheck: async () => {},
      saveDismissedVersion: async () => {}
    })
    const stop = checker.start()
    try {
      await checker.checkNow()
      expect(undismissedAppUpdate(checker.getSnapshot())).toBeNull()
      await vi.advanceTimersByTimeAsync(259199999)
      expect(checks).toBe(1)
      await vi.advanceTimersByTimeAsync(1)
      expect(undismissedAppUpdate(checker.getSnapshot())).toEqual(latest)
      checker.dismiss(latest.version)
      await Promise.resolve()
      expect(undismissedAppUpdate(checker.getSnapshot())).toBeNull()
    } finally {
      stop()
    }
  })
  it('ignores upstream notices and cached releases', () => {
    expect(isRemoteOnlyFeatureHidden('remoteDesktopUpdate')).toBe(true)
    expect(isOrcamRelease('https://github.com/stablyai/orca/releases/tag/v0.0.86')).toBe(false)
  })
  it.each([
    [404, null, 'up-to-date'],
    [200, 'v0.2.0', 'available'],
    [200, 'v0.1.0', 'up-to-date'],
    [0, null, 'failed'],
    [403, null, 'rate-limited'],
    [429, null, 'rate-limited'],
    [503, null, 'server-error']
  ] as const)('reports manual check %s %s as %s', async (status, tag, outcome) => {
    vi.stubGlobal('fetch', async () => {
      if (!status) {
        throw new TypeError('Network request failed')
      }
      return Response.json({ tag_name: tag }, { status, headers: { 'x-ratelimit-remaining': '0' } })
    })
    const checker = createAppUpdateChecker({
      installedVersion: '0.1.0',
      source: orcamReleaseSource,
      now: Date.now,
      setTimer: (fn, ms) => setTimeout(fn, ms),
      clearTimer: clearTimeout,
      subscribeForeground: () => () => {},
      loadPreferences: async () => ({ lastCheckedAt: null, latest: null, dismissedVersion: null }),
      saveCheck: async () => {},
      saveDismissedVersion: async () => {}
    })
    expect(await checker.checkNow()).toBe(outcome)
    expect(checker.getSnapshot().available?.version).toBe(
      outcome === 'available' ? '0.2.0' : undefined
    )
  })
  it.each([
    ['v1.10.0', 'available'],
    ['1.9.0', 'current'],
    ['v1.8.99', 'current'],
    ['v2.0.0-beta.1', 'current'],
    ['invalid', 'current'],
    [null, 'current']
  ])('handles %s', async (tag, kind) => {
    vi.stubGlobal('fetch', async (url: string) => {
      expect(url).toBe('https://api.github.com/repos/CN-Movn/Orca-M/releases/latest')
      return tag === null ? new Response(null, { status: 404 }) : Response.json({ tag_name: tag })
    })
    const result = await orcamReleaseSource.check('1.9.0', new AbortController().signal)
    expect(result.kind).toBe(kind)
    if (result.kind === 'available') {
      expect(result.url).toBe('https://github.com/CN-Movn/Orca-M/releases/tag/v1.10.0')
    }
  })
})
