package com.movn.orcam.host.browser

import java.security.MessageDigest
import java.security.SecureRandom

object BrowserBridgeSecurity {
  private const val TOKEN_BYTES = 32

  fun generateToken(random: SecureRandom = SecureRandom()): String {
    val bytes = ByteArray(TOKEN_BYTES)
    random.nextBytes(bytes)
    return bytes.joinToString("") { "%02x".format(it) }
  }

  fun isAuthorized(expectedToken: String?, authorizationHeader: String?): Boolean {
    if (expectedToken.isNullOrEmpty() || authorizationHeader == null) return false
    val provided = "Bearer $expectedToken"
    return MessageDigest.isEqual(
      authorizationHeader.toByteArray(Charsets.UTF_8),
      provided.toByteArray(Charsets.UTF_8),
    )
  }

  fun httpStatusForError(code: String): Pair<Int, String> =
    when (code) {
      "unauthorized" -> 401 to "Unauthorized"
      "not_found" -> 404 to "Not Found"
      else -> 200 to "OK"
    }
}
