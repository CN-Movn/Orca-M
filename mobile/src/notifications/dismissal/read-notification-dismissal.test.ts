import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  getPresentedNotificationsAsync: vi.fn(),
  dismissNotificationAsync: vi.fn(),
  setBadgeCountAsync: vi.fn(),
  loadHostCatalog: vi.fn(),
  resolveHostIdForFingerprint: vi.fn()
}))

vi.mock('expo-notifications', () => ({
  getPresentedNotificationsAsync: mocks.getPresentedNotificationsAsync,
  dismissNotificationAsync: mocks.dismissNotificationAsync,
  setBadgeCountAsync: mocks.setBadgeCountAsync
}))
vi.mock('react-native', () => ({
  AppState: {
    currentState: 'active',
    addEventListener: () => ({ remove: () => {} })
  }
}))
vi.mock('../../host-catalog/host-store', () => ({ loadHostCatalog: mocks.loadHostCatalog }))
vi.mock('../payload-identity/push-host-fingerprint', () => ({
  resolveHostIdForFingerprint: mocks.resolveHostIdForFingerprint
}))

import { setNotificationViewingWorkspace } from '../delivery-policy/notification-viewing-policy'
import {
  dismissAllMessageNotifications,
  dismissViewedMessageNotifications,
  isProtectedLocalHostNotification
} from './read-notification-dismissal'

function presented(identifier: string, data: unknown, channelId?: string) {
  return {
    date: 0,
    request: {
      identifier,
      content: { data },
      trigger: channelId ? { channelId } : null
    }
  }
}

describe('read notification dismissal', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.dismissNotificationAsync.mockResolvedValue(undefined)
    mocks.setBadgeCountAsync.mockResolvedValue(true)
    mocks.loadHostCatalog.mockResolvedValue([{ id: 'host-1', publicKeyB64: 'key' }])
    mocks.resolveHostIdForFingerprint.mockReturnValue('host-1')
    setNotificationViewingWorkspace(null)
  })

  it('never treats the foreground-service keep-alive as a message alert', () => {
    expect(isProtectedLocalHostNotification(presented('7319', {}))).toBe(true)
    expect(
      isProtectedLocalHostNotification(
        presented('other', { channelId: 'orcam_local_host_runtime_v1' })
      )
    ).toBe(true)
    expect(isProtectedLocalHostNotification(presented('alert-1', { hostFingerprint: 'fp' }))).toBe(
      false
    )
  })

  it('dismisses the alert for the chat on screen and zeroes the badge when none remain', async () => {
    setNotificationViewingWorkspace({ hostId: 'host-1', worktreeId: 'wt-1' })
    mocks.getPresentedNotificationsAsync
      .mockResolvedValueOnce([
        presented('7319', {}),
        presented('match', {
          kind: 'alert',
          hostFingerprint: 'fp',
          worktreeId: 'wt-1',
          notificationId: 'n1'
        })
      ])
      .mockResolvedValueOnce([presented('7319', {})])

    await dismissViewedMessageNotifications()

    expect(mocks.dismissNotificationAsync).toHaveBeenCalledTimes(1)
    expect(mocks.dismissNotificationAsync).toHaveBeenCalledWith('match')
    expect(mocks.setBadgeCountAsync).toHaveBeenCalledWith(0)
  })

  it('clears every message alert and the badge while keeping 7319', async () => {
    mocks.getPresentedNotificationsAsync.mockResolvedValue([
      presented('7319', {}),
      presented('alert-1', { hostFingerprint: 'fp', worktreeId: 'wt-1' })
    ])

    await dismissAllMessageNotifications()

    expect(mocks.dismissNotificationAsync).toHaveBeenCalledTimes(1)
    expect(mocks.dismissNotificationAsync).toHaveBeenCalledWith('alert-1')
    expect(mocks.setBadgeCountAsync).toHaveBeenCalledWith(0)
  })
})
