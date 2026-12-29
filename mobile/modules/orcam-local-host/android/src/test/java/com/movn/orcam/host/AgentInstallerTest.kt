package com.movn.orcam.host

import org.apache.commons.compress.archivers.tar.TarArchiveEntry
import org.apache.commons.compress.archivers.tar.TarArchiveOutputStream
import org.apache.commons.compress.compressors.gzip.GzipCompressorOutputStream
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.ByteArrayOutputStream
import java.io.File
import java.nio.file.Files

class AgentInstallerTest {
  @Test fun openCodeRedirectAvoidsRateLimitedApiAndRequiresExactChecksums() {
    val tag = HttpReleaseRedirectResolver.parseRedirect(302, "/anomalyco/opencode/releases/tag/v2.6.7")
    assertEquals("v2.6.7", tag)
    assertThrows(LocalHostException::class.java) {
      HttpReleaseRedirectResolver.parseRedirect(302, "https://example.org/releases/tag/v2.6.7")
    }
    val hash = "ab".repeat(32)
    val asset = "opencode-linux-arm64-musl.tar.gz"
    var sums = "$hash  $asset.sig"
    val fetcher = HttpTextFetcher { url, _ ->
      when (url) {
        "https://github.com/anomalyco/opencode/releases/download/v2.6.7/SHA256SUMS" -> sums
        "https://api.github.com/repos/anomalyco/opencode/releases/latest" -> error("HTTP 403")
        else -> throw AssertionError(url)
      }
    }
    val installer = OpenCodeInstaller(File("."), HttpArtifactDownloader(), fetcher) { tag }
    assertThrows(LocalHostException::class.java) { installer.resolveRelease("arm64-v8a") }
    sums += "\n$hash  $asset"
    val release = installer.resolveRelease("arm64-v8a")
    assertEquals("2.6.7", release.version)
    assertEquals(hash, release.sha256)
    assertEquals("https://github.com/anomalyco/opencode/releases/download/v2.6.7/$asset", release.url)
    val unavailable = OpenCodeInstaller(File("."), HttpArtifactDownloader(), fetcher) { error("HTTP 429") }
    assertEquals("agent_release_failed", assertThrows(LocalHostException::class.java) {
      unavailable.resolveRelease("x86_64")
    }.code)
  }

  private fun tarball(files: Map<String, String>): ByteArray {
    val output = ByteArrayOutputStream()
    GzipCompressorOutputStream(output).use { gzip ->
      TarArchiveOutputStream(gzip).use { tar ->
        for ((name, text) in files) {
          val content = text.toByteArray()
          val entry = TarArchiveEntry(name)
          entry.size = content.size.toLong()
          entry.mode = 0b111_101_101
          tar.putArchiveEntry(entry)
          tar.write(content)
          tar.closeArchiveEntry()
        }
        tar.finish()
      }
    }
    return output.toByteArray()
  }

  private fun tempDir(prefix: String): File = Files.createTempDirectory(prefix).toFile()

  @Test
  fun `agent installer assets cover both supported android abis`() {
    assertEquals("opencode-linux-arm64-musl.tar.gz", OpenCodeInstaller.assetNameForAbi("arm64-v8a"))
    assertEquals("opencode-linux-x64-musl.tar.gz", OpenCodeInstaller.assetNameForAbi("x86_64"))
    assertEquals("aarch64-unknown-linux-musl", CodexInstaller.targetTripleForAbi("arm64-v8a"))
    assertEquals("x86_64-unknown-linux-musl", CodexInstaller.targetTripleForAbi("x86_64"))
    assertEquals("agy_cli_linux_arm64.tar.gz", AntigravityInstaller.assetNameForAbi("arm64-v8a"))
    assertEquals("agy_cli_linux_x64.tar.gz", AntigravityInstaller.assetNameForAbi("x86_64"))
    assertEquals("1.6.4", AntigravityInstaller.pinnedRelease("arm64-v8a").version)
    assertEquals("1.6.4", AntigravityInstaller.pinnedRelease("x86_64").version)
    assertTrue((AntigravityInstaller.pinnedRelease("arm64-v8a").sha256 ?: "").matches(Regex("^[0-9a-f]{64}$")))
    assertTrue((AntigravityInstaller.pinnedRelease("x86_64").sha256 ?: "").matches(Regex("^[0-9a-f]{64}$")))
  }

