package com.movn.orcam.host

import android.content.ContentValues
import android.database.sqlite.SQLiteDatabase
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.util.UUID

/** Native credential files shared with the PRoot guest CLIs (`orcad` runs with HOME=/root). */
object AgentAuthStore {
  const val OPENCODE_AUTH = "root/.local/share/opencode/auth.json"
  const val OPENCODE_DB = "root/.local/share/opencode/opencode.db"
  const val OPENCODE_CONFIG = "root/.config/opencode/opencode.json"
  const val ANTIGRAVITY_TOKEN = "root/.gemini/antigravity-cli/antigravity-oauth-token"
  const val ANTIGRAVITY_UNIFIED_TOKEN =
    "root/.gemini/antigravity-cli/antigravity-oauth-token-unified"
  const val ANTIGRAVITY_UNIFIED_SESSION =
    "root/.gemini/antigravity-cli/antigravity-oauth-token-unified-session"
  const val ANTIGRAVITY_SETTINGS = "root/.gemini/antigravity-cli/settings.json"
  const val CODEX_AUTH = "root/.codex/auth.json"

  private val OPENCODE_BUILTIN_PROVIDERS = setOf("opencode-go", "deepseek")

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

  private fun orcadDataDir(rootfs: File): File? =
    rootfs.parentFile?.parentFile?.let { File(it, "orcad-data") }

  private fun codexAuthFiles(rootfs: File): List<File> {
    val files = mutableListOf(File(rootfs, CODEX_AUTH))
    val orcadData = orcadDataDir(rootfs) ?: return files
    files += File(orcadData, "codex-runtime-home/home/auth.json")
    val accounts = File(orcadData, "codex-accounts")
    accounts.listFiles()?.sortedBy { it.name }?.forEach { account ->
      files += File(account, "home/auth.json")
    }
    return files
  }

  private fun codexAuthSummary(auth: JSONObject, text: String): String? {
    val direct =
      listOf("email", "account", "user", "username")
        .mapNotNull { key -> auth.optString(key, "").trim().takeUnless { auth.isNull(key) } }
        .firstOrNull { it.contains('@') }
    if (direct != null) return direct
    return Regex("[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}").find(text)?.value
  }

  private fun readCodex(rootfs: File): Map<String, Any?> {
    for (file in codexAuthFiles(rootfs)) {
      val auth = readJson(file) ?: continue
      val key = auth.optString("OPENAI_API_KEY", "").takeUnless { auth.isNull("OPENAI_API_KEY") }
      val token = auth.optJSONObject("tokens")?.optString("access_token", "")
      if (key.isNullOrBlank() && token.isNullOrBlank()) continue
      val text = runCatching { file.readText() }.getOrNull().orEmpty()
      return mapOf(
        "signedIn" to true,
        "summary" to (codexAuthSummary(auth, text) ?: "已配置"),
        "credentials" to emptyList<String>(),
      )
    }
    return unauthenticatedState()
  }

  private fun opencodeConfigMeta(rootfs: File): Map<String, JSONObject> {
    val config = readJson(File(rootfs, OPENCODE_CONFIG)) ?: return emptyMap()
    val providers = config.optJSONObject("provider") ?: return emptyMap()
    return providers.keys().asSequence().mapNotNull { id ->
      providers.optJSONObject(id)?.let { id to it }
    }.toMap()
  }

  private fun opencodeMetaFields(entry: JSONObject): Map<String, Any?> {
    val result = linkedMapOf<String, Any?>()
    val name = entry.optString("name", "").trim()
    if (name.isNotEmpty()) result["name"] = name
    val baseUrl = entry.optJSONObject("options")?.optString("baseURL", "")?.trim().orEmpty()
    if (baseUrl.isNotEmpty()) result["baseUrl"] = baseUrl
    val models = entry.optJSONObject("models")
    val defaultModel =
      models?.keys()?.asSequence()?.firstOrNull()?.takeIf { models.length() > 0 }.orEmpty()
    if (defaultModel.isNotEmpty()) result["defaultModel"] = defaultModel
    result["custom"] = true
    return result
  }

