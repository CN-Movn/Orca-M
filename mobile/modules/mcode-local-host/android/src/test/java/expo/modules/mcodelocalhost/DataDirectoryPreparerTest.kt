package expo.modules.mcodelocalhost

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import java.nio.file.Files
import java.nio.file.attribute.PosixFilePermission

class DataDirectoryPreparerTest {
  @Test
  fun `precreates an empty regular agent session database before first launch`() {
    val root = Files.createTempDirectory("mcode-data-").toFile()
    try {
      val dataDir = File(root, "orcad-data")
      val database = DataDirectoryPreparer.ensureDataDirectory(dataDir)
      assertTrue(dataDir.isDirectory)
      assertTrue(database.isFile)
      assertFalse(Files.isSymbolicLink(database.toPath()))
      assertEquals(0L, database.length())
      assertEquals("agent-session-domain.db", database.name)
      val posix = runCatching { Files.getPosixFilePermissions(database.toPath()) }.getOrNull()
      if (posix != null) {
        assertEquals(
          setOf(PosixFilePermission.OWNER_READ, PosixFilePermission.OWNER_WRITE),
          posix,
        )
      }
    } finally {
      root.deleteRecursively()
    }
  }

  @Test
  fun `preserves existing database bytes across repeated launches`() {
    val root = Files.createTempDirectory("mcode-data-").toFile()
    try {
      val database = DataDirectoryPreparer.ensureDataDirectory(File(root, "orcad-data"))
      database.writeText("sqlite-state")
      val again = DataDirectoryPreparer.ensureDataDirectory(File(root, "orcad-data"))
      assertEquals("sqlite-state", again.readText())
    } finally {
      root.deleteRecursively()
    }
  }

  @Test
  fun `refuses a non-regular entry instead of overwriting it`() {
    val root = Files.createTempDirectory("mcode-data-").toFile()
    try {
      val dataDir = File(root, "orcad-data").apply { mkdirs() }
      val database = File(dataDir, DataDirectoryPreparer.AGENT_SESSION_DB).apply { mkdirs() }
      assertTrue(database.isDirectory)
      val error =
        assertThrows(LocalHostException::class.java) {
          DataDirectoryPreparer.ensureDataDirectory(dataDir)
        }
      assertEquals("invalid_data_entry", error.code)
    } finally {
      root.deleteRecursively()
    }
  }
}
