package com.movn.orcam.host

import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL

interface ArtifactDownloader {
  fun download(
    url: String,
    destination: File,
    expectedSha256: String,
    expectedSizeBytes: Long?,
    onProgress: (Float) -> Unit,
  )

  fun download(
    url: String,
    destination: File,
    expectedSha256: String,
    expectedSizeBytes: Long?,
    headers: Map<String, String>,
    onProgress: (Float) -> Unit,
  ) {
    require(headers.isEmpty()) { "This downloader does not support request headers" }
    download(url, destination, expectedSha256, expectedSizeBytes, onProgress)
  }
}

fun interface HttpTextFetcher {
  fun get(
    url: String,
    headers: Map<String, String>,
  ): String
}

class HttpArtifactDownloader(
  private val connectTimeoutMillis: Int = 20_000,
  private val readTimeoutMillis: Int = 120_000,
) : ArtifactDownloader {
  override fun download(
    url: String,
    destination: File,
    expectedSha256: String,
    expectedSizeBytes: Long?,
    onProgress: (Float) -> Unit,
  ) = download(url, destination, expectedSha256, expectedSizeBytes, emptyMap(), onProgress)

  override fun download(
    url: String,
    destination: File,
    expectedSha256: String,
    expectedSizeBytes: Long?,
    headers: Map<String, String>,
    onProgress: (Float) -> Unit,
  ) {
    destination.parentFile?.mkdirs()
    val partial = File(destination.parentFile, "${destination.name}.partial")
    partial.delete()
    val connection =
      try {
        (URL(url).openConnection() as HttpURLConnection).apply {
          connectTimeout = connectTimeoutMillis
          readTimeout = readTimeoutMillis
          instanceFollowRedirects = true
          requestMethod = "GET"
          setRequestProperty("User-Agent", USER_AGENT)
          headers.forEach { (name, value) -> setRequestProperty(name, value) }
        }
      } catch (error: Exception) {
        throw LocalHostException("download_failed", "Unable to open download URL $url", error)
      }
    try {
      val responseCode = connection.responseCode
      if (responseCode !in 200..299) {
        throw LocalHostException("download_failed", "Download failed with HTTP $responseCode for $url")
      }
      val announced = connection.contentLengthLong
      if (expectedSizeBytes != null) {
        if (announced > 0L && announced != expectedSizeBytes) {
          throw LocalHostException(
            "download_failed",
            "Download size mismatch for ${destination.name}: expected $expectedSizeBytes, server announced $announced",
          )
        }
      }
      var downloaded = 0L
      connection.inputStream.use { input ->
        FileOutputStream(partial).buffered().use { output ->
          val buffer = ByteArray(64 * 1024)
          while (true) {
            val count = input.read(buffer)
            if (count < 0) break
            output.write(buffer, 0, count)
            downloaded += count
            InstallProgress.bytes(downloaded, announced.takeIf { it > 0 } ?: expectedSizeBytes ?: 0L)
            expectedSizeBytes?.let { total ->
              if (total > 0) onProgress((downloaded.toDouble() / total).toFloat().coerceIn(0f, 1f))
            }
          }
        }
      }
      InstallProgress.phase("verifying")
      Hashing.verifySha256(partial, expectedSha256, expectedSizeBytes)
      if (!partial.renameTo(destination)) {
        partial.copyTo(destination, overwrite = true)
        partial.delete()
      }
      onProgress(1f)
    } catch (error: java.util.concurrent.CancellationException) {
      partial.delete()
      throw error
    } catch (error: LocalHostException) {
      partial.delete()
      throw error
    } catch (error: Exception) {
      partial.delete()
      throw LocalHostException("download_failed", "Download failed for $url: ${error.message}", error)
    } finally {
      connection.disconnect()
    }
  }

  companion object {
    const val USER_AGENT = "OrcaM-LocalHost"
  }
}

class HttpTextFetcherImpl(
  private val connectTimeoutMillis: Int = 20_000,
  private val readTimeoutMillis: Int = 30_000,
) : HttpTextFetcher {
  override fun get(
    url: String,
    headers: Map<String, String>,
  ): String {
    val connection =
      try {
        (URL(url).openConnection() as HttpURLConnection).apply {
          connectTimeout = connectTimeoutMillis
          readTimeout = readTimeoutMillis
          instanceFollowRedirects = true
          requestMethod = "GET"
          setRequestProperty("User-Agent", HttpArtifactDownloader.USER_AGENT)
          headers.forEach { (name, value) -> setRequestProperty(name, value) }
        }
      } catch (error: Exception) {
        throw LocalHostException("network_error", "Unable to open $url", error)
      }
    try {
      val responseCode = connection.responseCode
      if (responseCode !in 200..299) {
        throw LocalHostException("network_error", "Request failed with HTTP $responseCode for $url")
      }
      return connection.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() }
    } catch (error: LocalHostException) {
      throw error
    } catch (error: Exception) {
      throw LocalHostException("network_error", "Request failed for $url: ${error.message}", error)
    } finally {
      connection.disconnect()
    }
  }
}

fun interface ReleaseRedirectResolver {
  fun latestTag(): String
}

class HttpReleaseRedirectResolver : ReleaseRedirectResolver {
  override fun latestTag(): String {
    for (method in listOf("HEAD", "GET")) {
      val connection = URL("$RELEASES/latest").openConnection() as HttpURLConnection
      try {
        connection.instanceFollowRedirects = false
        connection.connectTimeout = 15_000
        connection.readTimeout = 15_000
        connection.requestMethod = method
        connection.setRequestProperty("User-Agent", HttpArtifactDownloader.USER_AGENT)
        if (method == "GET") connection.setRequestProperty("Range", "bytes=0-0")
        val status = connection.responseCode
        if (method == "HEAD" && status in listOf(403, 405)) continue
        return parseRedirect(status, connection.getHeaderField("Location"))
      } finally {
        connection.disconnect()
      }
    }
    error("Missing OpenCode release redirect")
  }

  companion object {
    internal const val RELEASES = "https://github.com/anomalyco/opencode/releases"

    internal fun parseRedirect(status: Int, location: String?): String {
      val target = location?.let { URL(URL("$RELEASES/latest"), it).toExternalForm() }.orEmpty()
      val tag = target.removePrefix("$RELEASES/tag/")
      if (status !in listOf(301, 302, 303, 307, 308) || !Regex("v?[0-9]+[.][0-9]+[.][0-9]+").matches(tag)) {
        throw LocalHostException("agent_release_failed", "Invalid OpenCode redirect (HTTP $status)")
      }
      return tag
    }
  }
}
