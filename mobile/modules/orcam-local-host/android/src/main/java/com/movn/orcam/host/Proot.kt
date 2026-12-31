package com.movn.orcam.host

import java.io.File

data class ProotPaths(
  val nativeLibraryDir: File,
  val proot: File,
  val loader: File,
  val loader32: File? = null,
)

object ProotBinaries {
  const val PROOT_NAME = "libopencode_android_proot.so"
  const val LOADER_NAME = "libopencode_android_proot_loader.so"
  const val LOADER32_NAME = "libopencode_android_proot_loader32.so"
  private val SUPPORTED_ABIS = setOf("arm64-v8a", "x86_64")

  fun resolve(
    nativeLibraryDir: File,
    privateDataDir: File,
    abi: String,
    requireLoader32: Boolean = false,
  ): ProotPaths {
    require(abi in SUPPORTED_ABIS) { "Unsupported Android ABI: $abi" }
    val bundled = File(privateDataDir, "proot")
    val proot = firstExistingExecutable(File(nativeLibraryDir, PROOT_NAME), File(bundled, PROOT_NAME))
    val loader = firstExistingExecutable(File(nativeLibraryDir, LOADER_NAME), File(bundled, LOADER_NAME))
    val loader32 =
      firstExistingExecutable(
        File(nativeLibraryDir, LOADER32_NAME),
        File(bundled, LOADER32_NAME),
        requireExecutable = false,
      )
    if (proot == null || loader == null || (requireLoader32 && loader32 == null)) {
      throw LocalHostException(
        "proot_missing",
        "Embedded PRoot payload ($PROOT_NAME + $LOADER_NAME) is unavailable for $abi",
      )
    }
    val libraryDir = proot.parentFile ?: nativeLibraryDir
    return ProotPaths(
      nativeLibraryDir = libraryDir,
      proot = proot,
      loader = loader,
      loader32 = loader32,
    )
  }

  private fun firstExistingExecutable(
    primary: File,
    fallback: File,
    requireExecutable: Boolean = true,
  ): File? =
    listOf(primary, fallback).firstOrNull { candidate ->
      candidate.isFile && (!requireExecutable || candidate.canExecute() || candidate.setExecutable(true, false))
    }
}

object ProotStorageMounts {
  fun bindArguments(
    externalStorageRoot: String = StoragePaths.DEFAULT_EXTERNAL_STORAGE_ROOT,
    guestRoot: String = StoragePaths.EXTERNAL_STORAGE_GUEST_ROOT,
  ): List<String> {
    val hostRoot = externalStorageRoot.trimEnd('/').ifEmpty { StoragePaths.DEFAULT_EXTERNAL_STORAGE_ROOT }
    return buildList {
      add("-b")
      add("$hostRoot:$guestRoot")
      if (hostRoot != guestRoot) {
        add("-b")
        add("$hostRoot:$hostRoot")
      }
    }
  }
}

object ProotCommandBuilder {
  const val ORCAD_GUEST_DIR = "/opt/orca"
  const val ORCAD_DATA_GUEST_DIR = "/root/orca-data"

  // Loopback stays the default bind; an explicit loopback --bind is rejected with --mobile-pairing.
  val ORCAD_ARGS =
    listOf(
      "--json",
      "--mobile-pairing",
      "--pairing-address",
      "127.0.0.1",
      "--port",
      "0",
    )

  fun prefix(
    proot: ProotPaths,
    rootfs: File,
    extraArguments: List<String> = emptyList(),
    includeSystemBind: Boolean = true,
  ): List<String> =
    buildList {
      add(proot.proot.absolutePath)
      add("--kill-on-exit")
      add("--link2symlink")
      add("-0")
      add("-r")
      add(rootfs.absolutePath)
      add("-b")
      add("/dev")
      add("-b")
      add("/proc")
      add("-b")
      add("/sys")
      if (includeSystemBind) {
        add("-b")
        add("/system")
      }
      addAll(extraArguments)
    }

  fun rootfsCommand(
    proot: ProotPaths,
    rootfs: File,
    workingDirectory: String = "/root",
    command: List<String>,
    extraArguments: List<String> = emptyList(),
    includeSystemBind: Boolean = true,
  ): List<String> =
    prefix(proot, rootfs, extraArguments, includeSystemBind) +
      listOf("-w", workingDirectory) +
      command

