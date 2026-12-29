package com.movn.orcam.host

import java.io.File
import java.util.UUID
import java.util.concurrent.TimeUnit

/** Owns the official agy first-launch OAuth process (same flow MCode proved on PRoot). */
class AntigravityLoginCoordinator(
  private val commandBuilder: (File, Boolean, List<String>) -> List<String>?,
  private val environmentBuilder: (File) -> Map<String, String>,
  private val workingDirectory: () -> File,
) {
  private data class State(
    val flowId: String? = null,
    val phase: String = "idle",
    val url: String? = null,
    val message: String? = null,
    val detail: String? = null,
    val diagnostic: String? = null,
  )

  private class Attempt(val flowId: String, val process: Process) {
    private val transcript = StringBuilder()
    @Volatile var diagnostic: String = ""
    @Volatile var codeFieldLive: Boolean = false
    @Volatile var menuAnswered: Boolean = false

    fun append(chunk: String) {
      synchronized(this) {
        transcript.append(chunk)
        if (transcript.length > MAX_TRANSCRIPT) transcript.delete(0, transcript.length - MAX_TRANSCRIPT)
      }
    }

    fun clean(): String = AntigravityAuthParser.stripAnsi(synchronized(this) { transcript.toString() })
  }

  private val lock = Any()
  private var state = State()
  private var current: Attempt? = null
  private val worker = java.util.concurrent.Executors.newCachedThreadPool { runnable ->
    Thread(runnable, "orcam-agy-auth").apply { isDaemon = true }
  }

  fun snapshot(flowId: String? = null): Map<String, Any?> {
    val value = synchronized(lock) {
      if (flowId != null && state.flowId != null && state.flowId != flowId) {
        State(flowId = flowId)
      } else {
        state
      }
    }
    return linkedMapOf(
      "flowId" to value.flowId,
      "phase" to value.phase,
      "url" to value.url,
      "message" to value.message,
      "detail" to value.detail,
      "diagnostic" to value.diagnostic,
    )
  }

  fun start(rootfs: File): Map<String, Any?> {
    synchronized(lock) {
      val active = current?.process
      if (active != null && active.isAlive) {
        return snapshotLocked()
      }
      val flowId = UUID.randomUUID().toString()
      val existingToken = AgentAuthStore.antigravityTokenFile(rootfs)
      if (existingToken != null) {
        state =
          State(
            flowId = flowId,
            phase = "signed_in",
            detail = AgentAuthStore.antigravitySummary(existingToken),
          )
        return snapshotLocked()
      }
      AgentAuthStore.repairAntigravitySettings(rootfs)
      val command = commandBuilder(rootfs, true, emptyList())
      if (command == null) {
        state = State(flowId = flowId, phase = "failed", message = "Antigravity is not installed")
        return snapshotLocked()
      }
      val environment = environmentBuilder(rootfs)
      val process =
        try {
          val builder =
            ProcessBuilder(command)
              .directory(workingDirectory())
              .redirectErrorStream(true)
          builder.environment().apply {
            clear()
            putAll(environment)
            remove("CI")
          }
          builder.start()
        } catch (error: Exception) {
          state =
            State(
              flowId = flowId,
              phase = "failed",
              message = "Could not start Antigravity sign-in: ${error.message}",
            )
          return snapshotLocked()
        }
      val attempt = Attempt(flowId, process)
      current = attempt
      state = State(flowId = flowId, phase = "starting")
      worker.execute { readOutput(attempt, rootfs) }
      worker.execute { driveChooser(attempt) }
      worker.execute { discoveryWatchdog(attempt) }
      worker.execute {
        val exitCode = runCatching { process.waitFor() }.getOrDefault(-1)
        onProcessExit(attempt, rootfs, exitCode)
      }
      return snapshotLocked()
    }
  }

  fun submitCode(rootfs: File, flowId: String, code: String): Map<String, Any?> {
    val trimmed = code.trim()
    var found: Attempt? = null
    synchronized(lock) {
      val attempt = current?.takeIf { it.flowId == flowId && it.process.isAlive }
      if (attempt == null) {
        state = State(flowId = flowId, phase = "failed", message = "Sign-in session is no longer active")
        return snapshotLocked()
      }
      if (trimmed.isEmpty()) {
        state = state.copy(phase = "failed", message = "Authorization code is empty")
        return snapshotLocked()
      }
      found = attempt
      state = state.copy(phase = "verifying", message = null, url = null)
    }
    val attempt = found ?: return snapshot(flowId)
    try {
      attempt.process.outputStream.write((trimmed + "\r").toByteArray())
      attempt.process.outputStream.flush()
    } catch (error: Exception) {
      synchronized(lock) {
        if (current === attempt) {
          state = state.copy(phase = "failed", message = error.message ?: "Could not submit code")
        }
        return snapshotLocked()
      }
    }
    worker.execute { awaitVerification(attempt, rootfs) }
    return snapshot()
  }

  fun cancel(rootfs: File, flowId: String): Map<String, Any?> {
    var found: Attempt? = null
    synchronized(lock) {
      val attempt = current?.takeIf { it.flowId == flowId }
      if (attempt != null) {
        current = null
        found = attempt
      }
      if (state.flowId == flowId && state.phase != "signed_in") {
        state = State(flowId = flowId, phase = "idle")
      }
    }
    found?.let { terminate(it.process) }
    return snapshot(flowId)
  }

  fun cancelCurrent(rootfs: File): Map<String, Any?> {
    val flowId = synchronized(lock) { state.flowId }
    return if (flowId != null) cancel(rootfs, flowId) else snapshot()
  }

  private fun readOutput(attempt: Attempt, rootfs: File) {
    runCatching {
      attempt.process.inputStream.bufferedReader().use { reader ->
        val buffer = CharArray(1024)
        while (true) {
          val read = reader.read(buffer)
          if (read < 0) break
          if (read > 0) onOutput(attempt, rootfs, String(buffer, 0, read))
        }
      }
    }
  }

  private fun onOutput(attempt: Attempt, rootfs: File, chunk: String) {
    attempt.append(chunk)
    synchronized(lock) {
      if (current !== attempt) return
      val clean = attempt.clean()
      if (!attempt.codeFieldLive) {
        attempt.diagnostic = AntigravityAuthParser.redact(clean).takeLast(VISIBLE_TRANSCRIPT)
        attempt.codeFieldLive = AntigravityAuthParser.isAwaitingCode(clean)
      }
      if (state.phase == "verifying" || state.phase == "signed_in") return
      val url = AntigravityAuthParser.findOAuthUrl(clean)
      if (url != null) {
        state = state.copy(phase = "awaiting_browser", url = url, diagnostic = attempt.diagnostic)
      } else if (state.phase == "starting") {
        state = state.copy(diagnostic = attempt.diagnostic)
      }
    }
  }

  private fun driveChooser(attempt: Attempt) {
    val deadline = System.currentTimeMillis() + MENU_TIMEOUT_MS
    while (attempt.process.isAlive && System.currentTimeMillis() < deadline) {
      if (AntigravityAuthParser.isLoginMenuVisible(attempt.clean())) {
        attempt.menuAnswered = true
        runCatching {
          attempt.process.outputStream.write('\r'.code)
          attempt.process.outputStream.flush()
        }
        return
      }
      Thread.sleep(POLL_INTERVAL_MS)
    }
  }

  private fun discoveryWatchdog(attempt: Attempt) {
    Thread.sleep(AUTH_DISCOVERY_TIMEOUT_MS)
    val shouldKill =
      synchronized(lock) {
        if (current !== attempt || !attempt.process.isAlive || state.phase != "starting") {
          false
        } else {
          val clean = attempt.clean()
          val message =
            when {
              AntigravityAuthParser.isLocalBrowserMode(clean) ->
                "Antigravity selected local browser mode without printing a sign-in URL"
              !attempt.menuAnswered -> "Antigravity did not show its sign-in chooser"
              else -> "Antigravity did not print a Google sign-in URL"
            }
          state = state.copy(phase = "failed", message = message, diagnostic = attempt.diagnostic)
          current = null
          true
        }
      }
    if (shouldKill) terminate(attempt.process)
  }

  private fun awaitVerification(attempt: Attempt, rootfs: File) {
    val deadline = System.currentTimeMillis() + VERIFY_TIMEOUT_MS
    while (System.currentTimeMillis() < deadline) {
      val done =
        synchronized(lock) {
          if (current !== attempt || state.phase != "verifying") return
          val clean = attempt.clean()
          val token = AgentAuthStore.antigravityTokenFile(rootfs)
          when {
            AntigravityAuthParser.isFailure(clean) -> {
              state = state.copy(phase = "failed", message = "Antigravity rejected the authorization code")
              current = null
              true
            }
            AntigravityAuthParser.isSignedIn(clean) || token != null -> {
              state =
                state.copy(
                  phase = "signed_in",
                  detail = token?.let { AgentAuthStore.antigravitySummary(it) } ?: "Google",
                  message = null,
                  url = null,
                )
              current = null
              true
            }
            else -> false
          }
        }
      if (done) {
        terminate(attempt.process)
        return
      }
      Thread.sleep(VERIFY_POLL_MS)
    }
    synchronized(lock) {
      if (current === attempt && state.phase == "verifying") {
        state = state.copy(phase = "failed", message = "Antigravity sign-in did not complete in time")
        current = null
        terminateAsync(attempt.process)
      }
    }
  }

  private fun onProcessExit(attempt: Attempt, rootfs: File, exitCode: Int) {
    synchronized(lock) {
      if (current !== attempt) return
      current = null
      if (state.phase == "signed_in" || state.phase == "verifying" || state.phase == "failed") return
      val token = AgentAuthStore.antigravityTokenFile(rootfs)
      state =
        if (token != null) {
          state.copy(phase = "signed_in", detail = AgentAuthStore.antigravitySummary(token), message = null)
        } else {
          state.copy(
            phase = "failed",
            message = "Antigravity sign-in stopped (exit code $exitCode)",
            diagnostic = attempt.diagnostic,
          )
        }
    }
  }

  private fun snapshotLocked(): Map<String, Any?> =
    linkedMapOf(
      "flowId" to state.flowId,
      "phase" to state.phase,
      "url" to state.url,
      "message" to state.message,
      "detail" to state.detail,
      "diagnostic" to state.diagnostic,
    )

  private fun terminateAsync(process: Process) {
    worker.execute { terminate(process) }
  }

  private fun terminate(process: Process) {
    runCatching { ProcessTree.terminate(process) }
    if (process.isAlive) runCatching { process.waitFor(2, TimeUnit.SECONDS) }
  }

  companion object {
    private const val VISIBLE_TRANSCRIPT = 1200
    private const val POLL_INTERVAL_MS = 400L
    private const val MENU_TIMEOUT_MS = 90_000L
    private const val AUTH_DISCOVERY_TIMEOUT_MS = 120_000L
    private const val VERIFY_POLL_MS = 2_000L
    private const val VERIFY_TIMEOUT_MS = 120_000L
    private const val MAX_TRANSCRIPT = 4 * 24 * 1000
  }
}
