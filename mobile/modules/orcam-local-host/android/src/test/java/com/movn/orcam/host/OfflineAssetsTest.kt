package com.movn.orcam.host

import org.apache.commons.compress.archivers.tar.TarArchiveEntry
import org.apache.commons.compress.archivers.tar.TarArchiveOutputStream
import org.apache.commons.compress.compressors.gzip.GzipCompressorOutputStream
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.InputStream
import java.nio.file.Files

class OfflineAssetsTest {
  private class FakeAssetSource(
    private val entries: Map<String, ByteArray>,
  ) : AssetSource {
    override fun exists(path: String): Boolean = entries.containsKey(path)

    override fun open(path: String): InputStream =
      ByteArrayInputStream(entries[path] ?: throw java.io.FileNotFoundException(path))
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

  private fun orcadManifestJson(
    arm64: Pair<String, Long>,
    x64: Pair<String, Long>,
    arm64Url: String = "asset://orcam-offline/orcam-orcad-linux-arm64-glibc.tar.gz",
    x64Url: String = "asset://orcam-offline/orcam-orcad-linux-x64-glibc.tar.gz",
  ): String =
    """
    {
      "schemaVersion": 1,
      "orcaCommit": "353909ba240f1d9787fc42dd5991bceb8b4c4024",
      "nodeVersion": "24.22.3",
      "targets": {
        "linux-arm64-glibc": {
          "filename": "orcam-orcad-linux-arm64-glibc.tar.gz",
          "sha256": "${arm64.first}",
          "sizeBytes": ${arm64.second},
          "unpackedBytes": ${arm64.second},
          "minGlibc": "2.28",
          "downloadUrl": "$arm64Url"
        },
        "linux-x64-glibc": {
          "filename": "orcam-orcad-linux-x64-glibc.tar.gz",
          "sha256": "${x64.first}",
          "sizeBytes": ${x64.second},
          "unpackedBytes": ${x64.second},
          "minGlibc": "2.28",
          "downloadUrl": "$x64Url"
        }
      }
    }
    """.trimIndent()

  private fun rootfsManifestJson(
    abi: String = "arm64-v8a",
    baseSha: String = ARM64_BASE_SHA,
    baseSize: Long = ARM64_BASE_SIZE,
    bsdSha: String = ARM64_BSDUTILS_SHA,
    bsdSize: Long = ARM64_BSDUTILS_SIZE,
  ): String =
    """
    {
      "schemaVersion": 1,
      "targets": {
        "$abi": {
          "baseFilename": "debian-bookworm-slim-$abi.tar.gz",
          "baseSha256": "$baseSha",
          "baseSizeBytes": $baseSize,
          "repoFilename": "debian-offline-repo-$abi.tar.gz",
          "repoSha256": "${"c".repeat(64)}",
          "repoSizeBytes": 1234,
          "bsdutilsFilename": "bsdutils-$abi.deb",
          "bsdutilsSha256": "$bsdSha",
          "bsdutilsSizeBytes": $bsdSize
        }
      }
    }
    """.trimIndent()

  @Test
  fun `loads embedded orcam-offline manifest and filters targets by abi`() {
    val arm64Bytes = tarGz(runtimeFiles("0.1.0+arm64"))
    val x64Bytes = tarGz(runtimeFiles("0.1.0+x64"))
    val manifestJson =
      orcadManifestJson(
        Hashing.sha256Hex(arm64Bytes) to arm64Bytes.size.toLong(),
        Hashing.sha256Hex(x64Bytes) to x64Bytes.size.toLong(),
      )
    val assets = OfflineAssets(FakeAssetSource(mapOf(OfflineAssetPaths.ORCAD_MANIFEST to manifestJson.toByteArray())))
    val temp = Files.createTempDirectory("orcam-manifest-loader-").toFile()
    try {
      val manifest = OrcadManifestLoader.load(File(temp, "missing.json"), assets)
      assertEquals(arm64Bytes.size.toLong(), manifest.targetForAbi("arm64-v8a").sizeBytes)
      assertEquals(x64Bytes.size.toLong(), manifest.targetForAbi("x86_64").sizeBytes)
      assertTrue(manifest.targetForAbi("arm64-v8a").downloadUrl.startsWith(OfflineAssetPaths.ASSET_URL_PREFIX))
      assertThrows(IllegalArgumentException::class.java) { manifest.targetForAbi("armeabi-v7a") }
    } finally {
      temp.deleteRecursively()
    }
  }

  @Test
  fun `storage manifest overrides embedded offline manifest and invalid or missing manifests fail cleanly`() {
    val arm64Bytes = tarGz(runtimeFiles("0.1.0+arm64"))
    val x64Bytes = tarGz(runtimeFiles("0.1.0+x64"))
    val embedded =
      orcadManifestJson(
        Hashing.sha256Hex(arm64Bytes) to arm64Bytes.size.toLong(),
        Hashing.sha256Hex(x64Bytes) to x64Bytes.size.toLong(),
      )
    val overrideJson =
      embedded.replace("asset://orcam-offline/", "https://example.com/")
    val assets = OfflineAssets(FakeAssetSource(mapOf(OfflineAssetPaths.ORCAD_MANIFEST to embedded.toByteArray())))
    val temp = Files.createTempDirectory("orcam-manifest-override-").toFile()
    try {
      val storageManifest = File(temp, "orcad-artifact-manifest.json")
      storageManifest.writeText(overrideJson)
      val manifest = OrcadManifestLoader.load(storageManifest, assets)
      assertTrue(manifest.targetForAbi("arm64-v8a").downloadUrl.startsWith("https://"))
      storageManifest.delete()
      assertEquals(
        OfflineAssetPaths.ASSET_URL_PREFIX,
        OrcadManifestLoader.load(storageManifest, assets).targetForAbi("arm64-v8a").downloadUrl.take(OfflineAssetPaths.ASSET_URL_PREFIX.length),
      )

      val missing =
        assertThrows(LocalHostException::class.java) {
          OrcadManifestLoader.load(File(temp, "none.json"), OfflineAssets(FakeAssetSource(emptyMap())))
        }
      assertEquals("manifest_missing", missing.code)

      val invalidAssets =
        OfflineAssets(FakeAssetSource(mapOf(OfflineAssetPaths.ORCAD_MANIFEST to "{not-json".toByteArray())))
      val invalid =
        assertThrows(LocalHostException::class.java) {
          OrcadManifestLoader.load(File(temp, "none.json"), invalidAssets)
        }
      assertEquals("manifest_invalid", invalid.code)
    } finally {
      temp.deleteRecursively()
    }
  }

  @Test
  fun `manifest parser accepts matching asset url and rejects mismatched or traversing asset url`() {
    val sha = "a".repeat(64)
    val valid = orcadManifestJson(sha to 10L, "b".repeat(64) to 20L)
    assertEquals(
      "asset://orcam-offline/orcam-orcad-linux-arm64-glibc.tar.gz",
      OrcadArtifactManifestParser.parse(valid).targetForAbi("arm64-v8a").downloadUrl,
    )
    val wrongName =
      orcadManifestJson(
        sha to 10L,
        "b".repeat(64) to 20L,
        arm64Url = "asset://orcam-offline/orcam-orcad-linux-x64-glibc.tar.gz",
      )
    assertThrows(IllegalArgumentException::class.java) { OrcadArtifactManifestParser.parse(wrongName) }
    val traversal =
      orcadManifestJson(
        sha to 10L,
        "b".repeat(64) to 20L,
        arm64Url = "asset://orcam-offline/../secret.tar.gz",
      )
    assertThrows(IllegalArgumentException::class.java) { OrcadArtifactManifestParser.parse(traversal) }
  }

  @Test
  fun `materializes embedded asset with strict sha256 and size verification`() {
    val data = "offline-rootfs-payload".toByteArray()
    val sha = Hashing.sha256Hex(data)
    val assets = OfflineAssets(FakeAssetSource(mapOf("orcam-offline/sample.bin" to data)))
    val temp = Files.createTempDirectory("orcam-offline-materialize-").toFile()
    try {
      val destination = File(temp, "sample.bin")
      var progress = 0f
      assertTrue(
        assets.materialize("orcam-offline/sample.bin", destination, sha, data.size.toLong()) { progress = it },
      )
      assertEquals("offline-rootfs-payload", destination.readText())
      assertEquals(1f, progress)
      assertFalse(File(temp, "sample.bin.partial").exists())

      assertFalse(assets.materialize("orcam-offline/absent.bin", destination, sha, data.size.toLong()))

      val badDest = File(temp, "bad.bin")
      val mismatch =
        assertThrows(LocalHostException::class.java) {
          assets.materialize("orcam-offline/sample.bin", badDest, "00".repeat(32), data.size.toLong())
        }
      assertEquals("checksum_mismatch", mismatch.code)
      assertFalse(badDest.exists())
      assertFalse(File(temp, "bad.bin.partial").exists())

      val sizeMismatch =
        assertThrows(LocalHostException::class.java) {
          assets.materialize("orcam-offline/sample.bin", badDest, sha, data.size + 1L)
        }
      assertEquals("checksum_mismatch", sizeMismatch.code)
      assertFalse(badDest.exists())
    } finally {
      temp.deleteRecursively()
    }
  }

  @Test
  fun `asset downloader materializes asset urls and delegates https to fallback`() {
    val data = "runtime-archive".toByteArray()
    val sha = Hashing.sha256Hex(data)
    val assets = OfflineAssets(FakeAssetSource(mapOf("orcam-offline/runtime.tgz" to data)))
    val fallbackCalls = mutableListOf<String>()
    val fallback =
      object : ArtifactDownloader {
        override fun download(
          url: String,
          destination: File,
          expectedSha256: String,
          expectedSizeBytes: Long?,
          onProgress: (Float) -> Unit,
        ) {
          fallbackCalls += url
        }
      }
    val downloader = OfflineArtifactDownloader(assets, fallback)
    val temp = Files.createTempDirectory("orcam-offline-downloader-").toFile()
    try {
      val destination = File(temp, "runtime.tgz")
      downloader.download("asset://orcam-offline/runtime.tgz", destination, sha, data.size.toLong()) {}
      assertEquals("runtime-archive", destination.readText())
      assertTrue(fallbackCalls.isEmpty())

      downloader.download("https://example.com/runtime.tgz", destination, sha, data.size.toLong()) {}
      assertEquals(listOf("https://example.com/runtime.tgz"), fallbackCalls)

      val missing =
        assertThrows(LocalHostException::class.java) {
          downloader.download("asset://orcam-offline/absent.tgz", destination, sha, data.size.toLong()) {}
        }
      assertEquals("offline_asset_missing", missing.code)
    } finally {
      temp.deleteRecursively()
    }
  }

  @Test
  fun `offline runtime tarball extraction filters abi and rolls back on corrupt embedded archive`() {
    val tempRoot = Files.createTempDirectory("orcam-offline-runtime-").toFile()
    try {
      val slotsRoot = File(tempRoot, "slots")
      val cacheDir = File(tempRoot, "cache")
      val arm64A = tarGz(runtimeFiles("0.1.0+arm64a"))
      val x64A = tarGz(runtimeFiles("0.1.0+x64a"))
      val manifestA =
        OrcadArtifactManifestParser.parse(
          orcadManifestJson(
            Hashing.sha256Hex(arm64A) to arm64A.size.toLong(),
            Hashing.sha256Hex(x64A) to x64A.size.toLong(),
          ),
        )
      val assetsA =
        OfflineAssets(
          FakeAssetSource(
            mapOf(
              "orcam-offline/orcam-orcad-linux-arm64-glibc.tar.gz" to arm64A,
              "orcam-offline/orcam-orcad-linux-x64-glibc.tar.gz" to x64A,
            ),
          ),
        )
      val managerA =
        OrcadRuntimeSlotManager(
          slotsRoot,
          cacheDir,
          OfflineArtifactDownloader(assetsA, FailingDownloader()),
        )
      val installed = managerA.ensureActive(manifestA, "arm64-v8a")
      assertEquals("0.1.0+arm64a", installed.version)
      val node = installed.nodeBinary
      assertEquals("runtimes/node-test/bin/node", node.relativeTo(installed.slotDir).path.replace('\\', '/'))
      assertTrue(node.canExecute())
      assertTrue(installed.orcadJs.isFile)
      assertTrue(installed.cliJs.isFile)

      // An arm64-only APK must not silently install the x64 payload when queried from x64.
      val arm64OnlyAssets =
        OfflineAssets(
          FakeAssetSource(mapOf("orcam-offline/orcam-orcad-linux-arm64-glibc.tar.gz" to arm64A)),
        )
      val wrongAbiManager =
        OrcadRuntimeSlotManager(
          File(tempRoot, "slots-wrong"),
          File(tempRoot, "cache-wrong"),
          OfflineArtifactDownloader(arm64OnlyAssets, FailingDownloader()),
        )
      val missing =
        assertThrows(LocalHostException::class.java) {
          wrongAbiManager.ensureActive(manifestA, "x86_64")
        }
      assertEquals("offline_asset_missing", missing.code)
      assertNull(wrongAbiManager.activeRuntime())

      // A corrupt new embedded archive must fail checksum verification and keep the good slot active.
      val arm64B = tarGz(runtimeFiles("0.1.0+arm64b"))
      val tampered = arm64B.copyOf().also { it[it.lastIndex] = (it[it.lastIndex].toInt() xor 0x7f).toByte() }
      val manifestB =
        OrcadArtifactManifestParser.parse(
          orcadManifestJson(
            Hashing.sha256Hex(arm64B) to arm64B.size.toLong(),
            Hashing.sha256Hex(x64A) to x64A.size.toLong(),
          ),
        )
      val corruptAssets =
        OfflineAssets(FakeAssetSource(mapOf("orcam-offline/orcam-orcad-linux-arm64-glibc.tar.gz" to tampered)))
      val corruptManager =
        OrcadRuntimeSlotManager(slotsRoot, cacheDir, OfflineArtifactDownloader(corruptAssets, FailingDownloader()))
      val failure =
        assertThrows(LocalHostException::class.java) {
          corruptManager.ensureActive(manifestB, "arm64-v8a")
        }
      assertEquals("checksum_mismatch", failure.code)
      assertEquals("0.1.0+arm64a", corruptManager.activeRuntime()?.version)
      assertEquals(installed.slot, corruptManager.activeRuntime()?.slot)
    } finally {
      tempRoot.deleteRecursively()
    }
  }

  @Test
  fun `offline rootfs manifest validates pinned per-abi digests and copies matching assets`() {
    val arm64 = OfflineRootfsManifestParser.parse(rootfsManifestJson())
    assertNotNull(arm64.targetForAbi("arm64-v8a"))
    assertNull(arm64.targetForAbi("x86_64"))
    val x64 =
      OfflineRootfsManifestParser.parse(
        rootfsManifestJson(
          abi = "x86_64",
          baseSha = X64_BASE_SHA,
          baseSize = X64_BASE_SIZE,
          bsdSha = X64_BSDUTILS_SHA,
          bsdSize = X64_BSDUTILS_SIZE,
        ),
      )
    assertEquals(X64_BASE_SHA, x64.targetForAbi("x86_64")?.baseSha256)

    // Mixing the arm64 base rootfs digest into an x86_64 target must be rejected.
    assertThrows(IllegalArgumentException::class.java) {
      OfflineRootfsManifestParser.parse(
        rootfsManifestJson(
          abi = "x86_64",
          baseSha = ARM64_BASE_SHA,
          baseSize = ARM64_BASE_SIZE,
          bsdSha = X64_BSDUTILS_SHA,
          bsdSize = X64_BSDUTILS_SIZE,
        ),
      )
    }
    assertThrows(IllegalArgumentException::class.java) {
      OfflineRootfsManifestParser.parse(rootfsManifestJson(abi = "armeabi-v7a"))
    }

    val target = arm64.targetForAbi("arm64-v8a")!!
    val repoBytes = "fake-offline-repo".toByteArray()
    val assets =
      OfflineAssets(
        FakeAssetSource(
          mapOf(
            "orcam-offline/debian-offline-repo-arm64-v8a.tar.gz" to repoBytes,
            "orcam-offline/debian-bookworm-slim-x86_64.tar.gz" to "x64-rootfs".toByteArray(),
          ),
        ),
      )
    val temp = Files.createTempDirectory("orcam-offline-rootfs-").toFile()
    try {
      // Missing embedded arm64 rootfs returns false so the manager can fall back to HTTPS download.
      assertFalse(
        assets.materialize(
          OfflineAssetPaths.file(target.baseFilename),
          File(temp, "rootfs.tar.gz"),
          target.baseSha256,
          target.baseSizeBytes,
        ),
      )
      // Wrong-arch asset sitting at the arm64 path must fail the pinned checksum.
      val wrongArch =
        assertThrows(LocalHostException::class.java) {
          assets.materialize(
            OfflineAssetPaths.file("debian-bookworm-slim-x86_64.tar.gz"),
            File(temp, "wrong.tar.gz"),
            target.baseSha256,
            target.baseSizeBytes,
          )
        }
      assertEquals("checksum_mismatch", wrongArch.code)
      assertTrue(
        assets.materialize(
          OfflineAssetPaths.file(target.repoFilename),
          File(temp, "repo.tar.gz"),
          Hashing.sha256Hex(repoBytes),
          repoBytes.size.toLong(),
        ),
      )
      assertEquals("fake-offline-repo", File(temp, "repo.tar.gz").readText())
    } finally {
      temp.deleteRecursively()
    }
  }

  private class FailingDownloader : ArtifactDownloader {
    override fun download(
      url: String,
      destination: File,
      expectedSha256: String,
      expectedSizeBytes: Long?,
      onProgress: (Float) -> Unit,
    ) {
      throw LocalHostException("download_failed", "Unexpected network access in offline test: $url")
    }
  }

  companion object {
    private const val ARM64_BASE_SHA = "53bb9e501f1803aca595be8d902a62cea6bf4d996ce6f7dfe16c1c97be343e6c"
    private const val ARM64_BASE_SIZE = 28_117_255L
    private const val ARM64_BSDUTILS_SHA = "d3aef8318c0d72d06141968a764a544a4f41a7cc10e4a87fd2ef932d6557b5ef"
    private const val ARM64_BSDUTILS_SIZE = 94_216L
    private const val X64_BASE_SHA = "597c6c618d36213af657a6a8444a5d87801f9a219682b206ad21ccb8f3e57bbd"
    private const val X64_BASE_SIZE = 28_232_643L
    private const val X64_BSDUTILS_SHA = "6cae172b006a4603e710e046c3acba8d98d36748894cbe3eeda31d415fec331e"
    private const val X64_BSDUTILS_SIZE = 94_412L
  }
}
