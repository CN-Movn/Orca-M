package expo.modules.mcodelocalhost

import java.io.File

/**
 * Host adaptation 2: untrusted_app cannot read Android's /proc/stat (EACCES), which breaks ACP
 * identity start-time reads under PRoot. Every launch binds a freshly generated /proc/stat carrying
 * btime computed from wall clock minus elapsedRealtime, so btime stays stable across launches.
 */
object SyntheticProcStat {
  fun btimeSeconds(
    wallClockMillis: Long,
    elapsedRealtimeMillis: Long,
  ): Long = (wallClockMillis - elapsedRealtimeMillis) / 1000L

  fun render(
    btimeSeconds: Long,
    cpuCount: Int = 4,
  ): String {
    val cores = cpuCount.coerceAtLeast(1)
    return buildString {
      append("cpu  0 0 0 0 0 0 0 0 0 0\n")
      for (index in 0 until cores) {
        append("cpu$index 0 0 0 0 0 0 0 0 0 0\n")
      }
      append("btime $btimeSeconds\n")
      append("processes 1\n")
      append("procs_running 1\n")
      append("procs_blocked 0\n")
      append("softirq 0 0 0 0 0 0 0 0 0 0 0\n")
    }
  }

  fun write(
    file: File,
    btimeSeconds: Long,
    cpuCount: Int = 4,
  ) {
    file.parentFile?.mkdirs()
    val staged = File(file.parentFile, "${file.name}.tmp")
    staged.writeText(render(btimeSeconds, cpuCount))
    if (!staged.renameTo(file)) {
      file.delete()
      if (!staged.renameTo(file)) {
        staged.copyTo(file, overwrite = true)
        staged.delete()
      }
    }
  }

  fun parseBtimeSeconds(text: String): Long? =
    text.lineSequence()
      .map(String::trim)
      .firstOrNull { it.startsWith("btime ") }
      ?.removePrefix("btime ")
      ?.trim()
      ?.toLongOrNull()
}
