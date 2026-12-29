package com.movn.orcam.host

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class LocalHostStateStoreTest {
  private val pairing =
    PairingSnapshot(
      endpoint = "ws://127.0.0.1:43210",
      deviceToken = "token",
      publicKeyB64 = "key",
      runtimeId = "runtime-1",
      pairingUrl = "orca://pair?code=abc",
    )

  @Test
  fun `initial snapshot exposes the exact wire contract`() {
    val store = LocalHostStateStore(nowMillis = { 1000L })
    val map = store.snapshot().toMap()
    assertEquals(
      listOf(
        "phase",
        "progress",
        "message",
        "errorCode",
        "errorMessage",
        "pairing",
        "runtimeVersion",
        "rootfsReady",
        "orcadReady",
        "orcadPid",
        "agents",
        "defaultProjectsRoot",
        "cliInstall",
        "updatedAtMs",
      ),
      map.keys.toList(),
    )
    assertEquals("uninitialized", map["phase"])
    assertNull(map["progress"])
    assertNull(map["pairing"])
    assertEquals(false, map["rootfsReady"])
    assertEquals(false, map["orcadReady"])
    assertNull(map["orcadPid"])
    assertEquals("/sdcard/Download", map["defaultProjectsRoot"])
    assertNull(map["cliInstall"])
    assertEquals(1000L, map["updatedAtMs"])
    val agents = map["agents"] as List<*>
    assertEquals(7, agents.size)
    assertEquals(
      listOf("opencode", "codex", "antigravity", "claude", "gemini", "copilot", "cline"),
      agents.map { (it as Map<*, *>)["id"] },
    )
  }

  @Test
  fun `walk install start ready stop transitions and clamp progress`() {
    var now = 2000L
    val store = LocalHostStateStore { now }
    val events = mutableListOf<LocalHostState>()
    store.addListener { events += it }

    store.startRuntimeInstallation("Preparing")
    assertEquals(LocalHostPhase.INSTALLING_RUNTIME, store.snapshot().phase)
    assertEquals(0.0, store.snapshot().progress)
    assertNull(store.snapshot().errorCode)

    now = 2010L
    store.updateProgress(1.7, "Almost")
    assertEquals(1.0, store.snapshot().progress)
    assertEquals("Almost", store.snapshot().message)
    assertEquals(2010L, store.snapshot().updatedAtMs)

    store.markRootfsReady()
    assertTrue(store.snapshot().rootfsReady)
    store.markRuntimeVersion("0.1.0+rev")

    store.setStartingOrcad(pid = 42L, message = "Starting")
    assertEquals(LocalHostPhase.STARTING_ORCAD, store.snapshot().phase)
    assertEquals(42L, store.snapshot().orcadPid)
    assertFalse(store.snapshot().orcadReady)
    assertNull(store.snapshot().pairing)

    store.markReady(pairing, "0.1.0+rev", 42L)
    val ready = store.snapshot()
    assertEquals(LocalHostPhase.READY, ready.phase)
    assertTrue(ready.orcadReady)
    assertEquals(42L, ready.orcadPid)
    assertEquals(pairing, ready.pairing)
    assertNull(ready.errorCode)
    assertEquals(
      listOf("endpoint", "deviceToken", "publicKeyB64", "runtimeId", "pairingUrl"),
      (ready.toMap()["pairing"] as Map<*, *>).keys.toList(),
    )

    store.setStopping("Stopping")
    assertEquals(LocalHostPhase.STOPPING, store.snapshot().phase)
    assertNull(store.snapshot().pairing)
    assertFalse(store.snapshot().orcadReady)

    store.markStopped("Stopped")
    val stopped = store.snapshot()
    assertEquals(LocalHostPhase.UNINITIALIZED, stopped.phase)
    assertTrue(stopped.rootfsReady)
    assertEquals("0.1.0+rev", stopped.runtimeVersion)
    assertNull(stopped.orcadPid)
    assertNull(stopped.pairing)
    assertTrue(events.size >= 8)
    assertEquals(events.last(), store.snapshot())
  }

  @Test
  fun `error clears pairing pid and progress but keeps rootfs readiness`() {
    val store = LocalHostStateStore { 3000L }
    store.markRootfsReady(true)
    store.markRuntimeVersion("0.1.0")
    store.markReady(pairing, "0.1.0", 99L)
    store.markError("orcad_exited_before_ready", "orcad died")
    val failed = store.snapshot()
    assertEquals(LocalHostPhase.ERROR, failed.phase)
    assertEquals("orcad_exited_before_ready", failed.errorCode)
    assertEquals("orcad died", failed.errorMessage)
    assertNull(failed.pairing)
    assertNull(failed.orcadPid)
    assertNull(failed.progress)
    assertFalse(failed.orcadReady)
    assertTrue(failed.rootfsReady)
    assertEquals("0.1.0", failed.runtimeVersion)
  }

  @Test
  fun `tracks per-agent updating flag independently`() {
    val store = LocalHostStateStore { 4000L }
    store.setAgents(AgentStatusAggregator.aggregate(null))
    store.setAgentUpdating(LocalHostAgentId.CODEX, true)
    val codex = store.snapshot().agents.first { it.id == LocalHostAgentId.CODEX }
    assertTrue(codex.updating)
    assertFalse(store.snapshot().agents.first { it.id == LocalHostAgentId.OPENCODE }.updating)
    store.setAgentUpdating(LocalHostAgentId.CODEX, false)
    assertFalse(store.snapshot().agents.first { it.id == LocalHostAgentId.CODEX }.updating)
  }

  @Test
  fun `exposes cli install progress and error code in state snapshot`() {
    val store = LocalHostStateStore { 5000L }
    store.setCliInstall(
      CliInstallProgress(
        agentId = LocalHostAgentId.OPENCODE,
        phase = "downloading",
        progress = 0.42,
        message = "Installing opencode binary",
      ),
    )
    val progress = store.snapshot().cliInstall
    assertEquals(LocalHostAgentId.OPENCODE, progress?.agentId)
    assertEquals("downloading", progress?.phase)
    assertEquals(0.42, progress?.progress)
    assertNull(progress?.errorCode)
    assertEquals(
      listOf("agentId", "phase", "progress", "message", "errorCode"),
      (store.snapshot().toMap()["cliInstall"] as Map<*, *>).keys.toList(),
    )
    store.setCliInstall(
      CliInstallProgress(
        agentId = LocalHostAgentId.OPENCODE,
        phase = "failed",
        progress = 0.0,
        message = "checksum mismatch",
        errorCode = "checksum_mismatch",
      ),
    )
    assertEquals("failed", store.snapshot().cliInstall?.phase)
    assertEquals("checksum_mismatch", store.snapshot().cliInstall?.errorCode)
    store.startRuntimeInstallation("Preparing")
    assertNull(store.snapshot().cliInstall)
  }
}
