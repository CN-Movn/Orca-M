package com.movn.orcam.host

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import java.nio.file.Files

class AgentStatusTest {
  @Test
  fun `aggregates installed binaries without claiming login or update truth`() {
    val rootfs = Files.createTempDirectory("orcam-rootfs-").toFile()
    try {
      val bin = File(rootfs, "usr/local/bin").apply { mkdirs() }
      File(bin, "opencode").writeText("opencode")
      File(bin, "codex").writeText("codex")
      File(bin, "codex-code-mode-host").writeText("codex-host")
      File(bin, "agy").writeText("agy")
      File(bin, "antigravity").writeText("#!/bin/sh\nexec /usr/local/bin/agy \"$@\"\n")
      AgentVersionMarkers.write(rootfs, LocalHostAgentId.OPENCODE, "1.19.6")
      AgentVersionMarkers.write(rootfs, LocalHostAgentId.CODEX, "0.180.0")
      AgentVersionMarkers.write(rootfs, LocalHostAgentId.ANTIGRAVITY, "1.5.27")

      val agents =
        AgentStatusAggregator.aggregate(
          rootfs = rootfs,
          updating = setOf(LocalHostAgentId.CODEX),
        )
      assertEquals(
        listOf("opencode", "codex", "antigravity"),
        agents.map { it.id.wire },
      )
      val openCode = agents[0]
      assertTrue(openCode.installed)
      assertEquals("1.19.6", openCode.version)
      assertNull(openCode.signedIn)
      assertNull(openCode.accountSummary)
      assertFalse(openCode.updating)

      val codex = agents[1]
      assertTrue(codex.installed)
      assertEquals("0.180.0", codex.version)
      assertTrue(codex.updating)

      val antigravity = agents[2]
      assertTrue(antigravity.installed)
      assertEquals("1.5.27", antigravity.version)

      assertTrue(agents.all { it.installed })

      val binaries = AgentBinaryInventory.list(rootfs)
      assertEquals(
        listOf(
          "/usr/local/bin/opencode",
          "/usr/local/bin/codex",
          "/usr/local/bin/agy",
        ),
        binaries.map { it.path },
      )
      assertTrue(binaries.all { it.installed })
    } finally {
      rootfs.deleteRecursively()
    }
  }

  @Test
  fun `reports not installed agents with null version and login fields`() {
    val agents = AgentStatusAggregator.aggregate(null)
    assertEquals(3, agents.size)
    agents.forEach { agent ->
      assertFalse(agent.installed)
      assertNull(agent.version)
      assertNull(agent.signedIn)
      assertNull(agent.accountSummary)
      assertFalse(agent.updating)
    }
    val rootfs = Files.createTempDirectory("orcam-rootfs-").toFile()
    try {
      val installedOnly = File(rootfs, AgentBinaryPaths.OPENCODE).apply {
        parentFile.mkdirs()
        writeText("binary")
      }
      assertTrue(installedOnly.isFile)
      val openCode = AgentStatusAggregator.aggregate(rootfs).first()
      assertTrue(openCode.installed)
      assertNull(openCode.version)
      assertNull(openCode.signedIn)
      assertNull(openCode.accountSummary)
    } finally {
      rootfs.deleteRecursively()
    }
  }

  @Test
  fun `version markers round trip and uninstall removes binaries plus marker`() {
    val rootfs = Files.createTempDirectory("orcam-markers-").toFile()
    try {
      assertTrue(AgentVersionMarkers.read(rootfs).isEmpty())
      AgentVersionMarkers.write(rootfs, LocalHostAgentId.OPENCODE, "1.19.6")
      AgentVersionMarkers.write(rootfs, LocalHostAgentId.CODEX, "0.180.0")
      assertEquals(
        mapOf(LocalHostAgentId.OPENCODE to "1.19.6", LocalHostAgentId.CODEX to "0.180.0"),
        AgentVersionMarkers.read(rootfs),
      )

      val bin = File(rootfs, "usr/local/bin").apply { mkdirs() }
      File(bin, "codex").writeText("codex")
      File(bin, "codex-code-mode-host").writeText("host")
      AgentBinaryUninstaller.uninstall(rootfs, LocalHostAgentId.CODEX)
      assertFalse(File(bin, "codex").exists())
      assertFalse(File(bin, "codex-code-mode-host").exists())
      assertEquals(mapOf(LocalHostAgentId.OPENCODE to "1.19.6"), AgentVersionMarkers.read(rootfs))
      assertFalse(AgentStatusAggregator.aggregate(rootfs)[1].installed)
    } finally {
      rootfs.deleteRecursively()
    }
  }

  @Test
  fun `binary names cover every installed payload per agent`() {
    assertEquals(listOf("opencode"), AgentBinaryPaths.binaryNames(LocalHostAgentId.OPENCODE))
    assertEquals(listOf("codex", "codex-code-mode-host"), AgentBinaryPaths.binaryNames(LocalHostAgentId.CODEX))
    assertEquals(listOf("agy", "antigravity"), AgentBinaryPaths.binaryNames(LocalHostAgentId.ANTIGRAVITY))
    assertEquals("/usr/local/bin/agy", AgentBinaryPaths.guestPath(LocalHostAgentId.ANTIGRAVITY))
  }
}
