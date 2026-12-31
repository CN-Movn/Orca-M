import { AppState } from 'react-native'
import { chatPaneKeySessionId } from '../../../../src/shared/agent-session/view/chat-pane-address'
import { toRuntimeExecutionHostId } from '../../../../src/shared/execution-host/execution-host'

type ViewedWorkspace =
  | { worktreeId: string; executionHost?: string }
  | { sharedSessionId: string; executionHost: string }

// `executionHost` is the route's server; absent for the desktop's own workspaces.
// A host document shows sessions inside itself, so on its route the session comes from what its page reports.
type Viewing = ({ hostId: string } & (ViewedWorkspace | { hostDocument: true })) | null
let viewing: Viewing = null
const hostDocumentSessions = new Map<string, ViewedWorkspace>()

export function setNotificationViewingWorkspace(value: Viewing): void {
  viewing = value
}

// A session route names its workspace; the host list's document can show one inside itself.
export function notificationViewingOfRoute(
  pathname: string,
  params: {
    hostId?: string
    worktreeId?: string
    executionHost?: string
    expectedPeerFingerprint?: string | string[]
    environmentId?: string
    sessionId?: string
  }
): Viewing {
  const { hostId, worktreeId, executionHost, environmentId, sessionId } = params
  if (typeof hostId !== 'string') {
    return null
  }
  if (
    pathname.includes('/shared/') &&
    typeof environmentId === 'string' &&
    typeof sessionId === 'string'
  ) {
    return {
      hostId,
      sharedSessionId: sessionId,
      executionHost: toRuntimeExecutionHostId(environmentId)
    }
  }
  if (pathname.includes('/session/') && typeof worktreeId === 'string') {
    // Alerts identify the relay alias, which may now point to a different peer.
    const peer = params.expectedPeerFingerprint
    if (Array.isArray(peer) ? peer.some(Boolean) : peer) {
      return null
    }
    return { hostId, worktreeId, ...(typeof executionHost === 'string' ? { executionHost } : {}) }
  }
  return /^\/h\/[^/]+$/.test(pathname) ? { hostId, hostDocument: true } : null
}

export function setHostDocumentSession(hostId: string, session: ViewedWorkspace | null): void {
  if (session === null) {
    hostDocumentSessions.delete(hostId)
  } else {
    hostDocumentSessions.set(hostId, session)
  }
}

// The session a page location names, or null for any other screen.
export function sessionOfPageLocation(href: string): ViewedWorkspace | null {
  const match = /^\/h\/[^/?]+\/session\/([^/?]+)(?:\?(.*))?$/.exec(href)
  if (match === null) {
    return null
  }
  try {
    const query = new URLSearchParams(match[2] ?? '')
    if (query.getAll('expectedPeerFingerprint').some(Boolean)) {
      return null
    }
    const executionHost = query.get('executionHost')
    return {
      worktreeId: decodeURIComponent(match[1]!),
      ...(executionHost ? { executionHost } : {})
    }
  } catch {
    return null
  }
}

export type NotificationViewingEvent = {
  worktreeId?: string
  paneKey?: string
  executionHost?: string
  sessionId?: string
  botId?: string
  chatId?: string
}

/** True when this notification names the chat, session, or workspace currently open on the phone. */
export function notificationMatchesViewing(
  event: NotificationViewingEvent,
  hostId: string
): boolean {
  if (viewing?.hostId !== hostId) {
    return false
  }
  const shown = 'hostDocument' in viewing ? hostDocumentSessions.get(hostId) : viewing
  if (shown === undefined) {
    return false
  }
  if ('sharedSessionId' in shown) {
    const sessionId =
      event.sessionId ??
      (typeof event.paneKey === 'string' ? chatPaneKeySessionId(event.paneKey) : null)
    return sessionId === shown.sharedSessionId
  }
  if (shown.worktreeId !== event.worktreeId) {
    return false
  }
  if (event.executionHost !== undefined || shown.executionHost !== undefined) {
    return shown.executionHost === event.executionHost
  }
  return true
}

export function isNotificationCurrentlyViewed(
  event: NotificationViewingEvent,
  hostId: string
): boolean {
  return AppState.currentState === 'active' && notificationMatchesViewing(event, hostId)
}

export function shouldSuppressNotificationWhileViewing(
  event: NotificationViewingEvent,
  hostId: string,
  suppressWhileViewing: boolean
): boolean {
  return suppressWhileViewing && isNotificationCurrentlyViewed(event, hostId)
}
