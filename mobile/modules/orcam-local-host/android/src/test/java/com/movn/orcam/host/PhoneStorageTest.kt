package com.movn.orcam.host

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import java.nio.file.Files

class PhoneStorageTest {
  private fun tempRoot(): File = Files.createTempDirectory("orcam-phone-storage-").toFile()

  @Test
  fun `only lists visible local outputs once and never follows links outside a workspace`() {
    val root = tempRoot().canonicalFile
    try {
      val workspace = File(root, "workspace").apply { mkdirs() }
      val outputs = File(workspace, "reports").apply { mkdirs() }
      File(outputs, "summary.html").writeText("ok")
      File(workspace, "AGENTS.md").writeText("instructions")
      File(workspace, ".hidden.png").createNewFile()
      val secret = File(root, "private.md").apply { writeText("private") }
      if (File.separatorChar == '/') {
        Files.createSymbolicLink(File(workspace, "link.md").toPath(), secret.toPath())
      }
      assertEquals(listOf("summary.html"), LocalArtifacts.list(listOf(workspace, outputs)).map { it["name"] })
    } finally {
      root.deleteRecursively()
    }
  }

  @Test
  fun `normalizes and validates sdcard guest paths`() {
    val root = tempRoot()
    try {
      val storage = PhoneStorage(root)
      assertEquals("/sdcard/Download", storage.normalizeGuestPath("  /sdcard//Download/ "))
      assertEquals("/sdcard", storage.normalizeGuestPath("/sdcard/"))
      assertEquals("/sdcard/Documents", storage.normalizeGuestPath("\\sdcard\\Documents"))
      assertEquals(root.canonicalFile, storage.resolveGuest("/sdcard"))
      assertEquals(File(root, "Download").canonicalFile, storage.resolveGuest("/sdcard/Download"))
      assertNull(storage.resolveGuest("~/orca/projects"))
      assertNull(storage.resolveGuest("/data/user/0/com.movn.orcam/files"))
      assertNull(storage.resolveGuest("/sdcard/../etc"))
      assertEquals("/sdcard/Download/demo", storage.guestPathOf(File(root, "Download/demo")))
    } finally {
      root.deleteRecursively()
    }
  }

  @Test
  fun `lists only directories and marks git repositories`() {
    val root = tempRoot()
    try {
      val download = File(root, "Download").apply { mkdirs() }
      File(download, "repo/.git").mkdirs()
      File(download, "plain").mkdirs()
      File(download, ".hidden").mkdirs()
      File(download, "file.txt").writeText("x")
      val storage = PhoneStorage(root)
      val listing = storage.listDirectories("/sdcard/Download")
      assertEquals("/sdcard/Download", listing["path"])
      @Suppress("UNCHECKED_CAST")
      val entries = listing["entries"] as List<Map<String, Any?>>
      assertEquals(listOf("plain", "repo"), entries.map { it["name"] })
      assertTrue(entries.first { it["name"] == "repo" }["isGitRepo"] as Boolean)
      assertFalse(entries.first { it["name"] == "plain" }["isGitRepo"] as Boolean)
    } finally {
      root.deleteRecursively()
    }
  }

  @Test
  fun `creates nested folders under sdcard and rejects unsafe names`() {
    val root = tempRoot()
    try {
      val storage = PhoneStorage(root)
      val created = storage.createDirectory("/sdcard/Download", "新项目")
      assertEquals("/sdcard/Download/新项目", created["path"])
      assertTrue(File(root, "Download/新项目").isDirectory)
      val duplicate = assertThrows(LocalHostException::class.java) {
        storage.createDirectory("/sdcard/Download", "新项目")
      }
      assertEquals("storage_exists", duplicate.code)
      for (bad in listOf("..", ".", "a/b", "a\\b", "", "bad\u0000name")) {
        val refusal = assertThrows(LocalHostException::class.java) {
          storage.createDirectory("/sdcard/Download", bad)
        }
        assertEquals("storage_invalid_name", refusal.code)
      }
      val outside = assertThrows(LocalHostException::class.java) {
        storage.createDirectory("/etc", "x")
      }
      assertEquals("storage_invalid_path", outside.code)
    } finally {
      root.deleteRecursively()
    }
  }

  @Test
  fun `deletes only nested project folders under sdcard`() {
    val root = tempRoot()
    try {
      val project = File(root, "Download/demo").apply { mkdirs() }
      File(project, "file.txt").writeText("x")
      File(root, "Download/keep.txt").writeText("keep")
      val storage = PhoneStorage(root)
      val deleted = storage.deleteDirectory("/sdcard/Download/demo/")
      assertEquals("/sdcard/Download/demo", deleted["path"])
      assertEquals(true, deleted["deleted"])
      assertFalse(project.exists())
      assertTrue(File(root, "Download/keep.txt").exists())
      val missing = storage.deleteDirectory("/sdcard/Download/gone")
      assertEquals(false, missing["deleted"])
      for (bad in listOf(
        "/sdcard",
        "/sdcard/Download",
        "/sdcard/Documents",
        "/sdcard/Android/data/app",
        "/sdcard/DCIM/Camera",
        "/root/orca-data",
        "/sdcard/Download/../etc",
      )) {
        val refusal = assertThrows(LocalHostException::class.java) {
          storage.deleteDirectory(bad)
        }
        assertEquals("storage_invalid_path", refusal.code)
      }
    } finally {
      root.deleteRecursively()
    }
  }
}
