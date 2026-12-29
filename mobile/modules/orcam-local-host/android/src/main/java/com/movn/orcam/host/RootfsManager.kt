package com.movn.orcam.host

import android.system.Os
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream

data class DebianRootfsAsset(
  val blobUrl: String,
  val sha256: String,
  val sizeBytes: Long,
)

data class DebianPackageAsset(
  val name: String,
  val url: String,
  val sha256: String,
  val sizeBytes: Long,
)

/** Pinned Debian 12 Bookworm slim glibc rootfs from the legacy backup manifest. */
object DebianRootfsManifest {
  const val TOKEN_URL =
    "https://auth.docker.io/token?service=registry.docker.io&scope=repository:library/debian:pull"
  private const val BLOB_BASE = "https://registry-1.docker.io/v2/library/debian/blobs/"

  private val bsdutilsAssets =
    mapOf(
      "arm64-v8a" to
        DebianPackageAsset(
          name = "bsdutils",
          url = "https://deb.debian.org/debian/pool/main/u/util-linux/bsdutils_2.38.1-5+deb12u3_arm64.deb",
          sha256 = "d3aef8318c0d72d06141968a764a544a4f41a7cc10e4a87fd2ef932d6557b5ef",
          sizeBytes = 94_216L,
        ),
      "x86_64" to
        DebianPackageAsset(
          name = "bsdutils",
          url = "https://deb.debian.org/debian/pool/main/u/util-linux/bsdutils_2.38.1-5+deb12u3_amd64.deb",
          sha256 = "6cae172b006a4603e710e046c3acba8d98d36748894cbe3eeda31d415fec331e",
          sizeBytes = 94_412L,
        ),
    )

  private val assets =
    mapOf(
      "arm64-v8a" to
        DebianRootfsAsset(
          blobUrl = BLOB_BASE + "sha256:53bb9e501f1803aca595be8d902a62cea6bf4d996ce6f7dfe16c1c97be343e6c",
          sha256 = "53bb9e501f1803aca595be8d902a62cea6bf4d996ce6f7dfe16c1c97be343e6c",
          sizeBytes = 28_117_255L,
        ),
      "x86_64" to
        DebianRootfsAsset(
          blobUrl = BLOB_BASE + "sha256:597c6c618d36213af657a6a8444a5d87801f9a219682b206ad21ccb8f3e57bbd",
          sha256 = "597c6c618d36213af657a6a8444a5d87801f9a219682b206ad21ccb8f3e57bbd",
          sizeBytes = 28_232_643L,
        ),
    )

  fun assetFor(abi: String): DebianRootfsAsset =
    assets[abi] ?: throw LocalHostException("unsupported_abi", "Debian Bookworm does not support ABI $abi")

  fun bsdutilsFor(abi: String): DebianPackageAsset =
    bsdutilsAssets[abi] ?: throw LocalHostException("unsupported_abi", "Unsupported ABI $abi")
}

/**
 * Installs a single Debian Bookworm glibc rootfs per active slot. Both rootfs slots live in
 * app-private ext4; the runtime artifact slots are separate so switching orcad versions never
 * touches agent credentials in /root or the durable data directory.
 */
