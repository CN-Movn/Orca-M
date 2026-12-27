package expo.modules.mcodelocalhost

import org.apache.commons.compress.archivers.tar.TarArchiveInputStream
import org.apache.commons.compress.compressors.gzip.GzipCompressorInputStream
import org.json.JSONObject
import java.io.BufferedInputStream
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL

data class AgentReleaseAsset(
  val version: String,
  val filename: String,
  val url: String,
  val sha256: String? = null,
  val sizeBytes: Long? = null,
  val integritySha512: String? = null,
)

interface AgentInstaller {
  fun installOrUpdate(
    rootfs: File,
    abi: String,
    onProgress: (Float) -> Unit = {},
  ): String
}

class AgentInstallers(
  private val cacheDir: File,
  private val downloader: ArtifactDownloader,
  private val textFetcher: HttpTextFetcher,
) {
  fun installerFor(id: LocalHostAgentId): AgentInstaller =
    when (id) {
      LocalHostAgentId.OPENCODE -> OpenCodeInstaller(cacheDir, downloader, textFetcher)
      LocalHostAgentId.CODEX -> CodexInstaller(cacheDir, textFetcher)
      LocalHostAgentId.ANTIGRAVITY -> AntigravityInstaller(cacheDir, downloader, textFetcher)
    }
}

class OpenCodeInstaller(
  private val cacheDir: File,
  private val downloader: ArtifactDownloader,
  private val textFetcher: HttpTextFetcher,
) : AgentInstaller {
  override fun installOrUpdate(
    rootfs: File,
    abi: String,
    onProgress: (Float) -> Unit,
  ): String {
    val assetName = assetNameForAbi(abi)
    val release = fetchLatest(assetName)
    cacheDir.mkdirs()
    val archive = File(cacheDir, "opencode-${release.version}-$assetName")
    val cached =
      archive.isFile && Hashing.sha256Hex(archive) == release.sha256
    if (!cached) {
      archive.delete()
      downloader.download(
        url = release.url,
        destination = archive,
        expectedSha256 = requireNotNull(release.sha256),
        expectedSizeBytes = release.sizeBytes,
        onProgress = { progress -> onProgress(progress * 0.7f) },
      )
    }
    val extraction = File(cacheDir, "opencode-extract-${System.nanoTime()}").apply { mkdirs() }
    try {
      archive.inputStream().use { RuntimeArchive.extractTarGz(it, extraction) }
      val binary =
        extraction.walkTopDown().firstOrNull { it.isFile && it.name == "opencode" }
          ?: throw LocalHostException("agent_archive_invalid", "OpenCode archive did not contain the opencode binary")
      AgentBinaryInstaller.installExecutable(binary, File(rootfs, AgentBinaryPaths.OPENCODE))
      AgentVersionMarkers.write(rootfs, LocalHostAgentId.OPENCODE, release.version)
      onProgress(1f)
      return release.version
    } finally {
      cleanup(extraction)
    }
  }

  private fun fetchLatest(assetName: String): AgentReleaseAsset {
    val body =
      textFetcher.get(
        "https://api.github.com/repos/anomalyco/opencode/releases/latest",
        mapOf(
          "Accept" to "application/vnd.github+json",
          "User-Agent" to HttpArtifactDownloader.USER_AGENT,
        ),
      )
    val root = JSONObject(body)
    val version = root.optString("tag_name", "").trim().removePrefix("v")
    if (version.isEmpty()) throw LocalHostException("agent_release_failed", "OpenCode release has no tag_name")
    val assets = root.optJSONArray("assets")
    val asset =
      (0 until (assets?.length() ?: 0))
        .mapNotNull { assets?.optJSONObject(it) }
        .firstOrNull { it.optString("name") == assetName }
        ?: throw LocalHostException("agent_release_failed", "OpenCode release $version has no $assetName")
    return githubAsset(version, asset, assetName)
  }

  companion object {
    fun assetNameForAbi(abi: String): String =
      when (abi) {
        "arm64-v8a" -> "opencode-linux-arm64-musl.tar.gz"
        "x86_64" -> "opencode-linux-x64-musl.tar.gz"
        else -> throw LocalHostException("unsupported_abi", "Unsupported Android ABI for OpenCode: $abi")
      }

    internal fun parseReleaseJson(
      body: String,
      abi: String,
    ): AgentReleaseAsset {
      val root = JSONObject(body)
      val version = root.optString("tag_name", "").trim().removePrefix("v")
      val assetName = assetNameForAbi(abi)
      val assets = root.optJSONArray("assets")
      val asset =
        (0 until (assets?.length() ?: 0))
          .mapNotNull { assets?.optJSONObject(it) }
          .firstOrNull { it.optString("name") == assetName }
          ?: throw LocalHostException("agent_release_failed", "OpenCode release $version has no $assetName")
      return githubAsset(version, asset, assetName)
    }
  }
}