  fun readOpenCode(rootfs: File): Map<String, Any?> {
    val merged = linkedMapOf<String, MutableMap<String, Any?>>()
    val payload = readJson(File(rootfs, OPENCODE_AUTH))
    if (payload != null) {
      val keys = payload.keys()
      while (keys.hasNext()) {
        val providerId = keys.next()
        val entry = payload.optJSONObject(providerId) ?: continue
        val type = entry.optString("type", "api").ifEmpty { "api" }
        val key = entry.optString("key", "")
        merged[providerId] =
          linkedMapOf(
            "providerId" to providerId,
            "type" to type,
            "keyHint" to if (key.isNotEmpty()) maskKey(key) else if (type == "oauth") "OAuth" else "",
          )
      }
    }
    readOpenCodeDbCredentials(rootfs).forEach { (providerId, dbEntry) ->
      merged.putIfAbsent(providerId, dbEntry)
    }
    val meta = opencodeConfigMeta(rootfs)
    for ((providerId, credential) in merged) {
      val entry = meta[providerId] ?: continue
      credential.putAll(opencodeMetaFields(entry))
    }
    val credentials = merged.values.toList()
    val ids = credentials.mapNotNull { it["providerId"] as? String }
    return linkedMapOf(
      "signedIn" to credentials.isNotEmpty(),
      "summary" to ids.takeIf { it.isNotEmpty() }?.joinToString(", "),
      "credentials" to credentials,
    )
  }

  fun readAntigravity(rootfs: File): Map<String, Any?> {
    val token = antigravityTokenFile(rootfs) ?: return unauthenticatedState()
    return linkedMapOf(
      "signedIn" to true,
      "summary" to antigravitySummary(token),
      "credentials" to emptyList<Map<String, Any?>>(),
    )
  }

  fun hasAntigravityToken(rootfs: File): Boolean = antigravityTokenFile(rootfs) != null

  fun antigravityTokenFile(rootfs: File): File? {
    val unified = File(rootfs, ANTIGRAVITY_UNIFIED_TOKEN)
    if (unified.isFile && unified.length() > 2L) return unified
    val legacy = File(rootfs, ANTIGRAVITY_TOKEN)
    if (legacy.isFile && legacy.length() > 2L) return legacy
    return null
  }

