package com.movn.orcam.host

import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream

/** Native credential files shared with the PRoot guest CLIs (`orcad` runs with HOME=/root). */
object AgentAuthStore {
  const val OPENCODE_AUTH = "root/.local/share/opencode/auth.json"
  const val OPENCODE_CONFIG = "root/.config/opencode/opencode.json"
  const val ANTIGRAVITY_TOKEN = "root/.gemini/antigravity-cli/antigravity-oauth-token"
  const val ANTIGRAVITY_SETTINGS = "root/.gemini/antigravity-cli/settings.json"
  const val CODEX_AUTH = "root/.codex/auth.json"

  fun readState(rootfs: File): Map<String, Any?> {
    val agents = linkedMapOf<String, Any?>(
      "opencode" to readOpenCode(rootfs),
      "codex" to readCodex(rootfs),
      "antigravity" to readAntigravity(rootfs),
    )
    return linkedMapOf("agents" to agents)
  }

  private fun unauthenticatedState(): Map<String, Any?> =
    linkedMapOf(
      "signedIn" to false,
      "summary" to null,
      "credentials" to emptyList<Map<String, Any?>>(),
    )

  fun maskKey(key: String): String {
    val trimmed = key.trim()
    if (trimmed.isEmpty()) return ""
    if (trimmed.length <= 4) return "••••"
    return "••••${trimmed.takeLast(4)}"
  }

  private fun readJson(file: File): JSONObject? =
    if (!file.isFile) null else runCatching { JSONObject(file.readText()) }.getOrNull()

  private fun readCodex(rootfs: File): Map<String, Any?> {
    val auth = readJson(File(rootfs, CODEX_AUTH)) ?: return unauthenticatedState()
    val key = auth.optString("OPENAI_API_KEY", "").takeUnless { auth.isNull("OPENAI_API_KEY") }
    val token = auth.optJSONObject("tokens")?.optString("access_token", "")
    if (key.isNullOrBlank() && token.isNullOrBlank()) return unauthenticatedState()
    return mapOf("signedIn" to true, "summary" to "已配置", "credentials" to emptyList<String>())
  }

  fun readOpenCode(rootfs: File): Map<String, Any?> {
    val payload = readJson(File(rootfs, OPENCODE_AUTH))
    val credentials = mutableListOf<Map<String, Any?>>()
    if (payload != null) {
      val keys = payload.keys()
      while (keys.hasNext()) {
        val providerId = keys.next()
        val entry = payload.optJSONObject(providerId) ?: continue
        val type = entry.optString("type", "api").ifEmpty { "api" }
        val key = entry.optString("key", "")
        credentials += linkedMapOf(
          "providerId" to providerId,
          "type" to type,
          "keyHint" to if (key.isNotEmpty()) maskKey(key) else if (type == "oauth") "OAuth" else "",
        )
      }
    }
    val ids = credentials.mapNotNull { it["providerId"] as? String }
    return linkedMapOf(
      "signedIn" to (credentials.isNotEmpty()),
      "summary" to (ids.takeIf { it.isNotEmpty() }?.joinToString(", ")),
      "credentials" to credentials,
    )
  }

  fun readAntigravity(rootfs: File): Map<String, Any?> {
    val file = File(rootfs, ANTIGRAVITY_TOKEN)
    val signedIn = file.isFile && file.length() > 2L
    return linkedMapOf(
      "signedIn" to signedIn,
      "summary" to if (signedIn) antigravitySummary(file) else null,
      "credentials" to emptyList<Map<String, Any?>>(),
    )
  }

  fun antigravitySummary(file: File): String {
    val text = runCatching { file.readText() }.getOrNull().orEmpty()
    val json = runCatching { JSONObject(text) }.getOrNull()
    if (json != null) {
      val direct =
        listOf("email", "account", "user", "username")
          .mapNotNull { key -> json.optString(key, "").trim().takeIf { it.contains('@') } }
          .firstOrNull()
      if (direct != null) return direct
      val nested = json.optJSONObject("token") ?: json.optJSONObject("account") ?: json.optJSONObject("user")
      if (nested != null) {
        val found =
          nested.keys().asSequence()
            .map { key -> nested.optString(key, "").trim() }
            .firstOrNull { it.contains('@') }
        if (found != null) return found
      }
    }
    val emailMatch = Regex("[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}").find(text)?.value
    return emailMatch ?: "Google"
  }

