package expo.modules.mcodelocalhost

import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import java.nio.file.Files

class DualSlotStoreTest {
  private val tempRoot = Files.createTempDirectory("mcode-dual-slot-").toFile()

  @After
  fun cleanup() {
    tempRoot.deleteRecursively()
  }

  @Test
  fun `activates second slot atomically and rolls back to previous slot`() {
    val store = DualSlotStore(File(tempRoot, "slots"))
    assertNull(store.activeSlot())

    val stagingA = store.newStagingDirectory()
    File(stagingA, "version.txt").writeText("v1")
    store.promoteAndActivate(stagingA, "slot-a") { File(it, "version.txt").readText() == "v1" }
    assertEquals("slot-a", store.activeSlot())
    assertEquals("v1", File(store.slotDir("slot-a"), "version.txt").readText())

    val stagingB = store.newStagingDirectory()
    File(stagingB, "version.txt").writeText("v2")
    store.promoteAndActivate(stagingB, store.otherSlot(store.activeSlot())) { File(it, "version.txt").readText() == "v2" }
    assertEquals("slot-b", store.activeSlot())
    assertEquals("v2", File(store.slotDir("slot-b"), "version.txt").readText())
    assertEquals("v1", File(store.slotDir("slot-a"), "version.txt").readText())

    assertEquals("slot-a", store.rollback())
    assertEquals("v1", File(store.activeDirectoryOrNull()!!, "version.txt").readText())
    assertEquals("slot-b", store.rollback())
    assertEquals("v2", File(store.activeDirectoryOrNull()!!, "version.txt").readText())
  }

  @Test
  fun `validation failure never replaces the active slot`() {
    val store = DualSlotStore(File(tempRoot, "slots"))
    val stagingA = store.newStagingDirectory()
    File(stagingA, "version.txt").writeText("v1")
    store.promoteAndActivate(stagingA, "slot-a")

    val badStaging = store.newStagingDirectory()
    File(badStaging, "version.txt").writeText("broken")
    assertThrows(LocalHostException::class.java) {
      store.promoteAndActivate(badStaging, "slot-b") { false }
    }
    assertEquals("slot-a", store.activeSlot())
    assertEquals("v1", File(store.slotDir("slot-a"), "version.txt").readText())
    assertFalse(store.slotDir("slot-b").isDirectory)
  }

  @Test
  fun `rollback without previous slot is a no-op and cleanup removes staging leftovers`() {
    val store = DualSlotStore(File(tempRoot, "slots"))
    assertNull(store.rollback())
    val staging = store.newStagingDirectory()
    File(staging, "leftover.txt").writeText("x")
    store.cleanupStaging()
    assertFalse(staging.exists())
    val stagingA = store.newStagingDirectory()
    store.promoteAndActivate(stagingA, "slot-a")
    assertNull(store.rollback())
    assertEquals("slot-a", store.activeSlot())
  }

  @Test
  fun `slot switching leaves durable data directory untouched`() {
    val store = DualSlotStore(File(tempRoot, "slots"))
    val dataDir = File(tempRoot, "data")
    DataDirectoryPreparer.ensureDataDirectory(dataDir)
    val db = File(dataDir, DataDirectoryPreparer.AGENT_SESSION_DB)
    db.writeText("saved chats")
    val stagingA = store.newStagingDirectory()
    File(stagingA, "version.txt").writeText("v1")
    store.promoteAndActivate(stagingA, "slot-a")
    val stagingB = store.newStagingDirectory()
    File(stagingB, "version.txt").writeText("v2")
    store.promoteAndActivate(stagingB, "slot-b")
    store.rollback()
    assertNotNull(db)
    assertEquals("saved chats", db.readText())
    assertTrue(db.isFile)
  }
}
