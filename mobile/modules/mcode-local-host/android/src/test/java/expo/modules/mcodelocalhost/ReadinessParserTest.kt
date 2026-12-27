package expo.modules.mcodelocalhost

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Test
import java.util.Base64

class ReadinessParserTest {
  private fun base64Url(value: String): String =
    Base64.getUrlEncoder().withoutPadding().encodeToString(value.toByteArray(Charsets.UTF_8))

  private fun pairingUrl(
    endpoint: String = "ws://127.0.0.1:43210",
    deviceToken: String = "device-token-123",
    publicKeyB64: String = "B6zyf1Oqkj6lAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
  ): String {
    val offer =
      JSONObject()
        .put("v", 2)
        .put("endpoint", endpoint)
        .put("deviceToken", deviceToken)
        .put("publicKeyB64", publicKeyB64)
        .toString()
    return "orca://pair?code=${base64Url(offer)}"
  }

  private fun readinessJson(pairingUrl: String?): String =
    JSONObject()
      .put("type", "orca_server_ready")
      .put("schemaVersion", 1)
      .put("runtimeId", "runtime-abc")
      .put("endpoint", "ws://127.0.0.1:43210")
      .put("boundEndpoint", "ws://127.0.0.1:43210")
      .put("advertisedEndpoint", "ws://127.0.0.1:43210")
      .put("managedWslCliReconciliation", "settled")
      .put(
        "pairing",
        if (pairingUrl == null) {
          JSONObject().put("available", false).put("reason", "disabled_by_operator")
        } else {
          JSONObject()
            .put("available", true)
            .put("url", pairingUrl)
            .put("endpoint", "ws://127.0.0.1:43210")
            .put("deviceId", "device-id")
            .put("scope", "mobile")
        },
      )
      .put("health", JSONObject().put("buildVersion", "0.0.0-orcad").put("nodeVersion", "24.22.3"))
      .toString()

  @Test
  fun `parses readiness json and extracts pairing credentials from pairing url`() {
    val url = pairingUrl()
    val parsed = OrcadReadinessParser.parseLine(readinessJson(url))
    assertNotNull(parsed)
    parsed!!
    assertEquals("runtime-abc", parsed.runtimeId)
    assertEquals("ws://127.0.0.1:43210", parsed.boundEndpoint)
    assertEquals("0.0.0-orcad", parsed.buildVersion)
    val pairing = parsed.pairing
    assertNotNull(pairing)
    pairing!!
    assertEquals("ws://127.0.0.1:43210", pairing.endpoint)
    assertEquals("device-token-123", pairing.deviceToken)
    assertEquals("B6zyf1Oqkj6lAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA", pairing.publicKeyB64)
    assertEquals("runtime-abc", pairing.runtimeId)
    assertEquals(url, pairing.pairingUrl)
  }

  @Test
  fun `ignores logs and non-ready json lines`() {
    assertNull(OrcadReadinessParser.parseLine("starting orcad..."))
    assertNull(OrcadReadinessParser.parseLine("{\"type\":\"something_else\"}"))
    val withoutPairing = OrcadReadinessParser.parseLine(readinessJson(null))
    assertNotNull(withoutPairing)
    assertNull(withoutPairing!!.pairing)
  }

  @Test
  fun `decodes fragment fallback and rejects malformed pairing urls`() {
    val code = base64Url("""{"endpoint":"ws://127.0.0.1:9","deviceToken":"t","publicKeyB64":"k"}""")
    val decoded = OrcadReadinessParser.decodePairingUrl("orca://pair#$code")
    assertEquals("ws://127.0.0.1:9", decoded.endpoint)
    assertEquals("t", decoded.deviceToken)
    assertEquals("k", decoded.publicKeyB64)

    assertThrows(IllegalArgumentException::class.java) {
      OrcadReadinessParser.decodePairingUrl("https://example.com/pair?code=$code")
    }
    assertThrows(IllegalArgumentException::class.java) {
      OrcadReadinessParser.decodePairingUrl("orca://pair?code=%%%")
    }
    assertThrows(IllegalArgumentException::class.java) {
      OrcadReadinessParser.decodePairingUrl("orca://pair?code=" + base64Url("{\"endpoint\":\"ws://x\"}"))
    }
  }
}
