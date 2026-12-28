package com.movn.orcam.host

import org.apache.commons.compress.archivers.tar.TarArchiveEntry
import org.apache.commons.compress.archivers.tar.TarArchiveOutputStream
import org.apache.commons.compress.compressors.gzip.GzipCompressorOutputStream
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.ByteArrayOutputStream
import java.io.File
import java.nio.file.Files

class RuntimeSlotManagerTest {
  private class BytesDownloader(
    private val bytes: ByteArray,
  ) : ArtifactDownloader {
    var calls = 0

    override fun download(
      url: String,
      destination: File,
      expectedSha256: String,
      expectedSizeBytes: Long?,
      onProgress: (Float) -> Unit,
    ) {
      calls++
      destination.parentFile?.mkdirs()
      destination.writeBytes(bytes)
      onProgress(1f)
    }
  }

  private fun tarGz(files: Map<String, Pair<String, Int>>): ByteArray {
    val output = ByteArrayOutputStream()
    GzipCompressorOutputStream(output).use { gzip ->
      TarArchiveOutputStream(gzip).use { tar ->
        for ((name, value) in files) {
          val content = value.first.toByteArray()
          val entry = TarArchiveEntry(name)
          entry.size = content.size.toLong()
          entry.mode = value.second
          tar.putArchiveEntry(entry)
          tar.write(content)
          tar.closeArchiveEntry()
        }
        tar.finish()
      }
    }
    return output.toByteArray()
  }

  private fun runtimeFiles(version: String): Map<String, Pair<String, Int>> =
    mapOf(
      "orcad/.runtime-node" to ("node-test\n" to 0b110_100_100),
      "orcad/.version" to ("$version\n" to 0b110_100_100),
      "orcad/orcad.js" to ("// orcad $version\n" to 0b110_100_100),
      "orcad/out/cli/index.js" to ("// cli $version\n" to 0b110_100_100),
      "runtimes/node-test/bin/node" to ("#!/bin/sh\n" to 0b111_101_101),
    )

  private fun manifestJson(
    sha256: String,
    sizeBytes: Long,
    commit: String,
    versionLabel: String,
  ): String =
    """
    {
      "schemaVersion": 1,
      "orcaCommit": "$commit",
      "nodeVersion": "24.22.3",
      "targets": {
        "linux-arm64-glibc": {
          "filename": "orcam-orcad-linux-arm64-glibc.tar.gz",
          "sha256": "$sha256",
          "sizeBytes": $sizeBytes,
          "unpackedBytes": $sizeBytes,
          "minGlibc": "2.28",
          "downloadUrl": "https://example.com/orcam-orcad-linux-arm64-glibc.tar.gz"
        },
        "linux-x64-glibc": {
          "filename": "orcam-orcad-linux-x64-glibc.tar.gz",
          "sha256": "$sha256",
          "sizeBytes": $sizeBytes,
          "unpackedBytes": $sizeBytes,
          "minGlibc": "2.28",
          "downloadUrl": "https://example.com/orcam-orcad-linux-x64-glibc.tar.gz"
        }
      }
    }
    """.trimIndent()

  @Test
  fun `installs verified artifact then switches slots and rolls back without touching data`() {
    val tempRoot = Files.createTempDirectory("orcam-runtime-slots-").toFile()
    try {
      val slotsRoot = File(tempRoot, "slots")
      val cacheDir = File(tempRoot, "cache")
      val dataDir = File(tempRoot, "data")
      val database = DataDirectoryPreparer.ensureDataDirectory(dataDir)
      database.writeText("durable-chat-state")

      val bytesA = tarGz(runtimeFiles("0.1.0+rev1"))
      val shaA = Hashing.sha256Hex(bytesA)
      val manifestA = OrcadArtifactManifestParser.parse(manifestJson(shaA, bytesA.size.toLong(), "commit-a", "a"))

      val downloaderA = BytesDownloader(bytesA)
      val manager = OrcadRuntimeSlotManager(slotsRoot, cacheDir, downloaderA)
      val runtimeA = manager.ensureActive(manifestA, "x86_64")
      assertEquals("0.1.0+rev1", runtimeA.version)
      assertEquals(1, downloaderA.calls)
      assertTrue(runtimeA.nodeBinary.isFile)
      assertTrue(runtimeA.orcadJs.isFile)
      assertTrue(runtimeA.cliJs.isFile)
      assertEquals("durable-chat-state", database.readText())

      val noDownload = BytesDownloader(ByteArray(0))
      val managerAgain = OrcadRuntimeSlotManager(slotsRoot, cacheDir, noDownload)
      val reused = managerAgain.ensureActive(manifestA, "x86_64")
      assertEquals(runtimeA.slot, reused.slot)
      assertEquals(0, noDownload.calls)

      val bytesB = tarGz(runtimeFiles("0.1.0+rev2"))
      val shaB = Hashing.sha256Hex(bytesB)
      val manifestB = OrcadArtifactManifestParser.parse(manifestJson(shaB, bytesB.size.toLong(), "commit-b", "b"))
      val runtimeB = OrcadRuntimeSlotManager(slotsRoot, cacheDir, BytesDownloader(bytesB)).ensureActive(manifestB, "x86_64")
      assertEquals("0.1.0+rev2", runtimeB.version)
      assertNotEquals(runtimeA.slot, runtimeB.slot)
      assertTrue("previous slot must be kept for rollback", OrcadRuntimeSlotManager(slotsRoot, cacheDir, noDownload).rollback()?.version == "0.1.0+rev1")
      assertEquals("durable-chat-state", database.readText())
      assertEquals("0.1.0+rev2", OrcadRuntimeSlotManager(slotsRoot, cacheDir, noDownload).rollback()?.version)
      assertEquals("durable-chat-state", database.readText())
    } finally {
      tempRoot.deleteRecursively()
    }
  }

