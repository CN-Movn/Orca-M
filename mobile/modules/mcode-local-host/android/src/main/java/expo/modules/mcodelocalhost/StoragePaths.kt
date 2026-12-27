package expo.modules.mcodelocalhost

import java.io.File

/**
 * App-private ext4 layout. Rootfs, runtime slots and durable orcad data all stay under filesDir so
 * UNIX sockets and SQLite WAL work; /sdcard is only ever offered as the default project folder.
 */
class StoragePaths(filesDir: File) {
  val privateDataDir: File = File(filesDir, ROOT_DIRECTORY)
  val rootfsSlotsDir: File = File(privateDataDir, "rootfs-slots")
  val runtimeSlotsDir: File = File(privateDataDir, "orcad-runtime-slots")
  val orcadDataDir: File = File(privateDataDir, "orcad-data")
  val runDir: File = File(privateDataDir, "run")
  val syntheticProcStatFile: File = File(runDir, "proc-stat")
  val prootTmpDir: File = File(privateDataDir, "proot-tmp")
  val cacheDir: File = File(privateDataDir, "cache")
  val logsDir: File = File(privateDataDir, "logs")
  val manifestFile: File = File(privateDataDir, MANIFEST_FILE_NAME)

  fun ensureBaseDirectories() {
    listOf(privateDataDir, runDir, prootTmpDir, cacheDir, logsDir, orcadDataDir).forEach { it.mkdirs() }
  }

  fun storagePathsMap(): Map<String, String> =
    linkedMapOf(
      "defaultProjectsDir" to DEFAULT_PROJECTS_DIR,
      "privateDataDir" to privateDataDir.absolutePath,
    )

  companion object {
    const val ROOT_DIRECTORY = "mcode-local-host"
    const val MANIFEST_FILE_NAME = "orcad-artifact-manifest.json"
    const val DEFAULT_PROJECTS_DIR = "/sdcard/Download"
  }
}
