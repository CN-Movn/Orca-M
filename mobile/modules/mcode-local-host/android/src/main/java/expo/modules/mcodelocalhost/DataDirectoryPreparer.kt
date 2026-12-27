package expo.modules.mcodelocalhost

import java.io.File

/**
 * Host adaptation 1: PRoot's --link2symlink turns Orca's atomic hard-link publish of
 * agent-session-domain.db into a dangling symlink. A regular, empty, 0600 file present before the
 * first launch makes Orca open it in place; later launches and rollbacks must keep its contents.
 */
object DataDirectoryPreparer {
  const val AGENT_SESSION_DB = "agent-session-domain.db"
  private const val MODE_OWNER_READ_WRITE = 0b110_000_000

  fun ensureDataDirectory(dataDir: File): File {
    if (!dataDir.isDirectory && !dataDir.mkdirs()) {
      throw LocalHostException("data_dir_unavailable", "Unable to create data directory: ${dataDir.absolutePath}")
    }
    val database = File(dataDir, AGENT_SESSION_DB)
    val listed = database.parentFile?.listFiles()?.any { it.name == database.name } == true
    if (database.exists() || listed) {
      val isSymlink = runCatching { database.canonicalFile != database.absoluteFile }.getOrDefault(false)
      if (isSymlink || !database.isFile) {
        throw LocalHostException(
          "invalid_data_entry",
          "${database.absolutePath} exists but is not a regular file; refusing to launch orcad",
        )
      }
      applyOwnerOnlyMode(database)
      return database
    }
    try {
      if (!database.createNewFile()) {
        throw LocalHostException("data_dir_unavailable", "Unable to create ${database.absolutePath}")
      }
    } catch (error: Throwable) {
      if (error is LocalHostException) throw error
      throw LocalHostException("data_dir_unavailable", "Unable to create ${database.absolutePath}", error)
    }
    applyOwnerOnlyMode(database)
    return database
  }

  private fun applyOwnerOnlyMode(file: File) {
    val applied = runCatching { android.system.Os.chmod(file.absolutePath, MODE_OWNER_READ_WRITE) }.isSuccess
    if (!applied) {
      file.setReadable(false, false)
      file.setWritable(true, true)
      file.setReadable(true, true)
      file.setExecutable(false, false)
    }
  }
}
