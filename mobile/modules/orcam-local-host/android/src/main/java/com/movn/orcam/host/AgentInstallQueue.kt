package com.movn.orcam.host

import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.asContextElement
import kotlinx.coroutines.launch

internal object InstallProgress {
  val observer = ThreadLocal<((String, Long, Long) -> Unit)?>()
  fun bytes(done: Long, total: Long) { observer.get()?.invoke("downloading", done, total) }
  fun phase(name: String) { observer.get()?.invoke(name, 0, 0) }
}

internal class AgentInstallQueue(
  private val scope: CoroutineScope,
  private val install: suspend (String) -> Unit,
) {
  private class Task(val id: String) {
    var status = "queued"
    var cancelled = false
    var done = 0L
    var total = 0L
    var last = 0L
    var error: String? = null
  }

  private val tasks = linkedMapOf<String, Task>()
  private var running = false
  private var revision = 0L
  @Volatile var sink: ((Map<String, Any?>) -> Unit)? = null

  @Synchronized fun snapshot(): Map<String, Any?> {
    var position = 0
    return mapOf("revision" to revision, "items" to tasks.values.map { t ->
      mapOf("agentId" to t.id, "status" to t.status, "downloadedBytes" to t.done,
        "totalBytes" to t.total.takeIf { it > 0 },
        "progress" to if (t.status == "installed") 1.0 else if (t.total > 0) (t.done.toDouble() / t.total).coerceIn(0.0, 1.0) else 0.0,
        "queuePosition" to if (t.status == "queued") ++position else 0, "errorMessage" to t.error)
    })
  }

  private inline fun update(change: () -> Boolean): Map<String, Any?> {
    val changed: Boolean
    val state = synchronized(this) {
      changed = change()
      if (changed) revision++
      snapshot()
    }
    if (changed) runCatching { sink?.invoke(state) }
    return state
  }

  fun enqueue(id: String): Map<String, Any?> {
    require(LocalHostAgentId.parse(id) != null)
    var start = false
    val state = update {
      if (tasks[id]?.status !in listOf(null, "installed", "failed", "cancelled")) return@update false
      tasks.remove(id)
      tasks[id] = Task(id)
      start = !running
      running = true
      true
    }
    if (start) scope.launch { drain() }
    return state
  }

  fun removed(id: String) {
    update { tasks[id]?.status == "installed" && tasks.remove(id) != null }
  }

  fun cancel(id: String): Map<String, Any?> = update {
    val task = tasks[id] ?: return@update false
    when (task.status) {
      "queued" -> task.status = "cancelled"
      "downloading" -> task.cancelled = true
      else -> return@update false
    }
    true
  }

  private fun next(): Task? {
    var next: Task? = null
    update {
      next = tasks.values.firstOrNull { it.status == "queued" }
      running = next != null
      next?.status = "downloading"
      running
    }
    return next
  }

  private fun report(t: Task, phase: String, done: Long, total: Long) {
    update {
      if (t.cancelled) throw CancellationException("agent_install_cancelled")
      val now = System.nanoTime()
      if (phase == "downloading") {
        t.done = done
        t.total = total
        if (now - t.last < 200_000_000L && done != total) return
        t.last = now
      }
      t.status = phase
      true
    }
  }

  private suspend fun drain() {
    while (true) {
      val task = next() ?: return
      val observer: (String, Long, Long) -> Unit = { phase, done, total -> report(task, phase, done, total) }
      val error = runCatching {
        kotlinx.coroutines.withContext(InstallProgress.observer.asContextElement(observer)) { install(task.id) }
      }.exceptionOrNull()
      update {
        task.status = when {
          error == null -> "installed"
          task.cancelled || error is CancellationException -> "cancelled"
          else -> "failed"
        }
        if (task.status == "failed") {
          val details = generateSequence(error) { it.cause }.joinToString()
          task.error = when {
            "ENOSPC" in details -> "insufficient_storage"
            details.contains("sha", true) || "integrity" in details -> "checksum_failed"
            details.contains("timeout", true) -> "download_timeout"
            else -> "agent_install_failed"
          }
        }
        true
      }
    }
  }
}
