package com.movn.orcam.host

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class LocalHostBackgroundPolicyTest {
  @Test
  fun `background keep alive is off by default`() {
    assertFalse(LocalHostBackgroundPolicy.DEFAULT_KEEP_BACKGROUND)
  }

  @Test
  fun `service stays authorized only for a wanted engine or an active install`() {
    assertTrue(
      LocalHostBackgroundPolicy.isServiceAuthorized(
        engineWanted = true,
        backgroundEnabled = false,
        hostActive = true,
        installActive = false,
      )
    )
    assertTrue(
      LocalHostBackgroundPolicy.isServiceAuthorized(
        engineWanted = true,
        backgroundEnabled = true,
        hostActive = false,
        installActive = false,
      )
    )
    assertTrue(
      LocalHostBackgroundPolicy.isServiceAuthorized(
        engineWanted = false,
        backgroundEnabled = false,
        hostActive = false,
        installActive = true,
      )
    )
    assertFalse(
      LocalHostBackgroundPolicy.isServiceAuthorized(
        engineWanted = false,
        backgroundEnabled = true,
        hostActive = true,
        installActive = false,
      )
    )
    assertFalse(
      LocalHostBackgroundPolicy.isServiceAuthorized(
        engineWanted = true,
        backgroundEnabled = false,
        hostActive = false,
        installActive = false,
      )
    )
  }

  @Test
  fun `no background restart when the switch is off and the app is not in front`() {
    assertFalse(LocalHostBackgroundPolicy.mayAutoRestart(backgroundEnabled = false, appInForeground = false))
    assertTrue(LocalHostBackgroundPolicy.mayAutoRestart(backgroundEnabled = false, appInForeground = true))
    assertTrue(LocalHostBackgroundPolicy.mayAutoRestart(backgroundEnabled = true, appInForeground = false))
    assertTrue(LocalHostBackgroundPolicy.shouldStopOnTaskRemoved(backgroundEnabled = false))
    assertFalse(LocalHostBackgroundPolicy.shouldStopOnTaskRemoved(backgroundEnabled = true))
  }

  @Test
  fun `live service notification never shows the idle phase`() {
    assertEquals(
      LocalHostPhase.STARTING_ORCAD,
      LocalHostBackgroundPolicy.notificationPhase(LocalHostPhase.UNINITIALIZED),
    )
    assertEquals(
      LocalHostPhase.READY,
      LocalHostBackgroundPolicy.notificationPhase(LocalHostPhase.READY),
    )
  }

  @Test
  fun `live notification updates stop while stopping, stopped, or unauthorized`() {
    assertTrue(
      LocalHostBackgroundPolicy.shouldUpdateLiveNotification(
        phase = LocalHostPhase.READY,
        authorized = true,
        alive = true,
      )
    )
    assertTrue(
      LocalHostBackgroundPolicy.shouldUpdateLiveNotification(
        phase = LocalHostPhase.STARTING_ORCAD,
        authorized = true,
        alive = true,
      )
    )
    for (phase in listOf(LocalHostPhase.STOPPING, LocalHostPhase.UNINITIALIZED)) {
      assertFalse(
        LocalHostBackgroundPolicy.shouldUpdateLiveNotification(
          phase = phase,
          authorized = true,
          alive = true,
        )
      )
    }
    assertFalse(
      LocalHostBackgroundPolicy.shouldUpdateLiveNotification(
        phase = LocalHostPhase.READY,
        authorized = false,
        alive = true,
      )
    )
    assertFalse(
      LocalHostBackgroundPolicy.shouldUpdateLiveNotification(
        phase = LocalHostPhase.READY,
        authorized = true,
        alive = false,
      )
    )
  }
}
