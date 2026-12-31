package com.movn.orcam.host

import java.io.File

/**
 * Maps the Android shared-storage tree to the `/sdcard/...` paths orcad and PRoot see.
 * Pure java.io so path validation and browsing stay unit-testable without Android.
 */
class PhoneStorage(
  private val root: File,
) {
  fun normalizeGuestPath(raw: String): String {
    val trimmed = raw.trim().replace('\\', '/')
    val withoutDuplicates = trimmed.replace(Regex("/+"), "/")
    val path = if (withoutDuplicates.startsWith("/")) withoutDuplicates else "/$withoutDuplicates"
    return if (path.length > 1) path.trimEnd('/') else path
  }

  fun resolveGuest(guestPath: String): File? {
    val normalized = normalizeGuestPath(guestPath)
    if (normalized != GUEST_ROOT && !normalized.startsWith("$GUEST_ROOT/")) {
      return null
    }
    val relative = normalized.removePrefix(GUEST_ROOT).trimStart('/')
    val target = if (relative.isEmpty()) root else File(root, relative)
    val canonicalRoot = root.canonicalFile
    val canonicalTarget = target.canonicalFile
    val within =
      canonicalTarget.path == canonicalRoot.path ||
        canonicalTarget.path.startsWith(canonicalRoot.path + File.separator)
    return if (within) canonicalTarget else null
  }

  fun guestPathOf(file: File): String {
    val canonicalRoot = root.canonicalFile
    val canonicalFile = file.canonicalFile
    val relative = canonicalFile.relativeTo(canonicalRoot).path.replace('\\', '/')
    return if (relative.isEmpty() || relative == ".") GUEST_ROOT else "$GUEST_ROOT/$relative"
  }

  fun listDirectories(guestPath: String): Map<String, Any?> {
    val normalized = normalizeGuestPath(guestPath)
    val directory =
      resolveGuest(normalized)
        ?: throw LocalHostException("storage_invalid_path", "Storage path is outside /sdcard: $guestPath")
    if (!directory.exists() && !directory.mkdirs()) {
      throw LocalHostException("storage_unavailable", "Unable to open $normalized")
    }
    if (!directory.isDirectory) {
      throw LocalHostException("storage_unavailable", "$normalized is not a directory")
    }
    val entries =
      directory.listFiles()
        ?.asSequence()
        ?.filter { it.isDirectory && !it.name.startsWith(".") }
        ?.sortedWith(compareBy(String.CASE_INSENSITIVE_ORDER) { it.name })
        ?.map { folder ->
          mapOf(
            "name" to folder.name,
            "isDirectory" to true,
            "isGitRepo" to File(folder, ".git").exists(),
          )
        }
        ?.toList()
        ?: emptyList()
    return mapOf(
      "path" to normalized,
      "entries" to entries,
      "isGitRepo" to File(directory, ".git").exists(),
    )
  }

  fun createDirectory(
    parentGuestPath: String,
    rawName: String,
  ): Map<String, Any?> {
    val name = rawName.trim()
    if (!isValidFolderName(name)) {
      throw LocalHostException("storage_invalid_name", "Invalid folder name")
    }
    val parent =
      resolveGuest(parentGuestPath)
        ?: throw LocalHostException("storage_invalid_path", "Storage path is outside /sdcard: $parentGuestPath")
    if (!parent.exists() && !parent.mkdirs()) {
      throw LocalHostException("storage_unavailable", "Unable to create parent folder")
    }
    val child = File(parent, name)
    if (child.exists()) {
      throw LocalHostException("storage_exists", "Folder already exists: $name")
    }
    if (!child.mkdirs()) {
      throw LocalHostException("storage_unavailable", "Unable to create folder $name")
    }
    return mapOf(
      "path" to guestPathOf(child),
      "name" to name,
    )
  }

  fun deleteDirectory(guestPath: String): Map<String, Any?> {
    val normalized = normalizeGuestPath(guestPath)
    if (normalized == GUEST_ROOT || !normalized.startsWith("$GUEST_ROOT/")) {
      throw LocalHostException("storage_invalid_path", "Storage path is outside /sdcard: $guestPath")
    }
    val relative = normalized.removePrefix("$GUEST_ROOT/")
    val segments = relative.split('/').filter { it.isNotEmpty() }
    if (segments.any { it == "." || it == ".." }) {
      throw LocalHostException("storage_invalid_path", "Refusing to delete an unsafe storage path: $normalized")
    }
    // Never delete a top-level shared folder or an Android system tree.
    if (segments.size < 2) {
      throw LocalHostException("storage_invalid_path", "Refusing to delete a top-level storage folder: $normalized")
    }
    if (segments.first().equals("Android", ignoreCase = true) || segments.first().equals("DCIM", ignoreCase = true)) {
      throw LocalHostException("storage_invalid_path", "Refusing to delete a protected storage folder: $normalized")
    }
    val target =
      resolveGuest(normalized)
        ?: throw LocalHostException("storage_invalid_path", "Storage path is outside /sdcard: $guestPath")
    if (!target.exists()) {
      return mapOf("path" to normalized, "deleted" to false)
    }
    if (!target.isDirectory) {
      throw LocalHostException("storage_unavailable", "$normalized is not a directory")
    }
    if (!target.deleteRecursively()) {
      throw LocalHostException("storage_delete_failed", "Unable to delete $normalized")
    }
    return mapOf("path" to normalized, "deleted" to true)
  }

  companion object {
    const val GUEST_ROOT = "/sdcard"

    fun isValidFolderName(name: String): Boolean {
      if (name.isEmpty() || name.length > 255 || name == "." || name == "..") {
        return false
      }
      if (name.contains('/') || name.contains('\\') || name.contains('\u0000')) {
        return false
      }
      return name.none { it.code < 0x20 }
    }
  }
}
