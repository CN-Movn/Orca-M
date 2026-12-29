import * as Notifications from 'expo-notifications'
import { Platform } from 'react-native'
import { getLocalHostBridge } from '../../orcam/local-host-bridge'
import { isLocalOnlyMode } from '../../orcam/local-mode-config'

// Keep OS permission separate from socket delivery and push reconciliation.

export type NotificationPermissionState = {
  granted: boolean
  status: string
  canAskAgain: boolean
  authorizationReflectsUserChoice: boolean
}

export async function getNotificationPermissionState(): Promise<NotificationPermissionState> {
  const { status, canAskAgain } = await Notifications.getPermissionsAsync()
  return {
    granted: status === 'granted',
    status,
    canAskAgain,
    // Android before 33 grants capability without runtime user consent.
    authorizationReflectsUserChoice:
      status === 'granted' && (Platform.OS !== 'android' || Number(Platform.Version) >= 33)
  }
}

async function refreshLocalHostNotificationAfterGrant(): Promise<void> {
  if (Platform.OS !== 'android' || !isLocalOnlyMode()) {
    return
  }
  try {
    await getLocalHostBridge().refreshNotification()
  } catch {
    // The foreground service may not be running yet; its next start posts the notification.
  }
}

// Reread every call because Settings can change permission while the app is backgrounded.
export async function ensureNotificationPermissions(): Promise<boolean> {
  const existing = await getNotificationPermissionState()
  if (existing.granted) {
    await refreshLocalHostNotificationAfterGrant()
    return true
  }

  const { status } = await Notifications.requestPermissionsAsync()
  const granted = status === 'granted'
  if (granted) {
    await refreshLocalHostNotificationAfterGrant()
  }
  return granted
}
