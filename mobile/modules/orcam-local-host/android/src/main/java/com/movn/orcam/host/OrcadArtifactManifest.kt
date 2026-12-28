package com.movn.orcam.host

import org.json.JSONObject

data class OrcadTargetAsset(
  val filename: String,
  val sha256: String,
  val sizeBytes: Long,
  val unpackedBytes: Long,
  val minGlibc: String,
  val downloadUrl: String,
)

data class OrcadArtifactManifest(
  val schemaVersion: Int,
  val orcaCommit: String,
  val nodeVersion: String,
  val targets: Map<String, OrcadTargetAsset>,
) {
  fun targetForAbi(abi: String): OrcadTargetAsset =
    requireNotNull(targets[OrcadArtifactManifestParser.targetKeyForAbi(abi)]) {
      "orcad-artifact-manifest.json has no target for Android ABI $abi"
    }
}

object OrcadArtifactManifestParser {
  const val TARGET_ARM64 = "linux-arm64-glibc"
  const val TARGET_X64 = "linux-x64-glibc"

  private val SHA256 = Regex("^[0-9a-fA-F]{64}$")
  private val TARGET_KEYS = setOf(TARGET_ARM64, TARGET_X64)

  fun targetKeyForAbi(abi: String): String =
    when (abi) {
      "arm64-v8a" -> TARGET_ARM64
      "x86_64" -> TARGET_X64
      else -> throw IllegalArgumentException("Unsupported Android ABI: $abi")
    }

  fun parse(json: String): OrcadArtifactManifest {
    val root =
      try {
        JSONObject(json)
      } catch (error: Exception) {
        throw IllegalArgumentException("orcad-artifact-manifest.json is not valid JSON", error)
      }
    val schemaVersion = root.optInt("schemaVersion", -1)
    require(schemaVersion == 1) { "Unsupported orcad artifact manifest schemaVersion: $schemaVersion" }
    val orcaCommit = requireNonBlank(root, "orcaCommit")
    val nodeVersion = requireNonBlank(root, "nodeVersion")
    val targetsObject =
      root.optJSONObject("targets") ?: throw IllegalArgumentException("Manifest is missing targets")
    val targets = linkedMapOf<String, OrcadTargetAsset>()
    for (key in targetsObject.keys()) {
      require(key in TARGET_KEYS) { "Unknown manifest target: $key" }
      val target = targetsObject.getJSONObject(key)
      targets[key] = parseTarget(key, target)
    }
    require(targets.keys.containsAll(TARGET_KEYS)) {
      "Manifest must contain both $TARGET_ARM64 and $TARGET_X64 targets"
    }
    return OrcadArtifactManifest(
      schemaVersion = schemaVersion,
      orcaCommit = orcaCommit,
      nodeVersion = nodeVersion,
      targets = targets,
    )
  }

  private fun parseTarget(
    key: String,
    target: JSONObject,
  ): OrcadTargetAsset {
    val filename = requireNonBlank(target, "filename")
    require(!filename.contains('/') && !filename.contains('\\') && filename != ".." && filename != ".") {
      "Manifest filename for $key must be a bare name"
    }
    val sha256 = requireNonBlank(target, "sha256")
    require(SHA256.matches(sha256)) { "Manifest sha256 for $key is not a 64-character hex digest" }
    val sizeBytes = positiveLong(target, "sizeBytes", key)
    val unpackedBytes = positiveLong(target, "unpackedBytes", key)
    val minGlibc = requireNonBlank(target, "minGlibc")
    val downloadUrl = requireNonBlank(target, "downloadUrl")
    if (OfflineAssetPaths.isAssetUrl(downloadUrl)) {
      val assetName = downloadUrl.removePrefix(OfflineAssetPaths.ASSET_URL_PREFIX)
      require(OfflineAssetPaths.isSafeBareFilename(assetName)) {
        "Manifest offline downloadUrl for $key must name a bare asset file"
      }
      require(assetName == filename) {
        "Manifest offline downloadUrl for $key must match filename $filename"
      }
    } else {
      require(downloadUrl.startsWith("https://")) {
        "Manifest downloadUrl for $key must use HTTPS or ${OfflineAssetPaths.ASSET_URL_PREFIX}"
      }
    }
    return OrcadTargetAsset(
      filename = filename,
      sha256 = sha256.lowercase(),
      sizeBytes = sizeBytes,
      unpackedBytes = unpackedBytes,
      minGlibc = minGlibc,
      downloadUrl = downloadUrl,
    )
  }

  private fun requireNonBlank(
    objectValue: JSONObject,
    field: String,
  ): String {
    val value = objectValue.optString(field, "").trim()
    require(value.isNotEmpty()) { "Manifest field $field is missing or blank" }
    return value
  }

  private fun positiveLong(
    objectValue: JSONObject,
    field: String,
    targetKey: String,
  ): Long {
    val value =
      when {
        objectValue.has(field) -> objectValue.optLong(field, -1L)
        else -> -1L
      }
    require(value > 0L) { "Manifest $targetKey.$field must be a positive integer" }
    return value
  }
}