internal fun githubAsset(
  version: String,
  asset: JSONObject,
  assetName: String,
): AgentReleaseAsset {
  val digest = asset.optString("digest", "").trim()
  if (!digest.startsWith("sha256:") || !Regex("^[0-9a-fA-F]{64}$").matches(digest.removePrefix("sha256:"))) {
    throw LocalHostException("agent_release_failed", "Release asset $assetName is missing a valid SHA-256 digest")
  }
  val url = asset.optString("browser_download_url", "").trim()
  if (!url.startsWith("https://")) {
    throw LocalHostException("agent_release_failed", "Release asset $assetName URL must use HTTPS")
  }
  val size = asset.optLong("size", -1L)
  if (size <= 0L) {
    throw LocalHostException("agent_release_failed", "Release asset $assetName has no positive size")
  }
  return AgentReleaseAsset(
    version = version,
    filename = assetName,
    url = url,
    sha256 = digest.removePrefix("sha256:").lowercase(),
    sizeBytes = size,
  )
}

class CodexInstaller(
  private val cacheDir: File,
  private val textFetcher: HttpTextFetcher,
) : AgentInstaller {
  override fun installOrUpdate(
    rootfs: File,
    abi: String,
    onProgress: (Float) -> Unit,
  ): String {
    val triple = targetTripleForAbi(abi)
    val release = fetchLatest()
    cacheDir.mkdirs()
    val tarball = File(cacheDir, "codex-${release.version}.tgz")
    if (!tarball.isFile || runCatching { verifySha512(tarball, release.integritySha512!!) }.isFailure) {
      tarball.delete()
      downloadRaw(release.url, tarball) { progress -> onProgress(progress * 0.6f) }
      verifySha512(tarball, release.integritySha512!!)
    }
    val binDir = File(rootfs, "usr/local/bin").apply { mkdirs() }
    extractBinaries(tarball, triple, binDir)
    INSTALLED_BINARIES.forEach { name ->
      val binary = File(binDir, name)
      if (!binary.isFile) {
        throw LocalHostException("agent_archive_invalid", "Codex tarball did not provide $name")
      }
      binary.setExecutable(true, false)
      binary.setReadable(true, false)
    }
    AgentVersionMarkers.write(rootfs, LocalHostAgentId.CODEX, release.version)
    onProgress(1f)
    tarball.delete()
    return release.version
  }

  private fun fetchLatest(): AgentReleaseAsset {
    val body =
      textFetcher.get(
        "https://registry.npmjs.org/@openai%2fcodex/latest",
        mapOf(
          "Accept" to "application/json",
          "User-Agent" to HttpArtifactDownloader.USER_AGENT,
        ),
      )
    val root = JSONObject(body)
    val version = root.optString("version", "").trim()
    val dist = root.optJSONObject("dist")
    val tarball = dist?.optString("tarball", "").orEmpty().trim()
    val integrity = dist?.optString("integrity", "").orEmpty().trim()
    if (version.isEmpty() || !tarball.startsWith("https://") || !integrity.startsWith("sha512-")) {
      throw LocalHostException("agent_release_failed", "Codex npm release metadata is incomplete")
    }
    return AgentReleaseAsset(
      version = version,
      filename = "codex-$version.tgz",
      url = tarball,
      integritySha512 = integrity,
    )
  }

  private fun downloadRaw(
    url: String,
    destination: File,
    onProgress: (Float) -> Unit,
  ) {
    destination.parentFile?.mkdirs()
    val partial = File(destination.parentFile, "${destination.name}.partial")
    partial.delete()
    val connection =
      try {
        (URL(url).openConnection() as HttpURLConnection).apply {
          connectTimeout = 20_000
          readTimeout = 120_000
          instanceFollowRedirects = true
          setRequestProperty("User-Agent", HttpArtifactDownloader.USER_AGENT)
        }
      } catch (error: Exception) {
        throw LocalHostException("download_failed", "Unable to open $url", error)
      }
    try {
      val code = connection.responseCode
      if (code !in 200..299) {
        throw LocalHostException("download_failed", "Codex download failed with HTTP $code")
      }
      val total = connection.contentLengthLong
      var done = 0L
      connection.inputStream.use { input ->
        FileOutputStream(partial).buffered().use { output ->
          val buffer = ByteArray(64 * 1024)
          while (true) {
            val count = input.read(buffer)
            if (count < 0) break
            output.write(buffer, 0, count)
            done += count
            if (total > 0) onProgress((done.toDouble() / total).toFloat().coerceIn(0f, 1f))
          }
        }
      }
      if (!partial.renameTo(destination)) {
        partial.copyTo(destination, overwrite = true)
        partial.delete()
      }
    } catch (error: LocalHostException) {
      partial.delete()
      throw error
    } catch (error: Exception) {
      partial.delete()
      throw LocalHostException("download_failed", "Codex download failed: ${error.message}", error)
    } finally {
      connection.disconnect()
    }
  }

  companion object {
    const val CODEX_BINARY = "codex"
    internal val INSTALLED_BINARIES = listOf(CODEX_BINARY, "codex-code-mode-host")

    fun targetTripleForAbi(abi: String): String =
      when (abi) {
        "arm64-v8a" -> "aarch64-unknown-linux-musl"
        "x86_64" -> "x86_64-unknown-linux-musl"
        else -> throw LocalHostException("unsupported_abi", "Unsupported Android ABI for Codex: $abi")
      }

    fun verifySha512(
      file: File,
      expectedIntegrity: String,
    ) {
      val expected = expectedIntegrity.removePrefix("sha512-")
      val actual = Hashing.sha512Base64(file)
      if (actual != expected) {
        throw LocalHostException(
          "checksum_mismatch",
          "SHA-512 mismatch for ${file.name}: expected $expected, got $actual",
        )
      }
    }

    fun extractBinaries(
      tarball: File,
      targetTriple: String,
      binDir: File,
      names: List<String> = INSTALLED_BINARIES,
    ) {
      val prefix = "package/vendor/$targetTriple/"
      val pending = names.toMutableSet()
      val temporaryFiles = mutableMapOf<String, File>()
      binDir.mkdirs()
      GzipCompressorInputStream(BufferedInputStream(tarball.inputStream())).use { gzip ->
        TarArchiveInputStream(gzip).use { tar ->
          var entry = tar.nextEntry
          while (entry != null && pending.isNotEmpty()) {
            val entryName = entry.name
            val matchedName =
              if (entry.isFile && entryName.startsWith(prefix)) {
                pending.firstOrNull { name -> entryName.endsWith("/$name") }
              } else {
                null
              }
            if (matchedName != null) {
              val temp = File(binDir, "$matchedName.new-${System.nanoTime()}")
              FileOutputStream(temp).use { output ->
                tar.copyTo(output)
                output.fd.sync()
              }
              temporaryFiles[matchedName] = temp
              pending.remove(matchedName)
            }
            entry = tar.nextEntry
          }
        }
      }
      try {
        if (pending.isNotEmpty()) {
          throw LocalHostException(
            "agent_archive_invalid",
            "Codex tarball does not contain ${pending.joinToString { "$prefix*/$it" }}",
          )
        }
        for (name in names) {
          val temp = temporaryFiles.getValue(name)
          val destination = File(binDir, name)
          val backup = File(binDir, "$name.rollback")
          backup.delete()
          if (destination.exists() && !destination.renameTo(backup)) {
            throw LocalHostException("agent_install_failed", "Unable to stage previous $name binary")
          }
          if (!temp.renameTo(destination)) {
            if (!destination.exists() && backup.exists()) backup.renameTo(destination)
            throw LocalHostException("agent_install_failed", "Unable to activate $name binary")
          }
          destination.setExecutable(true, false)
          destination.setReadable(true, false)
          backup.delete()
        }
      } finally {
        temporaryFiles.values.forEach { it.delete() }
      }
    }
  }
}

