package com.movn.orcam.host

import java.util.concurrent.CopyOnWriteArrayList

/**
 * Thread-safe owner of the single local-host snapshot. Every mutation clears stale error/pairing
 * fields for the new phase and notifies listeners with the exact snapshot that getState returns.
 */
class LocalHostStateStore(
  private val nowMillis: () -> Long = System::currentTimeMillis,
) {
  private val lock = Any()
  private var current: LocalHostState = LocalHostState.initial(nowMillis())
  private val listeners = CopyOnWriteArrayList<(LocalHostState) -> Unit>()

  fun snapshot(): LocalHostState = synchronized(lock) { current }

  fun addListener(listener: (LocalHostState) -> Unit) {
    listeners.addIfAbsent(listener)
  }

  fun removeListener(listener: (LocalHostState) -> Unit) {
    listeners.remove(listener)
  }

  fun startRuntimeInstallation(message: String? = null) {
    publish { state ->
      state.copy(
        phase = LocalHostPhase.INSTALLING_RUNTIME,
        progress = 0.0,
        message = message,
        errorCode = null,
        errorMessage = null,
        pairing = null,
        orcadReady = false,
        orcadPid = null,
        cliInstall = null,
      )
    }
  }

  fun updateProgress(fraction: Double?, message: String? = null) {
    publish { state ->
      state.copy(
        phase = LocalHostPhase.INSTALLING_RUNTIME,
        progress = fraction?.coerceIn(0.0, 1.0),
        message = message ?: state.message,
        errorCode = null,
        errorMessage = null,
      )
    }
  }

  fun markRootfsReady(ready: Boolean = true) {
    publish { state -> state.copy(rootfsReady = ready) }
  }

  fun markRuntimeVersion(version: String?) {
    publish { state -> state.copy(runtimeVersion = version) }
  }

  fun setStartingOrcad(pid: Long? = null, message: String? = null) {
    publish { state ->
      state.copy(
        phase = LocalHostPhase.STARTING_ORCAD,
        progress = null,
        message = message,
        errorCode = null,
        errorMessage = null,
        pairing = null,
        orcadReady = false,
        orcadPid = pid,
      )
    }
  }

  fun markReady(
    pairing: PairingSnapshot,
    runtimeVersion: String?,
    orcadPid: Long?,
  ) {
    publish { state ->
      state.copy(
        phase = LocalHostPhase.READY,
        progress = null,
        message = null,
        errorCode = null,
        errorMessage = null,
        pairing = pairing,
        runtimeVersion = runtimeVersion ?: state.runtimeVersion,
        rootfsReady = true,
        orcadReady = true,
        orcadPid = orcadPid,
      )
    }
  }

  fun setStopping(message: String? = null) {
    publish { state ->
      state.copy(
        phase = LocalHostPhase.STOPPING,
        progress = null,
        message = message,
        errorCode = null,
        errorMessage = null,
        pairing = null,
        orcadReady = false,
      )
    }
  }

  fun markStopped(message: String? = null) {
    publish { state ->
      state.copy(
        phase = LocalHostPhase.UNINITIALIZED,
        progress = null,
        message = message,
        errorCode = null,
        errorMessage = null,
        pairing = null,
        orcadReady = false,
        orcadPid = null,
        cliInstall = null,
      )
    }
  }

  fun markError(
    code: String,
    message: String,
  ) {
    publish { state ->
      state.copy(
        phase = LocalHostPhase.ERROR,
        progress = null,
        message = null,
        errorCode = code,
        errorMessage = message,
        pairing = null,
        orcadReady = false,
        orcadPid = null,
      )
    }
  }

  fun setAgents(agents: List<AgentSnapshot>) {
    publish { state -> state.copy(agents = agents) }
  }

  fun setCliInstall(progress: CliInstallProgress?) {
    publish { state -> state.copy(cliInstall = progress) }
  }

  fun setAgentUpdating(
    id: LocalHostAgentId,
    updating: Boolean,
  ) {
    publish { state ->
      state.copy(
        agents =
          state.agents.map { agent ->
            if (agent.id == id) agent.copy(updating = updating) else agent
          },
      )
    }
  }

  private fun publish(transform: (LocalHostState) -> LocalHostState) {
    val next =
      synchronized(lock) {
        val transformed = transform(current)
        transformed.copy(updatedAtMs = nowMillis()).also { current = it }
      }
    listeners.forEach { listener -> runCatching { listener(next) } }
  }
}