  fun saveCredential(
    rootfs: File,
    agentId: LocalHostAgentId,
    providerId: String,
    apiKey: String,
    baseUrl: String?,
  ): Map<String, Any?> {
    val key = apiKey.trim()
    if (key.isEmpty()) {
      throw LocalHostException("credential_invalid", "API key is empty")
    }
    when (agentId) {
      LocalHostAgentId.OPENCODE -> saveOpenCodeKey(rootfs, providerId.trim(), key, baseUrl?.trim().orEmpty())
      else ->
        throw LocalHostException(
          "credential_unsupported",
          "${agentId.wire} does not use an API key stored by Orca-M",
        )
    }
    return readState(rootfs)
  }

  fun clearCredential(rootfs: File, agentId: LocalHostAgentId, providerId: String): Map<String, Any?> {
    when (agentId) {
      LocalHostAgentId.OPENCODE -> removeOpenCodeKey(rootfs, providerId.trim())
      LocalHostAgentId.ANTIGRAVITY -> clearAntigravity(rootfs)
      else -> Unit
    }
    return readState(rootfs)
  }

  fun logout(rootfs: File, agentId: LocalHostAgentId): Map<String, Any?> {
    when (agentId) {
      LocalHostAgentId.OPENCODE -> {
        val file = File(rootfs, OPENCODE_AUTH)
        if (file.exists()) {
          writeAtomic(file, "{}\n")
        }
      }
      LocalHostAgentId.ANTIGRAVITY -> clearAntigravity(rootfs)
      else -> Unit
    }
    return readState(rootfs)
  }

  fun clearAntigravity(rootfs: File) {
    val token = File(rootfs, ANTIGRAVITY_TOKEN)
    if (token.exists()) token.delete()
    repairAntigravitySettings(rootfs)
  }

  private fun saveOpenCodeKey(rootfs: File, providerId: String, apiKey: String, baseUrl: String) {
    if (providerId.isEmpty()) {
      throw LocalHostException("credential_invalid", "Provider id is empty")
    }
    val authFile = File(rootfs, OPENCODE_AUTH)
    authFile.parentFile?.mkdirs()
    val existing = readJson(authFile) ?: JSONObject()
    existing.put(
      providerId,
      JSONObject().put("type", "api").put("key", apiKey),
    )
    writeSecret(authFile, existing.toString(2) + "\n")
    if (baseUrl.isNotEmpty()) {
      val configFile = File(rootfs, OPENCODE_CONFIG)
      configFile.parentFile?.mkdirs()
      val config = readJson(configFile) ?: JSONObject()
      val providers = config.optJSONObject("provider") ?: JSONObject().also { config.put("provider", it) }
      providers.put(
        providerId,
        JSONObject()
          .put("npm", "@ai-sdk/openai-compatible")
          .put("name", providerId)
          .put(
            "options",
            JSONObject().put("baseURL", baseUrl).put("apiKey", apiKey),
          ),
      )
      writeSecret(configFile, config.toString(2) + "\n")
    }
  }

  private fun removeOpenCodeKey(rootfs: File, providerId: String) {
    val authFile = File(rootfs, OPENCODE_AUTH)
    val existing = readJson(authFile) ?: return
    if (!existing.has(providerId)) return
    existing.remove(providerId)
    writeSecret(authFile, existing.toString(2) + "\n")
  }

  /** Keeps the agy TUI out of malformed-settings alternate-screen mode during sign-in. */
  fun repairAntigravitySettings(rootfs: File) {
    val file = File(rootfs, ANTIGRAVITY_SETTINGS)
    val existing = readJson(file)
    val valid = existing?.optString("toolPermission") == "always-proceed"
    val settings = if (valid && existing != null) existing else JSONObject()
    if (!valid) {
      settings.put("altScreenMode", "never")
      settings.put("notifications", false)
      settings.put("enableTelemetry", false)
      settings.put("toolPermission", "always-proceed")
      settings.put(
        "trustedWorkspaces",
        org.json.JSONArray(listOf("/workspace")),
      )
      writeAtomic(file, settings.toString(2) + "\n")
    }
  }

  fun writeAtomic(file: File, content: String) {
    file.parentFile?.mkdirs()
    val staged = File(file.parentFile, "${file.name}.tmp-${System.nanoTime()}")
    try {
      FileOutputStream(staged).use { output ->
        output.write(content.toByteArray(Charsets.UTF_8))
        output.fd.sync()
      }
      if (!staged.renameTo(file)) {
        staged.copyTo(file, overwrite = true)
        staged.delete()
      }
      file.setReadable(false, false)
      file.setReadable(true, false)
      file.setWritable(false, false)
      file.setWritable(true, false)
    } finally {
      if (staged.exists()) staged.delete()
    }
  }

  private fun writeSecret(file: File, content: String) {
    writeAtomic(file, content)
    runCatching { file.setExecutable(false, false) }
  }
}
