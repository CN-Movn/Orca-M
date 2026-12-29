package com.movn.orcam.host

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Test

class LocalHostNotificationTest {
  private fun state(phase: LocalHostPhase): LocalHostState =
    LocalHostState(
      phase = phase,
      progress = null,
      message = null,
      errorCode = null,
      errorMessage = null,
      pairing = null,
      runtimeVersion = null,
      rootfsReady = false,
      orcadReady = false,
      orcadPid = null,
      agents = emptyList(),
      updatedAtMs = 0L,
    )

  @Test
  fun `notification copy matches the current phase in both languages`() {
    val expected =
      mapOf(
        LocalHostPhase.UNINITIALIZED to ("待机" to "Idle"),
        LocalHostPhase.INSTALLING_RUNTIME to ("准备中" to "Preparing"),
        LocalHostPhase.STARTING_ORCAD to ("启动中" to "Starting"),
        LocalHostPhase.READY to ("运行中" to "Running"),
        LocalHostPhase.STOPPING to ("停止中" to "Stopping"),
        LocalHostPhase.ERROR to ("运行异常" to "Engine error"),
      )
    for ((phase, copy) in expected) {
      val zh = localHostForegroundNotification(state(phase), zh = true)
      assertEquals("Orca-M 本机引擎", zh.title)
      assertEquals(copy.first, zh.text)
      val en = localHostForegroundNotification(state(phase), zh = false)
      assertEquals("Orca-M Local Engine", en.title)
      assertEquals(copy.second, en.text)
    }
  }

  @Test
  fun `notification refresh is a no-op without an active foreground service`() {
    assertFalse(LocalHostForegroundService.refreshNotification())
  }
}
