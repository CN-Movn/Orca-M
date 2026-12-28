/** Four-state notification signal. Priority is strict: red > yellow > green > none. */
export type NotificationDotSignal = 'red' | 'yellow' | 'green' | 'none'

export type NotificationDotInput = {
  /** Errors, failed runs, broken connections, auth failures. */
  problems?: number
  /** Needs you: approvals, questions, unread bot asks. */
  needsYou?: number
  /** Delivered results or new replies that are still unread. */
  unread?: number
  /** Work in progress never lights a dot on its own. */
  running?: number
  /** Once the user opened the destination, green clears; red and yellow stay until resolved. */
  seen?: boolean
}

export function resolveNotificationDot(input: NotificationDotInput): NotificationDotSignal {
  if ((input.problems ?? 0) > 0) {
    return 'red'
  }
  if ((input.needsYou ?? 0) > 0) {
    return 'yellow'
  }
  if ((input.unread ?? 0) > 0 && input.seen !== true) {
    return 'green'
  }
  return 'none'
}

/** Bottom-bar tabs that must never draw any notification dot, even with pending work. */
export const NOTIFICATION_DOT_SUPPRESSED_TABS = ['projects', 'more'] as const

export function isNotificationDotSuppressed(tab: string): boolean {
  return tab === 'projects' || tab === 'more'
}

export function resolveTabNotificationDot(
  tab: string,
  input: NotificationDotInput
): NotificationDotSignal {
  if (isNotificationDotSuppressed(tab)) {
    return 'none'
  }
  return resolveNotificationDot(input)
}

/** Opening a destination marks green unread as seen while keeping red and yellow signals. */
export function markNotificationTabSeen(input: NotificationDotInput): NotificationDotInput {
  if (input.seen === true) {
    return input
  }
  return { ...input, seen: true }
}

export function hasVisibleNotificationDot(signal: NotificationDotSignal): boolean {
  return signal !== 'none'
}
