package com.movn.orcam.host

import org.json.JSONObject
import java.io.File

/**
 * Thin view of the three CLI binaries installed into the Debian PRoot PATH. The host only
 * installs/removes files and reports what it placed; orcad's preflight.installedAgents and
 * agentCliUpdate remain the single source of truth for status, login and updates.
 */
object AgentBinaryPaths {
  const val BIN_DIR = "usr/local/bin"
  const val OPENCODE = "$BIN_DIR/opencode"
  const val CODEX = "$BIN_DIR/codex"
  const val ANTIGRAVITY = "$BIN_DIR/agy"
  const val CLAUDE = "$BIN_DIR/claude"
  const val GEMINI = "$BIN_DIR/gemini"
  const val COPILOT = "$BIN_DIR/copilot"
  const val CLINE = "$BIN_DIR/cline"
  const val VERSION_MARKERS = "usr/local/share/orcam-local-host/agent-versions.json"
  const val GEMINI_HOME = "opt/orcam-agents/gemini-cli"

  fun primaryName(id: LocalHostAgentId): String =
    when (id) {
      LocalHostAgentId.OPENCODE -> "opencode"
      LocalHostAgentId.CODEX -> "codex"
      LocalHostAgentId.ANTIGRAVITY -> "agy"
      LocalHostAgentId.CLAUDE -> "claude"
      LocalHostAgentId.GEMINI -> "gemini"
      LocalHostAgentId.COPILOT -> "copilot"
      LocalHostAgentId.CLINE -> "cline"
    }

  fun binaryNames(id: LocalHostAgentId): List<String> =
    when (id) {
      LocalHostAgentId.OPENCODE -> listOf("opencode")
      LocalHostAgentId.CODEX -> listOf("codex", "codex-code-mode-host")
      LocalHostAgentId.ANTIGRAVITY -> listOf("agy", "antigravity")
      LocalHostAgentId.CLAUDE -> listOf("claude")
      LocalHostAgentId.GEMINI -> listOf("gemini")
      LocalHostAgentId.COPILOT -> listOf("copilot")
      LocalHostAgentId.CLINE -> listOf("cline")
    }

  fun binary(rootfs: File, id: LocalHostAgentId): File = File(rootfs, "$BIN_DIR/${primaryName(id)}")

  fun binaries(rootfs: File, id: LocalHostAgentId): List<File> =
    binaryNames(id).map { File(rootfs, "$BIN_DIR/$it") }

  fun guestPath(id: LocalHostAgentId): String = "/$BIN_DIR/${primaryName(id)}"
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
    writeMap(file, current)
  }

  fun remove(
    rootfs: File,
    id: LocalHostAgentId,
  ) {
    val file = File(rootfs, AgentBinaryPaths.VERSION_MARKERS)
    if (!file.isFile) return
    val current = read(rootfs).toMutableMap()
    if (current.remove(id) == null) return
    if (current.isEmpty()) {
      file.delete()
    } else {
      writeMap(file, current)
    }
  }

  private fun writeMap(
    file: File,
    values: Map<LocalHostAgentId, String>,
  ) {
    file.parentFile?.mkdirs()
    val json = JSONObject().apply { values.forEach { (agent, value) -> put(agent.wire, value) } }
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

object AgentBinaryUninstaller {
  fun uninstall(
    rootfs: File,
    id: LocalHostAgentId,
  ) {
    for (file in AgentBinaryPaths.binaries(rootfs, id)) {
      if (file.exists() || runCatching { file.parentFile?.listFiles()?.any { it.name == file.name } == true }.getOrDefault(false)) {
        val deleted = runCatching { file.delete() }.getOrDefault(false)
        if (!deleted || file.exists()) {
          throw LocalHostException(
            "agent_uninstall_failed",
            "Unable to remove ${file.absolutePath}",
          )
        }
      }
    }
    if (id == LocalHostAgentId.GEMINI) {
      runCatching { File(rootfs, AgentBinaryPaths.GEMINI_HOME).deleteRecursively() }
    }
    AgentVersionMarkers.remove(rootfs, id)
  }
}

object AgentStatusAggregator {
  fun aggregate(
    rootfs: File?,
    updating: Set<LocalHostAgentId> = emptySet(),
  ): List<AgentSnapshot> {
    val markers = rootfs?.let(AgentVersionMarkers::read).orEmpty()
    return LocalHostAgentId.entries.map { id ->
      val binary = rootfs?.let { AgentBinaryPaths.binary(it, id) }
      val installed = binary != null && binary.isFile
      AgentSnapshot(
        id = id,
        installed = installed,
        version = if (installed) markers[id] else null,
        signedIn = null,
        accountSummary = null,
        updating = id in updating,
      )
    }
  }
}

object AgentBinaryInventory {
  fun list(rootfs: File?): List<InstalledBinarySnapshot> {
    val markers = rootfs?.let(AgentVersionMarkers::read).orEmpty()
    return LocalHostAgentId.entries.map { id ->
      val installed = rootfs != null && AgentBinaryPaths.binary(rootfs, id).isFile
      InstalledBinarySnapshot(
        id = id,
        installed = installed,
        path = AgentBinaryPaths.guestPath(id),
        version = if (installed) markers[id] else null,
      )
    }
  }
}
