import * as Notifications from 'expo-notifications'
import { loadHostCatalog } from '../../host-catalog/host-store'
import { resolveHostIdForFingerprint } from '../payload-identity/push-host-fingerprint'
import { readNativeNotificationData } from '../payload-identity/native-notification-data'
import { readOrcaPushPayload, type OrcaPushPayload } from '../payload-identity/push-payload'
import {
  notificationMatchesViewing,
  type NotificationViewingEvent
} from '../delivery-policy/notification-viewing-policy'
import { chatPaneKeySessionId } from '../../../../src/shared/agent-session/view/chat-pane-address'

/** Android's foreground-service keep-alive notification; never dismiss or count it in the badge. */
export const LOCAL_HOST_FOREGROUND_NOTIFICATION_ID = '7319'
export const LOCAL_HOST_NOTIFICATION_CHANNEL_ID = 'orcam_local_host_runtime_v1'

type PresentedNotification = {
  request: {
    identifier: string
    content: { data?: unknown }
    trigger?: unknown
  }
}

function notificationData(notification: PresentedNotification): unknown {
  return readNativeNotificationData(notification.request)
}

export function isProtectedLocalHostNotification(notification: PresentedNotification): boolean {
  const request = notification.request
  if (String(request.identifier) === LOCAL_HOST_FOREGROUND_NOTIFICATION_ID) {
    return true
  }
  const data = notificationData(notification)
  if (data && typeof data === 'object') {
    const record = data as Record<string, unknown>
    if (record.channelId === LOCAL_HOST_NOTIFICATION_CHANNEL_ID) {
      return true
    }
    if (record.orcaLocalHostForeground === true) {
      return true
    }
  }
  const trigger = request.trigger as { channelId?: unknown } | null | undefined
  return (
    trigger !== null &&
    typeof trigger === 'object' &&
    trigger.channelId === LOCAL_HOST_NOTIFICATION_CHANNEL_ID
  )
}

function viewingEventOfPayload(payload: OrcaPushPayload): NotificationViewingEvent {
  const sessionId =
    payload.sessionId ??
    (typeof payload.paneKey === 'string' ? chatPaneKeySessionId(payload.paneKey) : null)
  return {
    ...(payload.worktreeId ? { worktreeId: payload.worktreeId } : {}),
    ...(payload.paneKey ? { paneKey: payload.paneKey } : {}),
    ...(payload.executionHost ? { executionHost: payload.executionHost } : {}),
    ...(sessionId ? { sessionId } : {}),
    ...(payload.botId ? { botId: payload.botId } : {}),
    ...(payload.chatId ? { chatId: payload.chatId } : {})
  }
}

async function presentedNotifications(): Promise<PresentedNotification[]> {
  try {
    return await Notifications.getPresentedNotificationsAsync()
  } catch {
    return []
  }
}

export async function syncMessageNotificationBadge(): Promise<void> {
  const presented = await presentedNotifications()
  const count = presented.filter(
    (notification) => !isProtectedLocalHostNotification(notification)
  ).length
  await Notifications.setBadgeCountAsync(count).catch(() => undefined)
}

/** Dismisses presented alerts for the chat/workspace currently on screen and refreshes the badge. */
export async function dismissViewedMessageNotifications(): Promise<void> {
  const [presented, hosts] = await Promise.all([
    presentedNotifications(),
    loadHostCatalog().catch(() => [])
  ])
  const dismissals: Promise<void>[] = []
  for (const notification of presented) {
    if (isProtectedLocalHostNotification(notification)) {
      continue
    }
    const payload = readOrcaPushPayload(notificationData(notification))
    if (!payload || payload.kind === 'dismiss') {
      continue
    }
    const hostId = resolveHostIdForFingerprint(payload.hostFingerprint, hosts)
    if (!hostId) {
      continue
    }
    if (!notificationMatchesViewing(viewingEventOfPayload(payload), hostId)) {
      continue
    }
    dismissals.push(
      Notifications.dismissNotificationAsync(notification.request.identifier).catch(() => undefined)
    )
  }
  await Promise.all(dismissals)
  await syncMessageNotificationBadge()
}

/** Clears every presented message alert and the app badge, keeping the local engine keep-alive. */
export async function dismissAllMessageNotifications(): Promise<void> {
  const presented = await presentedNotifications()
  await Promise.all(
    presented
      .filter((notification) => !isProtectedLocalHostNotification(notification))
      .map((notification) =>
        Notifications.dismissNotificationAsync(notification.request.identifier).catch(
          () => undefined
        )
      )
  )
  await Notifications.setBadgeCountAsync(0).catch(() => undefined)
}
