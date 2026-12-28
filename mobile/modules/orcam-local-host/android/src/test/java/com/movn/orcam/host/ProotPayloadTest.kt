package com.movn.orcam.host

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder

class ProotPayloadTest {
  private fun moduleDir(): File {
    val suffix = File("mobile/modules/orcam-local-host/android")
    var candidate: File? = File("").absoluteFile
    while (candidate != null) {
      val direct = if (File(candidate, "src/main/jniLibs").isDirectory) candidate else File(candidate, suffix.path)
      if (File(direct, "src/main/jniLibs").isDirectory) return direct.canonicalFile
      candidate = candidate.parentFile
    }
    error("Unable to locate orcam-local-host android module directory")
  }

  @Test
  fun `jniLibs contain verified ELF proot payload for both android abis`() {
    val moduleDir = moduleDir()
    val jniRoot = File(moduleDir, "src/main/jniLibs")
    val manifest = JSONObject(File(moduleDir, "orcam-proot-payload.json").readText())
    assertEquals(1, manifest.getInt("schemaVersion"))
    val abis = manifest.getJSONObject("abis")
    val requiredFiles = listOf("libopencode_android_proot.so", "libopencode_android_proot_loader.so", "libtalloc.so", "libandroid-shmem.so")
    for (name in requiredFiles) {
      assertTrue("requiredFiles must list $name", manifest.getJSONArray("requiredFiles").let { arr -> (0 until arr.length()).any { arr.getString(it) == name } })
    }

    var totalBytes = 0L
    for (abi in listOf("arm64-v8a", "x86_64")) {
      val abiManifest = abis.getJSONObject(abi)
      val expectedMachine = abiManifest.getInt("machine")
      assertEquals(if (abi == "arm64-v8a") 183 else 62, expectedMachine)
      val files = abiManifest.getJSONObject("files")
      val names = mutableSetOf<String>()
      val keys = files.keys()
      while (keys.hasNext()) names += keys.next()
      assertTrue(names.containsAll(requiredFiles))
      assertTrue(names.contains("libopencode_android_proot_loader32.so"))

      for (name in names) {
        val payload = File(jniRoot, "$abi/$name")
        assertTrue("missing jniLib $abi/$name", payload.isFile)
        val entry = files.getJSONObject(name)
        val bytes = payload.readBytes()
        totalBytes += bytes.size
        assertEquals("size mismatch for $abi/$name", entry.getLong("size"), bytes.size.toLong())
        assertEquals("sha256 mismatch for $abi/$name", entry.getString("sha256"), Hashing.sha256Hex(bytes))
        assertTrue("not an ELF for $abi/$name", bytes.size > 64 && bytes[0] == 0x7f.toByte() && bytes[1] == 'E'.code.toByte() && bytes[2] == 'L'.code.toByte() && bytes[3] == 'F'.code.toByte())
        assertEquals("expected little-endian ELF", 1, bytes[5].toInt())
        val expectedClass = if (name.contains("loader32")) 1 else 2
        assertEquals("ELF class mismatch for $abi/$name", expectedClass, bytes[4].toInt())
        val machine = ByteBuffer.wrap(bytes, 18, 2).order(ByteOrder.LITTLE_ENDIAN).short.toInt() and 0xffff
        assertEquals("ELF machine mismatch for $abi/$name", entry.getInt("machine"), machine)
        if (name == "libopencode_android_proot.so" || name == "libopencode_android_proot_loader.so" || name == "libtalloc.so" || name == "libandroid-shmem.so") {
          assertEquals("primary ELF machine mismatch for $abi/$name", expectedMachine, machine)
        }
      }
    }
    assertTrue("total jniLibs payload should stay small, got $totalBytes", totalBytes in 1L..(2L * 1024L * 1024L))
  }
}