  @Test
  fun `codex resolves the latest split platform packages for both abis`() {
    val mainMetadata =
      """
      {
        "name": "@openai/codex",
        "version": "0.180.0",
        "optionalDependencies": {
          "@openai/codex-linux-x64": "npm:@openai/codex@0.180.0-linux-x64",
          "@openai/codex-linux-arm64": "npm:@openai/codex@0.180.0-linux-arm64"
        },
        "dist": {
          "tarball": "https://registry.npmjs.org/@openai/codex/-/codex-0.180.0.tgz",
          "integrity": "sha512-zzTQhaseqFwVMeOSQmZEsNfdB/WfNwntpu2AQ9LBpolgdCPJswsdPSbjqT4e4jzrUjM/bcNyCtzoVEfk3UUNXA=="
        }
      }
      """.trimIndent()

    val arm = CodexInstaller.planFromMainMetadata(mainMetadata, "arm64-v8a")
    assertTrue(arm is CodexReleaseResolution.Split)
    arm as CodexReleaseResolution.Split
    assertEquals("0.180.0", arm.version)
    assertEquals("@openai/codex", arm.packageName)
    assertEquals("0.180.0-linux-arm64", arm.packageVersion)

    val x64 = CodexInstaller.planFromMainMetadata(mainMetadata, "x86_64")
    assertEquals(
      CodexReleaseResolution.Split("0.180.0", "@openai/codex", "0.180.0-linux-x64"),
      x64,
    )

    val platformArm =
      """
      {
        "name": "@openai/codex",
        "version": "0.180.0-linux-arm64",
        "dist": {
          "tarball": "https://registry.npmjs.org/@openai/codex/-/codex-0.180.0-linux-arm64.tgz",
          "integrity": "sha512-8biBqj5XLrjfB1PKB5/WlZjKUGhQ8koRBVi5CIRwg97ZXlcd039vizJ3gOfr/3z/0sUaI+9Rx8GVEtS+fsQ5sA=="
        }
      }
      """.trimIndent()
    val armRelease =
      CodexInstaller.parsePlatformRelease(platformArm, "0.180.0", "@openai/codex", "0.180.0-linux-arm64")
    assertEquals("0.180.0", armRelease.version)
    assertEquals("https://registry.npmjs.org/@openai/codex/-/codex-0.180.0-linux-arm64.tgz", armRelease.url)
    assertEquals(
      "sha512-8biBqj5XLrjfB1PKB5/WlZjKUGhQ8koRBVi5CIRwg97ZXlcd039vizJ3gOfr/3z/0sUaI+9Rx8GVEtS+fsQ5sA==",
      armRelease.integritySha512,
    )
    assertEquals("@openai%2fcodex", CodexInstaller.encodeRegistryPackage("@openai/codex"))
    assertEquals(
      Pair("@openai/codex-linux-arm64", "0.190.0-linux-arm64"),
      CodexInstaller.parseNpmAliasSpec(
        "@openai/codex-linux-arm64",
        "npm:@openai/codex-linux-arm64@0.190.0-linux-arm64",
      ),
    )
  }

  @Test
  fun `codex accepts legacy main tarball with direct vendor binaries`() {
    val temp = tempDir("orcam-codex-legacy-")
    try {
      val archive = File(temp, "codex-legacy.tgz")
      archive.writeBytes(
        tarball(
          mapOf(
            "package/package.json" to "{}",
            "package/vendor/aarch64-unknown-linux-musl/codex/codex" to "arm-codex",
            "package/vendor/aarch64-unknown-linux-musl/codex/codex-code-mode-host" to "arm-host",
          ),
        ),
      )
      val legacy =
        CodexInstaller.planFromMainMetadata(
          """
          {
            "version": "0.120.0",
            "dist": {
              "tarball": "https://registry.npmjs.org/@openai/codex/-/codex-0.120.0.tgz",
              "integrity": "sha512-legacy"
            }
          }
          """.trimIndent(),
          "arm64-v8a",
        )
      assertEquals(
        CodexReleaseResolution.Legacy(
          "0.120.0",
          "https://registry.npmjs.org/@openai/codex/-/codex-0.120.0.tgz",
          "sha512-legacy",
        ),
        legacy,
      )
      val binDir = File(temp, "bin")
      CodexInstaller.extractBinaries(archive, "aarch64-unknown-linux-musl", binDir)
      assertEquals("arm-codex", File(binDir, "codex").readText())
      assertEquals("arm-host", File(binDir, "codex-code-mode-host").readText())
    } finally {
      temp.deleteRecursively()
    }
  }

