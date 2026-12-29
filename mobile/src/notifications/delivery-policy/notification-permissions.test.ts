import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  getPermissionsAsync: vi.fn(),
  requestPermissionsAsync: vi.fn(),
  refreshNotification: vi.fn(),
  isLocalOnlyMode: vi.fn(() => true)
}))

vi.mock('expo-notifications', () => ({
  getPermissionsAsync: mocks.getPermissionsAsync,
  requestPermissionsAsync: mocks.requestPermissionsAsync
}))
vi.mock('react-native', () => ({
  Platform: { OS: 'android', Version: 37 }
}))
vi.mock('../../orcam/local-host-bridge', () => ({
  getLocalHostBridge: () => ({ refreshNotification: mocks.refreshNotification })
}))
vi.mock('../../orcam/local-mode-config', () => ({
  isLocalOnlyMode: mocks.isLocalOnlyMode
}))

import { ensureNotificationPermissions } from './notification-permissions'

describe('local host notification refresh after permission grant', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.isLocalOnlyMode.mockReturnValue(true)
    mocks.refreshNotification.mockResolvedValue(undefined)
  })

  it('refreshes the foreground notification immediately when permission is granted', async () => {
    mocks.getPermissionsAsync.mockResolvedValue({ status: 'undetermined', canAskAgain: true })
    mocks.requestPermissionsAsync.mockResolvedValue({ status: 'granted' })
    expect(await ensureNotificationPermissions()).toBe(true)
    expect(mocks.refreshNotification).toHaveBeenCalledTimes(1)
  })

  it('does not refresh when permission is denied', async () => {
    mocks.getPermissionsAsync.mockResolvedValue({ status: 'undetermined', canAskAgain: true })
    mocks.requestPermissionsAsync.mockResolvedValue({ status: 'denied' })
    expect(await ensureNotificationPermissions()).toBe(false)
    expect(mocks.refreshNotification).not.toHaveBeenCalled()
  })

  it('refreshes when the permission was already granted', async () => {
    mocks.getPermissionsAsync.mockResolvedValue({ status: 'granted', canAskAgain: true })
    expect(await ensureNotificationPermissions()).toBe(true)
    expect(mocks.requestPermissionsAsync).not.toHaveBeenCalled()
    expect(mocks.refreshNotification).toHaveBeenCalledTimes(1)
  })

  it('does not touch the local host outside local-only mode', async () => {
    mocks.isLocalOnlyMode.mockReturnValue(false)
    mocks.getPermissionsAsync.mockResolvedValue({ status: 'undetermined', canAskAgain: true })
    mocks.requestPermissionsAsync.mockResolvedValue({ status: 'granted' })
    expect(await ensureNotificationPermissions()).toBe(true)
    expect(mocks.refreshNotification).not.toHaveBeenCalled()
  })
})
