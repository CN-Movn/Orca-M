package expo.modules.mcodelocalhost

import org.json.JSONObject
import java.io.File
import java.util.Base64

object AgentBinaryPaths {
  const val OPENCODE = "usr/local/bin/opencode"
  const val CODEX = "usr/local/bin/codex"
  const val ANTIGRAVITY = "usr/local/bin/agy"
  const val OPENCODE_AUTH = "root/.local/share/opencode/auth.json"
  const val CODEX_AUTH = "root/.codex/auth.json"
  const val ANTIGRAVITY_TOKEN = "root/.gemini/antigravity-cli/antigravity-oauth-token"
  const val VERSION_MARKERS = "usr/local/share/mcode-local-host/agent-versions.json"

  fun binary(rootfs: File, id: LocalHostAgentId): File =
    File(
      rootfs,
      when (id) {
        LocalHostAgentId.OPENCODE -> OPENCODE
        LocalHostAgentId.CODEX -> CODEX
        LocalHostAgentId.ANTIGRAVITY -> ANTIGRAVITY
      },
    )
}

data class AgentAuthState(
  val signedIn: Boolean,
  val summary: String?,
)

object AgentAuthReaders {
  fun read(
    rootfs: File,
    id: LocalHostAgentId,
  ): AgentAuthState =
    when (id) {
      LocalHostAgentId.OPENCODE -> readOpenCode(File(rootfs, AgentBinaryPaths.OPENCODE_AUTH))
      LocalHostAgentId.CODEX -> readCodex(File(rootfs, AgentBinaryPaths.CODEX_AUTH))
      LocalHostAgentId.ANTIGRAVITY -> readAntigravity(File(rootfs, AgentBinaryPaths.ANTIGRAVITY_TOKEN))
    }

  fun readOpenCode(authFile: File): AgentAuthState {
    if (!authFile.isFile) return AgentAuthState(false, null)
    val json = runCatching { JSONObject(authFile.readText()) }.getOrNull()
      ?: return AgentAuthState(false, null)
    val providers = mutableListOf<String>()
    for (provider in json.keys()) {
      val value = json.opt(provider)
      val nonEmpty =
        when (value) {
          is JSONObject -> {
            val keys = value.keys()
            keys.hasNext() && keys.asSequence().any { key ->
              val entry = value.opt(key)
              entry is String && entry.isNotBlank() || entry is JSONObject && entry.length() > 0
            }
          }
          is String -> value.isNotBlank()
          else -> false
        }
      if (nonEmpty) providers += provider
    }
    return if (providers.isEmpty()) {
      AgentAuthState(false, null)
    } else {
      AgentAuthState(true, providers.distinct().sorted().joinToString(", "))
    }
  }

  fun readCodex(authFile: File): AgentAuthState {
    if (!authFile.isFile) return AgentAuthState(false, null)
    val json = runCatching { JSONObject(authFile.readText()) }.getOrNull()
      ?: return AgentAuthState(false, null)
    val apiKey = json.optString("OPENAI_API_KEY", "").trim()
    val tokens = json.optJSONObject("tokens")
    val hasTokens =
      tokens != null &&
        tokens.length() > 0 &&
        tokens.keys().asSequence().any { key -> tokens.optString(key, "").isNotBlank() }
    if (apiKey.isEmpty() && !hasTokens) return AgentAuthState(false, null)
    val email =
      tokens
        ?.optString("id_token", "")
        ?.takeIf(String::isNotBlank)
        ?.let(::extractJwtClaimEmail)
    val accountId = tokens?.optString("account_id", "")?.trim()?.takeIf(String::isNotEmpty)
    val summary =
      when {
        email != null -> email
        accountId != null -> accountId
        hasTokens -> "ChatGPT"
        else -> "API key"
      }
    return AgentAuthState(true, summary)
  }

  fun readAntigravity(tokenFile: File): AgentAuthState =
    if (tokenFile.isFile && tokenFile.length() > 0L) {
      AgentAuthState(true, "Google")
    } else {
      AgentAuthState(false, null)
    }

  private fun extractJwtClaimEmail(token: String): String? {
    val payload = token.split('.').getOrNull(1) ?: return null
    return runCatching {
      val decoded = String(Base64.getUrlDecoder().decode(padBase64(payload)), Charsets.UTF_8)
      JSONObject(decoded).optString("email", "").trim().takeIf(String::isNotEmpty)
    }.getOrNull()
  }

  private fun padBase64(value: String): String {
    val normalized = value.replace('-', '+').replace('_', '/').trimEnd('=')
    return normalized.padEnd((normalized.length + 3) / 4 * 4, '=')
  }
}

object AgentVersionParser {
  private val VERSION = Regex("(\\d+\\.\\d+\\.\\d+(?:[-+][0-9A-Za-z._-]+)?)")

  fun parse(output: String): String? =
    VERSION.find(output)?.groupValues?.getOrNull(1)?.takeIf(String::isNotBlank)
}

object AgentVersionMarkers {
  fun read(rootfs: File): Map<LocalHostAgentId, String> {
    val file = File(rootfs, AgentBinaryPaths.VERSION_MARKERS)
    if (!file.isFile) return emptyMap()
    val json = runCatching { JSONObject(file.readText()) }.getOrNull() ?: return emptyMap()
    return buildMap {
      for (id in LocalHostAgentId.entries) {
        json.optString(id.wire, "").trim().takeIf(String::isNotEmpty)?.let { put(id, it) }
      }
    }
  }

  fun write(
    rootfs: File,
    id: LocalHostAgentId,
    version: String,
  ) {
    val file = File(rootfs, AgentBinaryPaths.VERSION_MARKERS)
    val current = read(rootfs).toMutableMap()
    current[id] = version
    file.parentFile?.mkdirs()
    val json = JSONObject().apply { current.forEach { (agent, value) -> put(agent.wire, value) } }
    val staged = File(file.parentFile, "${file.name}.tmp")
    staged.writeText(json.toString())
    if (!staged.renameTo(file)) {
      file.delete()
      if (!staged.renameTo(file)) {
        staged.copyTo(file, overwrite = true)
        staged.delete()
      }
    }
  }
}

object AgentStatusAggregator {
  fun aggregate(
    rootfs: File?,
    updating: Set<LocalHostAgentId> = emptySet(),
    versionOverride: Map<LocalHostAgentId, String> = emptyMap(),
  ): List<AgentSnapshot> {
    val markers = rootfs?.let(AgentVersionMarkers::read).orEmpty()
    return LocalHostAgentId.entries.map { id ->
      val binary = rootfs?.let { AgentBinaryPaths.binary(it, id) }
      val installed = binary != null && binary.isFile
      val auth = if (installed) AgentAuthReaders.read(rootfs!!, id) else null
      AgentSnapshot(
        id = id,
        installed = installed,
        version =
          if (installed) {
            versionOverride[id] ?: markers[id]
          } else {
            null
          },
        signedIn = if (installed) auth?.signedIn ?: false else null,
        accountSummary = if (installed) auth?.summary else null,
        updating = id in updating,
      )
    }
  }
}
