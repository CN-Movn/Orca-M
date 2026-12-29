package com.movn.orcam.host

import org.json.JSONObject

data class OfflineRootfsAsset(
  val abi: String,
  val baseFilename: String,
  val baseSha256: String,
  val baseSizeBytes: Long,
  val repoFilename: String,
  val repoSha256: String,
  val repoSizeBytes: Long,
  val bsdutilsFilename: String,
  val bsdutilsSha256: String,
  val bsdutilsSizeBytes: Long,
  val muslLibstdcxxFilename: String? = null,
  val muslLibstdcxxSha256: String? = null,
  val muslLibstdcxxSizeBytes: Long? = null,
  val muslLibgccFilename: String? = null,
  val muslLibgccSha256: String? = null,
  val muslLibgccSizeBytes: Long? = null,
)

data class OfflineRootfsManifest(
  val schemaVersion: Int,
  val targets: Map<String, OfflineRootfsAsset>,
) {
  fun targetForAbi(abi: String): OfflineRootfsAsset? = targets[abi]
}

object OfflineRootfsManifestParser {
  const val SCHEMA_VERSION = 1
  private val SHA256 = Regex("^[0-9a-fA-F]{64}$")
  private val TARGET_ABIS = setOf("arm64-v8a", "x86_64")

  fun parse(json: String): OfflineRootfsManifest {
    val root =
      try {
        JSONObject(json)
      } catch (error: Exception) {
        throw IllegalArgumentException("Offline rootfs manifest is not valid JSON", error)
      }
    val schemaVersion = root.optInt("schemaVersion", -1)
    require(schemaVersion == SCHEMA_VERSION) {
      "Unsupported offline rootfs manifest schemaVersion: $schemaVersion"
    }
    val targetsObject =
      root.optJSONObject("targets") ?: throw IllegalArgumentException("Offline rootfs manifest is missing targets")
    val targets = linkedMapOf<String, OfflineRootfsAsset>()
    for (abi in targetsObject.keys()) {
      require(abi in TARGET_ABIS) { "Unknown offline rootfs target ABI: $abi" }
      targets[abi] = parseTarget(abi, targetsObject.getJSONObject(abi))
    }
    require(targets.isNotEmpty()) { "Offline rootfs manifest must contain at least one target" }
    return OfflineRootfsManifest(schemaVersion = schemaVersion, targets = targets)
  }

  private fun parseTarget(
    abi: String,
    target: JSONObject,
  ): OfflineRootfsAsset {
    val baseFilename = filenameField(target, "baseFilename", abi)
    val baseSha256 = shaField(target, "baseSha256", abi)
    val baseSizeBytes = positiveLong(target, "baseSizeBytes", abi)
    val repoFilename = filenameField(target, "repoFilename", abi)
    val repoSha256 = shaField(target, "repoSha256", abi)
    val repoSizeBytes = positiveLong(target, "repoSizeBytes", abi)
    val bsdutilsFilename = filenameField(target, "bsdutilsFilename", abi)
    val bsdutilsSha256 = shaField(target, "bsdutilsSha256", abi)
    val bsdutilsSizeBytes = positiveLong(target, "bsdutilsSizeBytes", abi)
    // Architecture guard: embedded base rootfs and bsdutils must match the pinned digest for this ABI.
    val pinnedRootfs = DebianRootfsManifest.assetFor(abi)
    require(baseSha256 == pinnedRootfs.sha256 && baseSizeBytes == pinnedRootfs.sizeBytes) {
      "Offline rootfs base for $abi does not match the pinned Debian Bookworm $abi asset"
    }
    val pinnedBsdutils = DebianRootfsManifest.bsdutilsFor(abi)
    require(bsdutilsSha256 == pinnedBsdutils.sha256 && bsdutilsSizeBytes == pinnedBsdutils.sizeBytes) {
      "Offline rootfs bsdutils for $abi does not match the pinned Debian $abi package"
    }
    val muslLibstdcxx =
      optionalMuslTarget(
        target = target,
        abi = abi,
        prefix = "muslLibstdcxx",
        expected = MuslRuntimeLibs.libstdcxxFor(abi),
      )
    val muslLibgcc =
      optionalMuslTarget(
        target = target,
        abi = abi,
        prefix = "muslLibgcc",
        expected = MuslRuntimeLibs.libgccFor(abi),
      )
    return OfflineRootfsAsset(
      abi = abi,
      baseFilename = baseFilename,
      baseSha256 = baseSha256,
      baseSizeBytes = baseSizeBytes,
      repoFilename = repoFilename,
      repoSha256 = repoSha256,
      repoSizeBytes = repoSizeBytes,
      bsdutilsFilename = bsdutilsFilename,
      bsdutilsSha256 = bsdutilsSha256,
      bsdutilsSizeBytes = bsdutilsSizeBytes,
      muslLibstdcxxFilename = muslLibstdcxx?.first,
      muslLibstdcxxSha256 = muslLibstdcxx?.second?.sha256,
      muslLibstdcxxSizeBytes = muslLibstdcxx?.second?.sizeBytes,
      muslLibgccFilename = muslLibgcc?.first,
      muslLibgccSha256 = muslLibgcc?.second?.sha256,
      muslLibgccSizeBytes = muslLibgcc?.second?.sizeBytes,
    )
  }

  private fun optionalMuslTarget(
    target: JSONObject,
    abi: String,
    prefix: String,
    expected: MuslRuntimeLib,
  ): Pair<String, MuslRuntimeLib>? {
    val filenameField = "${prefix}Filename"
    val shaField = "${prefix}Sha256"
    val sizeField = "${prefix}SizeBytes"
    val hasAny = target.has(filenameField) || target.has(shaField) || target.has(sizeField)
    if (!hasAny) return null
    val filename = filenameField(target, filenameField, abi)
    val sha = shaField(target, shaField, abi)
    val size = positiveLong(target, sizeField, abi)
    require(sha == expected.sha256 && size == expected.sizeBytes) {
      "Offline rootfs $prefix for $abi does not match the pinned musl runtime library"
    }
    return filename to expected
  }

  private fun filenameField(
    target: JSONObject,
    field: String,
    abi: String,
  ): String {
    val value = target.optString(field, "").trim()
    require(OfflineAssetPaths.isSafeBareFilename(value)) {
      "Offline rootfs manifest $abi.$field must be a bare filename"
    }
    return value
  }

  private fun shaField(
    target: JSONObject,
    field: String,
    abi: String,
  ): String {
    val value = target.optString(field, "").trim()
    require(SHA256.matches(value)) { "Offline rootfs manifest $abi.$field is not a 64-character hex digest" }
    return value.lowercase()
  }

  private fun positiveLong(
    target: JSONObject,
    field: String,
    abi: String,
  ): Long {
    val value = if (target.has(field)) target.optLong(field, -1L) else -1L
    require(value > 0L) { "Offline rootfs manifest $abi.$field must be a positive integer" }
    return value
  }
}
