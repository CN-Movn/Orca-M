package com.movn.orcam.host

import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Test
import java.io.File

class OrcadArtifactManifestTest {
  private val arm64Sha = "a".repeat(64)
  private val x64Sha = "b".repeat(64)

  private fun validJson(
    arm64ShaValue: String = arm64Sha,
    x64ShaValue: String = x64Sha,
    includeX64: Boolean = true,
  ): String =
    buildString {
      append("{")
      append("\"schemaVersion\":1,")
      append("\"orcaCommit\":\"353909ba240f1d9787fc42dd5991bceb8b4c4024\",")
      append("\"nodeVersion\":\"24.22.3\",")
      append("\"targets\":{")
      append("\"linux-arm64-glibc\":{")
      append("\"filename\":\"orcam-orcad-linux-arm64-glibc.tar.gz\",")
      append("\"sha256\":\"$arm64ShaValue\",")
      append("\"sizeBytes\":123456,")
      append("\"unpackedBytes\":200000,")
      append("\"minGlibc\":\"2.28\",")
      append("\"downloadUrl\":\"https://example.com/orcam-orcad-linux-arm64-glibc.tar.gz\"")
      append("}")
      if (includeX64) {
        append(",")
        append("\"linux-x64-glibc\":{")
        append("\"filename\":\"orcam-orcad-linux-x64-glibc.tar.gz\",")
        append("\"sha256\":\"$x64ShaValue\",")
        append("\"sizeBytes\":124456,")
        append("\"unpackedBytes\":201000,")
        append("\"minGlibc\":\"2.28\",")
        append("\"downloadUrl\":\"https://example.com/orcam-orcad-linux-x64-glibc.tar.gz\"")
        append("}")
      }
      append("}}")
    }

  @Test
  fun `parses manifest and selects target per android abi`() {
    val manifest = OrcadArtifactManifestParser.parse(validJson())
    assertEquals(1, manifest.schemaVersion)
    assertEquals("24.22.3", manifest.nodeVersion)
    assertEquals("orcam-orcad-linux-arm64-glibc.tar.gz", manifest.targetForAbi("arm64-v8a").filename)
    assertEquals(arm64Sha, manifest.targetForAbi("arm64-v8a").sha256)
    assertEquals("orcam-orcad-linux-x64-glibc.tar.gz", manifest.targetForAbi("x86_64").filename)
    assertEquals(124456L, manifest.targetForAbi("x86_64").sizeBytes)
    assertEquals("2.28", manifest.targetForAbi("x86_64").minGlibc)
  }

  @Test
  fun `rejects unsupported schema and malformed checksum`() {
    val badSchema = validJson().replace("\"schemaVersion\":1", "\"schemaVersion\":2")
    assertThrows(IllegalArgumentException::class.java) { OrcadArtifactManifestParser.parse(badSchema) }
    val badSha = validJson(arm64ShaValue = "not-a-sha")
    assertThrows(IllegalArgumentException::class.java) { OrcadArtifactManifestParser.parse(badSha) }
  }

  @Test
  fun `rejects missing target and non https download url`() {
    assertThrows(IllegalArgumentException::class.java) {
      OrcadArtifactManifestParser.parse(validJson(includeX64 = false))
    }
    val insecure = validJson().replace("https://example.com/orcam-orcad-linux-x64-glibc.tar.gz", "http://example.com/x")
    assertThrows(IllegalArgumentException::class.java) { OrcadArtifactManifestParser.parse(insecure) }
  }

  @Test
  fun `verifies sha256 vectors and rejects size or digest mismatch`() {
    assertEquals(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
      Hashing.sha256Hex("abc".toByteArray()),
    )
    val temp = File.createTempFile("orcam-hash-", ".bin")
    try {
      temp.writeBytes("abc".toByteArray())
      Hashing.verifySha256(
        temp,
        "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
        3L,
      )
      val failure =
        assertThrows(LocalHostException::class.java) {
          Hashing.verifySha256(temp, "00".repeat(32), 3L)
        }
      assertEquals("checksum_mismatch", failure.code)
      val sizeFailure =
        assertThrows(LocalHostException::class.java) {
          Hashing.verifySha256(
            temp,
            "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
            4L,
          )
        }
      assertEquals("checksum_mismatch", sizeFailure.code)
    } finally {
      temp.delete()
    }
  }
}
