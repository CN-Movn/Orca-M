package com.movn.orcam.host

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import java.nio.file.Files

class HostContractTest {
  private fun fakeRootfs(dir: File) {
    dir.mkdirs()
    File(dir, DebianRootfsManager.MARKER_FILE).writeText(JSONObject().put("schemaVersion", 1).toString())
    File(dir, "bin").mkdirs()
    File(dir, "bin/sh").writeText("#!/bin/sh\n")
    File(dir, "usr/bin").mkdirs()
    File(dir, "usr/bin/env").writeText("#!/bin/sh\n")
  }

  @Test
  fun `storage paths expose defaultProjectsRoot aliases and keep private data under app files`() {
    val filesDir = Files.createTempDirectory("orcam-files-").toFile()
    try {
      val storage = StoragePaths(filesDir)
      storage.ensureBaseDirectories()
      val map = storage.storagePathsMap()
      assertEquals("/sdcard/Download", map["defaultProjectsRoot"])
      assertEquals("/sdcard/Download", map["defaultProjectsDir"])
      assertEquals("/sdcard/Download", map["defaultProjectDir"])
      assertEquals(filesDir.absolutePath, map["filesDir"])
      val privateData = File(map.getValue("privateDataDir"))
      assertTrue(privateData.path.startsWith(filesDir.absolutePath))
      assertEquals("orcam-local-host", privateData.name)
      assertTrue(File(map.getValue("orcadDataDir")).path.startsWith(filesDir.absolutePath))
      assertTrue(File(map.getValue("logsDir")).path.startsWith(filesDir.absolutePath))
      assertFalse(privateData.path.startsWith("/sdcard"))
      assertEquals(StoragePaths.DEFAULT_PROJECTS_ROOT, StoragePaths.DEFAULT_PROJECTS_DIR)
    } finally {
      filesDir.deleteRecursively()
    }
  }

  @Test
  fun `native module keeps the stable orca-m event names`() {
    assertEquals("orcamLocalHostStateChanged", OrcaMLocalHostModule.EVENT_STATE_CHANGED)
    assertEquals("orcamLocalHostCliInstallProgress", OrcaMLocalHostModule.EVENT_CLI_INSTALL_PROGRESS)
  }

  @Test
  fun `foreground service channel is silent and never shows badges`() {
    val spec = NotificationChannels.LOCAL_HOST_SPEC
    assertEquals(NotificationChannels.LOCAL_HOST_CHANNEL_ID, spec.id)
    assertEquals("orcam_local_host_runtime_v1", spec.id)
    assertFalse(spec.showBadge)
    assertFalse(spec.sound)
    assertFalse(spec.vibration)
    assertFalse(spec.lights)
  }

  @Test
  fun `debian rootfs manifest pins sha256 sizes for both supported abis`() {
    for (abi in listOf("arm64-v8a", "x86_64")) {
      val asset = DebianRootfsManifest.assetFor(abi)
      assertTrue(asset.sha256.matches(Regex("^[0-9a-f]{64}$")))
      assertTrue(asset.sizeBytes > 0L)
      assertTrue(asset.blobUrl.startsWith("https://registry-1.docker.io/"))
      val bsdutils = DebianRootfsManifest.bsdutilsFor(abi)
      assertTrue(bsdutils.sha256.matches(Regex("^[0-9a-f]{64}$")))
      assertTrue(bsdutils.sizeBytes > 0L)
      assertTrue(bsdutils.url.endsWith(".deb"))
    }
  }

  @Test
  fun `rootfs rollback flips only to a validated previous slot`() {
    val filesDir = Files.createTempDirectory("orcam-rootfs-rollback-").toFile()
    try {
      val storage = StoragePaths(filesDir)
      storage.ensureBaseDirectories()
      val store = DualSlotStore(storage.rootfsSlotsDir)
      val stagingA = store.newStagingDirectory()
      fakeRootfs(stagingA)
      store.promoteAndActivate(stagingA, "slot-a") { store.slotDir("slot-a").let { true } }
      val stagingB = store.newStagingDirectory()
      fakeRootfs(stagingB)
      store.promoteAndActivate(stagingB, "slot-b")
      assertEquals("slot-b", store.activeSlot())

      val proot = ProotPaths(filesDir, File(filesDir, "proot"), File(filesDir, "loader"))
      val manager =
        DebianRootfsManager(
          storage = storage,
          abi = "x86_64",
          proot = proot,
          downloader =
            object : ArtifactDownloader {
              override fun download(
                url: String,
                destination: File,
                expectedSha256: String,
                expectedSizeBytes: Long?,
                onProgress: (Float) -> Unit,
              ) = throw AssertionError("rollback must not download")
            },
          textFetcher = { _, _ -> throw AssertionError("rollback must not fetch") },
        )

      val rolledBack = manager.rollback()
      assertNotNull(rolledBack)
      assertEquals(store.slotDir("slot-a").canonicalPath, rolledBack!!.canonicalPath)
      assertEquals("slot-a", store.activeSlot())

      File(store.slotDir("slot-b"), DebianRootfsManager.MARKER_FILE).delete()
      assertNull(manager.rollback())
      assertEquals("slot-a", store.activeSlot())
      assertEquals(store.slotDir("slot-a").canonicalPath, manager.activeRootfs()?.canonicalPath)
    } finally {
      filesDir.deleteRecursively()
    }
  }
}
