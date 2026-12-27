package expo.modules.mcodelocalhost

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import java.nio.file.Files
import java.util.Base64

class AgentStatusTest {
  private fun jwtWithEmail(email: String): String {
    val header = Base64.getUrlEncoder().withoutPadding().encodeToString("""{"alg":"none"}""".toByteArray())
    val payload =
      Base64.getUrlEncoder().withoutPadding()
        .encodeToString(JSONObject().put("email", email).toString().toByteArray())
    return "$header.$payload.signature"
  }

  @Test
  fun `aggregates installed version login state and updating flag for all three agents`() {
    val rootfs = Files.createTempDirectory("mcode-rootfs-").toFile()
    try {
      val bin = File(rootfs, "usr/local/bin").apply { mkdirs() }
      File(bin, "opencode").writeText("opencode")
      File(bin, "codex").writeText("codex")
      File(bin, "agy").writeText("agy")
      AgentVersionMarkers.write(rootfs, LocalHostAgentId.OPENCODE, "1.19.6")
      AgentVersionMarkers.write(rootfs, LocalHostAgentId.CODEX, "0.180.0")
      AgentVersionMarkers.write(rootfs, LocalHostAgentId.ANTIGRAVITY, "1.5.27")

      File(rootfs, AgentBinaryPaths.OPENCODE_AUTH).apply {
        parentFile.mkdirs()
        writeText("""{"opencode-go":{"type":"api","key":"sk-1"},"anthropic":{"type":"oauth","token":"t"}}""")
      }
      File(rootfs, AgentBinaryPaths.CODEX_AUTH).apply {
        parentFile.mkdirs()
        writeText(
          JSONObject()
            .put("OPENAI_API_KEY", JSONObject.NULL)
            .put(
              "tokens",
              JSONObject()
                .put("id_token", jwtWithEmail("dev@example.com"))
                .put("account_id", "acc_1"),
            )
            .toString(),
        )
      }
      File(rootfs, AgentBinaryPaths.ANTIGRAVITY_TOKEN).apply {
        parentFile.mkdirs()
        writeText("{\"refresh_token\":\"r\"}")
      }

      val agents =
        AgentStatusAggregator.aggregate(
          rootfs = rootfs,
          updating = setOf(LocalHostAgentId.CODEX),
        )
      assertEquals(listOf("opencode", "codex", "antigravity"), agents.map { it.id.wire })
      val openCode = agents[0]
      assertTrue(openCode.installed)
      assertEquals("1.19.6", openCode.version)
      assertEquals(true, openCode.signedIn)
      assertEquals("anthropic, opencode-go", openCode.accountSummary)
      assertFalse(openCode.updating)

      val codex = agents[1]
      assertTrue(codex.installed)
      assertEquals("0.180.0", codex.version)
      assertEquals(true, codex.signedIn)
      assertEquals("dev@example.com", codex.accountSummary)
      assertTrue(codex.updating)

      val antigravity = agents[2]
      assertTrue(antigravity.installed)
      assertEquals("1.5.27", antigravity.version)
      assertEquals(true, antigravity.signedIn)
      assertEquals("Google", antigravity.accountSummary)
      assertFalse(antigravity.updating)
    } finally {
      rootfs.deleteRecursively()
    }
  }

  @Test
  fun `reports not installed agents with null login and version`() {
    val agents = AgentStatusAggregator.aggregate(null)
    assertEquals(3, agents.size)
    agents.forEach { agent ->
      assertFalse(agent.installed)
      assertNull(agent.version)
      assertNull(agent.signedIn)
      assertNull(agent.accountSummary)
      assertFalse(agent.updating)
    }
    val rootfs = Files.createTempDirectory("mcode-rootfs-").toFile()
    try {
      val installedOnly = File(rootfs, AgentBinaryPaths.OPENCODE).apply {
        parentFile.mkdirs()
        writeText("binary")
      }
      assertTrue(installedOnly.isFile)
      val openCode = AgentStatusAggregator.aggregate(rootfs).first()
      assertTrue(openCode.installed)
      assertNull(openCode.version)
      assertEquals(false, openCode.signedIn)
      assertNull(openCode.accountSummary)
    } finally {
      rootfs.deleteRecursively()
    }
  }

  @Test
  fun `reads codex api key auth and parses versions from cli output`() {
    val temp = Files.createTempFile("mcode-codex-auth-", ".json").toFile()
    try {
      temp.writeText("""{"OPENAI_API_KEY":"sk-codex"}""")
      val auth = AgentAuthReaders.readCodex(temp)
      assertTrue(auth.signedIn)
      assertEquals("API key", auth.summary)
      temp.writeText("{}")
      assertFalse(AgentAuthReaders.readCodex(temp).signedIn)
    } finally {
      temp.delete()
    }
    assertEquals("1.19.6", AgentVersionParser.parse("1.19.6\n"))
    assertEquals("0.180.0", AgentVersionParser.parse("codex-cli 0.180.0"))
    assertEquals("1.5.27", AgentVersionParser.parse("agy version 1.5.27 (build 4)"))
    assertNull(AgentVersionParser.parse("no version here"))
  }

  @Test
  fun `version markers round trip and unknown rootfs has empty markers`() {
    val rootfs = Files.createTempDirectory("mcode-markers-").toFile()
    try {
      assertTrue(AgentVersionMarkers.read(rootfs).isEmpty())
      AgentVersionMarkers.write(rootfs, LocalHostAgentId.OPENCODE, "1.19.6")
      AgentVersionMarkers.write(rootfs, LocalHostAgentId.CODEX, "0.180.0")
      assertEquals(
        mapOf(LocalHostAgentId.OPENCODE to "1.19.6", LocalHostAgentId.CODEX to "0.180.0"),
        AgentVersionMarkers.read(rootfs),
      )
    } finally {
      rootfs.deleteRecursively()
    }
  }
}