  fun orcadCommand(
    proot: ProotPaths,
    rootfs: File,
    runtime: InstalledOrcadRuntime,
    dataDirectory: File,
    syntheticProcStat: File,
    externalStorageRoot: String = StoragePaths.DEFAULT_EXTERNAL_STORAGE_ROOT,
    resolvConfFile: File? = null,
  ): List<String> {
    val nodeGuest = "$ORCAD_GUEST_DIR/" + runtime.nodeBinary.relativeTo(runtime.slotDir).path.replace('\\', '/')
    val orcadGuest = "$ORCAD_GUEST_DIR/orcad/orcad.js"
    val extraBinds =
      buildList {
        addAll(ProotStorageMounts.bindArguments(externalStorageRoot))
        add("-b")
        add("${runtime.slotDir.absolutePath}:$ORCAD_GUEST_DIR")
        add("-b")
        add("${dataDirectory.absolutePath}:$ORCAD_DATA_GUEST_DIR")
        add("-b")
        add("${syntheticProcStat.absolutePath}:/proc/stat")
        if (resolvConfFile != null && resolvConfFile.isFile) {
          add("-b")
          add("${resolvConfFile.absolutePath}:/etc/resolv.conf")
        }
      }
    return rootfsCommand(
      proot = proot,
      rootfs = rootfs,
      workingDirectory = "/root",
      command = listOf(nodeGuest, orcadGuest) + ORCAD_ARGS,
      extraArguments = extraBinds,
      includeSystemBind = true,
    )
  }

  fun guestEnvironment(
    proot: ProotPaths,
    prootTmpDirectory: File,
    nodeBinDirectory: String? = null,
  ): Map<String, String> =
    buildMap {
      put("HOME", "/root")
      put("USER", "root")
      put("LOGNAME", "root")
      put("SHELL", "/bin/bash")
      put(
        "PATH",
        buildString {
          append("/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin:/root/.local/bin")
          if (nodeBinDirectory != null) append(":$nodeBinDirectory")
        },
      )
      put("TMPDIR", "/tmp")
      put("XDG_CONFIG_HOME", "/root/.config")
      put("XDG_CACHE_HOME", "/root/.cache")
      put("XDG_DATA_HOME", "/root/.local/share")
      put("XDG_STATE_HOME", "/root/.local/state")
      put("PROOT_TMP_DIR", prootTmpDirectory.absolutePath)
      put("LD_LIBRARY_PATH", proot.nativeLibraryDir.absolutePath)
      put("PROOT_LOADER", proot.loader.absolutePath)
      proot.loader32?.let { put("PROOT_LOADER_32", it.absolutePath) }
      put("SSL_CERT_FILE", "/etc/ssl/certs/ca-certificates.crt")
      put("SSL_CERT_DIR", "/etc/ssl/certs")
      put("NODE_EXTRA_CA_CERTS", "/etc/ssl/certs/ca-certificates.crt")
      put("CURL_CA_BUNDLE", "/etc/ssl/certs/ca-certificates.crt")
      put("REQUESTS_CA_BUNDLE", "/etc/ssl/certs/ca-certificates.crt")
    }

  fun orcadEnvironment(
    proot: ProotPaths,
    prootTmpDirectory: File,
    runtime: InstalledOrcadRuntime,
    defaultProjectsRoot: String = StoragePaths.DEFAULT_PROJECTS_ROOT,
    extraEnvironment: Map<String, String> = emptyMap(),
  ): Map<String, String> {
    val nodeParent = runtime.nodeBinary.parentFile ?: runtime.slotDir
    val nodeDir = "$ORCAD_GUEST_DIR/" + nodeParent.relativeTo(runtime.slotDir).path.replace('\\', '/')
    return guestEnvironment(proot, prootTmpDirectory, nodeDir) +
      mapOf(
        "ORCA_USER_DATA" to ORCAD_DATA_GUEST_DIR,
        "ORCA_USER_DATA_PATH" to ORCAD_DATA_GUEST_DIR,
        "ORCA_DEFAULT_PROJECTS_ROOT" to defaultProjectsRoot,
        "ORCA_MOBILE_DEFAULT_PROJECTS_ROOT" to defaultProjectsRoot,
        "ORCA_LOCAL_MOBILE_OWNER" to "1",
        "GIT_CONFIG_COUNT" to "5",
        "GIT_CONFIG_KEY_0" to "safe.directory",
        "GIT_CONFIG_VALUE_0" to "*",
        "GIT_CONFIG_KEY_1" to "core.filemode",
        "GIT_CONFIG_VALUE_1" to "false",
        "GIT_CONFIG_KEY_2" to "init.defaultBranch",
        "GIT_CONFIG_VALUE_2" to "main",
        "GIT_CONFIG_KEY_3" to "user.name",
        "GIT_CONFIG_VALUE_3" to "Orca-M",
        "GIT_CONFIG_KEY_4" to "user.email",
        "GIT_CONFIG_VALUE_4" to "orca-m@localhost",
        "AGY_CLI_DISABLE_AUTO_UPDATE" to "1",
        "AGY_CLI_HIDE_ACCOUNT_INFO" to "1",
        "AGY_CLI_FORCE_FILE_TOKEN_STORAGE" to "1",
        "SSH_CONNECTION" to "127.0.0.1 22 127.0.0.1 22",
        "SSH_CLIENT" to "127.0.0.1 22 22",
        "SSH_TTY" to "/dev/pts/0",
      ) + extraEnvironment
  }
}
