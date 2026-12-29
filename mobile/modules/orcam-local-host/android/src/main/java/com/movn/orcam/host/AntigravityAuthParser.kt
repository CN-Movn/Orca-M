package com.movn.orcam.host

/** Pure parsing of the official agy sign-in TUI transcript (ported from the MCode fallback). */
object AntigravityAuthParser {
  private val ANSI = Regex("\\u001B\\[[;?\\d]*[ -/]*[@-~]|\\u001B\\][^\\u0007]*\\u0007|\\u001B[=>][\\d;]*[a-zA-Z]?")
  private const val OAUTH_PREFIX = "https://accounts.google.com/o/oauth2/auth?"
  private val URL_CONTINUATION = Regex("^[A-Za-z0-9._~:/?#\\[\\]@!$&'()*+,;=%-]+$")
  private const val LOGIN_MENU_MARKER = "Select login method"
  private val CODE_PROMPT_MARKERS =
    listOf(
      "paste the authorization code below",
      "paste it below",
      "authorization code...",
    )
  private val FAILURE_MARKERS =
    listOf(
      "token exchange failed",
      "Invalid state parameter",
      "no authorization code received",
      "authorization code cannot be empty",
      "Failed to sign in",
    )
  private val SIGNED_IN_MARKERS =
    listOf(
      "Successfully signed in",
      "You are signed in",
      "Signed in as",
    )
  private val QUERY_MARKERS =
    listOf(
      "state=",
      "code_challenge",
      "client_id=",
      "redirect_uri=",
      "response_type=",
      "access_type=",
      "scope=",
      "%2F",
    )
  private const val MAX_REDACTIONS = 16
  private const val REDACTED_URL = "<oauth url redacted>"

  fun stripAnsi(raw: String): String = ANSI.replace(raw, "")

  fun isLoginMenuVisible(clean: String): Boolean = clean.contains(LOGIN_MENU_MARKER, ignoreCase = true)

  fun isAwaitingCode(clean: String): Boolean =
    CODE_PROMPT_MARKERS.any { clean.contains(it, ignoreCase = true) }

  fun isFailure(clean: String): Boolean = FAILURE_MARKERS.any { clean.contains(it, ignoreCase = true) }

  fun isSignedIn(clean: String): Boolean = SIGNED_IN_MARKERS.any { clean.contains(it, ignoreCase = true) }

  fun isLocalBrowserMode(clean: String): Boolean =
    clean.contains("local chrome mode", ignoreCase = true)

  fun findOAuthUrl(clean: String): String? = lastBlock(clean.lines())?.url

  fun redact(clean: String): String {
    val lines = clean.lines().toMutableList()
    var guard = 0
    while (guard++ < MAX_REDACTIONS) {
      val block = lastBlock(lines) ?: break
      val head = lines[block.first]
      lines[block.first] = head.take(head.indexOf(OAUTH_PREFIX)) + REDACTED_URL
      for (index in block.first + 1..block.last) lines[index] = ""
    }
    return lines.joinToString("\n") { line ->
      if (QUERY_MARKERS.any { marker -> line.contains(marker, ignoreCase = true) }) REDACTED_URL else line
    }
  }

  private data class UrlBlock(val first: Int, val last: Int, val url: String)

  private fun lastBlock(lines: List<String>): UrlBlock? {
    for (index in lines.indices.reversed()) {
      val start = lines[index].indexOf(OAUTH_PREFIX)
      if (start < 0) continue
      val head = lines[index].substring(start).trim()
      if (head.contains(' ')) {
        val single = head.substringBefore(' ')
        return single.takeIf { it.length > OAUTH_PREFIX.length }?.let { UrlBlock(index, index, it) }
      }
      val builder = StringBuilder(head)
      var last = index
      for (next in index + 1 until lines.size) {
        val candidate = lines[next].trim()
        if (candidate.isEmpty() || !URL_CONTINUATION.matches(candidate)) break
        builder.append(candidate)
        last = next
      }
      return builder.toString().takeIf { it.length > OAUTH_PREFIX.length }?.let { UrlBlock(index, last, it) }
    }
    return null
  }
}
