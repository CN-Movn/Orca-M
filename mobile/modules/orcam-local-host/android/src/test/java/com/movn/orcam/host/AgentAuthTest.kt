package com.movn.orcam.host

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import java.nio.file.Files

class AgentAuthTest {
  private fun rootfs(prefix: String): File = Files.createTempDirectory(prefix).toFile()

  @Test
  fun `opencode credentials merge into auth json and clear without touching other providers`() {
    val rootfs = rootfs("orcam-auth-opencode-")
    try {
      val initial = AgentAuthStore.readState(rootfs)["agents"] as Map<*, *>
      val opencodeInitial = initial["opencode"] as Map<*, *>
      assertFalse(opencodeInitial["signedIn"] as Boolean)

      AgentAuthStore.saveCredential(
        rootfs,
        LocalHostAgentId.OPENCODE,
        "anthropic",
        "sk-ant-secret-1234",
        null,
      )
      AgentAuthStore.saveCredential(
        rootfs,
        LocalHostAgentId.OPENCODE,
        "custom",
        "sk-custom-9999",
        "https://gateway.example/v1",
      )
      val authFile = File(rootfs, AgentAuthStore.OPENCODE_AUTH)
      assertTrue(authFile.isFile)
      val json = JSONObject(authFile.readText())
      assertEquals("api", json.getJSONObject("anthropic").getString("type"))
      assertEquals("sk-ant-secret-1234", json.getJSONObject("anthropic").getString("key"))
      assertEquals("sk-custom-9999", json.getJSONObject("custom").getString("key"))
      val config = JSONObject(File(rootfs, AgentAuthStore.OPENCODE_CONFIG).readText())
      assertEquals(
        "https://gateway.example/v1",
        config.getJSONObject("provider").getJSONObject("custom").getJSONObject("options").getString("baseURL"),
      )

      val state = AgentAuthStore.readState(rootfs)["agents"] as Map<*, *>
      val opencode = state["opencode"] as Map<*, *>
      assertTrue(opencode["signedIn"] as Boolean)
      val credentials = opencode["credentials"] as List<*>
      assertEquals(2, credentials.size)
      val hints = credentials.map { (it as Map<*, *>)["keyHint"] as String }
      assertTrue(hints.all { it.startsWith("••••") && !it.contains("secret") })

      AgentAuthStore.clearCredential(rootfs, LocalHostAgentId.OPENCODE, "anthropic")
      val afterClear = JSONObject(authFile.readText())
      assertFalse(afterClear.has("anthropic"))
      assertTrue(afterClear.has("custom"))

      AgentAuthStore.logout(rootfs, LocalHostAgentId.OPENCODE)
      assertEquals(0, JSONObject(authFile.readText()).length())
    } finally {
      rootfs.deleteRecursively()
    }
  }

  @Test
  fun `gemini api key writes env and settings and clears cleanly`() {
    val rootfs = rootfs("orcam-auth-gemini-")
    try {
      AgentAuthStore.saveCredential(
        rootfs,
        LocalHostAgentId.GEMINI,
        "gemini-api-key",
        "AIza-secret-5678",
        null,
      )
      val env = File(rootfs, AgentAuthStore.GEMINI_ENV)
      assertEquals("GEMINI_API_KEY=AIza-secret-5678", env.readText().trim())
      val settings = JSONObject(File(rootfs, AgentAuthStore.GEMINI_SETTINGS).readText())
      assertEquals(
        "gemini-api-key",
        settings.getJSONObject("security").getJSONObject("auth").getString("selectedType"),
      )
      val gemini = (AgentAuthStore.readState(rootfs)["agents"] as Map<*, *>)["gemini"] as Map<*, *>
      assertTrue(gemini["signedIn"] as Boolean)
      assertEquals("Gemini API Key", gemini["summary"])
      val credential = (gemini["credentials"] as List<*>).first() as Map<*, *>
      assertEquals("••••5678", credential["keyHint"])

      AgentAuthStore.clearCredential(rootfs, LocalHostAgentId.GEMINI, "gemini-api-key")
      assertFalse(env.exists())
      val cleared = JSONObject(File(rootfs, AgentAuthStore.GEMINI_SETTINGS).readText())
      assertFalse(cleared.has("security"))
      val after = (AgentAuthStore.readState(rootfs)["agents"] as Map<*, *>)["gemini"] as Map<*, *>
      assertFalse(after["signedIn"] as Boolean)
      assertNull(after["summary"])
    } finally {
      rootfs.deleteRecursively()
    }
  }

  @Test
  fun `antigravity token presence drives signed in state and logout removes only its token`() {
    val rootfs = rootfs("orcam-auth-agy-")
    try {
      val token = File(rootfs, AgentAuthStore.ANTIGRAVITY_TOKEN)
      token.parentFile.mkdirs()
      token.writeText("""{"email":"owner@example.com","access_token":"secret"}""")
      val state = AgentAuthStore.readState(rootfs)["agents"] as Map<*, *>
      val agy = state["antigravity"] as Map<*, *>
      assertTrue(agy["signedIn"] as Boolean)
      assertEquals("owner@example.com", agy["summary"])

      AgentAuthStore.logout(rootfs, LocalHostAgentId.ANTIGRAVITY)
      assertFalse(token.exists())
      val settings = JSONObject(File(rootfs, AgentAuthStore.ANTIGRAVITY_SETTINGS).readText())
      assertEquals("never", settings.getString("altScreenMode"))
      assertEquals("always-proceed", settings.getString("toolPermission"))
      val after = (AgentAuthStore.readState(rootfs)["agents"] as Map<*, *>)["antigravity"] as Map<*, *>
      assertFalse(after["signedIn"] as Boolean)
    } finally {
      rootfs.deleteRecursively()
    }
  }

  @Test
  fun `antigravity parser reads wrapped oauth urls and redacts diagnostics`() {
    val url =
      "https://accounts.google.com/o/oauth2/auth?access_type=offline&client_id=test-client" +
        "&code_challenge=abc123&redirect_uri=https%3A%2F%2Fantigravity.google%2Foauth-callback" +
        "&response_type=code&state=secret-state"
    val transcript =
      " Welcome to the Antigravity CLI.\n Select login method:\n > 1. Google OAuth\n" +
        " Open the URL below in your browser:\n " +
        url.chunked(90).joinToString("\n ") +
        "\n After authenticating, copy the code displayed in the browser and paste it below:\n"
    assertTrue(AntigravityAuthParser.isLoginMenuVisible(transcript))
    assertTrue(AntigravityAuthParser.isAwaitingCode(transcript))
    assertEquals(url, AntigravityAuthParser.findOAuthUrl(transcript))
    val redacted = AntigravityAuthParser.redact(transcript)
    assertFalse(redacted.contains("secret-state"))
    assertFalse(redacted.contains("code_challenge"))
    assertTrue(redacted.contains("Open the URL below in your browser:"))
    assertEquals(" Select login method:", AntigravityAuthParser.stripAnsi("\u001B[?1049h\u001B[H\u001B[2J Select login method:\u001B[m"))
  }
}
