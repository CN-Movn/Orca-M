package com.movn.orcam.host

import org.apache.commons.compress.archivers.ar.ArArchiveInputStream
import org.apache.commons.compress.archivers.tar.TarArchiveInputStream
import org.apache.commons.compress.compressors.gzip.GzipCompressorInputStream
import org.apache.commons.compress.compressors.xz.XZCompressorInputStream
import java.io.BufferedInputStream
import java.io.File
import java.io.InputStream

object RuntimeArchive {
  private val EXECUTABLE_NAMES =
    setOf(
      "orcad",
      "rg",
      "spawn-helper",
      "orca-provider-exec",
      "orca-process-query",
      "journal-file-lock",
      "orca-terminal-host",
      "orca-sidecar",
      "orca-worktree-cow-clone",
    )
  private val NODE_RUNTIME_PATH = Regex("(^|/)runtimes/node-[^/]+/bin/node$")

  /** Archives built on Windows lose POSIX execute bits, so known slot executables are restored here. */
  internal fun isExecutableArchiveEntry(name: String, mode: Int): Boolean {
    if (mode and 0b001_001_001 != 0) return true
    val path = name.replace('\\', '/')
    val base = path.substringAfterLast('/')
    return base in EXECUTABLE_NAMES || NODE_RUNTIME_PATH.containsMatchIn(path)
  }

  fun extractTarGz(
    input: InputStream,
    destination: File,
  ) {
    GzipCompressorInputStream(BufferedInputStream(input)).use { gzip ->
      extractTar(gzip, destination)
    }
  }

  fun extractTarGz(
    archive: File,
    destination: File,
  ) {
    archive.inputStream().use { extractTarGz(it, destination) }
  }

  fun extractDebianPackage(
    input: InputStream,
    destination: File,
  ) {
    ArArchiveInputStream(BufferedInputStream(input)).use { ar ->
      var entry = ar.nextArEntry
      while (entry != null) {
        if (entry.name == "data.tar.xz") {
          XZCompressorInputStream(BufferedInputStream(ar)).use { xz ->
            extractTar(xz, destination)
          }
          return
        }
        entry = ar.nextArEntry
      }
    }
    throw LocalHostException("archive_invalid", "Debian package does not contain data.tar.xz")
  }

  private fun extractTar(
    input: InputStream,
    destination: File,
  ) {
    destination.mkdirs()
    val canonicalRoot = destination.canonicalFile
    val rootPrefix = canonicalRoot.path + File.separator
    val pendingSymlinks = mutableListOf<Pair<File, String>>()
    TarArchiveInputStream(input).use { tar ->
      var entry = tar.nextEntry
      while (entry != null) {
        val target = File(destination, entry.name).canonicalFile
        require(target.path == canonicalRoot.path || target.path.startsWith(rootPrefix)) {
          "Archive entry escapes destination: ${entry.name}"
        }
        when {
          entry.isDirectory -> target.mkdirs()
          entry.isSymbolicLink -> {
            target.parentFile?.mkdirs()
            target.delete()
            pendingSymlinks += target to entry.linkName
          }
          entry.isLink -> {
            val source = File(destination, entry.linkName).canonicalFile
            require(source.path == canonicalRoot.path || source.path.startsWith(rootPrefix)) {
              "Archive hard link escapes destination: ${entry.linkName}"
            }
            target.parentFile?.mkdirs()
            target.delete()
            val linked =
              runCatching {
                android.system.Os.link(source.absolutePath, target.absolutePath)
                true
              }.getOrDefault(false)
            if (!linked) {
              source.inputStream().buffered().use { inputStream ->
                target.outputStream().buffered().use { output -> inputStream.copyTo(output) }
              }
            }
          }
          entry.isFile -> {
            target.parentFile?.mkdirs()
            target.outputStream().buffered().use { output -> tar.copyTo(output) }
            target.setReadable(true, false)
            target.setWritable(true, true)
            if (isExecutableArchiveEntry(entry.name, entry.mode)) target.setExecutable(true, false)
          }
        }
        entry = tar.nextEntry
      }
    }
    // Materialize symlinks deepest-first as copies; PRoot's --link2symlink dislikes symlinks
    // pointing at targets materialized later, and Debian's merged-/usr layout nests them.
    pendingSymlinks.sortByDescending { (target, _) -> target.path.count { it == File.separatorChar } }
    repeat(pendingSymlinks.size + 1) {
      var resolved = 0
      pendingSymlinks.toList().forEach { (target, linkName) ->
        if (target.exists()) return@forEach
        val source =
          (
            if (linkName.startsWith("/")) {
              File(destination, linkName.removePrefix("/"))
            } else {
              File(target.parentFile, linkName)
            }
          ).canonicalFile
        if (!source.path.startsWith(rootPrefix) && source.path != canonicalRoot.path) return@forEach
        when {
          source.isFile -> {
            target.parentFile?.mkdirs()
            source.copyTo(target, overwrite = true)
            target.setExecutable(source.canExecute(), false)
            resolved++
          }
          source.isDirectory -> {
            val sourcePrefix = source.path + File.separator
            val hasPendingChild =
              pendingSymlinks.any { (childTarget, _) ->
                childTarget != target && childTarget.path.startsWith(sourcePrefix)
              }
            if (!hasPendingChild) {
              source.copyRecursively(target, overwrite = true)
              source.walkTopDown().forEach { file ->
                val copy = File(target, file.relativeTo(source).path)
                if (file.isFile && copy.isFile) copy.setExecutable(file.canExecute(), false)
              }
              resolved++
            }
          }
        }
      }
      pendingSymlinks.removeAll { it.first.exists() }
      if (resolved == 0) return@repeat
    }
  }
}