class AntigravityInstaller(
  private val cacheDir: File,
  private val downloader: ArtifactDownloader,
  private val textFetcher: HttpTextFetcher,
) : AgentInstaller {
  override fun installOrUpdate(
    rootfs: File,
    abi: String,
    onProgress: (Float) -> Unit,
  ): String {
    val release = resolveRelease(abi)
    cacheDir.mkdirs()
    val archive = File(cacheDir, "agy-${release.version}-${release.filename}")
    val cached = archive.isFile && release.sha256 != null && Hashing.sha256Hex(archive) == release.sha256
    if (!cached) {
      archive.delete()
      downloader.download(
        url = release.url,
        destination = archive,
        expectedSha256 = requireNotNull(release.sha256),
        expectedSizeBytes = release.sizeBytes,
        onProgress = { progress -> onProgress(progress * 0.7f) },
      )
    }
    val extraction = File(cacheDir, "agy-extract-${System.nanoTime()}").apply { mkdirs() }
    try {
      archive.inputStream().use { RuntimeArchive.extractTarGz(it, extraction) }
      val binary =
        extraction.walkTopDown().firstOrNull {
          it.isFile && (it.name == "agy" || it.name == "antigravity")
        } ?: throw LocalHostException("agent_archive_invalid", "Antigravity archive did not contain an agy binary")
      val binDir = File(rootfs, "usr/local/bin").apply { mkdirs() }
      AgentBinaryInstaller.installExecutable(binary, File(binDir, "agy"))
      writeAliasScript(File(binDir, "antigravity"))
      AgentVersionMarkers.write(rootfs, LocalHostAgentId.ANTIGRAVITY, release.version)
      onProgress(1f)
      return release.version
    } finally {
      cleanup(extraction)
    }
  }

  private fun resolveRelease(abi: String): AgentReleaseAsset {
    val assetName = assetNameForAbi(abi)
    return runCatching {
      val body =
        textFetcher.get(
          "https://api.github.com/repos/google-antigravity/antigravity-cli/releases/latest",
          mapOf(
            "Accept" to "application/vnd.github+json",
            "User-Agent" to HttpArtifactDownloader.USER_AGENT,
          ),
        )
      val root = JSONObject(body)
      val version = root.optString("tag_name", "").trim().removePrefix("v")
      val assets = root.optJSONArray("assets")
      val asset =
        (0 until (assets?.length() ?: 0))
          .mapNotNull { assets?.optJSONObject(it) }
          .firstOrNull { it.optString("name") == assetName }
          ?: throw LocalHostException("agent_release_failed", "Antigravity release has no $assetName")
      githubAsset(version, asset, assetName)
    }.getOrElse {
      pinnedRelease(abi)
    }
  }

  private fun writeAliasScript(alias: File) {
    alias.writeText("#!/bin/sh\nexec /usr/local/bin/agy \"\$@\"\n")
    alias.setExecutable(true, false)
  }

  companion object {
    fun assetNameForAbi(abi: String): String =
      when (abi) {
        "arm64-v8a" -> "agy_cli_linux_arm64.tar.gz"
        "x86_64" -> "agy_cli_linux_x64.tar.gz"
        else -> throw LocalHostException("unsupported_abi", "Unsupported Android ABI for Antigravity: $abi")
      }

    /** Pinned fallback when GitHub's latest-release lookup is rate-limited or offline. */
    fun pinnedRelease(abi: String): AgentReleaseAsset =
      when (abi) {
        "arm64-v8a" ->
          AgentReleaseAsset(
            version = "1.5.27",
            filename = "agy_cli_linux_arm64.tar.gz",
            url = "https://github.com/google-antigravity/antigravity-cli/releases/download/1.5.27/agy_cli_linux_arm64.tar.gz",
            sha256 = "bd48b7c4d813475221540ed0dc6e1b7bdc5403f7a7542dab0a7f420bd44ae54d",
            sizeBytes = 100_618_040L,
          )
        "x86_64" ->
          AgentReleaseAsset(
            version = "1.5.27",
            filename = "agy_cli_linux_x64.tar.gz",
            url = "https://github.com/google-antigravity/antigravity-cli/releases/download/1.5.27/agy_cli_linux_x64.tar.gz",
            sha256 = "7265b9b1ce68fce4e5b29e12bcfbb2c67a04c675d5b1f7698ed6d693e93422d2",
            sizeBytes = 110_165_050L,
          )
        else -> throw LocalHostException("unsupported_abi", "Unsupported Android ABI for Antigravity: $abi")
      }
  }
}

