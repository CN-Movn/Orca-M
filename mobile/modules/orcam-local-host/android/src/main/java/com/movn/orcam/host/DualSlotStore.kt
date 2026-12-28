package com.movn.orcam.host

import java.io.File
import java.io.FileOutputStream

/**
 * Two fixed slots plus a tiny pointer file. A new payload is fully built and validated in an
 * inactive slot (or a staging directory) before the pointer flips atomically; the previously
 * active slot is retained so rollback is another single pointer flip.
 */
class DualSlotStore(
  private val slotsRoot: File,
  private val slotNameA: String = "slot-a",
  private val slotNameB: String = "slot-b",
) {
  private val pointerFile = File(slotsRoot, POINTER_FILE_NAME)

  init {
    slotsRoot.mkdirs()
  }

  fun slotNames(): List<String> = listOf(slotNameA, slotNameB)

  fun slotDir(slot: String): File {
    require(slot == slotNameA || slot == slotNameB) { "Unknown slot: $slot" }
    return File(slotsRoot, slot)
  }

  fun activeSlot(): String? {
    if (!pointerFile.isFile) return null
    val recorded = runCatching { pointerFile.readText().trim() }.getOrNull() ?: return null
    if (recorded != slotNameA && recorded != slotNameB) return null
    return recorded.takeIf { slotDir(it).isDirectory }
  }

  fun otherSlot(active: String?): String =
    if (active == slotNameA) slotNameB else slotNameA

  fun activeDirectoryOrNull(): File? = activeSlot()?.let(::slotDir)

  fun inactiveDirectory(): File = slotDir(otherSlot(activeSlot()))

  fun newStagingDirectory(): File {
    slotsRoot.mkdirs()
    val staging = File(slotsRoot, "$STAGING_PREFIX${System.nanoTime()}")
    if (!staging.mkdirs()) {
      throw LocalHostException("slot_staging_failed", "Unable to create staging directory: ${staging.absolutePath}")
    }
    return staging
  }

  /** Replaces the inactive slot's contents with [staging], then flips the pointer to it. */
  fun promoteAndActivate(
    staging: File,
    slot: String,
    validator: (File) -> Boolean = { true },
  ) {
    require(staging.parentFile?.canonicalFile == slotsRoot.canonicalFile) {
      "Staging directory must live under ${slotsRoot.absolutePath}"
    }
    require(staging.isDirectory) { "Staging directory is missing: ${staging.absolutePath}" }
    if (!validator(staging)) {
      throw LocalHostException("slot_invalid", "Staged slot failed validation for $slot")
    }
    val destination = slotDir(slot)
    if (destination.exists() && !deleteTree(destination)) {
      throw LocalHostException("slot_discard_failed", "Unable to clear inactive slot ${destination.name}")
    }
    moveDirectory(staging, destination)
    if (!writePointerAtomically(slot)) {
      throw LocalHostException("slot_activate_failed", "Unable to activate slot $slot")
    }
  }

  fun activateSlot(slot: String): Boolean {
    if (!slotDir(slot).isDirectory) return false
    return writePointerAtomically(slot)
  }

  fun rollback(): String? = rollbackToHealthy()

  /** Flips back to the previous slot only when [validator] accepts it as healthy. */
  fun rollbackToHealthy(validator: (File) -> Boolean = { true }): String? {
    val active = activeSlot() ?: return null
    val previous = otherSlot(active)
    val previousDir = slotDir(previous)
    if (!previousDir.isDirectory) return null
    if (!runCatching { validator(previousDir) }.getOrDefault(false)) return null
    if (!writePointerAtomically(previous)) return null
    return previous
  }

  fun cleanupStaging() {
    slotsRoot.listFiles().orEmpty()
      .filter { it.name.startsWith(STAGING_PREFIX) }
      .forEach { deleteTree(it) }
  }

  fun deleteSlot(slot: String): Boolean {
    val target = slotDir(slot)
    if (!target.exists()) return true
    if (activeSlot() == slot) return false
    return deleteTree(target)
  }

  private fun writePointerAtomically(slot: String): Boolean {
    return try {
      slotsRoot.mkdirs()
      val staged = File(slotsRoot, "$POINTER_FILE_NAME.tmp")
      FileOutputStream(staged).use { output ->
        output.write((slot + "\n").toByteArray(Charsets.UTF_8))
        output.fd.sync()
      }
      if (!staged.renameTo(pointerFile)) {
        pointerFile.delete()
        if (!staged.renameTo(pointerFile)) {
          staged.copyTo(pointerFile, overwrite = true)
          staged.delete()
        }
      }
      true
    } catch (_: Throwable) {
      false
    }
  }

  private fun moveDirectory(
    source: File,
    destination: File,
  ) {
    require(!destination.exists()) { "Slot destination already exists: ${destination.name}" }
    if (!source.renameTo(destination)) {
      throw LocalHostException(
        "slot_move_failed",
        "Unable to move ${source.name} to ${destination.name}",
      )
    }
  }

  /** Deletes without following symlinks: a slot must never remove a linked target elsewhere. */
  private fun deleteTree(root: File): Boolean {
    if (!root.exists()) {
      return runCatching { root.parentFile?.listFiles()?.none { it.name == root.name } ?: true }.getOrDefault(true)
    }
    fun removeEntry(entry: File) {
      val isSymlink = runCatching { entry.canonicalFile != entry.absoluteFile }.getOrDefault(false)
      if (!isSymlink && entry.isDirectory) {
        entry.listFiles()?.forEach(::removeEntry)
      }
      runCatching { entry.delete() }
    }
    removeEntry(root)
    return runCatching { root.parentFile?.listFiles()?.none { it.name == root.name } ?: true }.getOrDefault(true)
  }

  companion object {
    const val POINTER_FILE_NAME = "active-slot"
    const val STAGING_PREFIX = "staging-"
  }
}
