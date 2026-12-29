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
    assertEquals("opencode-linux-arm64-musl", OpenCodeInstaller.npmPackageForAbi("arm64-v8a"))
    assertEquals("opencode-linux-x64-musl", OpenCodeInstaller.npmPackageForAbi("x86_64"))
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
  fun `opencode parses github and npm releases and extracts its binary`() {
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

    val npmArm =
      """
      {
        "name": "opencode-linux-arm64-musl",
        "version": "1.19.6",
        "dist": {
          "tarball": "https://registry.npmjs.org/opencode-linux-arm64-musl/-/opencode-linux-arm64-musl-1.19.6.tgz",
          "integrity": "sha512-mEKapEaz3mYXj27b2qXQT0da7whVAMr0hojM1EO7O4wo63XiJnTUVnMj6C3B6vh8yo5Y7ONFwpFq/264+4FCyQ=="
        }
      }
      """.trimIndent()
    val npmRelease =
      OpenCodeInstaller.parseNpmReleaseJson(
        npmArm,
        "1.19.6",
        "opencode-linux-arm64-musl",
        "1.19.6",
      )
    assertEquals("1.19.6", npmRelease.version)
    assertEquals(
      "https://registry.npmjs.org/opencode-linux-arm64-musl/-/opencode-linux-arm64-musl-1.19.6.tgz",
      npmRelease.url,
    )
    assertTrue((npmRelease.integritySha512 ?: "").startsWith("sha512-"))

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
  fun `claude copilot and cline resolve npm platform packages for both abis`() {
    val specs =
      listOf(
        Triple(
          "claude code",
          "@anthropic-ai/claude-code-linux-arm64" to "@anthropic-ai/claude-code-linux-x64",
          "@anthropic-ai/claude-code-linux-arm64",
        ),
        Triple(
          "github copilot",
          "@github/copilot-linux-arm64" to "@github/copilot-linux-x64",
          "@github/copilot-linux-arm64",
        ),
        Triple(
          "cline",
          "@cline/cli-linux-arm64" to "@cline/cli-linux-x64",
          "@cline/cli-linux-arm64",
        ),
      )
    for ((_, keys, armKey) in specs) {
      val armMain =
        """
        {
          "version": "1.2.3",
          "optionalDependencies": {
            "${keys.first}": "1.2.3",
            "${keys.second}": "1.2.3"
          }
        }
        """.trimIndent()
      val arm = NpmPlatformPackageInstaller.parseNpmPlatformPlan(armMain, "arm64-v8a", armKey)
      assertEquals("1.2.3", arm.version)
      assertEquals(keys.first, arm.packageName)
      assertEquals("1.2.3", arm.packageVersion)
      val x64 =
        NpmPlatformPackageInstaller.parseNpmPlatformPlan(
          armMain,
          "x86_64",
          keys.second,
        )
      assertEquals(keys.second, x64.packageName)
      val platformBody =
        """
        {
          "version": "1.2.3",
          "dist": {
            "tarball": "https://registry.npmjs.org/example/-/example-1.2.3.tgz",
            "integrity": "sha512-AAAA"
          }
        }
        """.trimIndent()
      val release =
        NpmPlatformPackageInstaller.parseNpmPlatformRelease(
          platformBody,
          "1.2.3",
          keys.first,
          "1.2.3",
          "agent",
        )
      assertEquals("1.2.3", release.version)
      assertEquals("sha512-AAAA", release.integritySha512)
      assertEquals("https://registry.npmjs.org/example/-/example-1.2.3.tgz", release.url)
      val failure = assertThrows(LocalHostException::class.java) {
        NpmPlatformPackageInstaller.parseNpmPlatformPlan(
          """{"version":"1.2.3","optionalDependencies":{}}""",
          "arm64-v8a",
          armKey,
        )
      }
      assertEquals("agent_release_failed", failure.code)
    }
    assertEquals(
      "@anthropic-ai%2fclaude-code-linux-arm64",
      NpmPlatformPackageInstaller.registryLatestUrl("@anthropic-ai/claude-code-linux-arm64")
        .substringAfter("registry.npmjs.org/")
        .substringBefore("/latest"),
    )
  }

  @Test
  fun `npm platform installer extracts package binary and handles missing binary`() {
    val temp = tempDir("orcam-npm-platform-")
    try {
      val archive = File(temp, "agent.tgz")
      archive.writeBytes(
        tarball(
          mapOf(
            "package/package.json" to "{}",
            "package/bin/claude" to "native-claude",
          ),
        ),
      )
      val binary =
        NpmPlatformPackageInstaller.extractBinary(
          archive,
          File(temp, "extract").apply { mkdirs() },
          "claude",
          listOf("claude", "bin/claude"),
        )
      assertEquals("native-claude", binary.readText())

      val clineArchive = File(temp, "cline.tgz")
      clineArchive.writeBytes(tarball(mapOf("package/bin/cline" to "native-cline")))
      val cline =
        NpmPlatformPackageInstaller.extractBinary(
          clineArchive,
          File(temp, "extract-cline").apply { mkdirs() },
          "cline",
          listOf("bin/cline", "cline"),
        )
      assertEquals("native-cline", cline.readText())

      val missing = File(temp, "missing.tgz")
      missing.writeBytes(tarball(mapOf("package/readme" to "nothing")))
      val failure = assertThrows(LocalHostException::class.java) {
        NpmPlatformPackageInstaller.extractBinary(
          missing,
          File(temp, "extract-missing").apply { mkdirs() },
          "copilot",
          listOf("copilot"),
        )
      }
      assertEquals("agent_archive_invalid", failure.code)
    } finally {
      temp.deleteRecursively()
    }
  }

  @Test
  fun `gemini parses release assets for both abis and extracts the bundle zip safely`() {
    val body =
      """
      {
        "tag_name": "v0.74.1",
        "assets": [
          {
            "name": "gemini-cli-bundle.zip",
            "size": 25487274,
            "digest": "sha256:7d3c358a993cb526c96e18d50cbea5428f192f927dd349d5af9fde592ff3771b",
            "browser_download_url": "https://github.com/google-gemini/gemini-cli/releases/download/v0.74.1/gemini-cli-bundle.zip"
          }
        ]
      }
      """.trimIndent()
    val release = GeminiCliInstaller.parseReleaseJson(body)
    assertEquals("0.74.1", release.version)
    assertEquals("gemini-cli-bundle.zip", release.filename)
    assertEquals(
      "7d3c358a993cb526c96e18d50cbea5428f192f927dd349d5af9fde592ff3771b",
      release.sha256,
    )
    assertEquals("gemini-cli-bundle.zip", GeminiCliInstaller.assetNameForAbi("arm64-v8a"))
    assertEquals("gemini-cli-bundle.zip", GeminiCliInstaller.assetNameForAbi("x86_64"))
    assertEquals("0.74.1", GeminiCliInstaller.pinnedRelease().version)
    assertTrue(GeminiCliInstaller.wrapperScript().contains("/opt/orcam-agents/gemini-cli/gemini.js"))
    val unsupported = assertThrows(LocalHostException::class.java) {
      GeminiCliInstaller.assetNameForAbi("armeabi-v7a")
    }
    assertEquals("unsupported_abi", unsupported.code)

    val temp = tempDir("orcam-gemini-zip-")
    try {
      val zip = File(temp, "gemini.zip")
      val output = ByteArrayOutputStream()
      java.util.zip.ZipOutputStream(output).use { zipOut ->
        zipOut.putNextEntry(java.util.zip.ZipEntry("gemini.js"))
        zipOut.write("console.log('gemini')".toByteArray())
        zipOut.closeEntry()
        zipOut.putNextEntry(java.util.zip.ZipEntry("bundle/chunk.js"))
        zipOut.write("chunk".toByteArray())
        zipOut.closeEntry()
      }
      zip.writeBytes(output.toByteArray())
      val destination = File(temp, "dest")
      GeminiCliInstaller.extractZip(zip, destination)
      assertEquals("console.log('gemini')", File(destination, "gemini.js").readText())
      assertEquals("chunk", File(destination, "bundle/chunk.js").readText())

      val evilZip = File(temp, "evil.zip")
      val evilOut = ByteArrayOutputStream()
      java.util.zip.ZipOutputStream(evilOut).use { zipOut ->
        zipOut.putNextEntry(java.util.zip.ZipEntry("../escape.txt"))
        zipOut.write("nope".toByteArray())
        zipOut.closeEntry()
      }
      evilZip.writeBytes(evilOut.toByteArray())
      val failure = assertThrows(LocalHostException::class.java) {
        GeminiCliInstaller.extractZip(evilZip, File(temp, "safe"))
      }
      assertEquals("agent_archive_invalid", failure.code)
      assertFalse(File(temp, "escape.txt").exists())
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
