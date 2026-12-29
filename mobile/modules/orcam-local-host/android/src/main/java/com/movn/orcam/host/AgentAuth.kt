package com.movn.orcam.host

import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream

/** Native credential files shared with the PRoot guest CLIs (`orcad` runs with HOME=/root). */
object AgentAuthStore {
  const val OPENCODE_AUTH = "root/.local/share/opencode/auth.json"
  const val OPENCODE_CONFIG = "root/.config/opencode/opencode.json"
  const val GEMINI_ENV = "root/.gemini/.env"
  const val GEMINI_SETTINGS = "root/.gemini/settings.json"
  const val GEMINI_OAUTH = "root/.gemini/oauth_creds.json"
  const val ANTIGRAVITY_TOKEN = "root/.gemini/antigravity-cli/antigravity-oauth-token"
  const val ANTIGRAVITY_SETTINGS = "root/.gemini/antigravity-cli/settings.json"
  const val CODEX_AUTH = "root/.codex/auth.json"
  const val GEMINI_API_KEY_ID = "gemini-api-key"

  fun readState(rootfs: File): Map<String, Any?> {
    val agents = linkedMapOf<String, Any?>(
      "opencode" to readOpenCode(rootfs),
      "antigravity" to readAntigravity(rootfs),
      "gemini" to readGemini(rootfs),
      "copilot" to unauthenticatedState(),
      "cline" to unauthenticatedState(),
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

  fun readGemini(rootfs: File): Map<String, Any?> {
    val apiKey = readGeminiApiKey(rootfs)
    val hasOAuth = File(rootfs, GEMINI_OAUTH).let { it.isFile && it.length() > 2L }
    val hasKey = apiKey.isNotEmpty()
    val credentials = mutableListOf<Map<String, Any?>>()
    if (hasKey) {
      credentials += linkedMapOf(
        "providerId" to GEMINI_API_KEY_ID,
        "type" to "api",
        "keyHint" to maskKey(apiKey),
      )
    }
    val summary =
      when {
        hasKey -> "Gemini API Key"
        hasOAuth -> "Google OAuth"
        else -> null
      }
    return linkedMapOf(
      "signedIn" to (hasKey || hasOAuth),
      "summary" to summary,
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

  private fun readGeminiApiKey(rootfs: File): String {
    val envFile = File(rootfs, GEMINI_ENV)
    if (envFile.isFile) {
      val line = envFile.readLines().firstOrNull { it.trimStart().startsWith("GEMINI_API_KEY=") }
      val value = line?.substringAfter("GEMINI_API_KEY=")?.trim()?.trim('"', '\'')
      if (!value.isNullOrEmpty()) return value
    }
    val settings = readJson(File(rootfs, GEMINI_SETTINGS))
    val envKey = settings?.optJSONObject("env")?.optString("GEMINI_API_KEY", "").orEmpty().trim()
    return envKey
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
      LocalHostAgentId.GEMINI -> saveGeminiKey(rootfs, key)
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
      LocalHostAgentId.GEMINI -> removeGeminiKey(rootfs)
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
      LocalHostAgentId.GEMINI -> {
        removeGeminiKey(rootfs)
        val oauth = File(rootfs, GEMINI_OAUTH)
        if (oauth.exists()) oauth.delete()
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

  private fun saveGeminiKey(rootfs: File, apiKey: String) {
    val envFile = File(rootfs, GEMINI_ENV)
    envFile.parentFile?.mkdirs()
    val lines = if (envFile.isFile) envFile.readLines().toMutableList() else mutableListOf()
    val index = lines.indexOfFirst { it.trimStart().startsWith("GEMINI_API_KEY=") }
    val entry = "GEMINI_API_KEY=$apiKey"
    if (index >= 0) lines[index] = entry else lines += entry
    writeSecret(envFile, lines.joinToString("\n").trimEnd() + "\n")

    val settingsFile = File(rootfs, GEMINI_SETTINGS)
    val settings = readJson(settingsFile) ?: JSONObject()
    val security = settings.optJSONObject("security") ?: JSONObject().also { settings.put("security", it) }
    val auth = security.optJSONObject("auth") ?: JSONObject().also { security.put("auth", it) }
    auth.put("selectedType", "gemini-api-key")
    auth.put("useExternal", false)
    writeAtomic(settingsFile, settings.toString(2) + "\n")
  }

  private fun removeGeminiKey(rootfs: File) {
    val envFile = File(rootfs, GEMINI_ENV)
    if (envFile.isFile) {
      val lines = envFile.readLines().filterNot { it.trimStart().startsWith("GEMINI_API_KEY=") }
      if (lines.isEmpty()) envFile.delete() else writeSecret(envFile, lines.joinToString("\n") + "\n")
    }
    val settingsFile = File(rootfs, GEMINI_SETTINGS)
    val settings = readJson(settingsFile) ?: return
    val security = settings.optJSONObject("security") ?: return
    val auth = security.optJSONObject("auth") ?: return
    if (auth.optString("selectedType") == "gemini-api-key") {
      auth.remove("selectedType")
      auth.remove("useExternal")
      security.remove("auth")
      if (security.length() == 0) settings.remove("security")
      writeAtomic(settingsFile, settings.toString(2) + "\n")
    }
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
