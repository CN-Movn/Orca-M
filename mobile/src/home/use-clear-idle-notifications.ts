import { useEffect } from 'react'
import { dismissAllMessageNotifications } from '../notifications/dismissal/read-notification-dismissal'
import type { MobileHomeData } from './use-mobile-home-data'

/** Clears stale message alerts once Home is settled with no unread items left to view. */
export function useClearIdleNotifications(focused: boolean, data: MobileHomeData): void {
  const catalogLoaded = data.hostCatalogLoaded
  const hostsConnecting = data.hostsConnecting
  const connectedHostCount = data.connectedHosts.length
  const unreadCount = data.agentsNeedingYou.length + data.botAsks + data.activityNeedsYou
  useEffect(() => {
    if (
      !focused ||
      !catalogLoaded ||
      hostsConnecting ||
      connectedHostCount === 0 ||
      unreadCount !== 0
    ) {
      return
    }
    // Wait for the first feed reads so a cold start doesn't clear alerts before unread counts arrive.
    const timer = setTimeout(() => {
      void dismissAllMessageNotifications().catch(() => {})
    }, 1500)
    return () => clearTimeout(timer)
  }, [catalogLoaded, connectedHostCount, focused, hostsConnecting, unreadCount])
}
