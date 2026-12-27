package expo.modules.mcodelocalhost

import java.io.File
import java.security.MessageDigest
import java.util.Base64

object Hashing {
  fun sha256Hex(bytes: ByteArray): String = digestHex("SHA-256", bytes)

  fun sha256Hex(file: File): String =
    file.inputStream().buffered().use { input ->
      val digest = MessageDigest.getInstance("SHA-256")
      val buffer = ByteArray(DEFAULT_BUFFER_SIZE)
      while (true) {
        val read = input.read(buffer)
        if (read < 0) break
        digest.update(buffer, 0, read)
      }
      digest.digest().toHex()
    }

  fun sha512Base64(file: File): String =
    file.inputStream().buffered().use { input ->
      val digest = MessageDigest.getInstance("SHA-512")
      val buffer = ByteArray(DEFAULT_BUFFER_SIZE)
      while (true) {
        val read = input.read(buffer)
        if (read < 0) break
        digest.update(buffer, 0, read)
      }
      Base64.getEncoder().encodeToString(digest.digest())
    }

  fun verifySha256(
    file: File,
    expectedHex: String,
    expectedSizeBytes: Long? = null,
  ) {
    if (expectedSizeBytes != null && file.length() != expectedSizeBytes) {
      throw LocalHostException(
        "checksum_mismatch",
        "Size mismatch for ${file.name}: expected $expectedSizeBytes bytes, got ${file.length()}",
      )
    }
    val actual = sha256Hex(file)
    if (!actual.equals(expectedHex, ignoreCase = true)) {
      throw LocalHostException(
        "checksum_mismatch",
        "SHA-256 mismatch for ${file.name}: expected $expectedHex, got $actual",
      )
    }
  }

  private fun digestHex(
    algorithm: String,
    bytes: ByteArray,
  ): String = MessageDigest.getInstance(algorithm).digest(bytes).toHex()

  private fun ByteArray.toHex(): String = joinToString("") { "%02x".format(it) }
}
