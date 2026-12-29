package com.movn.orcam.host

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

  private fun publish() {
    revision++
    runCatching { sink?.invoke(snapshot()) }
  }

  @Synchronized fun enqueue(id: String): Map<String, Any?> {
    require(LocalHostAgentId.parse(id) != null)
    if (tasks[id]?.status in listOf(null, "installed", "failed", "cancelled")) {
      tasks.remove(id)
      tasks[id] = Task(id)
      publish()
      if (!running) {
        running = true
        scope.launch { drain() }
      }
    }
    return snapshot()
  }

  @Synchronized fun removed(id: String) {
    if (tasks[id]?.status == "installed") {
      tasks.remove(id)
      publish()
    }
  }

  @Synchronized fun cancel(id: String): Map<String, Any?> {
    tasks[id]?.let {
      if (it.status == "queued") it.status = "cancelled"
      if (it.status == "downloading") it.cancelled = true
      publish()
    }
    return snapshot()
  }

  @Synchronized private fun next(): Task? {
    val task = tasks.values.firstOrNull { it.status == "queued" }
    if (task == null) running = false else {
      task.status = "downloading"
      publish()
    }
    return task
  }

  @Synchronized private fun report(t: Task, phase: String, done: Long, total: Long) {
    check(!t.cancelled)
    val now = System.nanoTime()
    if (phase == "downloading") {
      t.done = done
      t.total = total
      if (now - t.last < 200_000_000L && done != total) return
      t.last = now
    }
    t.status = phase
    publish()
  }

  private suspend fun drain() {
    while (true) {
      val task = next() ?: return
      val observer: (String, Long, Long) -> Unit = { phase, done, total -> report(task, phase, done, total) }
      val error = runCatching {
        kotlinx.coroutines.withContext(InstallProgress.observer.asContextElement(observer)) { install(task.id) }
      }.exceptionOrNull()
      synchronized(this) {
        task.status = when {
          error == null -> "installed"
          task.cancelled -> "cancelled"
          else -> "failed"
        }
        if (task.status == "failed") {
          val details = generateSequence(error) { it.cause }.joinToString()
          task.error = when {
            "ENOSPC" in details -> "存储空间不足，请清理后重试"
            details.contains("sha", true) || "integrity" in details -> "文件校验失败，请重新下载"
            details.contains("timeout", true) -> "下载超时，请重试"
            else -> "安装失败，请检查网络和可用空间"
          }
        }
        publish()
      }
    }
  }
}
