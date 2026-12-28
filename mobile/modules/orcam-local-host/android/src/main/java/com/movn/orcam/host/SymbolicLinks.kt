package com.movn.orcam.host

import android.os.Build
import java.io.File
import java.nio.file.Files

/** Detects a symlink entry itself; comparing canonical to absolute also trips on symlinked parents. */
internal object SymbolicLinks {
  fun isSymbolicLink(file: File): Boolean {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      return runCatching { Files.isSymbolicLink(file.toPath()) }.getOrDefault(false)
    }
    val parent = runCatching { file.parentFile?.canonicalFile }.getOrNull() ?: return false
    val resolved = runCatching { file.canonicalFile }.getOrNull() ?: return true
    return resolved != File(parent, file.name)
  }
}
