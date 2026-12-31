package com.movn.orcam.host

import java.io.File
import java.util.concurrent.TimeUnit

object ProcessIds {
  fun pidOf(process: Process): Long? {
    val methodValue =
      runCatching {
        process.javaClass.methods
          .firstOrNull { it.name == "pid" && it.parameterCount == 0 }
          ?.invoke(process)
      }.getOrNull()
    when (methodValue) {
      is Long -> return methodValue
      is Int -> return methodValue.toLong()
    }
    return sequenceOf("pid", "id")
      .mapNotNull { fieldName ->
        runCatching {
          process.javaClass.getDeclaredField(fieldName).apply { isAccessible = true }.get(process)
        }.getOrNull()
      }
      .mapNotNull { value ->
        when (value) {
          is Long -> value
          is Int -> value.toLong()
          else -> null
        }
      }
      .firstOrNull()
  }
}

object ProcessTree {
  fun postOrder(
    rootPid: Long,
    childrenReader: (Long) -> List<Long>,
  ): List<Long> {
    val visited = mutableSetOf<Long>()
    val result = mutableListOf<Long>()
    fun visit(pid: Long) {
      if (!visited.add(pid)) return
      childrenReader(pid).forEach(::visit)
      result += pid
    }
    visit(rootPid)
    return result
  }

  fun readDirectChildren(
    pid: Long,
    procRoot: File = File("/proc"),
  ): List<Long> {
    val childrenFile = File(procRoot, "$pid/task/$pid/children")
    if (childrenFile.isFile) {
      val parsed =
        runCatching {
          childrenFile.readText().trim().split(Regex("\\s+")).mapNotNull(String::toLongOrNull)
        }.getOrNull()
      if (parsed != null) return parsed
    }
    return procRoot.listFiles().orEmpty().mapNotNull { dir ->
      val childPid = dir.name.toLongOrNull() ?: return@mapNotNull null
      val stat = runCatching { File(dir, "stat").readText() }.getOrNull() ?: return@mapNotNull null
      val close = stat.lastIndexOf(')')
      if (close < 0) return@mapNotNull null
      val fields = stat.substring(close + 1).trim().split(Regex("\\s+"))
      val ppid = fields.getOrNull(1)?.toLongOrNull() ?: return@mapNotNull null
      if (ppid == pid) childPid else null
    }
  }

  /**
   * Lets orcad flush SQLite and release its instance lock before falling back to SIGKILL.
   * The proot root is spared the first SIGTERM so it cannot tear down the traced node process early.
   */
  fun terminateGracefully(
    process: Process,
    graceMillis: Long = 10_000L,
    pollMillis: Long = 150L,
    signalTerm: (Long) -> Unit = { pid -> runCatching { android.os.Process.sendSignal(pid.toInt(), 15) } },
    signalKill: (Long) -> Unit = { pid -> runCatching { android.os.Process.killProcess(pid.toInt()) } },
  ) {
    val rootPid = ProcessIds.pidOf(process)
    val tree = linkedSetOf<Long>()
    fun collectTree(): List<Long> {
      if (rootPid == null) return emptyList()
      val live = postOrder(rootPid) { pid -> readDirectChildren(pid) }.distinct()
      tree.addAll(live)
      return live
    }
    fun alivePids(): List<Long> = tree.filter { pid -> File("/proc/$pid").exists() }

    val initial = collectTree()
    initial.filter { it != rootPid }.forEach { pid -> signalTerm(pid) }
    if (initial.isEmpty() && process.isAlive) {
      runCatching { process.destroy() }
    }
    val deadline = System.currentTimeMillis() + graceMillis.coerceAtLeast(0L)
    while (System.currentTimeMillis() < deadline) {
      val live = collectTree()
      // Catch children spawned while the main orcad process is still shutting down.
      live.filter { it != rootPid && it !in tree.take(initial.size) }.forEach { pid -> signalTerm(pid) }
      if (!process.isAlive && alivePids().none { it != rootPid }) break
      if (live.isEmpty() && !process.isAlive) break
      try {
        Thread.sleep(pollMillis.coerceAtLeast(10L))
      } catch (_: InterruptedException) {
        Thread.currentThread().interrupt()
        break
      }
    }
    val remaining = (collectTree() + alivePids()).distinct().filter { File("/proc/$it").exists() }
    remaining.forEach { pid -> signalKill(pid) }
    if (process.isAlive) {
      process.destroy()
      if (!process.waitFor(1, TimeUnit.SECONDS)) {
        process.destroyForcibly()
        runCatching { process.waitFor(2, TimeUnit.SECONDS) }
      }
    }
    // One last sweep for children that were reparented or spawned during teardown.
    Thread.sleep(100L)
    tree.filter { File("/proc/$it").exists() }.forEach { pid -> signalKill(pid) }
  }

