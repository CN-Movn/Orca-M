package com.movn.orcam.host

import org.apache.commons.compress.archivers.tar.TarArchiveInputStream
import org.apache.commons.compress.compressors.gzip.GzipCompressorInputStream
import org.json.JSONObject
import java.io.BufferedInputStream
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.zip.ZipInputStream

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

internal fun verifySha512Integrity(
  file: File,
  expectedIntegrity: String,
) {
  val expected = expectedIntegrity.trim().removePrefix("sha512-")
  val actual = Hashing.sha512Base64(file)
  if (actual != expected) {
    throw LocalHostException(
      "checksum_mismatch",
      "SHA-512 mismatch for ${file.name}: expected $expected, got $actual",
    )
  }
}

internal fun downloadAgentArchive(
  url: String,
  destination: File,
  label: String,
  onProgress: (Float) -> Unit,
) {
  destination.parentFile?.mkdirs()
  val partial = File(destination.parentFile, "${destination.name}.partial")
  partial.delete()
  val connection =
    try {
      (URL(url).openConnection() as HttpURLConnection).apply {
        connectTimeout = 20_000
        readTimeout = 180_000
        instanceFollowRedirects = true
        requestMethod = "GET"
        setRequestProperty("User-Agent", HttpArtifactDownloader.USER_AGENT)
      }
    } catch (error: Exception) {
      throw LocalHostException("download_failed", "Unable to open $url", error)
    }
  try {
    val code = connection.responseCode
    if (code !in 200..299) {
      throw LocalHostException("download_failed", "$label download failed with HTTP $code")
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
          InstallProgress.bytes(done, total)
          if (total > 0L) onProgress((done.toDouble() / total).toFloat().coerceIn(0f, 1f))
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
    throw LocalHostException("download_failed", "$label download failed: ${error.message}", error)
  } finally {
    connection.disconnect()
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
    val release = resolveRelease(abi)
    cacheDir.mkdirs()
    val archive = File(cacheDir, "opencode-${release.version}-${release.filename}")
    val cached =
      archive.isFile &&
        when {
          release.sha256 != null -> Hashing.sha256Hex(archive) == release.sha256
          release.integritySha512 != null ->
            runCatching { verifySha512Integrity(archive, release.integritySha512) }.isSuccess
          else -> false
        }
    if (!cached) {
      archive.delete()
      if (release.sha256 != null) {
        downloader.download(
          url = release.url,
          destination = archive,
          expectedSha256 = release.sha256,
          expectedSizeBytes = release.sizeBytes,
          onProgress = { progress -> onProgress(progress * 0.7f) },
        )
      } else {
        downloadAgentArchive(release.url, archive, "OpenCode") { progress ->
          onProgress(progress * 0.7f)
        }
        InstallProgress.phase("verifying")
        verifySha512Integrity(archive, requireNotNull(release.integritySha512))
      }
    }
    val extraction = File(cacheDir, "opencode-extract-${System.nanoTime()}").apply { mkdirs() }
    try {
      InstallProgress.phase("extracting")
      val binary = extractBinary(archive, extraction)
      InstallProgress.phase("activating")
      AgentBinaryInstaller.installExecutable(binary, File(rootfs, AgentBinaryPaths.OPENCODE))
      AgentVersionMarkers.write(rootfs, LocalHostAgentId.OPENCODE, release.version)
      onProgress(1f)
      return release.version
    } finally {
      cleanup(extraction)
    }
  }

  private fun resolveRelease(abi: String): AgentReleaseAsset {
    val githubError: Throwable =
      try {
        return fetchGithubLatest(abi)
      } catch (error: Throwable) {
        error
      }
    return try {
      fetchNpmLatest(abi)
    } catch (fallbackError: Throwable) {
      throw LocalHostException(
        "agent_release_failed",
        "Unable to resolve OpenCode release: ${githubError.message}",
        fallbackError,
      )
    }
  }

  private fun fetchGithubLatest(abi: String): AgentReleaseAsset {
    val assetName = assetNameForAbi(abi)
    val body =
      textFetcher.get(
        "https://api.github.com/repos/anomalyco/opencode/releases/latest",
        mapOf(
          "Accept" to "application/vnd.github+json",
          "User-Agent" to HttpArtifactDownloader.USER_AGENT,
        ),
      )
    return parseReleaseJson(body, abi, assetName)
  }

  private fun fetchNpmLatest(abi: String): AgentReleaseAsset {
    val packageName = npmPackageForAbi(abi)
    val mainBody =
      textFetcher.get(
        "https://registry.npmjs.org/opencode-ai/latest",
        mapOf(
          "Accept" to "application/json",
          "User-Agent" to HttpArtifactDownloader.USER_AGENT,
        ),
      )
    val main = JSONObject(mainBody)
    val version = main.optString("version", "").trim()
    if (version.isEmpty()) {
      throw LocalHostException("agent_release_failed", "OpenCode npm metadata has no version")
    }
    val optional = main.optJSONObject("optionalDependencies")
    val platformVersion =
      optional?.optString(packageName, "").orEmpty().trim().ifEmpty { version }
    val platformBody =
      textFetcher.get(
        "https://registry.npmjs.org/$packageName/$platformVersion",
        mapOf(
          "Accept" to "application/json",
          "User-Agent" to HttpArtifactDownloader.USER_AGENT,
        ),
      )
    return parseNpmReleaseJson(platformBody, version, packageName, platformVersion)
  }

  companion object {
    fun assetNameForAbi(abi: String): String =
      when (abi) {
        "arm64-v8a" -> "opencode-linux-arm64-musl.tar.gz"
        "x86_64" -> "opencode-linux-x64-musl.tar.gz"
        else -> throw LocalHostException("unsupported_abi", "Unsupported Android ABI for OpenCode: $abi")
      }

    fun npmPackageForAbi(abi: String): String =
      when (abi) {
        "arm64-v8a" -> "opencode-linux-arm64-musl"
        "x86_64" -> "opencode-linux-x64-musl"
        else -> throw LocalHostException("unsupported_abi", "Unsupported Android ABI for OpenCode: $abi")
      }

    internal fun parseReleaseJson(
      body: String,
      abi: String,
      assetName: String = assetNameForAbi(abi),
    ): AgentReleaseAsset {
      val root = JSONObject(body)
      val version = root.optString("tag_name", "").trim().removePrefix("v")
      if (version.isEmpty()) {
        throw LocalHostException("agent_release_failed", "OpenCode release has no tag_name")
      }
      val assets = root.optJSONArray("assets")
      val asset =
        (0 until (assets?.length() ?: 0))
          .mapNotNull { assets?.optJSONObject(it) }
          .firstOrNull { it.optString("name") == assetName }
          ?: throw LocalHostException("agent_release_failed", "OpenCode release $version has no $assetName")
      return githubAsset(version, asset, assetName)
    }

    internal fun parseNpmReleaseJson(
      platformBody: String,
      mainVersion: String,
      packageName: String,
      platformVersion: String,
    ): AgentReleaseAsset {
      val root = JSONObject(platformBody)
      val version = root.optString("version", platformVersion).trim().ifEmpty { platformVersion }
      val dist = root.optJSONObject("dist")
      val tarball = dist?.optString("tarball", "").orEmpty().trim()
      val integrity = dist?.optString("integrity", "").orEmpty().trim()
      if (!tarball.startsWith("https://") || !integrity.startsWith("sha512-")) {
        throw LocalHostException(
          "agent_release_failed",
          "OpenCode npm package $packageName@$version is missing a verified tarball",
        )
      }
      val reportedMain = mainVersion.trim()
      if (reportedMain.isNotEmpty() && !version.startsWith(reportedMain)) {
        throw LocalHostException(
          "agent_release_failed",
          "OpenCode npm platform version $version does not match $reportedMain",
        )
      }
      return AgentReleaseAsset(
        version = reportedMain.ifEmpty { version.substringBeforeLast('-') },
        filename = "$packageName-$version.tgz",
        url = tarball,
        integritySha512 = integrity,
      )
    }

    internal fun extractBinary(archive: File, extraction: File): File {
      archive.inputStream().use { RuntimeArchive.extractTarGz(it, extraction) }
      return extraction.walkTopDown().firstOrNull {
        it.isFile && (it.name == "opencode" || it.name == "opencode.exe")
      } ?: throw LocalHostException(
        "agent_archive_invalid",
        "OpenCode archive did not contain the opencode binary",
      )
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

sealed interface CodexReleaseResolution {
  data class Split(
    val version: String,
    val packageName: String,
    val packageVersion: String,
  ) : CodexReleaseResolution

  data class Legacy(
    val version: String,
    val tarballUrl: String,
    val integritySha512: String,
  ) : CodexReleaseResolution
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
    val mainBody =
      textFetcher.get(
        "https://registry.npmjs.org/@openai%2fcodex/latest",
        mapOf(
          "Accept" to "application/json",
          "User-Agent" to HttpArtifactDownloader.USER_AGENT,
        ),
      )
    val resolution = planFromMainMetadata(mainBody, abi)
    val release =
      when (resolution) {
        is CodexReleaseResolution.Split -> {
          val platformBody =
            textFetcher.get(
              "https://registry.npmjs.org/${encodeRegistryPackage(resolution.packageName)}/${resolution.packageVersion}",
              mapOf(
                "Accept" to "application/json",
                "User-Agent" to HttpArtifactDownloader.USER_AGENT,
              ),
            )
          parsePlatformRelease(
            platformBody = platformBody,
            mainVersion = resolution.version,
            packageName = resolution.packageName,
            packageVersion = resolution.packageVersion,
          )
        }

        is CodexReleaseResolution.Legacy -> {
          AgentReleaseAsset(
            version = resolution.version,
            filename = "codex-${resolution.version}.tgz",
            url = resolution.tarballUrl,
            integritySha512 = resolution.integritySha512,
          )
        }
      }

    cacheDir.mkdirs()
    val tarball = File(cacheDir, "codex-${release.version}-${release.filename}")
    if (
      !tarball.isFile ||
        runCatching { verifySha512Integrity(tarball, requireNotNull(release.integritySha512)) }.isFailure
    ) {
      tarball.delete()
      downloadAgentArchive(release.url, tarball, "Codex") { progress ->
        onProgress(progress * 0.6f)
      }
      InstallProgress.phase("verifying")
      verifySha512Integrity(tarball, requireNotNull(release.integritySha512))
    }
    val binDir = File(rootfs, "usr/local/bin").apply { mkdirs() }
    InstallProgress.phase("extracting")
    val staging = File(cacheDir, "bin").apply { mkdirs() }
    extractBinaries(tarball, triple, staging)
    InstallProgress.phase("activating")
    INSTALLED_BINARIES.forEach { name ->
      val binary = File(staging, name)
      if (binary.isFile) {
        AgentBinaryInstaller.installExecutable(binary, File(binDir, name))
      }
    }
    AgentVersionMarkers.write(rootfs, LocalHostAgentId.CODEX, release.version)
    onProgress(1f)
    tarball.delete()
    return release.version
  }

  companion object {
    const val CODEX_BINARY = "codex"
    internal val INSTALLED_BINARIES = listOf(CODEX_BINARY, "codex-code-mode-host")
    private val OPTIONAL_BINARIES = setOf("codex-code-mode-host")
    private const val CODEX_REGISTRY = "https://registry.npmjs.org/@openai%2fcodex"

    fun targetTripleForAbi(abi: String): String =
      when (abi) {
        "arm64-v8a" -> "aarch64-unknown-linux-musl"
        "x86_64" -> "x86_64-unknown-linux-musl"
        else -> throw LocalHostException("unsupported_abi", "Unsupported Android ABI for Codex: $abi")
      }

    fun platformPackageKeyForAbi(abi: String): String =
      when (abi) {
        "arm64-v8a" -> "@openai/codex-linux-arm64"
        "x86_64" -> "@openai/codex-linux-x64"
        else -> throw LocalHostException("unsupported_abi", "Unsupported Android ABI for Codex: $abi")
      }

    internal fun planFromMainMetadata(
      mainBody: String,
      abi: String,
    ): CodexReleaseResolution {
      val root = JSONObject(mainBody)
      val version = root.optString("version", "").trim()
      if (version.isEmpty()) {
        throw LocalHostException("agent_release_failed", "Codex npm release has no version")
      }
      val platformKey = platformPackageKeyForAbi(abi)
      val optional = root.optJSONObject("optionalDependencies")
      val spec = optional?.optString(platformKey, "")?.trim().orEmpty()
      if (spec.isNotEmpty()) {
        val (packageName, packageVersion) = parseNpmAliasSpec(platformKey, spec)
        if (packageVersion.isNotEmpty()) {
          return CodexReleaseResolution.Split(version, packageName, packageVersion)
        }
      }
      val dist = root.optJSONObject("dist")
      val tarball = dist?.optString("tarball", "")?.trim().orEmpty()
      val integrity = dist?.optString("integrity", "")?.trim().orEmpty()
      if (!tarball.startsWith("https://") || !integrity.startsWith("sha512-")) {
        throw LocalHostException(
          "agent_release_failed",
          "Codex npm release $version has neither a platform package nor a verified tarball",
        )
      }
      return CodexReleaseResolution.Legacy(version, tarball, integrity)
    }

    internal fun parseNpmAliasSpec(
      platformKey: String,
      spec: String,
    ): Pair<String, String> {
      val normalized = spec.trim().removePrefix("npm:")
      val at = normalized.lastIndexOf('@')
      if (at > 0) {
        val name = normalized.substring(0, at)
        val version = normalized.substring(at + 1).trimStart('^', '~')
        if (name.isNotEmpty() && version.isNotEmpty()) {
          return name to version
        }
      }
      return platformKey to normalized.trimStart('^', '~')
    }

    internal fun parsePlatformRelease(
      platformBody: String,
      mainVersion: String,
      packageName: String,
      packageVersion: String,
    ): AgentReleaseAsset {
      val root = JSONObject(platformBody)
      val version = root.optString("version", packageVersion).trim().ifEmpty { packageVersion }
      val dist = root.optJSONObject("dist")
      val tarball = dist?.optString("tarball", "").orEmpty().trim()
      val integrity = dist?.optString("integrity", "").orEmpty().trim()
      if (!tarball.startsWith("https://") || !integrity.startsWith("sha512-")) {
        throw LocalHostException(
          "agent_release_failed",
          "Codex platform package $packageName@$version is missing a verified tarball",
        )
      }
      return AgentReleaseAsset(
        version = mainVersion,
        filename = "codex-$version.tgz",
        url = tarball,
        integritySha512 = integrity,
      )
    }

    internal fun encodeRegistryPackage(packageName: String): String =
      packageName.replace("/", "%2f")

    fun verifySha512(
      file: File,
      expectedIntegrity: String,
    ) = verifySha512Integrity(file, expectedIntegrity)

    fun extractBinaries(
      tarball: File,
      targetTriple: String,
      binDir: File,
      names: List<String> = INSTALLED_BINARIES,
    ) {
      val prefix = "package/vendor/$targetTriple/"
      val required = names.filter { it !in OPTIONAL_BINARIES }.toMutableSet()
      val optional = names.filter { it in OPTIONAL_BINARIES }.toMutableSet()
      val temporaryFiles = mutableMapOf<String, File>()
      binDir.mkdirs()
      GzipCompressorInputStream(BufferedInputStream(tarball.inputStream())).use { gzip ->
        TarArchiveInputStream(gzip).use { tar ->
          var entry = tar.nextEntry
          while (entry != null && (required.isNotEmpty() || optional.isNotEmpty())) {
            val entryName = entry.name
            val matchedName =
              if (entry.isFile && entryName.startsWith(prefix)) {
                val pending = required + optional
                pending.firstOrNull { name -> matchesCodexBinary(entryName, prefix, name) }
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
              required.remove(matchedName)
              optional.remove(matchedName)
            }
            entry = tar.nextEntry
          }
        }
      }
      try {
        if (required.isNotEmpty()) {
          throw LocalHostException(
            "agent_archive_invalid",
            "Codex archive does not contain ${required.joinToString { "package/vendor/$targetTriple/**/$it" }}",
          )
        }
        val stagedNames = names.filter { temporaryFiles.containsKey(it) }
        for (name in stagedNames) {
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

    private fun matchesCodexBinary(
      entryName: String,
      prefix: String,
      name: String,
    ): Boolean {
      if (!entryName.startsWith(prefix)) return false
      val rest = entryName.removePrefix(prefix)
      return rest == name ||
        rest == "bin/$name" ||
        (rest.count { it == '/' } == 1 && rest.endsWith("/$name"))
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
      InstallProgress.phase("extracting")
      val binary = extractBinary(archive, extraction)
      val binDir = File(rootfs, "usr/local/bin").apply { mkdirs() }
      InstallProgress.phase("activating")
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
      parseReleaseJson(body, abi, assetName)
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

    internal fun parseReleaseJson(
      body: String,
      abi: String,
      assetName: String = assetNameForAbi(abi),
    ): AgentReleaseAsset {
      val root = JSONObject(body)
      val version = root.optString("tag_name", "").trim().removePrefix("v")
      if (version.isEmpty()) {
        throw LocalHostException("agent_release_failed", "Antigravity release has no tag_name")
      }
      val assets = root.optJSONArray("assets")
      val asset =
        (0 until (assets?.length() ?: 0))
          .mapNotNull { assets?.optJSONObject(it) }
          .firstOrNull { it.optString("name") == assetName }
          ?: throw LocalHostException("agent_release_failed", "Antigravity release $version has no $assetName")
      return githubAsset(version, asset, assetName)
    }

    internal fun extractBinary(archive: File, extraction: File): File {
      archive.inputStream().use { RuntimeArchive.extractTarGz(it, extraction) }
      return extraction.walkTopDown().firstOrNull {
        it.isFile && (it.name == "agy" || it.name == "antigravity")
      } ?: throw LocalHostException("agent_archive_invalid", "Antigravity archive did not contain an agy binary")
    }

    /** Pinned fallback when GitHub's latest-release lookup is rate-limited or offline. */
    fun pinnedRelease(abi: String): AgentReleaseAsset =
      when (abi) {
        "arm64-v8a" ->
          AgentReleaseAsset(
            version = "1.6.4",
            filename = "agy_cli_linux_arm64.tar.gz",
            url = "https://github.com/google-antigravity/antigravity-cli/releases/download/1.6.4/agy_cli_linux_arm64.tar.gz",
            sha256 = "eeade1b2b4f13bb950c1eceea202ba3ed3476ddc09a356ee442c711293361564",
            sizeBytes = 122_308_845L,
          )
        "x86_64" ->
          AgentReleaseAsset(
            version = "1.6.4",
            filename = "agy_cli_linux_x64.tar.gz",
            url = "https://github.com/google-antigravity/antigravity-cli/releases/download/1.6.4/agy_cli_linux_x64.tar.gz",
            sha256 = "67034c90fbd89a50bf474a1031c2aef8a4af9233ee9bab085a103636cd417ff0",
            sizeBytes = 133_361_554L,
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
