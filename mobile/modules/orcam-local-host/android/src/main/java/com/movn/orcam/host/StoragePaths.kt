package com.movn.orcam.host

import java.io.File

/**
 * App-private ext4 layout. Rootfs, runtime slots and durable orcad data all stay under filesDir so
 * UNIX sockets and SQLite WAL work; /sdcard is only exposed as the default project parent.
 */
class StoragePaths(filesDir: File) {
  val appFilesDir: File = filesDir
  val privateDataDir: File = File(filesDir, ROOT_DIRECTORY)
  val rootfsSlotsDir: File = File(privateDataDir, "rootfs-slots")
  val runtimeSlotsDir: File = File(privateDataDir, "orcad-runtime-slots")
  val orcadDataDir: File = File(privateDataDir, "orcad-data")
  val runDir: File = File(privateDataDir, "run")
  val syntheticProcStatFile: File = File(runDir, "proc-stat")
  val resolvConfFile: File = File(runDir, "resolv.conf")
  val prootTmpDir: File = File(privateDataDir, "proot-tmp")
  val cacheDir: File = File(privateDataDir, "cache")
  val logsDir: File = File(privateDataDir, "logs")
  val manifestFile: File = File(privateDataDir, MANIFEST_FILE_NAME)

  fun ensureBaseDirectories() {
    listOf(privateDataDir, runDir, prootTmpDir, cacheDir, logsDir, orcadDataDir).forEach { it.mkdirs() }
  }

  fun storagePathsMap(): Map<String, String> =
    linkedMapOf(
      "defaultProjectsRoot" to DEFAULT_PROJECTS_ROOT,
      "defaultProjectsDir" to DEFAULT_PROJECTS_ROOT,
      "defaultProjectDir" to DEFAULT_PROJECTS_ROOT,
      "filesDir" to appFilesDir.absolutePath,
      "privateDataDir" to privateDataDir.absolutePath,
      "orcadDataDir" to orcadDataDir.absolutePath,
      "rootfsDir" to rootfsSlotsDir.absolutePath,
      "runtimeDir" to runtimeSlotsDir.absolutePath,
      "logsDir" to logsDir.absolutePath,
    )

  companion object {
    const val ROOT_DIRECTORY = "orcam-local-host"
    const val MANIFEST_FILE_NAME = "orcad-artifact-manifest.json"
    const val DEFAULT_PROJECTS_ROOT = "/sdcard/Download"
    const val DEFAULT_PROJECTS_DIR = DEFAULT_PROJECTS_ROOT
    const val EXTERNAL_STORAGE_GUEST_ROOT = "/sdcard"
    const val DEFAULT_EXTERNAL_STORAGE_ROOT = "/storage/emulated/0"
  }
}
