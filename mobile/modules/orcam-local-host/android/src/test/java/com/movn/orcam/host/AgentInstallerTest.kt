package com.movn.orcam.host

import org.apache.commons.compress.archivers.tar.TarArchiveEntry
import org.apache.commons.compress.archivers.tar.TarArchiveOutputStream
import org.apache.commons.compress.compressors.gzip.GzipCompressorOutputStream
import org.junit.Assert.assertEquals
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

  @Test
  fun `agent installer assets cover both supported android abis`() {
    assertEquals("opencode-linux-arm64-musl.tar.gz", OpenCodeInstaller.assetNameForAbi("arm64-v8a"))
    assertEquals("opencode-linux-x64-musl.tar.gz", OpenCodeInstaller.assetNameForAbi("x86_64"))
    assertEquals("aarch64-unknown-linux-musl", CodexInstaller.targetTripleForAbi("arm64-v8a"))
    assertEquals("x86_64-unknown-linux-musl", CodexInstaller.targetTripleForAbi("x86_64"))
    assertEquals("agy_cli_linux_arm64.tar.gz", AntigravityInstaller.assetNameForAbi("arm64-v8a"))
    assertEquals("agy_cli_linux_x64.tar.gz", AntigravityInstaller.assetNameForAbi("x86_64"))
    assertEquals("1.5.27", AntigravityInstaller.pinnedRelease("arm64-v8a").version)
    assertTrue((AntigravityInstaller.pinnedRelease("arm64-v8a").sha256 ?: "").matches(Regex("^[0-9a-f]{64}$")))
  }

  @Test
  fun `codex extraction installs both binaries and verifies sha512`() {
    val temp = Files.createTempDirectory("orcam-codex-").toFile()
    try {
      val archive = File(temp, "codex.tgz")
      val bytes =
        tarball(
          mapOf(
            "package/vendor/x86_64-unknown-linux-musl/codex" to "codex-binary",
            "package/vendor/x86_64-unknown-linux-musl/codex-code-mode-host" to "host-binary",
            "package/vendor/x86_64-unknown-linux-musl/unrelated" to "ignored",
          ),
        )
      archive.writeBytes(bytes)
      val binDir = File(temp, "bin")
      CodexInstaller.extractBinaries(archive, "x86_64-unknown-linux-musl", binDir)
      assertEquals("codex-binary", File(binDir, "codex").readText())
      assertEquals("host-binary", File(binDir, "codex-code-mode-host").readText())

      val integrity = "sha512-" + Hashing.sha512Base64(archive)
      CodexInstaller.verifySha512(archive, integrity)
      val mismatch = assertThrows(LocalHostException::class.java) {
        CodexInstaller.verifySha512(archive, "sha512-wrong")
      }
      assertEquals("checksum_mismatch", mismatch.code)
    } finally {
      temp.deleteRecursively()
    }
  }

  @Test
  fun `codex extraction rejects archives missing a required binary`() {
    val temp = Files.createTempDirectory("orcam-codex-missing-").toFile()
    try {
      val archive = File(temp, "codex.tgz")
      archive.writeBytes(tarball(mapOf("package/vendor/x86_64-unknown-linux-musl/codex" to "codex-binary")))
      val failure = assertThrows(LocalHostException::class.java) {
        CodexInstaller.extractBinaries(archive, "x86_64-unknown-linux-musl", File(temp, "bin"))
      }
      assertEquals("agent_archive_invalid", failure.code)
    } finally {
      temp.deleteRecursively()
    }
  }

  @Test
  fun `installing a replacement binary keeps the old file until activation succeeds`() {
    val temp = Files.createTempDirectory("orcam-binary-install-").toFile()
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
