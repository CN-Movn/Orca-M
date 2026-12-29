package com.movn.orcam.host

enum class LocalHostPhase(val wire: String) {
  UNINITIALIZED("uninitialized"),
  INSTALLING_RUNTIME("installing_runtime"),
  STARTING_ORCAD("starting_orcad"),
  READY("ready"),
  STOPPING("stopping"),
  ERROR("error"),
}

enum class LocalHostAgentId(val wire: String) {
  OPENCODE("opencode"),
  CODEX("codex"),
  ANTIGRAVITY("antigravity"),
  CLAUDE("claude"),
  GEMINI("gemini"),
  COPILOT("copilot"),
  CLINE("cline");

  companion object {
    fun parse(value: String): LocalHostAgentId? = entries.firstOrNull { it.wire == value }
  }
}

data class PairingSnapshot(
  val endpoint: String,
  val deviceToken: String,
  val publicKeyB64: String,
  val runtimeId: String,
  val pairingUrl: String,
) {
  fun toMap(): Map<String, Any> =
    linkedMapOf(
      "endpoint" to endpoint,
      "deviceToken" to deviceToken,
      "publicKeyB64" to publicKeyB64,
      "runtimeId" to runtimeId,
      "pairingUrl" to pairingUrl,
    )
}

data class AgentSnapshot(
  val id: LocalHostAgentId,
  val installed: Boolean,
  val version: String?,
  val signedIn: Boolean? = null,
  val accountSummary: String? = null,
  val updating: Boolean,
) {
  fun toMap(): Map<String, Any?> =
    linkedMapOf(
      "id" to id.wire,
      "installed" to installed,
      "version" to version,
      "signedIn" to signedIn,
      "accountSummary" to accountSummary,
      "updating" to updating,
    )

  companion object {
    fun default(id: LocalHostAgentId): AgentSnapshot =
      AgentSnapshot(
        id = id,
        installed = false,
        version = null,
        signedIn = null,
        accountSummary = null,
        updating = false,
      )

    val defaults: List<AgentSnapshot> = LocalHostAgentId.entries.map(::default)
  }
}

data class InstalledBinarySnapshot(
  val id: LocalHostAgentId,
  val installed: Boolean,
  val path: String,
  val version: String?,
) {
  fun toMap(): Map<String, Any?> =
    linkedMapOf(
      "id" to id.wire,
      "installed" to installed,
      "path" to path,
      "version" to version,
    )
}

data class CliInstallProgress(
  val agentId: LocalHostAgentId,
  val phase: String,
  val progress: Double,
  val message: String? = null,
  val errorCode: String? = null,
) {
  fun toMap(): Map<String, Any?> =
    linkedMapOf(
      "agentId" to agentId.wire,
      "phase" to phase,
      "progress" to progress,
      "message" to message,
      "errorCode" to errorCode,
    )
}

data class LocalHostState(
  val phase: LocalHostPhase,
  val progress: Double?,
  val message: String?,
  val errorCode: String?,
  val errorMessage: String?,
  val pairing: PairingSnapshot?,
  val runtimeVersion: String?,
  val rootfsReady: Boolean,
  val orcadReady: Boolean,
  val orcadPid: Long?,
  val agents: List<AgentSnapshot>,
  val defaultProjectsRoot: String = StoragePaths.DEFAULT_PROJECTS_ROOT,
  val cliInstall: CliInstallProgress? = null,
  val updatedAtMs: Long,
) {
  fun toMap(): Map<String, Any?> =
    linkedMapOf(
      "phase" to phase.wire,
      "progress" to progress,
      "message" to message,
      "errorCode" to errorCode,
      "errorMessage" to errorMessage,
      "pairing" to pairing?.toMap(),
      "runtimeVersion" to runtimeVersion,
      "rootfsReady" to rootfsReady,
      "orcadReady" to orcadReady,
      "orcadPid" to orcadPid,
      "agents" to agents.map(AgentSnapshot::toMap),
      "defaultProjectsRoot" to defaultProjectsRoot,
      "cliInstall" to cliInstall?.toMap(),
      "updatedAtMs" to updatedAtMs,
    )

  companion object {
    fun initial(nowMillis: Long): LocalHostState =
      LocalHostState(
        phase = LocalHostPhase.UNINITIALIZED,
        progress = null,
        message = null,
        errorCode = null,
        errorMessage = null,
        pairing = null,
        runtimeVersion = null,
        rootfsReady = false,
        orcadReady = false,
        orcadPid = null,
        agents = AgentSnapshot.defaults,
        defaultProjectsRoot = StoragePaths.DEFAULT_PROJECTS_ROOT,
        cliInstall = null,
        updatedAtMs = nowMillis,
      )
  }
}

class LocalHostException(
  val code: String,
  message: String,
  cause: Throwable? = null,
) : Exception(message, cause)
