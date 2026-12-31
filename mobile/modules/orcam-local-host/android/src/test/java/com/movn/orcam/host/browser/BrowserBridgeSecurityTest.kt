package com.movn.orcam.host.browser

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class BrowserBridgeSecurityTest {
  @Test
  fun `bridge tokens are 256 bit hex strings with fresh entropy`() {
    val first = BrowserBridgeSecurity.generateToken()
    val second = BrowserBridgeSecurity.generateToken()
    assertEquals(64, first.length)
    assertTrue(first.matches(Regex("^[0-9a-f]{64}$")))
    assertNotEquals(first, second)
  }

  @Test
  fun `bridge rejects missing or wrong bearer tokens`() {
    val token = "a".repeat(64)
    assertTrue(BrowserBridgeSecurity.isAuthorized(token, "Bearer $token"))
    assertFalse(BrowserBridgeSecurity.isAuthorized(token, null))
    assertFalse(BrowserBridgeSecurity.isAuthorized(token, "Bearer ${"b".repeat(64)}"))
    assertFalse(BrowserBridgeSecurity.isAuthorized(token, token))
    assertFalse(BrowserBridgeSecurity.isAuthorized(null, "Bearer $token"))
    assertFalse(BrowserBridgeSecurity.isAuthorized("", "Bearer "))
  }

  @Test
  fun `bridge maps unauthenticated errors to HTTP 401 unauthorized`() {
    assertEquals(401 to "Unauthorized", BrowserBridgeSecurity.httpStatusForError("unauthorized"))
    assertEquals(404 to "Not Found", BrowserBridgeSecurity.httpStatusForError("not_found"))
    assertEquals(200 to "OK", BrowserBridgeSecurity.httpStatusForError("browser_error"))
  }
}
