package com.movn.orcam.host

import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream

data class InstalledOrcadRuntime(
  val slot: String,
  val slotDir: File,
  val nodeBinary: File,
  val orcadJs: File,
  val cliJs: File,
  val version: String,
  val target: String,
)

private data class RuntimeSlotMetadata(
  val schemaVersion: Int,
  val target: String,
  val filename: String,
  val sha256: String,
  val orcaCommit: String,
  val nodeVersion: String,
  val installedAtMs: Long,
)

class OrcadRuntimeSlotManager(
  private val slotsRoot: File,
  private val cacheDir: File,
  private val downloader: ArtifactDownloader,
  private val extractor: (File, File) -> Unit = { archive, destination ->
    archive.inputStream().use { RuntimeArchive.extractTarGz(it, destination) }
  },
  private val nowMillis: () -> Long = System::currentTimeMillis,
) {
  private val store = DualSlotStore(slotsRoot)

  fun ensureActive(
    manifest: OrcadArtifactManifest,
    abi: String,
    onProgress: (Float) -> Unit = {},
  ): InstalledOrcadRuntime {
    val targetKey = OrcadArtifactManifestParser.targetKeyForAbi(abi)
    val asset = manifest.targetForAbi(abi)
    store.cleanupStaging()
    val current = activeRuntime()
    if (current != null) {
      if (metadataMatches(current.slotDir, manifest, targetKey, asset)) {
        onProgress(1f)
        return current
      }
    } else {
      val recovered = rollback()
      if (recovered != null && metadataMatches(recovered.slotDir, manifest, targetKey, asset)) {
        onProgress(1f)
        return recovered
      }
    }

    val activeSlot = store.activeSlot()
    val activeDir = activeSlot?.let(store::slotDir)
    val destinationSlot =
      if (activeSlot != null && activeDir != null && !validateSlot(activeDir)) {
        activeSlot
      } else {
        store.otherSlot(activeSlot)
      }
    val staging = store.newStagingDirectory()
    try {
      onProgress(0.05f)
      val archive = File(cacheDir, asset.filename)
      cacheDir.mkdirs()
      val cached =
        archive.isFile && runCatching { Hashing.verifySha256(archive, asset.sha256, asset.sizeBytes) }.isSuccess
      if (!cached) {
        archive.delete()
        downloader.download(asset.downloadUrl, archive, asset.sha256, asset.sizeBytes) { progress ->
          onProgress(0.05f + progress.coerceIn(0f, 1f) * 0.55f)
        }
        Hashing.verifySha256(archive, asset.sha256, asset.sizeBytes)
      } else {
        onProgress(0.6f)
      }
      extractor(archive, staging)
      onProgress(0.85f)
      if (discoverNodeBinary(staging) == null || !File(staging, "orcad/orcad.js").isFile || !File(staging, "orcad/out/cli/index.js").isFile) {
        throw LocalHostException(
          "runtime_invalid",
          "orcad artifact ${asset.filename} does not contain node, orcad/orcad.js and orcad/out/cli/index.js",
        )
      }
      writeMetadata(
        staging,
        RuntimeSlotMetadata(
          schemaVersion = 1,
          target = targetKey,
          filename = asset.filename,
          sha256 = asset.sha256,
          orcaCommit = manifest.orcaCommit,
          nodeVersion = manifest.nodeVersion,
          installedAtMs = nowMillis(),
        ),
      )
      store.promoteAndActivate(staging, destinationSlot) { validateSlot(it) }
      onProgress(1f)
      return activeRuntime()
        ?: throw LocalHostException("runtime_invalid", "Activated orcad slot failed validation")
    } catch (error: LocalHostException) {
      cleanup(staging)
      throw error
    } catch (error: Exception) {
      cleanup(staging)
      throw LocalHostException("runtime_install_failed", "Unable to install orcad runtime: ${error.message}", error)
    }
  }

  fun activeRuntime(): InstalledOrcadRuntime? {
    val slot = store.activeSlot() ?: return null
    val dir = store.slotDir(slot)
    if (!validateSlot(dir)) return null
    val metadata = readMetadata(dir) ?: return null
    val node = discoverNodeBinary(dir) ?: return null
    val version =
      File(dir, "orcad/.version").takeIf(File::isFile)?.runCatching { readText().trim() }?.getOrNull()
        ?.takeIf(String::isNotEmpty)
        ?: metadata.orcaCommit
    return InstalledOrcadRuntime(
      slot = slot,
      slotDir = dir,
      nodeBinary = node,
      orcadJs = File(dir, "orcad/orcad.js"),
      cliJs = File(dir, "orcad/out/cli/index.js"),
      version = version,
      target = metadata.target,
    )
  }

  fun rollback(): InstalledOrcadRuntime? {
    val active = store.activeSlot() ?: return null
    val previous = store.otherSlot(active)
    if (!validateSlot(store.slotDir(previous))) return null
    if (!store.activateSlot(previous)) return null
    return activeRuntime()
  }

  private fun validateSlot(dir: File): Boolean {
    val metadata = readMetadata(dir) ?: return false
    if (metadata.schemaVersion != 1) return false
    return discoverNodeBinary(dir) != null &&
      File(dir, "orcad/orcad.js").isFile &&
      File(dir, "orcad/out/cli/index.js").isFile
  }

  private fun metadataMatches(
    dir: File,
    manifest: OrcadArtifactManifest,
    targetKey: String,
    asset: OrcadTargetAsset,
  ): Boolean {
    val metadata = readMetadata(dir) ?: return false
    return metadata.sha256 == asset.sha256 &&
      metadata.filename == asset.filename &&
      metadata.orcaCommit == manifest.orcaCommit &&
      metadata.nodeVersion == manifest.nodeVersion &&
      metadata.target == targetKey
  }

  private fun discoverNodeBinary(slotDir: File): File? {
    val marker = File(slotDir, "orcad/.runtime-node")
    if (marker.isFile) {
      val id = runCatching { marker.readText().trim() }.getOrNull().orEmpty()
      if (id.isNotEmpty()) {
        val direct = File(slotDir, "runtimes/node-$id/bin/node")
        if (direct.isFile) return direct
      }
    }
    val runtimes = File(slotDir, "runtimes")
    if (!runtimes.isDirectory) return null
    return runtimes.listFiles().orEmpty()
      .filter(File::isDirectory)
      .map { File(it, "bin/node") }
      .firstOrNull(File::isFile)
  }

  private fun readMetadata(slotDir: File): RuntimeSlotMetadata? {
    val file = File(slotDir, METADATA_FILE)
    if (!file.isFile) return null
    return runCatching {
      val json = JSONObject(file.readText())
      RuntimeSlotMetadata(
        schemaVersion = json.getInt("schemaVersion"),
        target = json.getString("target"),
        filename = json.getString("filename"),
        sha256 = json.getString("sha256"),
        orcaCommit = json.getString("orcaCommit"),
        nodeVersion = json.getString("nodeVersion"),
        installedAtMs = json.getLong("installedAtMs"),
      )
    }.getOrNull()
  }

  private fun writeMetadata(
    dir: File,
    metadata: RuntimeSlotMetadata,
  ) {
    val json =
      JSONObject()
        .put("schemaVersion", metadata.schemaVersion)
        .put("target", metadata.target)
        .put("filename", metadata.filename)
        .put("sha256", metadata.sha256)
        .put("orcaCommit", metadata.orcaCommit)
        .put("nodeVersion", metadata.nodeVersion)
        .put("installedAtMs", metadata.installedAtMs)
    val staged = File(dir, "$METADATA_FILE.tmp")
    FileOutputStream(staged).use { output ->
      output.write(json.toString().toByteArray(Charsets.UTF_8))
      output.fd.sync()
    }
    if (!staged.renameTo(File(dir, METADATA_FILE))) {
      staged.copyTo(File(dir, METADATA_FILE), overwrite = true)
      staged.delete()
    }
  }

  private fun cleanup(staging: File) {
    runCatching {
      staging.walkBottomUp().forEach { file -> runCatching { file.delete() } }
    }
  }

  companion object {
    const val METADATA_FILE = "orcam-runtime.json"
  }
}
