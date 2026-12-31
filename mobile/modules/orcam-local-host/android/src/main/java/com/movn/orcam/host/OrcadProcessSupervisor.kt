package com.movn.orcam.host

import java.io.File
import java.io.FileOutputStream

data class OrcadLaunchSpec(
  val command: List<String>,
  val environment: Map<String, String>,
  val workingDirectory: File,
  val logFile: File,
)

/**
 * Owns exactly one PRoot orcad process, scans its stdout for the readiness JSON, appends stderr to
 * the log and reports unexpected exits. Restart/backoff policy belongs to LocalHostController.
 */
class OrcadProcessSupervisor(
  private val nowMillis: () -> Long = System::currentTimeMillis,
) {
  private data class Session(
    val generation: Long,
    val process: Process,
    val startedAtMs: Long,
    val logFile: File,
  )

  private val lock = Any()
  private var current: Session? = null
  private var generation: Long = 0L
  private var stopRequestedGeneration: Long = 0L

  fun start(
    spec: OrcadLaunchSpec,
    onReadiness: (OrcadReadiness) -> Unit,
    onExit: (exitCode: Int, ranForMillis: Long) -> Unit,
  ): Long? {
    val session: Session
    val gen: Long
    synchronized(lock) {
      stopLocked()
      spec.logFile.parentFile?.mkdirs()
      if (spec.logFile.length() > MAX_LOG_BYTES) spec.logFile.writeText("")
      val builder = ProcessBuilder(spec.command).directory(spec.workingDirectory)
      builder.environment().apply {
        clear()
        putAll(spec.environment)
      }
      val process =
        try {
          builder.start()
        } catch (error: Exception) {
          throw LocalHostException("orcad_start_failed", "Unable to start orcad under PRoot: ${error.message}", error)
        }
      gen = generation + 1
      generation = gen
      session = Session(gen, process, nowMillis(), spec.logFile)
      current = session
    }

    Thread({ pumpStdout(session, onReadiness) }, "orcad-stdout-${session.generation}").apply {
      isDaemon = true
      start()
    }
    Thread({ pumpStderr(session) }, "orcad-stderr-${session.generation}").apply {
      isDaemon = true
      start()
    }
    Thread({ awaitExit(session, onExit) }, "orcad-exit-${session.generation}").apply {
      isDaemon = true
      start()
    }
    return ProcessIds.pidOf(session.process)
  }

  fun stop() {
    synchronized(lock) { stopLocked() }
  }

  fun isRunning(): Boolean = synchronized(lock) { current?.process?.isAlive == true }

  fun pid(): Long? = synchronized(lock) { current?.process?.let(ProcessIds::pidOf) }

  fun startedAtMs(): Long? = synchronized(lock) { current?.startedAtMs }

  private fun stopLocked() {
    val session = current ?: return
    stopRequestedGeneration = session.generation
    current = null
    ProcessTree.terminateGracefully(session.process, GRACEFUL_STOP_MILLIS)
    runCatching { session.process.outputStream.close() }
    runCatching { session.process.errorStream.close() }
    runCatching { session.process.inputStream.close() }
  }

  private fun pumpStdout(
    session: Session,
    onReadiness: (OrcadReadiness) -> Unit,
  ) {
    var announced = false
    runCatching {
      session.process.inputStream.bufferedReader(Charsets.UTF_8).use { reader ->
        while (true) {
          val line = reader.readLine() ?: break
          if (announced) continue
          val parsed =
            try {
              OrcadReadinessParser.parseLine(line)
            } catch (_: Exception) {
              null
            }
          if (parsed != null) {
            announced = true
            onReadiness(parsed)
          }
        }
      }
    }
  }

  private fun pumpStderr(session: Session) {
    runCatching {
      FileOutputStream(session.logFile, true).bufferedWriter(Charsets.UTF_8).use { writer ->
        session.process.errorStream.bufferedReader(Charsets.UTF_8).use { reader ->
          while (true) {
            val line = reader.readLine() ?: break
            writer.write(line)
            writer.newLine()
            writer.flush()
          }
        }
      }
    }
  }

  private fun awaitExit(
    session: Session,
    onExit: (exitCode: Int, ranForMillis: Long) -> Unit,
  ) {
    val exitCode = runCatching { session.process.waitFor() }.getOrDefault(-1)
    val ranFor = (nowMillis() - session.startedAtMs).coerceAtLeast(0L)
    var intentional: Boolean
    synchronized(lock) {
      intentional = session.generation <= stopRequestedGeneration
      if (current?.generation == session.generation) {
        current = null
      }
    }
    if (!intentional) {
      runCatching { onExit(exitCode, ranFor) }
    }
  }

  companion object {
    private const val MAX_LOG_BYTES = 2L * 1024L * 1024L
    private const val GRACEFUL_STOP_MILLIS = 10_000L
  }
}
