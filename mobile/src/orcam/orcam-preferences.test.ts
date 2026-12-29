import { it, expect, vi } from 'vitest'
const storage = vi.hoisted(() => ({
  getItem: vi.fn<() => Promise<string>>(),
  setItem: vi.fn(async (_key: string, _value: string) => {})
}))
vi.mock('@react-native-async-storage/async-storage', () => ({ default: storage }))
it('preserves taps before storage hydration and persists other saved fields', async () => {
  let resolve!: (raw: string) => void
  storage.getItem.mockReturnValueOnce(
    new Promise<string>((done) => {
      resolve = done
    })
  )
  const prefs = await import('./orcam-preferences')
  prefs.setOrcamPreference('keepScreenOn', true)
  resolve(JSON.stringify({ keepScreenOn: false, cliUpdatePolicy: 'off', autoTrustFolders: true }))
  await prefs.hydrateOrcamPreferences()
  await vi.waitFor(() => expect(storage.setItem.mock.calls.length).toBeGreaterThan(0))
  const saved = JSON.parse(storage.setItem.mock.calls[0]![1])
  expect(saved.keepScreenOn).toBe(true)
  expect(saved.cliUpdatePolicy).toBe('off')
  expect(saved).not.toHaveProperty('autoTrustFolders')
})