  fun terminate(
    process: Process,
    graceMillis: Long = 500L,
    signal: (Long) -> Unit = { pid -> runCatching { android.os.Process.killProcess(pid.toInt()) } },
  ) {
    val rootPid = ProcessIds.pidOf(process)
    val pids =
      if (rootPid != null) {
        postOrder(rootPid) { pid -> readDirectChildren(pid) }.distinct()
      } else {
        emptyList()
      }
    pids.forEach { pid -> runCatching { signal(pid) } }
    if (process.isAlive) {
      process.destroy()
      if (!process.waitFor(graceMillis, TimeUnit.MILLISECONDS)) {
        process.destroyForcibly()
        process.waitFor(1, TimeUnit.SECONDS)
      }
    }
  }
}

class LoggedProcessRunner(
  private val timeoutKillSignal: (Long) -> Unit = { pid ->
    runCatching { android.os.Process.killProcess(pid.toInt()) }
  },
) {
  fun runToLog(
    command: List<String>,
    environment: Map<String, String>,
    workingDirectory: File?,
    logFile: File,
    timeoutMillis: Long,
  ): Int {
    logFile.parentFile?.mkdirs()
    logFile.delete()
    val builder =
      ProcessBuilder(command)
        .redirectErrorStream(true)
        .redirectOutput(ProcessBuilder.Redirect.to(logFile))
    if (workingDirectory != null) builder.directory(workingDirectory)
    builder.environment().apply {
      clear()
      putAll(environment)
    }
    val process =
      try {
        builder.start()
      } catch (error: Exception) {
        throw LocalHostException("process_start_failed", "Unable to start ${command.firstOrNull()}: ${error.message}", error)
      }
    if (!process.waitFor(timeoutMillis, TimeUnit.MILLISECONDS)) {
      ProcessTree.terminate(process, signal = timeoutKillSignal)
      throw LocalHostException(
        "process_timeout",
        "Command timed out after ${timeoutMillis / 1000}s. Last log:\n${logFile.tailText()}",
      )
    }
    return process.exitValue()
  }

  fun runCapture(
    command: List<String>,
    environment: Map<String, String>,
    timeoutMillis: Long,
  ): String {
    val builder = ProcessBuilder(command).redirectErrorStream(true)
    builder.environment().apply {
      clear()
      putAll(environment)
    }
    val process =
      try {
        builder.start()
      } catch (error: Exception) {
        return ""
      }
    val output = StringBuilder()
    val reader =
      Thread {
        runCatching {
          process.inputStream.bufferedReader().forEachLine { line -> output.appendLine(line) }
        }
      }.apply {
        isDaemon = true
        start()
      }
    if (!process.waitFor(timeoutMillis, TimeUnit.MILLISECONDS)) {
      ProcessTree.terminate(process, signal = timeoutKillSignal)
    }
    reader.join(1000)
    return output.toString()
  }
}

fun File.tailText(maxChars: Int = 4000): String =
  runCatching {
    val text = readText()
    if (text.length <= maxChars) text else text.takeLast(maxChars)
  }.getOrDefault("")
