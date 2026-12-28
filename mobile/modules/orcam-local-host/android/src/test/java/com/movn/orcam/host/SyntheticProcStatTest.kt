package com.movn.orcam.host

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import java.nio.file.Files

class SyntheticProcStatTest {
  @Test
  fun `btime matches wall clock minus elapsed realtime in whole seconds`() {
    assertEquals(12L, SyntheticProcStat.btimeSeconds(10_000L + 12_999L, 10_000L))
    assertEquals(1798251544L, SyntheticProcStat.btimeSeconds(1_798_375_000_000L, 123_456_000L))
  }

  @Test
  fun `renders a valid proc stat with btime and per-cpu lines`() {
    val text = SyntheticProcStat.render(btimeSeconds = 1_700_000_123L, cpuCount = 8)
    assertTrue(text.startsWith("cpu  0 0 0 0 0 0 0 0 0 0\n"))
    for (index in 0 until 8) {
      assertTrue(text.contains("cpu$index 0 0 0 0 0 0 0 0 0 0\n"))
    }
    assertTrue(text.contains("btime 1700000123\n"))
    assertEquals(1_700_000_123L, SyntheticProcStat.parseBtimeSeconds(text))
  }

  @Test
  fun `writes atomically and refreshes btime on every launch`() {
    val dir = Files.createTempDirectory("orcam-proc-stat-").toFile()
    try {
      val file = File(dir, "run/proc-stat")
      SyntheticProcStat.write(file, 100L, 2)
      assertEquals(100L, SyntheticProcStat.parseBtimeSeconds(file.readText()))
      SyntheticProcStat.write(file, 200L, 2)
      assertEquals(200L, SyntheticProcStat.parseBtimeSeconds(file.readText()))
      assertTrue(file.isFile)
    } finally {
      dir.deleteRecursively()
    }
  }

  @Test
  fun `proot command applies every required host bind and orcad flags`() {
    val root = Files.createTempDirectory("orcam-proot-cmd-").toFile()
    try {
      val rootfs = File(root, "rootfs")
      val slot = File(root, "slot")
      val data = File(root, "data")
      val procStat = File(root, "proc-stat")
      val runtimeNode = File(slot, "runtimes/node-abc/bin/node")
      runtimeNode.parentFile.mkdirs()
      runtimeNode.writeText("node")
      val runtime =
        InstalledOrcadRuntime(
          slot = "slot-a",
          slotDir = slot,
          nodeBinary = runtimeNode,
          orcadJs = File(slot, "orcad/orcad.js"),
          cliJs = File(slot, "orcad/out/cli/index.js"),
          version = "0.1.0",
          target = "linux-x64-glibc",
        )
      val proot = ProotPaths(root, File(root, "libproot.so"), File(root, "loader.so"))
      val command = ProotCommandBuilder.orcadCommand(proot, rootfs, runtime, data, procStat)

      assertTrue(command.first() == proot.proot.absolutePath)
      assertTrue(command.containsAll(listOf("--kill-on-exit", "--link2symlink", "-0")))
      val procStatBindIndex = command.indexOf("${procStat.absolutePath}:/proc/stat")
      assertTrue(procStatBindIndex > 0)
      assertEquals("-b", command[procStatBindIndex - 1])
      assertTrue(command.contains("${slot.absolutePath}:/opt/orca"))
      assertTrue(command.contains("${data.absolutePath}:/root/orca-data"))
      assertTrue(command.contains("/storage/emulated/0:/sdcard"))
      assertTrue(command.contains("/storage/emulated/0:/storage/emulated/0"))
      assertTrue(command.contains("/opt/orca/runtimes/node-abc/bin/node"))
      assertTrue(command.contains("/opt/orca/orcad/orcad.js"))
      assertEquals(ProotCommandBuilder.ORCAD_ARGS, command.takeLast(ProotCommandBuilder.ORCAD_ARGS.size))
      assertEquals(
        listOf(
          "--json",
          "--mobile-pairing",
          "--pairing-address",
          "127.0.0.1",
          "--port",
          "0",
        ),
        ProotCommandBuilder.ORCAD_ARGS,
      )

      val environment = ProotCommandBuilder.orcadEnvironment(proot, File(root, "proot-tmp"), runtime)
      assertEquals("/root/orca-data", environment["ORCA_USER_DATA"])
      assertEquals("/root/orca-data", environment["ORCA_USER_DATA_PATH"])
      assertEquals("/sdcard/Download", environment["ORCA_DEFAULT_PROJECTS_ROOT"])
      assertEquals("/sdcard/Download", environment["ORCA_MOBILE_DEFAULT_PROJECTS_ROOT"])
      assertEquals("5", environment["GIT_CONFIG_COUNT"])
      assertEquals("safe.directory", environment["GIT_CONFIG_KEY_0"])
      assertEquals("*", environment["GIT_CONFIG_VALUE_0"])
      assertEquals("core.filemode", environment["GIT_CONFIG_KEY_1"])
      assertEquals("false", environment["GIT_CONFIG_VALUE_1"])
      assertEquals("init.defaultBranch", environment["GIT_CONFIG_KEY_2"])
      assertEquals("main", environment["GIT_CONFIG_VALUE_2"])
      assertEquals("user.name", environment["GIT_CONFIG_KEY_3"])
      assertEquals("Orca-M", environment["GIT_CONFIG_VALUE_3"])
      assertEquals("user.email", environment["GIT_CONFIG_KEY_4"])
      assertEquals("orca-m@localhost", environment["GIT_CONFIG_VALUE_4"])
      assertEquals(proot.loader.absolutePath, environment["PROOT_LOADER"])
      assertEquals(root.absolutePath, environment["LD_LIBRARY_PATH"])
    } finally {
      root.deleteRecursively()
    }
  }
}
