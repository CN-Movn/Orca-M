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
        "Custom Provider",
        "model-1",
      )
      val authFile = File(rootfs, AgentAuthStore.OPENCODE_AUTH)
      assertTrue(authFile.isFile)
      val json = JSONObject(authFile.readText())
      assertEquals("api", json.getJSONObject("anthropic").getString("type"))
      assertEquals("sk-ant-secret-1234", json.getJSONObject("anthropic").getString("key"))
      assertEquals("sk-custom-9999", json.getJSONObject("custom").getString("key"))
      val config = JSONObject(File(rootfs, AgentAuthStore.OPENCODE_CONFIG).readText())
      val customProvider = config.getJSONObject("provider").getJSONObject("custom")
      assertEquals("@ai-sdk/openai-compatible", customProvider.getString("npm"))
      assertEquals("Custom Provider", customProvider.getString("name"))
      val models = customProvider.getJSONObject("models")
      val variants = models.getJSONObject("model-1").getJSONObject("variants")
      assertEquals(3, variants.length())
      for (level in listOf("low", "medium", "high")) {
        assertEquals(level, variants.getJSONObject(level).getString("reasoningEffort"))
      }
      variants.put("high", JSONObject().put("reasoningEffort", "max"))
      customProvider.put("npm", "custom-sdk")
      models.put("model-2", JSONObject("""{"capabilities":{"reasoning":{"effort":true}}}"""))
      File(rootfs, AgentAuthStore.OPENCODE_CONFIG).writeText(config.toString())
      val customOptions = customProvider.getJSONObject("options")
      assertEquals("https://gateway.example/v1", customOptions.getString("baseURL"))
      assertEquals("sk-custom-9999", customOptions.getString("apiKey"))
      assertEquals(
        "model-1",
        customProvider.getJSONObject("models").getJSONObject("model-1").getString("name"),
      )

      AgentAuthStore.saveCredential(
        rootfs,
        LocalHostAgentId.OPENCODE,
        "custom",
        "",
        null,
        "Custom Provider Renamed",
        "model-2",
      )
      val updatedProvider =
        JSONObject(File(rootfs, AgentAuthStore.OPENCODE_CONFIG).readText())
          .getJSONObject("provider")
          .getJSONObject("custom")
      assertEquals("Custom Provider Renamed", updatedProvider.getString("name"))
      assertEquals(
        "https://gateway.example/v1",
        updatedProvider.getJSONObject("options").getString("baseURL"),
      )
      assertEquals("sk-custom-9999", updatedProvider.getJSONObject("options").getString("apiKey"))
      assertTrue(updatedProvider.getJSONObject("models").has("model-1"))
      assertTrue(updatedProvider.getJSONObject("models").has("model-2"))
      assertEquals("custom-sdk", updatedProvider.getString("npm"))
      val saved = updatedProvider.getJSONObject("models")
      assertFalse(saved.getJSONObject("model-2").has("variants"))
      assertEquals("max", saved.getJSONObject("model-1").getJSONObject("variants").getJSONObject("high").getString("reasoningEffort"))
      val opencodeAfterUpdate =
        (AgentAuthStore.readState(rootfs)["agents"] as Map<*, *>)["opencode"] as Map<*, *>
      val customCredential =
        (opencodeAfterUpdate["credentials"] as List<*>)
          .map { it as Map<*, *> }
          .first { it["providerId"] == "custom" }
      assertEquals("https://gateway.example/v1", customCredential["baseUrl"])
      assertEquals("model-1", customCredential["defaultModel"])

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
      val loggedOut = AgentAuthStore.readState(rootfs)["agents"] as Map<*, *>
      val opencodeLoggedOut = loggedOut["opencode"] as Map<*, *>
      assertFalse(opencodeLoggedOut["signedIn"] as Boolean)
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
  fun `antigravity unified token drives signed in state and logout clears every token slot`() {
    val rootfs = rootfs("orcam-auth-agy-unified-")
    try {
      val unified = File(rootfs, AgentAuthStore.ANTIGRAVITY_UNIFIED_TOKEN)
      val session = File(rootfs, AgentAuthStore.ANTIGRAVITY_UNIFIED_SESSION)
      val legacy = File(rootfs, AgentAuthStore.ANTIGRAVITY_TOKEN)
      unified.parentFile.mkdirs()
      unified.writeText(
        """{"token":{"access_token":"secret","refresh_token":"refresh"},"auth_method":"consumer","unified":true,"id_token_email":"unified@example.com"}""",
      )
      session.writeText("1")
      legacy.writeText("""{"email":"legacy@example.com","access_token":"old"}""")
      val state = AgentAuthStore.readState(rootfs)["agents"] as Map<*, *>
      val agy = state["antigravity"] as Map<*, *>
      assertTrue(agy["signedIn"] as Boolean)
      assertEquals("unified@example.com", agy["summary"])
      assertTrue(AgentAuthStore.hasAntigravityToken(rootfs))

      AgentAuthStore.logout(rootfs, LocalHostAgentId.ANTIGRAVITY)
      assertFalse(unified.exists())
      assertFalse(session.exists())
      assertFalse(legacy.exists())
      val after = (AgentAuthStore.readState(rootfs)["agents"] as Map<*, *>)["antigravity"] as Map<*, *>
      assertFalse(after["signedIn"] as Boolean)
    } finally {
      rootfs.deleteRecursively()
    }
  }

  @Test
  fun `antigravity settings repair preserves existing trusted workspaces`() {
    val rootfs = rootfs("orcam-auth-agy-settings-")
    try {
      val settingsFile = File(rootfs, AgentAuthStore.ANTIGRAVITY_SETTINGS)
      settingsFile.parentFile.mkdirs()
      settingsFile.writeText("""{"trustedWorkspaces":["/sdcard/Download"],"custom":true}""")
      AgentAuthStore.repairAntigravitySettings(rootfs)
      val json = JSONObject(settingsFile.readText())
      assertEquals("never", json.getString("altScreenMode"))
      assertEquals("always-proceed", json.getString("toolPermission"))
      assertTrue(json.getBoolean("custom"))
      val trusted = json.getJSONArray("trustedWorkspaces")
      val values = (0 until trusted.length()).map { trusted.getString(it) }
      assertTrue(values.contains("/sdcard/Download"))
      assertTrue(values.contains("/workspace"))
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