  @Test
  fun `auto-recovers previous healthy slot when the active slot becomes invalid`() {
    val tempRoot = Files.createTempDirectory("orcam-runtime-recover-").toFile()
    try {
      val slotsRoot = File(tempRoot, "slots")
      val cacheDir = File(tempRoot, "cache")
      val bytesA = tarGz(runtimeFiles("0.1.0+rev1"))
      val manifestA =
        OrcadArtifactManifestParser.parse(
          manifestJson(Hashing.sha256Hex(bytesA), bytesA.size.toLong(), "commit-a", "a"),
        )
      val manager = OrcadRuntimeSlotManager(slotsRoot, cacheDir, BytesDownloader(bytesA))
      val runtimeA = manager.ensureActive(manifestA, "x86_64")

      val bytesB = tarGz(runtimeFiles("0.1.0+rev2"))
      val manifestB =
        OrcadArtifactManifestParser.parse(
          manifestJson(Hashing.sha256Hex(bytesB), bytesB.size.toLong(), "commit-b", "b"),
        )
      val managerB = OrcadRuntimeSlotManager(slotsRoot, cacheDir, BytesDownloader(bytesB))
      val runtimeB = managerB.ensureActive(manifestB, "x86_64")
      assertNotEquals(runtimeA.slot, runtimeB.slot)

      File(runtimeB.slotDir, "orcad/orcad.js").delete()
      val noDownload = BytesDownloader(ByteArray(0))
      val recovered =
        OrcadRuntimeSlotManager(slotsRoot, cacheDir, noDownload).ensureActive(manifestA, "x86_64")
      assertEquals(runtimeA.slot, recovered.slot)
      assertEquals("0.1.0+rev1", recovered.version)
      assertEquals(0, noDownload.calls)
      assertEquals(runtimeA.slot, OrcadRuntimeSlotManager(slotsRoot, cacheDir, noDownload).activeRuntime()?.slot)
    } finally {
      tempRoot.deleteRecursively()
    }
  }

  @Test
  fun `rejects checksum mismatch and keeps the previous active slot`() {
    val tempRoot = Files.createTempDirectory("orcam-runtime-sha-").toFile()
    try {
      val slotsRoot = File(tempRoot, "slots")
      val cacheDir = File(tempRoot, "cache")
      val bytesA = tarGz(runtimeFiles("0.1.0+good"))
      val shaA = Hashing.sha256Hex(bytesA)
      val manifestA = OrcadArtifactManifestParser.parse(manifestJson(shaA, bytesA.size.toLong(), "commit-a", "good"))
      val manager = OrcadRuntimeSlotManager(slotsRoot, cacheDir, BytesDownloader(bytesA))
      val good = manager.ensureActive(manifestA, "x86_64")

      val bytesC = tarGz(runtimeFiles("0.1.0+bad"))
      val shaC = Hashing.sha256Hex(bytesC)
      val tampered = bytesC.copyOf().also { it[it.lastIndex] = (it[it.lastIndex].toInt() xor 0x7f).toByte() }
      val manifestC = OrcadArtifactManifestParser.parse(manifestJson(shaC, bytesC.size.toLong(), "commit-c", "bad"))
      val failure =
        assertThrows(LocalHostException::class.java) {
          OrcadRuntimeSlotManager(slotsRoot, cacheDir, BytesDownloader(tampered)).ensureActive(manifestC, "x86_64")
        }
      assertEquals("checksum_mismatch", failure.code)
      val stillGood = OrcadRuntimeSlotManager(slotsRoot, cacheDir, BytesDownloader(ByteArray(0))).activeRuntime()
      assertEquals(good.slot, stillGood?.slot)
      assertEquals("0.1.0+good", stillGood?.version)
    } finally {
      tempRoot.deleteRecursively()
    }
  }
}
