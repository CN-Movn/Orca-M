package com.movn.orcam.host

import java.io.File
import java.io.FileOutputStream
import java.io.InputStream
import java.security.MessageDigest

interface AssetSource {
  fun exists(path: String): Boolean

  fun open(path: String): InputStream
}

class AndroidAssetSource(
  private val assets: android.content.res.AssetManager,
) : AssetSource {
  override fun exists(path: String): Boolean =
    runCatching {
      assets.open(path).close()
      true
    }.getOrDefault(false)

  override fun open(path: String): InputStream = assets.open(path)
}

object OfflineAssetPaths {
  const val ROOT = "orcam-offline"
  const val ORCAD_MANIFEST = "$ROOT/orcad-artifact-manifest.json"
  const val ROOTFS_MANIFEST = "$ROOT/debian-rootfs-manifest.json"
  const val ASSET_URL_PREFIX = "asset://$ROOT/"

  fun file(name: String): String {
    require(isSafeBareFilename(name)) { "Offline asset name must be a bare filename: $name" }
    return "$ROOT/$name"
  }

  fun isAssetUrl(url: String): Boolean = url.startsWith(ASSET_URL_PREFIX)

  fun assetPathForUrl(url: String): String? {
    if (!isAssetUrl(url)) return null
    val name = url.removePrefix(ASSET_URL_PREFIX)
    if (!isSafeBareFilename(name)) return null
    return "$ROOT/$name"
  }

  fun isSafeBareFilename(name: String): Boolean =
    name.isNotEmpty() &&
      name != "." &&
      name != ".." &&
      !name.contains('/') &&
      !name.contains('\\')
}

class OfflineAssets(
  private val source: AssetSource,
) {
  fun readText(path: String): String? {
    if (!source.exists(path)) return null
    return source.open(path).bufferedReader(Charsets.UTF_8).use { it.readText() }
  }

  /**
   * Streams an embedded asset to [destination] while enforcing the expected size and SHA-256.
   * Returns false when the asset is not bundled so callers can fall back to online installation.
   */
  fun materialize(
    assetPath: String,
    destination: File,
    expectedSha256: String,
    expectedSizeBytes: Long?,
    onProgress: (Float) -> Unit = {},
  ): Boolean {
    if (!source.exists(assetPath)) return false
    destination.parentFile?.mkdirs()
    val partial = File(destination.parentFile, "${destination.name}.partial")
    partial.delete()
    try {
      val digest = MessageDigest.getInstance("SHA-256")
      var copied = 0L
      source.open(assetPath).use { input ->
        FileOutputStream(partial).buffered().use { output ->
          val buffer = ByteArray(DEFAULT_BUFFER_SIZE)
          while (true) {
            val count = input.read(buffer)
            if (count < 0) break
            output.write(buffer, 0, count)
            digest.update(buffer, 0, count)
            copied += count
            if (expectedSizeBytes != null && expectedSizeBytes > 0L) {
              if (copied > expectedSizeBytes) {
                throw LocalHostException(
                  "checksum_mismatch",
                  "Size mismatch for $assetPath: expected $expectedSizeBytes bytes, got more",
                )
              }
              onProgress((copied.toDouble() / expectedSizeBytes).toFloat().coerceIn(0f, 1f))
            }
          }
        }
      }
      if (expectedSizeBytes != null && copied != expectedSizeBytes) {
        throw LocalHostException(
          "checksum_mismatch",
          "Size mismatch for $assetPath: expected $expectedSizeBytes bytes, got $copied",
        )
      }
      val actual = digest.digest().joinToString("") { "%02x".format(it) }
      if (!actual.equals(expectedSha256, ignoreCase = true)) {
        throw LocalHostException(
          "checksum_mismatch",
          "SHA-256 mismatch for $assetPath: expected $expectedSha256, got $actual",
        )
      }
      if (!partial.renameTo(destination)) {
        partial.copyTo(destination, overwrite = true)
        partial.delete()
      }
      onProgress(1f)
      return true
    } catch (error: LocalHostException) {
      partial.delete()
      throw error
    } catch (error: Exception) {
      partial.delete()
      throw LocalHostException(
        "offline_asset_failed",
        "Unable to read embedded asset $assetPath: ${error.message}",
        error,
      )
    }
  }
}

class OfflineArtifactDownloader(
  private val assets: OfflineAssets,
  private val fallback: ArtifactDownloader,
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
    if (OfflineAssetPaths.isAssetUrl(url)) {
      require(headers.isEmpty()) { "Embedded asset downloads do not accept request headers" }
      val assetPath =
        OfflineAssetPaths.assetPathForUrl(url)
          ?: throw LocalHostException("download_failed", "Invalid embedded asset URL: $url")
      val materialized = assets.materialize(assetPath, destination, expectedSha256, expectedSizeBytes, onProgress)
      if (!materialized) {
        throw LocalHostException("offline_asset_missing", "Embedded offline asset is missing: $assetPath")
      }
      return
    }
    fallback.download(url, destination, expectedSha256, expectedSizeBytes, headers, onProgress)
  }
}

object OrcadManifestLoader {
  fun load(
    storageManifest: File,
    assets: OfflineAssets,
  ): OrcadArtifactManifest {
    val json =
      when {
        storageManifest.isFile -> storageManifest.readText()
        else ->
          assets.readText(StoragePaths.MANIFEST_FILE_NAME)
            ?: assets.readText(OfflineAssetPaths.ORCAD_MANIFEST)
            ?: throw LocalHostException(
              "manifest_missing",
              "orcad-artifact-manifest.json is missing from app assets " +
                "(${StoragePaths.MANIFEST_FILE_NAME}, ${OfflineAssetPaths.ORCAD_MANIFEST}) and " +
                storageManifest.absolutePath,
            )
      }
    return try {
      OrcadArtifactManifestParser.parse(json)
    } catch (error: Exception) {
      throw LocalHostException("manifest_invalid", error.message ?: "Invalid orcad-artifact-manifest.json", error)
    }
  }
}
