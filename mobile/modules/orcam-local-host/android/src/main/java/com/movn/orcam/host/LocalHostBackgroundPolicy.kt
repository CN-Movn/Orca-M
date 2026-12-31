package com.movn.orcam.host

/** Pure lifecycle rules for the user-controlled background keep-alive switch. */
object LocalHostBackgroundPolicy {
  const val DEFAULT_KEEP_BACKGROUND = false

  fun isServiceAuthorized(
    engineWanted: Boolean,
    backgroundEnabled: Boolean,
    hostActive: Boolean,
    installActive: Boolean,
  ): Boolean = installActive || (engineWanted && (backgroundEnabled || hostActive))

  fun mayAutoRestart(backgroundEnabled: Boolean, appInForeground: Boolean): Boolean =
    backgroundEnabled || appInForeground

  fun shouldStopOnTaskRemoved(backgroundEnabled: Boolean): Boolean = !backgroundEnabled

  /** A live foreground service must never display the initial idle copy in the shade. */
  fun notificationPhase(phase: LocalHostPhase): LocalHostPhase =
    if (phase == LocalHostPhase.UNINITIALIZED) LocalHostPhase.STARTING_ORCAD else phase

  /** Never re-post a notification while stopping, stopped, or from a dead/unauthorized service. */
  fun shouldUpdateLiveNotification(
    phase: LocalHostPhase,
    authorized: Boolean,
    alive: Boolean,
  ): Boolean =
    alive &&
      authorized &&
      phase != LocalHostPhase.STOPPING &&
      phase != LocalHostPhase.UNINITIALIZED
}