class DebianRootfsManager(
  private val storage: StoragePaths,
  private val abi: String,
  private val proot: ProotPaths,
  private val downloader: ArtifactDownloader,
  private val textFetcher: HttpTextFetcher,
  private val offlineAssets: OfflineAssets? = null,
  private val runner: LoggedProcessRunner = LoggedProcessRunner(),
  private val chmod: (File, Int) -> Unit = { file, mode ->
    runCatching { Os.chmod(file.absolutePath, mode) }
  },
  private val nowMillis: () -> Long = System::currentTimeMillis,
  private val resolvConfFile: File? = null,
) {
  private val store = DualSlotStore(storage.rootfsSlotsDir)

  fun activeRootfs(): File? {
    val slot = store.activeSlot() ?: return null
    val dir = store.slotDir(slot)
    return dir.takeIf(::validateRootfs)
  }

  fun ensureInstalled(onProgress: (Float) -> Unit = {}): File {
    store.cleanupStaging()
    activeRootfs()?.let {
      onProgress(1f)
      return it
    }
    recoverHealthyPrevious()?.let {
      onProgress(1f)
      return it
    }
    val asset = DebianRootfsManifest.assetFor(abi)
    val offline = offlineRootfsAsset()
    val destinationSlot = store.otherSlot(store.activeSlot())
    val staging = store.newStagingDirectory()
    try {
      storage.ensureBaseDirectories()
      onProgress(0.02f)
      val archive = File(storage.cacheDir, "debian-bookworm-slim-$abi.tar.gz")
      val cached =
        archive.isFile && runCatching { Hashing.verifySha256(archive, asset.sha256, asset.sizeBytes) }.isSuccess
      if (!cached) {
        archive.delete()
        val embedded =
          offline != null &&
            offlineAssets?.materialize(
              assetPath = OfflineAssetPaths.file(offline.baseFilename),
              destination = archive,
              expectedSha256 = offline.baseSha256,
              expectedSizeBytes = offline.baseSizeBytes,
              onProgress = { progress -> onProgress(0.02f + progress * 0.48f) },
            ) == true
        if (!embedded) {
          val token = fetchRegistryToken()
          downloader.download(
            url = asset.blobUrl,
            destination = archive,
            expectedSha256 = asset.sha256,
            expectedSizeBytes = asset.sizeBytes,
            headers = mapOf("Authorization" to "Bearer $token"),
            onProgress = { progress -> onProgress(0.02f + progress * 0.48f) },
          )
        }
        Hashing.verifySha256(archive, asset.sha256, asset.sizeBytes)
      } else {
        onProgress(0.5f)
      }
      archive.inputStream().use { RuntimeArchive.extractTarGz(it, staging) }
      configureRootfs(staging)
      ensureGlibcLoader(staging)
      installPtyUtility(staging, onProgress, offline)
      resetAlternatives(staging)
      onProgress(0.62f)
      val offlineRepo = prepareOfflineRepo(offline, onProgress)
      installPackages(staging, REQUIRED_RUNTIME_PACKAGES, onProgress, offlineRepo)
      ensureMuslRuntimeLibs(staging)
      writeMarker(staging, asset)
      store.promoteAndActivate(staging, destinationSlot) { validateRootfs(it) }
      onProgress(1f)
      return activeRootfs()
        ?: throw LocalHostException("rootfs_invalid", "Activated Debian rootfs failed validation")
    } catch (error: LocalHostException) {
      cleanup(staging)
      throw error
    } catch (error: Exception) {
      cleanup(staging)
      throw LocalHostException("rootfs_install_failed", "Unable to install Debian rootfs: ${error.message}", error)
    }
  }

  fun recoverHealthyPrevious(): File? {
    val previous = store.rollbackToHealthy(::validateRootfs) ?: return null
    return store.slotDir(previous).takeIf(::validateRootfs)
  }

  fun rollback(): File? = recoverHealthyPrevious()

  fun ensureMuslRuntimeLibs(rootfs: File) {
    val offline = offlineRootfsAsset()
    val triple = MuslRuntimeLibs.muslTriple(abi)
    val libstdcxx = MuslRuntimeLibs.libstdcxxFor(abi)
    val libgcc = MuslRuntimeLibs.libgccFor(abi)
    installMuslLib(
      rootfs = rootfs,
      triple = triple,
      guestName = "libstdc++.so.6",
      lib = libstdcxx,
      embeddedFilename = offline?.muslLibstdcxxFilename,
      embeddedSha256 = offline?.muslLibstdcxxSha256,
      embeddedSizeBytes = offline?.muslLibstdcxxSizeBytes,
    )
    installMuslLib(
      rootfs = rootfs,
      triple = triple,
      guestName = "libgcc_s.so.1",
      lib = libgcc,
      embeddedFilename = offline?.muslLibgccFilename,
      embeddedSha256 = offline?.muslLibgccSha256,
      embeddedSizeBytes = offline?.muslLibgccSizeBytes,
    )
    ensureMuslPathFile(rootfs, triple)
  }

  private fun muslTargetDirs(rootfs: File, triple: String): List<File> =
    listOf(
      File(rootfs, "lib/$triple-linux-musl"),
      File(rootfs, "usr/lib/$triple-linux-musl"),
    )

  private fun ensureMuslPathFile(rootfs: File, triple: String) {
    val file = File(rootfs, "etc/ld-musl-$triple.path")
    val expected = "/lib/$triple-linux-musl\n/usr/lib/$triple-linux-musl\n"
    runCatching {
      if (file.isFile && file.readText().contains("/lib/$triple-linux-musl")) return
      file.parentFile?.mkdirs()
      file.writeText(expected)
    }
  }

  private fun installMuslLib(
    rootfs: File,
    triple: String,
    guestName: String,
    lib: MuslRuntimeLib,
    embeddedFilename: String?,
    embeddedSha256: String?,
    embeddedSizeBytes: Long?,
  ) {
    val targets = muslTargetDirs(rootfs, triple).map { File(it, guestName) }
    val expectedSha = embeddedSha256 ?: lib.sha256
    val expectedSize = embeddedSizeBytes ?: lib.sizeBytes
    if (
      targets.all { target ->
        target.isFile &&
          target.length() == expectedSize &&
          runCatching { Hashing.sha256Hex(target).equals(expectedSha, ignoreCase = true) }.getOrDefault(false)
      }
    ) {
      return
    }
    val cacheFile = File(storage.cacheDir, "musl-$abi-$guestName")
    val cached =
      cacheFile.isFile &&
        cacheFile.length() == expectedSize &&
        runCatching { Hashing.sha256Hex(cacheFile).equals(expectedSha, ignoreCase = true) }.getOrDefault(false)
    if (!cached) {
      cacheFile.delete()
      val materialized =
        embeddedFilename != null &&
          offlineAssets?.materialize(
            assetPath = OfflineAssetPaths.file(embeddedFilename),
            destination = cacheFile,
            expectedSha256 = expectedSha,
            expectedSizeBytes = expectedSize,
          ) == true
      if (!materialized) {
        downloadMuslLibFromApk(lib, cacheFile)
      }
      Hashing.verifySha256(cacheFile, lib.sha256, lib.sizeBytes)
    }
    for (target in targets) {
      target.parentFile?.mkdirs()
      val staged = File(target.parentFile, "${target.name}.tmp-${System.nanoTime()}")
      try {
        cacheFile.copyTo(staged, overwrite = true)
        staged.setReadable(true, false)
        staged.setExecutable(false, false)
        if (!staged.renameTo(target)) {
          staged.copyTo(target, overwrite = true)
          staged.delete()
        }
        target.setReadable(true, false)
      } finally {
        if (staged.exists()) staged.delete()
      }
    }
  }

  private fun downloadMuslLibFromApk(lib: MuslRuntimeLib, destination: File) {
    val apk = File(storage.cacheDir, "alpine-${lib.filename.removeSuffix(".so")}.apk")
    if (
      !apk.isFile ||
        apk.length() != lib.apkSizeBytes ||
        runCatching { Hashing.sha256Hex(apk).equals(lib.apkSha256, ignoreCase = true) }.getOrDefault(false).not()
    ) {
      apk.delete()
      downloader.download(
        url = lib.apkUrl,
        destination = apk,
        expectedSha256 = lib.apkSha256,
        expectedSizeBytes = lib.apkSizeBytes,
      ) {}
    }
    Hashing.verifySha256(apk, lib.apkSha256, lib.apkSizeBytes)
    val extraction = File(storage.cacheDir, "alpine-extract-${System.nanoTime()}").apply { mkdirs() }
    try {
      apk.inputStream().use { RuntimeArchive.extractTarGz(it, extraction) }
      val extracted = File(extraction, lib.apkEntry)
      if (!extracted.isFile) {
        throw LocalHostException("agent_archive_invalid", "Alpine musl package did not contain ${lib.apkEntry}")
      }
      extracted.copyTo(destination, overwrite = true)
    } finally {
      cleanup(extraction)
      apk.delete()
    }
  }

  private fun fetchRegistryToken(): String {
    val body = textFetcher.get(DebianRootfsManifest.TOKEN_URL, emptyMap())
    return runCatching { JSONObject(body).getString("token") }.getOrElse { error ->
      throw LocalHostException("rootfs_token_failed", "Docker registry token response did not contain a token", error)
    }
  }

  private fun configureRootfs(rootfs: File) {
    listOf("root", "workspace", "dev", "proc", "sys", "system", "usr/local/sbin", "usr/local/bin").forEach {
      File(rootfs, it).mkdirs()
    }
    ensureGuestTmpDirectory(rootfs)
    File(rootfs, "etc/resolv.conf").apply {
      parentFile?.mkdirs()
      writeText("nameserver 1.1.1.1\nnameserver 8.8.8.8\n")
    }
    File(rootfs, "etc/hosts").writeText("127.0.0.1 localhost\n::1 localhost\n")
    listOf(
      "root/.config/antigravity",
      "root/.gemini/antigravity-cli",
      "root/.config/opencode",
      "root/.local/share/opencode",
      "root/.local/bin",
      "root/.codex",
    ).forEach { File(rootfs, it).mkdirs() }
  }

  private fun offlineRootfsAsset(): OfflineRootfsAsset? {
    val assets = offlineAssets ?: return null
    val json = assets.readText(OfflineAssetPaths.ROOTFS_MANIFEST) ?: return null
    val manifest =
      try {
        OfflineRootfsManifestParser.parse(json)
      } catch (error: Exception) {
        throw LocalHostException(
          "manifest_invalid",
          error.message ?: "Invalid offline Debian rootfs manifest",
          error,
        )
      }
    return manifest.targetForAbi(abi)
  }

  private fun prepareOfflineRepo(
    offline: OfflineRootfsAsset?,
    onProgress: (Float) -> Unit,
  ): File? {
    val spec = offline ?: return null
    val assets = offlineAssets ?: return null
    val repoDir = File(storage.cacheDir, "offline-debian-repo-$abi")
    val marker = File(repoDir, OFFLINE_REPO_MARKER_FILE)
    if (repoDir.isDirectory && marker.isFile) {
      val recorded = runCatching { marker.readText().trim() }.getOrNull()
      if (recorded == spec.repoSha256) return repoDir
    }
    val repoArchive = File(storage.cacheDir, spec.repoFilename)
    val cached =
      repoArchive.isFile && runCatching { Hashing.verifySha256(repoArchive, spec.repoSha256, spec.repoSizeBytes) }.isSuccess
    if (!cached) {
      repoArchive.delete()
      val materialized =
        assets.materialize(
          assetPath = OfflineAssetPaths.file(spec.repoFilename),
          destination = repoArchive,
          expectedSha256 = spec.repoSha256,
          expectedSizeBytes = spec.repoSizeBytes,
        ) { progress -> onProgress(0.62f + progress * 0.04f) }
      if (!materialized) return null
      Hashing.verifySha256(repoArchive, spec.repoSha256, spec.repoSizeBytes)
    }
    val staging = File(storage.cacheDir, "offline-debian-repo-$abi.tmp-${System.nanoTime()}")
    try {
      staging.mkdirs()
      repoArchive.inputStream().use { RuntimeArchive.extractTarGz(it, staging) }
      if (!File(staging, "Packages.gz").isFile) {
        throw LocalHostException("rootfs_invalid", "Embedded offline Debian repository is missing Packages.gz")
      }
      File(staging, OFFLINE_REPO_MARKER_FILE).writeText("${spec.repoSha256}\n")
      if (repoDir.exists()) cleanup(repoDir)
      if (!staging.renameTo(repoDir)) {
        throw LocalHostException("rootfs_install_failed", "Unable to activate offline Debian repository cache")
      }
      repoArchive.delete()
      onProgress(0.66f)
      return repoDir
    } catch (error: LocalHostException) {
      cleanup(staging)
      throw error
    } catch (error: Exception) {
      cleanup(staging)
      throw LocalHostException(
        "rootfs_install_failed",
        "Unable to prepare offline Debian repository: ${error.message}",
        error,
      )
    }
  }

  private fun installPtyUtility(
    rootfs: File,
    onProgress: (Float) -> Unit,
    offline: OfflineRootfsAsset?,
  ) {
    val asset = DebianRootfsManifest.bsdutilsFor(abi)
    val packageFile = File(storage.cacheDir, "${asset.name}-$abi.deb")
    val cached =
      packageFile.isFile && runCatching { Hashing.verifySha256(packageFile, asset.sha256, asset.sizeBytes) }.isSuccess
    if (!cached) {
      packageFile.delete()
      val embedded =
        offline != null &&
          offlineAssets?.materialize(
            assetPath = OfflineAssetPaths.file(offline.bsdutilsFilename),
            destination = packageFile,
            expectedSha256 = offline.bsdutilsSha256,
            expectedSizeBytes = offline.bsdutilsSizeBytes,
          ) { progress -> onProgress(0.52f + progress * 0.06f) } == true
      if (!embedded) {
        downloader.download(asset.url, packageFile, asset.sha256, asset.sizeBytes) { progress ->
          onProgress(0.52f + progress * 0.06f)
        }
      }
      Hashing.verifySha256(packageFile, asset.sha256, asset.sizeBytes)
    }
    packageFile.inputStream().use { RuntimeArchive.extractDebianPackage(it, rootfs) }
    if (!File(rootfs, "usr/bin/script").isFile) {
      throw LocalHostException("rootfs_invalid", "Debian PTY utility was not installed")
    }
  }

  private fun resetAlternatives(rootfs: File) {
    File(rootfs, "etc/alternatives").listFiles()?.forEach { entry ->
      if (entry.isFile && entry.name != "README") entry.delete()
    }
  }

  private fun installPackages(
    rootfs: File,
    packages: List<String>,
    onProgress: (Float) -> Unit,
    offlineRepo: File?,
  ) {
    val prootTmp = storage.prootTmpDir.apply { mkdirs() }
    val aptCache = File(storage.cacheDir, "apt/archives").apply { mkdirs() }
    File(aptCache, "partial").mkdirs()
    File(rootfs, "var/cache/apt/archives").mkdirs()
    File(rootfs, "etc/apt/apt.conf.d/docker-clean").delete()
    File(rootfs, "etc/apt/apt.conf.d/keep-downloads").apply {
      parentFile?.mkdirs()
      writeText("APT::Keep-Downloaded-Packages \"true\";\n")
    }
    val sources =
      if (offlineRepo != null) {
        File(rootfs, OFFLINE_REPO_GUEST_DIR.removePrefix("/")).mkdirs()
        "deb [trusted=yes] file:$OFFLINE_REPO_GUEST_DIR ./\n"
      } else {
        "deb http://deb.debian.org/debian bookworm main contrib non-free non-free-firmware\n" +
          "deb http://deb.debian.org/debian bookworm-updates main contrib non-free non-free-firmware\n" +
          "deb http://security.debian.org/debian-security bookworm-security main contrib non-free non-free-firmware\n"
      }
    File(rootfs, "etc/apt/sources.list.d").listFiles()?.forEach { entry -> entry.deleteRecursively() }
    File(rootfs, "etc/apt/sources.list").apply {
      parentFile?.mkdirs()
      writeText(sources)
    }
    val script =
      GUEST_ENV +
        "apt-get update -qq -o Acquire::Languages=none && " +
        "DEBIAN_FRONTEND=noninteractive apt-get install -y -q --no-install-recommends " +
        packages.joinToString(" ") +
        " && rm -rf /var/lib/apt/lists/*"
    val extraArguments =
      buildList {
        add("-b")
        add("${aptCache.absolutePath}:/var/cache/apt/archives")
        if (offlineRepo != null) {
          add("-b")
          add("${offlineRepo.absolutePath}:$OFFLINE_REPO_GUEST_DIR")
        }
        if (resolvConfFile != null && resolvConfFile.isFile) {
          add("-b")
          add("${resolvConfFile.absolutePath}:/etc/resolv.conf")
        }
      }
    val command =
      ProotCommandBuilder.rootfsCommand(
        proot = proot,
        rootfs = rootfs,
        workingDirectory = "/root",
        command = listOf("/usr/bin/sh", "-c", script),
        extraArguments = extraArguments,
        includeSystemBind = false,
      )
    val logFile = File(storage.logsDir, "debian-package-install.log")
    onProgress(0.68f)
    val exitCode =
      runner.runToLog(
        command = command,
        environment = ProotCommandBuilder.guestEnvironment(proot, prootTmp),
        workingDirectory = null,
        logFile = logFile,
        timeoutMillis = PACKAGE_INSTALL_TIMEOUT_MILLIS,
      )
    if (exitCode != 0) {
      throw LocalHostException(
        "rootfs_apt_failed",
        "Unable to install Debian runtime packages (exit $exitCode). Last log:\n${logFile.tailText()}",
      )
    }
    onProgress(0.9f)
  }

  private fun ensureGlibcLoader(rootfs: File) {
    val isArm64 = abi == "arm64-v8a"
    val loaderName = if (isArm64) "ld-linux-aarch64.so.1" else "ld-linux-x86-64.so.2"
    val source =
      listOf(
        File(rootfs, "usr/lib/aarch64-linux-gnu/$loaderName"),
        File(rootfs, "lib/aarch64-linux-gnu/$loaderName"),
        File(rootfs, "usr/lib/x86_64-linux-gnu/$loaderName"),
        File(rootfs, "lib/x86_64-linux-gnu/$loaderName"),
      ).firstOrNull { it.isFile }
        ?: throw LocalHostException("rootfs_invalid", "Debian glibc loader is missing: $loaderName")
    val targets =
      buildList {
        add(File(rootfs, "lib/$loaderName"))
        if (!isArm64) {
          add(File(rootfs, "lib64/$loaderName"))
          add(File(rootfs, "usr/lib64/$loaderName"))
        }
      }
    targets.forEach { loader ->
      if (!loader.isFile) {
        loader.parentFile?.mkdirs()
        source.copyTo(loader, overwrite = true)
        loader.setExecutable(true, false)
      }
    }
    val dash = File(rootfs, "usr/bin/dash")
    if (dash.isFile) {
      listOf(File(rootfs, "usr/bin/sh"), File(rootfs, "bin/sh")).forEach { shell ->
        if (!shell.isFile) {
          shell.parentFile?.mkdirs()
          dash.copyTo(shell, overwrite = true)
          shell.setExecutable(true, false)
        }
      }
    }
  }

  private fun ensureGuestTmpDirectory(rootfs: File) {
    val tmpDir = File(rootfs, "tmp").apply { mkdirs() }
    val applied = runCatching { chmod(tmpDir, GUEST_TMP_DIR_MODE) }.isSuccess
    if (!applied) {
      tmpDir.setReadable(true, false)
      tmpDir.setWritable(true, false)
      tmpDir.setExecutable(true, false)
    }
  }

  private fun writeMarker(
    rootfs: File,
    asset: DebianRootfsAsset,
  ) {
    val json =
      JSONObject()
        .put("schemaVersion", 1)
        .put("abi", abi)
        .put("baseSha256", asset.sha256)
        .put("createdAtMs", nowMillis())
    val staged = File(rootfs, "$MARKER_FILE.tmp")
    FileOutputStream(staged).use { output ->
      output.write(json.toString().toByteArray(Charsets.UTF_8))
      output.fd.sync()
    }
    if (!staged.renameTo(File(rootfs, MARKER_FILE))) {
      staged.copyTo(File(rootfs, MARKER_FILE), overwrite = true)
      staged.delete()
    }
  }

  private fun validateRootfs(rootfs: File): Boolean {
    if (!rootfs.isDirectory) return false
    val marker = File(rootfs, MARKER_FILE)
    if (!marker.isFile) return false
    val validMarker =
      runCatching { JSONObject(marker.readText()).getInt("schemaVersion") == 1 }.getOrDefault(false)
    if (!validMarker) return false
    val shell = File(rootfs, "bin/sh").takeIf(File::isFile) ?: File(rootfs, "usr/bin/sh").takeIf(File::isFile)
    return shell != null && File(rootfs, "usr/bin/env").isFile
  }

  private fun cleanup(staging: File) {
    runCatching {
      staging.walkBottomUp().forEach { file -> runCatching { file.delete() } }
    }
  }

  companion object {
    const val MARKER_FILE = ".orcam-rootfs-ready.json"
    const val OFFLINE_REPO_MARKER_FILE = ".orcam-offline-repo-ready.json"
    const val OFFLINE_REPO_GUEST_DIR = "/var/cache/orcam-offline-repo"
    private const val GUEST_TMP_DIR_MODE = 0b1_111_111_111
    private const val PACKAGE_INSTALL_TIMEOUT_MILLIS = 20 * 60 * 1000L
    private const val GUEST_ENV =
      "export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin TMPDIR=/tmp HOME=/root && "

    val REQUIRED_RUNTIME_PACKAGES =
      listOf(
        "bash",
        "git",
        "curl",
        "wget",
        "jq",
        "openssh-client",
        "ripgrep",
        "ca-certificates",
        "adb",
        "python3",
        "python3-pil",
        "bsdutils",
        // OpenCode and Codex publish musl builds; keep their loader/libc and libstdc++ available
        // inside the one shared Debian glibc rootfs view.
        "musl",
        "libstdc++6",
      )
  }
}