  @Test
  fun `codex extracts split platform package binaries and ignores optional helper absence`() {
    val temp = tempDir("orcam-codex-split-")
    try {
      val armArchive = File(temp, "codex-arm64.tgz")
      armArchive.writeBytes(
        tarball(
          mapOf(
            "package/package.json" to "{}",
            "package/vendor/aarch64-unknown-linux-musl/bin/codex" to "arm-codex-binary",
            "package/vendor/aarch64-unknown-linux-musl/bin/codex-code-mode-host" to "arm-host-binary",
            "package/vendor/aarch64-unknown-linux-musl/codex-resources/voice/bin/ignored" to "ignored",
          ),
        ),
      )
      val armBin = File(temp, "arm-bin")
      CodexInstaller.extractBinaries(armArchive, "aarch64-unknown-linux-musl", armBin)
      assertEquals("arm-codex-binary", File(armBin, "codex").readText())
      assertEquals("arm-host-binary", File(armBin, "codex-code-mode-host").readText())

      val x64NoHelper = File(temp, "codex-x64.tgz")
      x64NoHelper.writeBytes(
        tarball(
          mapOf(
            "package/vendor/x86_64-unknown-linux-musl/bin/codex" to "x64-codex-binary",
          ),
        ),
      )
      val x64Bin = File(temp, "x64-bin")
      CodexInstaller.extractBinaries(x64NoHelper, "x86_64-unknown-linux-musl", x64Bin)
      assertEquals("x64-codex-binary", File(x64Bin, "codex").readText())
      assertFalse(File(x64Bin, "codex-code-mode-host").exists())

      val integrity = "sha512-" + Hashing.sha512Base64(armArchive)
      CodexInstaller.verifySha512(armArchive, integrity)
      val mismatch = assertThrows(LocalHostException::class.java) {
        CodexInstaller.verifySha512(armArchive, "sha512-wrong")
      }
      assertEquals("checksum_mismatch", mismatch.code)
    } finally {
      temp.deleteRecursively()
    }
  }

  @Test
  fun `codex extraction rejects archives missing the required codex binary`() {
    val temp = tempDir("orcam-codex-missing-")
    try {
      val archive = File(temp, "codex.tgz")
      archive.writeBytes(
        tarball(
          mapOf(
            "package/vendor/x86_64-unknown-linux-musl/bin/codex-code-mode-host" to "host-only",
          ),
        ),
      )
      val failure = assertThrows(LocalHostException::class.java) {
        CodexInstaller.extractBinaries(archive, "x86_64-unknown-linux-musl", File(temp, "bin"))
      }
      assertEquals("agent_archive_invalid", failure.code)
    } finally {
      temp.deleteRecursively()
    }
  }

