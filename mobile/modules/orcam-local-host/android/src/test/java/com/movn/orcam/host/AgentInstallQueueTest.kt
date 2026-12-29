package com.movn.orcam.host

import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.yield
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Test

class AgentInstallQueueTest {
  @Test fun duplicateAndCancelledEntriesNeverRunAndFailureAdvancesQueue() = runBlocking {
    val started = mutableListOf<String>()
    val queue = AgentInstallQueue(this) { id ->
      started.add(id)
      if (id == "codex") error("ENOSPC")
    }
    assertThrows(IllegalArgumentException::class.java) { queue.enqueue("unknown") }
    queue.enqueue("codex")
    queue.enqueue("codex")
    queue.enqueue("opencode")
    queue.enqueue("antigravity")
    queue.cancel("opencode")
    yield()
    assertEquals(listOf("codex", "antigravity"), started)
    val items = queue.snapshot()["items"] as List<*>
    assertEquals(listOf("failed", "cancelled", "installed"), items.map { (it as Map<*, *>)["status"] })
  }

  @Test fun cancellationAtDownloadBoundaryPreventsActivation() = runBlocking {
    lateinit var queue: AgentInstallQueue
    var activated = false
    queue = AgentInstallQueue(this) { id ->
      InstallProgress.bytes(1, 10)
      queue.cancel(id)
      InstallProgress.bytes(2, 10)
      activated = true
    }
    queue.enqueue("codex")
    yield()
    assertEquals(false, activated)
    val item = (queue.snapshot()["items"] as List<*>).single() as Map<*, *>
    assertEquals("cancelled", item["status"])
  }
}
