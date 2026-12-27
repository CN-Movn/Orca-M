package expo.modules.mcodelocalhost

import org.json.JSONObject
import java.net.URI
import java.util.Base64

data class PairingOfferCredentials(
  val endpoint: String,
  val deviceToken: String,
  val publicKeyB64: String,
)

data class OrcadReadiness(
  val runtimeId: String,
  val boundEndpoint: String?,
  val pairing: PairingSnapshot?,
  val buildVersion: String?,
)

/**
 * Parses the one-line readiness JSON printed by orcad --json and the mobile pairing deep link
 * (orca://pair?code=<base64url json offer>) inside pairing.url.
 */
object OrcadReadinessParser {
  private const val READY_TYPE = "orca_server_ready"

  fun parseLine(line: String): OrcadReadiness? {
    val trimmed = line.trim()
    if (!trimmed.startsWith("{")) return null
    val root = runCatching { JSONObject(trimmed) }.getOrNull() ?: return null
    if (root.optString("type") != READY_TYPE) return null
    val runtimeId = root.optString("runtimeId", "").trim()
    if (runtimeId.isEmpty()) {
      throw IllegalArgumentException("orcad readiness JSON is missing runtimeId")
    }
    val boundEndpoint =
      root.optString("boundEndpoint", "").trim().takeIf { it.isNotEmpty() }
        ?: root.optString("endpoint", "").trim().takeIf { it.isNotEmpty() }
    val pairing =
      parsePairing(root.optJSONObject("pairing"), runtimeId)
    val health = root.optJSONObject("health")
    val buildVersion =
      health?.optString("buildVersion", "")?.trim()?.takeIf { it.isNotEmpty() }
    return OrcadReadiness(
      runtimeId = runtimeId,
      boundEndpoint = boundEndpoint,
      pairing = pairing,
      buildVersion = buildVersion,
    )
  }

  private fun parsePairing(
    pairingObject: JSONObject?,
    runtimeId: String,
  ): PairingSnapshot? {
    if (pairingObject == null) return null
    if (!pairingObject.optBoolean("available", false)) return null
    val pairingUrl = pairingObject.optString("url", "").trim()
    if (pairingUrl.isEmpty()) return null
    val offer = decodePairingUrl(pairingUrl)
    val readinessEndpoint = pairingObject.optString("endpoint", "").trim()
    return PairingSnapshot(
      endpoint = offer.endpoint.ifEmpty { readinessEndpoint },
      deviceToken = offer.deviceToken,
      publicKeyB64 = offer.publicKeyB64,
      runtimeId = runtimeId,
      pairingUrl = pairingUrl,
    )
  }

  fun decodePairingUrl(url: String): PairingOfferCredentials {
    val code = extractPairingCode(url)
      ?: throw IllegalArgumentException("Invalid pairing URL: expected orca://pair?code=...")
    val json = decodeBase64UrlUtf8(code)
    val offer =
      try {
        JSONObject(json)
      } catch (error: Exception) {
        throw IllegalArgumentException("Invalid pairing URL: code is not a JSON offer", error)
      }
    val endpoint = offer.optString("endpoint", "").trim()
    val deviceToken = offer.optString("deviceToken", "").trim()
    val publicKeyB64 = offer.optString("publicKeyB64", "").trim()
    require(endpoint.isNotEmpty()) { "Pairing offer is missing endpoint" }
    require(deviceToken.isNotEmpty()) { "Pairing offer is missing deviceToken" }
    require(publicKeyB64.isNotEmpty()) { "Pairing offer is missing publicKeyB64" }
    return PairingOfferCredentials(
      endpoint = endpoint,
      deviceToken = deviceToken,
      publicKeyB64 = publicKeyB64,
    )
  }

  private fun extractPairingCode(url: String): String? {
    val uri =
      try {
        URI(url)
      } catch (_: Exception) {
        return null
      }
    if (!uri.scheme.equals("orca", ignoreCase = true)) return null
    if (!uri.authority.equals("pair", ignoreCase = true)) return null
    val path = uri.path.orEmpty()
    if (path.isNotEmpty() && path != "/") return null
    val rawQuery = uri.rawQuery
    if (rawQuery != null) {
      for (part in rawQuery.split('&')) {
        val separator = part.indexOf('=')
        if (separator > 0 && part.substring(0, separator) == "code") {
          val raw = part.substring(separator + 1)
          if (raw.isNotEmpty()) return raw
        }
      }
    }
    val fragment = uri.rawFragment
    if (!fragment.isNullOrEmpty()) return fragment
    return null
  }

  private fun decodeBase64UrlUtf8(code: String): String {
    val base64 =
      code.replace('-', '+').replace('_', '/').trimEnd('=')
    if (base64.length % 4 == 1) {
      throw IllegalArgumentException("Invalid pairing URL: malformed base64 code")
    }
    val padded = base64.padEnd((base64.length + 3) / 4 * 4, '=')
    return try {
      String(Base64.getDecoder().decode(padded), Charsets.UTF_8)
    } catch (error: Exception) {
      throw IllegalArgumentException("Invalid pairing URL: malformed base64 code", error)
    }
  }
}