object AgentBinaryInstaller {
  fun installExecutable(
    source: File,
    destination: File,
  ) {
    val parent = destination.parentFile
      ?: throw LocalHostException("agent_install_failed", "Destination has no parent: ${destination.absolutePath}")
    parent.mkdirs()
    val candidate = File(parent, "${destination.name}.new-${System.nanoTime()}")
    val backup = File(parent, "${destination.name}.rollback")
    try {
      source.copyTo(candidate, overwrite = true)
      if (!candidate.setExecutable(true, false) && !candidate.canExecute()) {
        throw LocalHostException("agent_install_failed", "Unable to mark ${destination.name} executable")
      }
      candidate.setReadable(true, false)
      backup.delete()
      if (destination.exists() && !destination.renameTo(backup)) {
        throw LocalHostException("agent_install_failed", "Unable to stage the previous ${destination.name} binary")
      }
      if (!candidate.renameTo(destination)) {
        throw LocalHostException("agent_install_failed", "Unable to activate the verified ${destination.name} binary")
      }
      backup.delete()
    } catch (error: Throwable) {
      candidate.delete()
      if (!destination.exists() && backup.exists()) backup.renameTo(destination)
      throw error
    }
  }
}

private fun cleanup(dir: File) {
  runCatching {
    dir.walkBottomUp().forEach { file -> runCatching { file.delete() } }
  }
}