  @Test
  fun `opencode parses github releases and extracts its binary`() {
    val githubBody =
      """
      {
        "tag_name": "v2.6.7",
        "assets": [
          {
            "name": "opencode-linux-arm64-musl.tar.gz",
            "size": 126516829,
            "digest": "sha256:5395ecbc685f6ead39d783c8fbb9cbdd0fbbd09b6435283e1ca7cb15f96074cc",
            "browser_download_url": "https://github.com/anomalyco/opencode/releases/download/v2.6.7/opencode-linux-arm64-musl.tar.gz"
          },
          {
            "name": "opencode-linux-x64-musl.tar.gz",
            "size": 129238646,
            "digest": "sha256:18c3cc58bf2b81da9722d435e7af45609d194b3a504dc2cbf5806785176451a6",
            "browser_download_url": "https://github.com/anomalyco/opencode/releases/download/v2.6.7/opencode-linux-x64-musl.tar.gz"
          }
        ]
      }
      """.trimIndent()
    val arm = OpenCodeInstaller.parseReleaseJson(githubBody, "arm64-v8a")
    assertEquals("2.6.7", arm.version)
    assertEquals("opencode-linux-arm64-musl.tar.gz", arm.filename)
    assertEquals(
      "https://github.com/anomalyco/opencode/releases/download/v2.6.7/opencode-linux-arm64-musl.tar.gz",
      arm.url,
    )
    val x64 = OpenCodeInstaller.parseReleaseJson(githubBody, "x86_64")
    assertEquals("opencode-linux-x64-musl.tar.gz", x64.filename)
    assertEquals("18c3cc58bf2b81da9722d435e7af45609d194b3a504dc2cbf5806785176451a6", x64.sha256)

    val temp = tempDir("orcam-opencode-")
    try {
      val archive = File(temp, "opencode.tgz")
      archive.writeBytes(tarball(mapOf("package/bin/opencode" to "opencode-binary")))
      val extraction = File(temp, "extract").apply { mkdirs() }
      val binary = OpenCodeInstaller.extractBinary(archive, extraction)
      assertEquals("opencode", binary.name)
      assertEquals("opencode-binary", binary.readText())
    } finally {
      temp.deleteRecursively()
    }
  }

  @Test
  fun `antigravity parses releases for both abis and extracts either binary name`() {
    val body =
      """
      {
        "tag_name": "1.6.4",
        "assets": [
          {
            "name": "agy_cli_linux_arm64.tar.gz",
            "size": 122308845,
            "digest": "sha256:eeade1b2b4f13bb950c1eceea202ba3ed3476ddc09a356ee442c711293361564",
            "browser_download_url": "https://github.com/google-antigravity/antigravity-cli/releases/download/1.6.4/agy_cli_linux_arm64.tar.gz"
          },
          {
            "name": "agy_cli_linux_x64.tar.gz",
            "size": 133361554,
            "digest": "sha256:67034c90fbd89a50bf474a1031c2aef8a4af9233ee9bab085a103636cd417ff0",
            "browser_download_url": "https://github.com/google-antigravity/antigravity-cli/releases/download/1.6.4/agy_cli_linux_x64.tar.gz"
          }
        ]
      }
      """.trimIndent()
    val arm = AntigravityInstaller.parseReleaseJson(body, "arm64-v8a")
    assertEquals("1.6.4", arm.version)
    assertEquals("agy_cli_linux_arm64.tar.gz", arm.filename)
    assertEquals("eeade1b2b4f13bb950c1eceea202ba3ed3476ddc09a356ee442c711293361564", arm.sha256)
    val x64 = AntigravityInstaller.parseReleaseJson(body, "x86_64")
    assertEquals("agy_cli_linux_x64.tar.gz", x64.filename)
    assertEquals(133361554L, x64.sizeBytes)

    val temp = tempDir("orcam-antigravity-")
    try {
      val archive = File(temp, "agy.tgz")
      archive.writeBytes(tarball(mapOf("antigravity" to "agy-binary")))
      val extraction = File(temp, "extract").apply { mkdirs() }
      val binary = AntigravityInstaller.extractBinary(archive, extraction)
      assertEquals("antigravity", binary.name)
      assertEquals("agy-binary", binary.readText())
    } finally {
      temp.deleteRecursively()
    }
  }

  @Test
  fun `installing a replacement binary keeps the old file until activation succeeds`() {
    val temp = tempDir("orcam-binary-install-")
    try {
      val source = File(temp, "new").apply { writeText("new-binary") }
      val destination = File(temp, "bin/opencode").apply {
        parentFile.mkdirs()
        writeText("old-binary")
      }
      AgentBinaryInstaller.installExecutable(source, destination)
      assertEquals("new-binary", destination.readText())
    } finally {
      temp.deleteRecursively()
    }
  }
}