  fun antigravitySummary(file: File): String {
    val text = runCatching { file.readText() }.getOrNull().orEmpty()
    val json = runCatching { JSONObject(text) }.getOrNull()
    if (json != null) {
      val direct =
        listOf("id_token_email", "email", "account", "user", "username")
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
    name: String? = null,
    defaultModel: String? = null,
  ): Map<String, Any?> {
    val key = apiKey.trim()
    when (agentId) {
      LocalHostAgentId.OPENCODE -> {
        val id = providerId.trim()
        val effective = key.ifEmpty { existingOpenCodeKey(rootfs, id) }
        if (effective.isEmpty()) {
          throw LocalHostException("credential_invalid", "API key is empty")
        }
        saveOpenCodeKey(rootfs, id, effective, baseUrl?.trim().orEmpty(), name, defaultModel)
      }
      else -> {
        if (key.isEmpty()) {
          throw LocalHostException("credential_invalid", "API key is empty")
        }
        throw LocalHostException(
          "credential_unsupported",
          "${agentId.wire} does not use an API key stored by Orca-M",
        )
      }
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
      LocalHostAgentId.OPENCODE -> logoutOpenCode(rootfs)
      LocalHostAgentId.CODEX -> clearCodex(rootfs)
      LocalHostAgentId.ANTIGRAVITY -> clearAntigravity(rootfs)
    }
    return readState(rootfs)
  }

  fun clearAntigravity(rootfs: File) {
    for (path in listOf(ANTIGRAVITY_TOKEN, ANTIGRAVITY_UNIFIED_TOKEN, ANTIGRAVITY_UNIFIED_SESSION)) {
      val file = File(rootfs, path)
      if (file.exists()) file.delete()
    }
    repairAntigravitySettings(rootfs)
  }

  private fun clearCodex(rootfs: File) {
    for (file in codexAuthFiles(rootfs)) {
      if (file.exists()) file.delete()
    }
  }

  private fun logoutOpenCode(rootfs: File) {
    val authFile = File(rootfs, OPENCODE_AUTH)
    if (authFile.exists()) {
      writeAtomic(authFile, "{}\n")
    }
    withOpencodeDb(rootfs, writable = true) { db ->
      if (tableExists(db, "credential")) db.delete("credential", null, null)
      for (table in listOf("account", "control_account", "account_state")) {
        if (tableExists(db, table)) db.delete(table, null, null)
      }
    }
    val configFile = File(rootfs, OPENCODE_CONFIG)
    val config = readJson(configFile) ?: return
    val providers = config.optJSONObject("provider") ?: return
    var changed = false
    for (id in providers.keys().asSequence().toList()) {
      val entry = providers.optJSONObject(id) ?: continue
      val options = entry.optJSONObject("options") ?: continue
      if (options.has("apiKey")) {
        options.remove("apiKey")
        changed = true
      }
    }
    if (changed) writeSecret(configFile, config.toString(2) + "\n")
  }

  private fun existingOpenCodeKey(rootfs: File, providerId: String): String {
    val auth = readJson(File(rootfs, OPENCODE_AUTH))
    val key = auth?.optJSONObject(providerId)?.optString("key", "").orEmpty().trim()
    if (key.isNotEmpty()) return key
    var dbKey = ""
    withOpencodeDb(rootfs, writable = false) { db ->
      db.rawQuery(
        "SELECT value FROM credential WHERE integration_id = ? LIMIT 1",
        arrayOf(providerId),
      ).use { cursor ->
        if (cursor.moveToFirst()) {
          val value = runCatching { JSONObject(cursor.getString(0) ?: "") }.getOrNull()
          dbKey = value?.optString("key", "").orEmpty().trim()
        }
      }
    }
    return dbKey
  }

  private fun saveOpenCodeKey(
    rootfs: File,
    providerId: String,
    apiKey: String,
    baseUrl: String,
    name: String?,
    defaultModel: String?,
  ) {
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
    upsertOpenCodeDbCredential(rootfs, providerId, apiKey)
    if (providerId in OPENCODE_BUILTIN_PROVIDERS) return
    val configFile = File(rootfs, OPENCODE_CONFIG)
    configFile.parentFile?.mkdirs()
    val config = readJson(configFile) ?: JSONObject()
    val providers = config.optJSONObject("provider") ?: JSONObject().also { config.put("provider", it) }
    val entry = providers.optJSONObject(providerId) ?: JSONObject()
    if (entry.optString("npm", "").isBlank()) entry.put("npm", "@ai-sdk/openai-compatible")
    val displayName =
      name?.trim()?.takeIf { it.isNotEmpty() }
        ?: entry.optString("name", providerId).trim().ifEmpty { providerId }
    entry.put("name", displayName)
    val options = entry.optJSONObject("options") ?: JSONObject()
    if (baseUrl.isNotEmpty()) options.put("baseURL", baseUrl)
    options.put("apiKey", apiKey)
    entry.put("options", options)
    val models = entry.optJSONObject("models") ?: JSONObject()
    val model = defaultModel?.trim().orEmpty()
    if (model.isNotEmpty()) {
      val spec = models.optJSONObject(model) ?: JSONObject().put("name", model)
      models.put(model, spec)
    }
    for (id in models.keys()) {
      val spec = models.optJSONObject(id) ?: continue
      val reasoning = spec.optJSONObject("capabilities")?.optJSONObject("reasoning")
      if (!spec.has("variants") && reasoning?.has("effort") != true) {
        val variants = JSONObject()
        for (level in listOf("low", "medium", "high")) {
          variants.put(level, JSONObject().put("reasoningEffort", level))
        }
        spec.put("variants", variants)
      }
    }
    if (models.length() > 0) entry.put("models", models)
    providers.put(providerId, entry)
    writeSecret(configFile, config.toString(2) + "\n")
  }

  private fun removeOpenCodeKey(rootfs: File, providerId: String) {
    val authFile = File(rootfs, OPENCODE_AUTH)
    val existing = readJson(authFile)
    if (existing != null && existing.has(providerId)) {
      existing.remove(providerId)
      writeSecret(
        authFile,
        if (existing.length() == 0) "{}\n" else existing.toString(2) + "\n",
      )
    }
    deleteOpenCodeDbCredential(rootfs, providerId)
    if (providerId in OPENCODE_BUILTIN_PROVIDERS) return
    val configFile = File(rootfs, OPENCODE_CONFIG)
    val config = readJson(configFile) ?: return
    val providers = config.optJSONObject("provider") ?: return
    if (!providers.has(providerId)) return
    providers.remove(providerId)
    if (providers.length() == 0) config.remove("provider")
    writeSecret(configFile, config.toString(2) + "\n")
  }

  private fun withOpencodeDb(
    rootfs: File,
    writable: Boolean,
    block: (SQLiteDatabase) -> Unit,
  ) {
    val file = File(rootfs, OPENCODE_DB)
    if (!file.isFile) return
    val db =
      runCatching {
        SQLiteDatabase.openDatabase(
          file.absolutePath,
          null,
          if (writable) SQLiteDatabase.OPEN_READWRITE else SQLiteDatabase.OPEN_READONLY,
        )
      }.getOrNull() ?: return
    try {
      runCatching { db.rawQuery("PRAGMA busy_timeout = 5000", null).use { it.moveToFirst() } }
      if (!tableExists(db, "credential")) return
      block(db)
    } catch (_: Exception) {
      // A running OpenCode server may hold the database; auth.json still carries the legacy copy.
    } finally {
      runCatching { db.close() }
    }
  }

  private fun tableExists(db: SQLiteDatabase, table: String): Boolean =
    runCatching {
      db.rawQuery(
        "SELECT name FROM sqlite_master WHERE type='table' AND name=?",
        arrayOf(table),
      ).use { it.moveToFirst() }
    }.getOrDefault(false)

  private fun readOpenCodeDbCredentials(rootfs: File): Map<String, MutableMap<String, Any?>> {
    val result = linkedMapOf<String, MutableMap<String, Any?>>()
    withOpencodeDb(rootfs, writable = false) { db ->
      db.rawQuery("SELECT integration_id, value FROM credential", null).use { cursor ->
        while (cursor.moveToNext()) {
          val providerId = cursor.getString(0)?.trim().orEmpty()
          if (providerId.isEmpty()) continue
          val value = runCatching { JSONObject(cursor.getString(1) ?: "") }.getOrNull() ?: continue
          val type = value.optString("type", "key")
          val key = value.optString("key", "")
          result[providerId] =
            linkedMapOf(
              "providerId" to providerId,
              "type" to if (type == "key") "api" else type,
              "keyHint" to if (key.isNotEmpty()) maskKey(key) else if (type == "oauth") "OAuth" else "",
            )
        }
      }
    }
    return result
  }

  private fun upsertOpenCodeDbCredential(rootfs: File, providerId: String, apiKey: String) {
    withOpencodeDb(rootfs, writable = true) { db ->
      val now = System.currentTimeMillis()
      val value = JSONObject().put("type", "key").put("key", apiKey).toString()
      val existingId =
        db.rawQuery(
          "SELECT id FROM credential WHERE integration_id = ? LIMIT 1",
          arrayOf(providerId),
        ).use { cursor -> if (cursor.moveToFirst()) cursor.getString(0) else null }
      val values =
        ContentValues().apply {
          put("integration_id", providerId)
          put("label", "API key")
          put("value", value)
          put("time_updated", now)
        }
      if (existingId != null) {
        db.update("credential", values, "id = ?", arrayOf(existingId))
      } else {
        values.put("id", UUID.randomUUID().toString())
        values.put("time_created", now)
        db.insertWithOnConflict("credential", null, values, SQLiteDatabase.CONFLICT_REPLACE)
      }
    }
  }

  private fun deleteOpenCodeDbCredential(rootfs: File, providerId: String) {
    withOpencodeDb(rootfs, writable = true) { db ->
      db.delete("credential", "integration_id = ?", arrayOf(providerId))
    }
  }

  /** Keeps the agy TUI out of malformed-settings alternate-screen mode during sign-in. */
  fun repairAntigravitySettings(rootfs: File) {
    val file = File(rootfs, ANTIGRAVITY_SETTINGS)
    val existing = readJson(file)
    val settings = existing?.let { JSONObject(it.toString()) } ?: JSONObject()
    var changed = existing == null
    if (settings.optString("altScreenMode") != "never") {
      settings.put("altScreenMode", "never")
      changed = true
    }
    if (settings.optBoolean("notifications", true)) {
      settings.put("notifications", false)
      changed = true
    }
    if (settings.optBoolean("enableTelemetry", true)) {
      settings.put("enableTelemetry", false)
      changed = true
    }
    if (settings.optString("toolPermission") != "always-proceed") {
      settings.put("toolPermission", "always-proceed")
      changed = true
    }
    val trusted = settings.optJSONArray("trustedWorkspaces") ?: JSONArray()
    val workspaces = mutableListOf<String>()
    for (index in 0 until trusted.length()) {
      trusted.optString(index, "").trim().takeIf { it.isNotEmpty() }?.let { workspaces += it }
    }
    if ("/workspace" !in workspaces) {
      workspaces.add(0, "/workspace")
      changed = true
    }
    if (changed || settings.optJSONArray("trustedWorkspaces") == null) {
      settings.put("trustedWorkspaces", JSONArray(workspaces))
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
