package com.movn.orcam.host

import android.app.Activity
import android.app.Application
import android.content.Context
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import com.movn.orcam.host.browser.LocalWebViewBrowserManager
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.TimeoutCancellationException
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeout
import java.io.File
import java.util.Collections

class LocalHostController private constructor(context: Context) {
  private val appContext: Context = context.applicationContext
  private val storage = StoragePaths(appContext.filesDir)
  private val stateStore = LocalHostStateStore()
  private val offlineAssets = OfflineAssets(AndroidAssetSource(appContext.assets))
  private val downloader: ArtifactDownloader =
    OfflineArtifactDownloader(offlineAssets, HttpArtifactDownloader())
  private val textFetcher: HttpTextFetcher = HttpTextFetcherImpl()
  private val runner = LoggedProcessRunner()
  private val supervisor = OrcadProcessSupervisor()
  private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
  private val ensureMutex = Mutex()
  internal val installs = AgentInstallQueue(scope) {
    setInstallActive(true)
    try {
      installAgentBinary(it)
    } finally {
      setInstallActive(false)
    }
  }
  private val serviceMutex = Mutex()
  private var installActive = false
  private var hostActive = false
  private val preferences by lazy { appContext.getSharedPreferences("local-host", 0) }
  private val browser by lazy { LocalWebViewBrowserManager.get(appContext) }

  @Volatile private var appInForeground = false
  private var startedActivityCount = 0

  init {
    val app = appContext as? Application
    if (app != null) {
      app.registerActivityLifecycleCallbacks(
        object : Application.ActivityLifecycleCallbacks {
          override fun onActivityStarted(activity: Activity) {
            startedActivityCount++
            appInForeground = true
          }

          override fun onActivityStopped(activity: Activity) {
            startedActivityCount = (startedActivityCount - 1).coerceAtLeast(0)
            if (startedActivityCount == 0) appInForeground = false
          }

          override fun onActivityCreated(activity: Activity, savedInstanceState: Bundle?) {}
          override fun onActivityResumed(activity: Activity) {}
          override fun onActivityPaused(activity: Activity) {}
          override fun onActivitySaveInstanceState(activity: Activity, outState: Bundle) {}
          override fun onActivityDestroyed(activity: Activity) {}
        },
      )
    }
  }

  suspend fun backgroundEnabled(): Boolean = withContext(Dispatchers.IO) {
    preferences.getBoolean("keepBackground", LocalHostBackgroundPolicy.DEFAULT_KEEP_BACKGROUND)
  }

  private fun backgroundEnabledBlocking(): Boolean =
    preferences.getBoolean("keepBackground", LocalHostBackgroundPolicy.DEFAULT_KEEP_BACKGROUND)

  private fun engineWantedBlocking(): Boolean = preferences.getBoolean("engineWanted", false)

  private fun persistEngineWanted(wanted: Boolean) {
    preferences.edit().putBoolean("engineWanted", wanted).apply()
  }

  /** A service created without a live engine or explicit keep-alive permission must not idle in the shade. */
  fun isServiceAuthorized(): Boolean =
    LocalHostBackgroundPolicy.isServiceAuthorized(
      engineWanted = engineWantedBlocking(),
      backgroundEnabled = backgroundEnabledBlocking(),
      hostActive = hostActive,
      installActive = installActive,
    )

  fun isBackgroundEnabledBlocking(): Boolean = backgroundEnabledBlocking()

  fun browserManager(): LocalWebViewBrowserManager = browser

  fun onForegroundServiceRecreated() {
    if (!engineWantedBlocking() || !backgroundEnabledBlocking()) return
    if (hostActive || supervisor.isRunning()) return
    scope.launch { runCatching { ensureRuntimeAndStart() } }
  }

  fun onForegroundServiceTaskRemoved(onDone: () -> Unit) {
    if (backgroundEnabledBlocking()) {
      onDone()
      return
    }
    scope.launch {
      try {
        runCatching { stopOrcad() }
      } finally {
        Handler(Looper.getMainLooper()).post { onDone() }
      }
    }
  }

  suspend fun setBackgroundEnabled(enabled: Boolean) = withContext(Dispatchers.IO) {
    serviceMutex.withLock {
      if (!preferences.edit().putBoolean("keepBackground", enabled).commit()) {
        error("Unable to save background setting")
      }
      syncForeground()
      enabled
    }
  }

  private suspend fun setInstallActive(active: Boolean) {
    serviceMutex.withLock {
      installActive = active
      syncForeground()
    }
  }

  private fun syncForeground() {
    if (installActive || hostActive) {
      if (!serviceRequested) {
        LocalHostForegroundService.start(appContext)
        serviceRequested = true
      }
    } else if (serviceRequested) {
      serviceRequested = false
      LocalHostForegroundService.stop(appContext)
    }
  }
  private val agentMutex = Mutex()
  private val credentialMutex = Mutex()
  private var crashCounter = 0
  private var lifecycleGeneration = 0L
  private val updatingAgents: MutableSet<LocalHostAgentId> = Collections.synchronizedSet(mutableSetOf())
  private val abi: String = resolveAbi()
  private val antigravityLogin =
    AntigravityLoginCoordinator(
      commandBuilder = { rootfs, pty, args -> agyCommand(rootfs, pty, args) },
      environmentBuilder = { rootfs -> agyEnvironment(rootfs) },
      workingDirectory = { storage.privateDataDir },
    )

  @Volatile private var shouldKeepRunning = false
  private var serviceRequested = false
  @Volatile private var eventSink: ((Map<String, Any?>) -> Unit)? = null
  @Volatile private var cliProgressSink: ((Map<String, Any?>) -> Unit)? = null
  @Volatile private var knownRootfs: File? = null
  @Volatile private var knownRuntime: InstalledOrcadRuntime? = null
  @Volatile private var cachedProot: ProotPaths? = null
  @Volatile private var lastCliProgressKey: String? = null

  private val stateListener: (LocalHostState) -> Unit = { state ->
    eventSink?.invoke(state.toMap())
    val progress = state.cliInstall
    if (progress != null) {
      val key = "${progress.agentId.wire}:${progress.phase}:${progress.progress}:${progress.errorCode}"
      if (key != lastCliProgressKey) {
        lastCliProgressKey = key
        cliProgressSink?.invoke(progress.toMap())
      }
    }
  }

  private data class StartedOrcad(
    val rootfs: File,
    val runtime: InstalledOrcadRuntime,
    val readiness: OrcadReadiness,
  )

  init {
    stateStore.addListener(stateListener)
  }

  private var networkCallback: android.net.ConnectivityManager.NetworkCallback? = null

  private fun registerNetwork() {
    if (networkCallback != null) return
    runCatching {
      val manager =
        appContext.getSystemService(Context.CONNECTIVITY_SERVICE)
          as? android.net.ConnectivityManager ?: return@runCatching
      val callback =
        object : android.net.ConnectivityManager.NetworkCallback() {
          override fun onAvailable(network: android.net.Network) {
            writeGuestResolvConf()
          }

          override fun onLinkPropertiesChanged(
            network: android.net.Network,
            linkProperties: android.net.LinkProperties,
          ) {
            writeGuestResolvConf()
          }
        }
      manager.registerDefaultNetworkCallback(callback)
      networkCallback = callback
    }
  }

  private fun unregisterNetwork() {
    val callback = networkCallback ?: return
    runCatching {
      appContext.getSystemService(android.net.ConnectivityManager::class.java)?.unregisterNetworkCallback(callback)
      networkCallback = null
    }
  }

  private fun writeGuestResolvConf(rootfs: File? = null) {
    GuestResolvConf.write(
      appContext,
      storage.resolvConfFile,
      rootfs ?: knownRootfs ?: findActiveRootfs(),
    )
  }

  fun attachEventSink(sink: ((Map<String, Any?>) -> Unit)?) {
    eventSink = sink
  }

  fun attachCliProgressSink(sink: ((Map<String, Any?>) -> Unit)?) {
    cliProgressSink = sink
  }

  fun addStateListener(listener: (LocalHostState) -> Unit) {
    stateStore.addListener(listener)
  }

  fun removeStateListener(listener: (LocalHostState) -> Unit) {
    stateStore.removeListener(listener)
  }

  fun snapshot(): LocalHostState = stateStore.snapshot()

  fun snapshotMap(): Map<String, Any?> = snapshot().toMap()

  suspend fun localArtifacts(workspaces: List<String>) = withContext(Dispatchers.IO) {
    val external = File(externalStorageRoot()).canonicalFile
    val roots = mutableListOf(File(storage.orcadDataDir, "artifacts"), File(storage.orcadDataDir, "bots"))
    findActiveRootfs()?.let {
      roots.add(File(it, "root/.orca/bots"))
      roots.add(File(it, "root/.orca/artifacts"))
      roots.add(File(it, "workspace"))
    }
    for (path in workspaces) {
      val candidate = when {
        path.startsWith("/sdcard/") -> File(external, path.removePrefix("/sdcard/"))
        path.startsWith(external.path + "/") -> File(path)
        else -> continue
      }
      if (candidate.canonicalPath.startsWith(external.path + "/")) roots.add(candidate)
    }
    LocalArtifacts.list(roots)
  }

  fun storagePaths(): Map<String, String> {
    storage.ensureBaseDirectories()
    return storage.storagePathsMap()
  }

  fun phoneStorageAccess(): Map<String, Any?> {
    val granted =
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
        runCatching { android.os.Environment.isExternalStorageManager() }.getOrDefault(false)
      } else {
        appContext.checkSelfPermission(android.Manifest.permission.WRITE_EXTERNAL_STORAGE) ==
          android.content.pm.PackageManager.PERMISSION_GRANTED
      }
    return linkedMapOf(
      "granted" to granted,
      "root" to StoragePaths.EXTERNAL_STORAGE_GUEST_ROOT,
      "defaultPath" to StoragePaths.DEFAULT_PROJECTS_ROOT,
    )
  }

  fun openPhoneStorageSettings() {
    val intent =
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
        android.content.Intent(
          android.provider.Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION,
          android.net.Uri.parse("package:${appContext.packageName}"),
        )
      } else {
        android.content.Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
          data = android.net.Uri.parse("package:${appContext.packageName}")
        }
      }
    intent.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK)
    runCatching { appContext.startActivity(intent) }
      .onFailure {
        val fallback =
          android.content.Intent(android.provider.Settings.ACTION_MANAGE_ALL_FILES_ACCESS_PERMISSION).apply {
            addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK)
          }
        runCatching { appContext.startActivity(fallback) }
      }
  }

  fun listPhoneDirectories(path: String): Map<String, Any?> =
    phoneStorage().listDirectories(path)

  fun createPhoneDirectory(
    parentPath: String,
    name: String,
  ): Map<String, Any?> = phoneStorage().createDirectory(parentPath, name)

  fun deletePhoneDirectory(path: String): Map<String, Any?> {
    val access = phoneStorageAccess()
    if (access["granted"] != true) {
      throw LocalHostException(
        "storage_permission_denied",
        "All files access is required to delete a folder on this phone.",
      )
    }
    return phoneStorage().deleteDirectory(path)
  }

  private fun phoneStorage(): PhoneStorage = PhoneStorage(File(externalStorageRoot()))

  suspend fun getState(): Map<String, Any?> =
    withContext(Dispatchers.IO) {
      if (stateStore.snapshot().phase == LocalHostPhase.UNINITIALIZED) {
        runCatching { refreshAgentsInternal() }
      }
      snapshotMap()
    }

  suspend fun ensureRuntimeAndStart(): Map<String, Any?> =
    ensureMutex.withLock { ensureLocked(isRestart = false) }

  suspend fun restartOrcad(): Map<String, Any?> {
    return ensureMutex.withLock {
      shouldKeepRunning = false
      withContext(Dispatchers.IO) {
        stateStore.setStopping("Restarting orcad")
        lifecycleGeneration++
        supervisor.stop()
        browser.shutdown()
        crashCounter = 0
        persistEngineWanted(true)
        ensureLocked(isRestart = true)
      }
    }
  }

  suspend fun stopOrcad(): Map<String, Any?> {
    return ensureMutex.withLock {
      shouldKeepRunning = false
      withContext(Dispatchers.IO) {
        persistEngineWanted(false)
        crashCounter = 0
        lifecycleGeneration++
        unregisterNetwork()
        stateStore.setStopping("Stopping orcad")
        supervisor.stop()
        browser.shutdown()
        stopForegroundService()
        stateStore.markStopped("Stopped")
        snapshotMap()
      }
    }
  }

  suspend fun getLogs(): Map<String, Any?> =
    withContext(Dispatchers.IO) {
      val logFile = File(storage.logsDir, "orcad.log")
      linkedMapOf(
        "orcadLog" to logFile.tailText(MAX_LOG_READ_CHARS),
        "orcadLogPath" to logFile.absolutePath,
        "logsDir" to storage.logsDir.absolutePath,
      )
    }

  suspend fun getInstalledBinaries(): List<Map<String, Any?>> =
    withContext(Dispatchers.IO) {
      val rootfs = findActiveRootfs()
      AgentBinaryInventory.list(rootfs).map { it.toMap() }
    }

  suspend fun readAgentAuth(): Map<String, Any?> =
    withContext(Dispatchers.IO) {
      val rootfs = findActiveRootfs() ?: return@withContext linkedMapOf("agents" to emptyMap<String, Any?>())
      AgentAuthStore.readState(rootfs)
    }

  suspend fun saveAgentCredential(
    agentId: String,
    providerId: String,
    apiKey: String,
    baseUrl: String?,
    name: String? = null,
    defaultModel: String? = null,
  ): Map<String, Any?> {
    val id =
      LocalHostAgentId.parse(agentId)
        ?: throw LocalHostException("agent_unknown", "Unknown local agent: $agentId")
    return withContext(Dispatchers.IO) {
      credentialMutex.withLock {
        val rootfs =
          findActiveRootfs()
            ?: throw LocalHostException("rootfs_not_ready", "The Debian rootfs is not installed yet")
        AgentAuthStore.saveCredential(rootfs, id, providerId, apiKey, baseUrl, name, defaultModel)
      }
    }
  }

  suspend fun clearAgentCredential(agentId: String, providerId: String): Map<String, Any?> {
    val id =
      LocalHostAgentId.parse(agentId)
        ?: throw LocalHostException("agent_unknown", "Unknown local agent: $agentId")
    return withContext(Dispatchers.IO) {
      credentialMutex.withLock {
        val rootfs =
          findActiveRootfs()
            ?: throw LocalHostException("rootfs_not_ready", "The Debian rootfs is not installed yet")
        AgentAuthStore.clearCredential(rootfs, id, providerId)
      }
    }
  }

  suspend fun logoutAgent(agentId: String): Map<String, Any?> {
    val id =
      LocalHostAgentId.parse(agentId)
        ?: throw LocalHostException("agent_unknown", "Unknown local agent: $agentId")
    return withContext(Dispatchers.IO) {
      val rootfs =
        findActiveRootfs()
          ?: throw LocalHostException("rootfs_not_ready", "The Debian rootfs is not installed yet")
      if (id == LocalHostAgentId.ANTIGRAVITY) {
        antigravityLogin.cancelCurrent(rootfs)
      }
      credentialMutex.withLock { AgentAuthStore.logout(rootfs, id) }
    }
  }

  suspend fun startAgentLogin(agentId: String): Map<String, Any?> {
    val id =
      LocalHostAgentId.parse(agentId)
        ?: throw LocalHostException("agent_unknown", "Unknown local agent: $agentId")
    if (id != LocalHostAgentId.ANTIGRAVITY) {
      return linkedMapOf(
        "flowId" to null,
        "phase" to "failed",
        "url" to null,
        "message" to "${id.wire} uses API key or CLI login",
        "detail" to null,
        "diagnostic" to null,
      )
    }
    return withContext(Dispatchers.IO) {
      val rootfs =
        findActiveRootfs()
          ?: throw LocalHostException("rootfs_not_ready", "The Debian rootfs is not installed yet")
      antigravityLogin.start(rootfs)
    }
  }

  suspend fun submitAgentLoginCode(agentId: String, flowId: String, code: String): Map<String, Any?> {
    val id =
      LocalHostAgentId.parse(agentId)
        ?: throw LocalHostException("agent_unknown", "Unknown local agent: $agentId")
    if (id != LocalHostAgentId.ANTIGRAVITY) {
      return linkedMapOf("flowId" to flowId, "phase" to "failed", "message" to "Unsupported login")
    }
    return withContext(Dispatchers.IO) {
      val rootfs =
        findActiveRootfs()
          ?: throw LocalHostException("rootfs_not_ready", "The Debian rootfs is not installed yet")
      antigravityLogin.submitCode(rootfs, flowId, code)
    }
  }

  suspend fun cancelAgentLogin(agentId: String, flowId: String): Map<String, Any?> {
    val id =
      LocalHostAgentId.parse(agentId)
        ?: throw LocalHostException("agent_unknown", "Unknown local agent: $agentId")
    return withContext(Dispatchers.IO) {
      val rootfs = findActiveRootfs() ?: return@withContext mapOf<String, Any?>()
      if (id == LocalHostAgentId.ANTIGRAVITY) {
        antigravityLogin.cancel(rootfs, flowId)
      } else {
        mapOf("flowId" to flowId, "phase" to "idle")
      }
    }
  }

  suspend fun getAgentLoginState(agentId: String, flowId: String): Map<String, Any?> {
    val id =
      LocalHostAgentId.parse(agentId)
        ?: throw LocalHostException("agent_unknown", "Unknown local agent: $agentId")
    if (id != LocalHostAgentId.ANTIGRAVITY) {
      return mapOf("flowId" to flowId, "phase" to "idle")
    }
    return antigravityLogin.snapshot(flowId)
  }

  private fun agyCommand(rootfs: File, pty: Boolean, args: List<String>): List<String>? {
    val runtime = knownRuntime ?: runtimeSlotManager().activeRuntime() ?: return null
    val proot = prootPaths()
    val extraBinds =
      mutableListOf(
        "-b",
        "${runtime.slotDir.absolutePath}:${ProotCommandBuilder.ORCAD_GUEST_DIR}",
        "-b",
        "${storage.resolvConfFile.absolutePath}:/etc/resolv.conf",
      )
    return if (pty) {
      val script = "stty rows 24 cols 1000 2>/dev/null; exec /usr/local/bin/agy"
      ProotCommandBuilder.rootfsCommand(
        proot = proot,
        rootfs = rootfs,
        workingDirectory = "/root",
        command = listOf("/usr/bin/script", "-qefc", script, "/dev/null"),
        extraArguments = extraBinds,
      )
    } else {
      ProotCommandBuilder.rootfsCommand(
        proot = proot,
        rootfs = rootfs,
        workingDirectory = "/root",
        command = listOf("/usr/local/bin/agy") + args,
        extraArguments = extraBinds,
      )
    }
  }

  private fun agyEnvironment(rootfs: File): Map<String, String> {
    writeGuestResolvConf(rootfs)
    val runtime =
      knownRuntime
        ?: runtimeSlotManager().activeRuntime()
        ?: throw LocalHostException("runtime_missing", "The orcad runtime is missing")
    val proot = prootPaths()
    return ProotCommandBuilder.orcadEnvironment(
      proot = proot,
      prootTmpDirectory = storage.prootTmpDir,
      runtime = runtime,
      defaultProjectsRoot = StoragePaths.DEFAULT_PROJECTS_ROOT,
    ) +
      mapOf(
        "TERM" to "xterm-256color",
        "AGY_CLI_DISABLE_AUTO_UPDATE" to "1",
        "AGY_CLI_HIDE_ACCOUNT_INFO" to "1",
        "AGY_CLI_FORCE_FILE_TOKEN_STORAGE" to "1",
        "SSL_CERT_FILE" to "/etc/ssl/certs/ca-certificates.crt",
        "SSL_CERT_DIR" to "/etc/ssl/certs",
        "NODE_EXTRA_CA_CERTS" to "/etc/ssl/certs/ca-certificates.crt",
        "CURL_CA_BUNDLE" to "/etc/ssl/certs/ca-certificates.crt",
        "REQUESTS_CA_BUNDLE" to "/etc/ssl/certs/ca-certificates.crt",
        "SSH_CONNECTION" to "127.0.0.1 22 127.0.0.1 22",
        "SSH_CLIENT" to "127.0.0.1 22 22",
        "SSH_TTY" to "/dev/pts/0",
      )
  }

  suspend fun refreshAgents(): Map<String, Any?> =
    withContext(Dispatchers.IO) {
      refreshAgentsInternal()
      snapshotMap()
    }

  suspend fun installAgentBinary(agentId: String): Map<String, Any?> {
    val id =
      LocalHostAgentId.parse(agentId)
        ?: throw LocalHostException("agent_unknown", "Unknown local agent: $agentId")
    return withContext(Dispatchers.IO) {
      agentMutex.withLock {
        val rootfs =
          findActiveRootfs()
            ?: throw LocalHostException("rootfs_not_ready", "The Debian rootfs is not installed yet")
        updatingAgents.add(id)
        stateStore.setAgentUpdating(id, true)
        stateStore.setCliInstall(CliInstallProgress(id, "resolving", 0.0, "Resolving ${id.wire} binary"))
        var failure: LocalHostException? = null
        try {
          val staging = File(storage.cacheDir, "agent-install")
          staging.deleteRecursively()
          try {
            agentInstallers(staging).installerFor(id).installOrUpdate(rootfs, abi) {}
          } finally {
            staging.deleteRecursively()
          }
          stateStore.setCliInstall(CliInstallProgress(id, "done", 1.0, "${id.wire} binary installed"))
        } catch (error: Throwable) {
          val local =
            error as? LocalHostException
              ?: LocalHostException("agent_install_failed", "Unable to install ${id.wire}: ${error.message}", error)
          failure = local
          stateStore.setCliInstall(CliInstallProgress(id, "failed", 0.0, local.message, local.code))
        } finally {
          updatingAgents.remove(id)
          stateStore.setAgentUpdating(id, false)
        }
        refreshAgentsInternal()
        failure?.let { throw it }
        snapshotMap()
      }
    }
  }

  /** Backward-compatible R1 alias; binary installation is the host's only CLI responsibility. */
  suspend fun installOrUpdateAgent(agentId: String): Map<String, Any?> = installAgentBinary(agentId)

  suspend fun uninstallAgentBinary(agentId: String): Map<String, Any?> {
    val id =
      LocalHostAgentId.parse(agentId)
        ?: throw LocalHostException("agent_unknown", "Unknown local agent: $agentId")
    return withContext(Dispatchers.IO) {
      agentMutex.withLock {
        val rootfs =
          findActiveRootfs()
            ?: throw LocalHostException("rootfs_not_ready", "The Debian rootfs is not installed yet")
        updatingAgents.add(id)
        stateStore.setAgentUpdating(id, true)
        stateStore.setCliInstall(CliInstallProgress(id, "installing", 0.5, "Removing ${id.wire} binary"))
        var failure: LocalHostException? = null
        try {
          AgentBinaryUninstaller.uninstall(rootfs, id)
          installs.removed(agentId)
          stateStore.setCliInstall(CliInstallProgress(id, "done", 1.0, "${id.wire} binary removed"))
        } catch (error: Throwable) {
          val local =
            error as? LocalHostException
              ?: LocalHostException(
                "agent_uninstall_failed",
                "Unable to remove ${id.wire} binary: ${error.message}",
                error,
              )
          failure = local
          stateStore.setCliInstall(CliInstallProgress(id, "failed", 0.0, local.message, local.code))
        } finally {
          updatingAgents.remove(id)
          stateStore.setAgentUpdating(id, false)
        }
        refreshAgentsInternal()
        failure?.let { throw it }
        snapshotMap()
      }
    }
  }

  suspend fun refreshNotification(): Boolean = withContext(Dispatchers.Main.immediate) {
    LocalHostForegroundService.refreshNotification()
  }

  fun onForegroundServiceStopRequested() {
    scope.launch { runCatching { stopOrcad() } }
  }

  fun onForegroundServiceDestroyed() {
    scope.launch {
      ensureMutex.withLock {
        serviceMutex.withLock {
          if (!serviceRequested || LocalHostForegroundService.requested()) return@launch
          serviceRequested = false
          if (shouldKeepRunning) {
            hostActive = false
            shouldKeepRunning = false
            persistEngineWanted(false)
            unregisterNetwork()
            supervisor.stop()
            browser.shutdown()
            stateStore.markError("foreground_service_lost", "Local host foreground service stopped")
          }
        }
      }
    }
  }

  private suspend fun ensureLocked(isRestart: Boolean): Map<String, Any?> =
    withContext(Dispatchers.IO) {
      if (!isRestart && stateStore.snapshot().phase == LocalHostPhase.READY && supervisor.isRunning()) {
        return@withContext snapshotMap()
      }
      if (!isRestart) {
        stateStore.startRuntimeInstallation("Preparing local runtime")
      }
      try {
        storage.ensureBaseDirectories()
        registerNetwork()
        writeGuestResolvConf()
        val manifest = loadManifest()
        val proot = prootPaths()
        val rootfsManager = rootfsManager(proot)
        val rootfs =
          rootfsManager.ensureInstalled { progress ->
            if (!isRestart) {
              stateStore.updateProgress(0.05 + progress * 0.35, "Preparing Debian rootfs")
            }
          }
        knownRootfs = rootfs
        writeGuestResolvConf(rootfs)
        rootfsManager.ensureMuslRuntimeLibs(rootfs)
        stateStore.markRootfsReady(true)
        val runtimeSlots = runtimeSlotManager()
        val runtime =
          runtimeSlots.ensureActive(manifest, abi) { progress ->
            if (!isRestart) {
              stateStore.updateProgress(0.4 + progress * 0.35, "Installing orcad runtime")
            }
          }
        knownRuntime = runtime
        stateStore.markRuntimeVersion(runtime.version)
        refreshAgentsInternal()

        stateStore.setStartingOrcad(message = if (isRestart) "Restarting orcad" else "Starting orcad")
        persistEngineWanted(true)
        serviceMutex.withLock {
          hostActive = true
          syncForeground()
        }
        val started = startOrcadWithAutoRollback(proot, rootfsManager, runtimeSlots, rootfs, runtime)
        val pairing =
          started.readiness.pairing
            ?: throw LocalHostException(
              "pairing_missing",
              "orcad readiness did not include a mobile pairing URL",
            )
        crashCounter = 0
        lifecycleGeneration++
        shouldKeepRunning = true
        stateStore.markReady(pairing, started.runtime.version, supervisor.pid())
        if (!supervisor.isRunning()) {
          handleUnexpectedExit(-1, 0L)
        }
        snapshotMap()
      } catch (error: Throwable) {
        shouldKeepRunning = false
        persistEngineWanted(false)
        unregisterNetwork()
        supervisor.stop()
        browser.shutdown()
        stopForegroundService()
        val local =
          error as? LocalHostException
            ?: LocalHostException("orcad_start_failed", error.message ?: "Unable to start local runtime", error)
        stateStore.markError(local.code, local.message ?: local.code)
        throw local
      }
    }

  /**
   * Starts orcad and, when the active rootfs/runtime slot fails before readiness, flips each
   * manager back to its previous healthy slot and retries once.
   */
  private suspend fun startOrcadWithAutoRollback(
    proot: ProotPaths,
    rootfsManager: DebianRootfsManager,
    runtimeSlots: OrcadRuntimeSlotManager,
    initialRootfs: File?,
    initialRuntime: InstalledOrcadRuntime?,
  ): StartedOrcad {
    var activeRootfs =
      initialRootfs ?: rootfsManager.activeRootfs()
        ?: throw LocalHostException("rootfs_missing", "The Debian rootfs is missing")
    var activeRuntime =
      initialRuntime ?: runtimeSlots.activeRuntime()
        ?: throw LocalHostException("runtime_missing", "The orcad runtime is missing")
    try {
      writeGuestResolvConf(activeRootfs)
      rootfsManager.ensureMuslRuntimeLibs(activeRootfs)
      prepareLaunchFiles()
      val readiness = startOrcadAndAwaitReadiness(proot, activeRootfs, activeRuntime)
      knownRootfs = activeRootfs
      knownRuntime = activeRuntime
      stateStore.markRuntimeVersion(activeRuntime.version)
      return StartedOrcad(activeRootfs, activeRuntime, readiness)
    } catch (first: Throwable) {
      val rolledRootfs = rootfsManager.rollback()
      val rolledRuntime = runtimeSlots.rollback()
      if (rolledRootfs == null && rolledRuntime == null) throw first
      activeRootfs = rolledRootfs ?: activeRootfs
      activeRuntime = rolledRuntime ?: activeRuntime
      knownRootfs = activeRootfs
      knownRuntime = activeRuntime
      stateStore.markRuntimeVersion(activeRuntime.version)
      try {
        writeGuestResolvConf(activeRootfs)
        rootfsManager.ensureMuslRuntimeLibs(activeRootfs)
        prepareLaunchFiles()
        val readiness = startOrcadAndAwaitReadiness(proot, activeRootfs, activeRuntime)
        return StartedOrcad(activeRootfs, activeRuntime, readiness)
      } catch (second: Throwable) {
        throw second
      }
    }
  }

  private fun prepareLaunchFiles() {
    DataDirectoryPreparer.ensureDataDirectory(storage.orcadDataDir)
    SyntheticProcStat.write(
      storage.syntheticProcStatFile,
      SyntheticProcStat.btimeSeconds(System.currentTimeMillis(), SystemClock.elapsedRealtime()),
      Runtime.getRuntime().availableProcessors(),
    )
  }

  private suspend fun startOrcadAndAwaitReadiness(
    proot: ProotPaths,
    rootfs: File,
    runtime: InstalledOrcadRuntime,
  ): OrcadReadiness {
    val readiness = CompletableDeferred<OrcadReadiness>()
    val logFile = File(storage.logsDir, "orcad.log")
    val downloadsDir = File(rootfs, "root/Downloads").also { it.mkdirs() }
    val bridgeEndpoint = browser.startForEngine(downloadsDir)
    val spec =
      OrcadLaunchSpec(
        command =
          ProotCommandBuilder.orcadCommand(
            proot = proot,
            rootfs = rootfs,
            runtime = runtime,
            dataDirectory = storage.orcadDataDir,
            syntheticProcStat = storage.syntheticProcStatFile,
            externalStorageRoot = externalStorageRoot(),
            resolvConfFile = storage.resolvConfFile,
          ),
        environment =
          ProotCommandBuilder.orcadEnvironment(
            proot = proot,
            prootTmpDirectory = storage.prootTmpDir,
            runtime = runtime,
            defaultProjectsRoot = storage.storagePathsMap().getValue("defaultProjectsRoot"),
            extraEnvironment =
              mapOf(
                "ORCAM_BROWSER_BRIDGE_URL" to bridgeEndpoint.url,
                "ORCAM_BROWSER_BRIDGE_TOKEN" to bridgeEndpoint.token,
                "ORCA_LOCAL_MOBILE_OWNER" to "1",
                "XDG_DOWNLOAD_DIR" to "/root/Downloads",
              ),
          ),
        workingDirectory = storage.privateDataDir,
        logFile = logFile,
      )
    supervisor.start(
      spec = spec,
      onReadiness = { parsed -> readiness.complete(parsed) },
      onExit = { exitCode, ranForMillis ->
        if (!readiness.isCompleted) {
          readiness.completeExceptionally(
            LocalHostException(
              "orcad_exited_before_ready",
              "orcad exited with code $exitCode before readiness. Log: ${logFile.tailText(2000)}",
            ),
          )
        }
        if (stateStore.snapshot().phase == LocalHostPhase.READY) {
          handleUnexpectedExit(exitCode, ranForMillis)
        }
      },
    )
    stateStore.setStartingOrcad(pid = supervisor.pid(), message = "Waiting for orcad readiness")
    return try {
      withTimeout(READY_TIMEOUT_MILLIS) { readiness.await() }
    } catch (error: TimeoutCancellationException) {
      supervisor.stop()
      throw LocalHostException(
        "orcad_readiness_timeout",
        "orcad did not become ready within ${READY_TIMEOUT_MILLIS / 1000}s. Log: ${logFile.tailText(2000)}",
      )
    }
  }

  private fun mayAutoRestart(): Boolean =
    LocalHostBackgroundPolicy.mayAutoRestart(backgroundEnabledBlocking(), appInForeground)

  private fun handleUnexpectedExit(
    exitCode: Int,
    ranForMillis: Long,
  ) {
    if (!shouldKeepRunning) return
    scope.launch {
      val (generation, waitMillis) = ensureMutex.withLock {
        if (!shouldKeepRunning || supervisor.isRunning()) return@launch
        if (stateStore.snapshot().phase != LocalHostPhase.READY) return@launch
        if (!mayAutoRestart()) {
          shouldKeepRunning = false
          persistEngineWanted(false)
          unregisterNetwork()
          browser.shutdown()
          stopForegroundService()
          stateStore.markStopped("Stopped in background")
          return@launch
        }
        val attempt =
          if (ranForMillis >= STABLE_RUN_MILLIS) {
            crashCounter = 1
            1
          } else {
            ++crashCounter
          }
        if (attempt > 5) {
          shouldKeepRunning = false
          persistEngineWanted(false)
          unregisterNetwork()
          browser.shutdown()
          stopForegroundService()
          stateStore.markError("orcad_restart_limit", "Repeated orcad exits. Restart manually to retry.")
          return@launch
        }
        val backoffMillis =
          (BASE_RESTART_DELAY_MILLIS * (1L shl (attempt - 1).coerceIn(0, 4)))
            .coerceAtMost(MAX_RESTART_DELAY_MILLIS)
        stateStore.setStartingOrcad(
          message = "orcad exited ($exitCode); restarting in ${backoffMillis / 1000}s",
        )
        lifecycleGeneration to backoffMillis
      }
      delay(waitMillis)
      ensureMutex.withLock {
        if (!shouldKeepRunning || generation != lifecycleGeneration || supervisor.isRunning()) return@withLock
        if (!mayAutoRestart()) {
          shouldKeepRunning = false
          persistEngineWanted(false)
          unregisterNetwork()
          browser.shutdown()
          stopForegroundService()
          stateStore.markStopped("Stopped in background")
          return@withLock
        }
        try {
          val proot = prootPaths()
          val rootfsManager = rootfsManager(proot)
          val runtimeSlots = runtimeSlotManager()
          val started =
            startOrcadWithAutoRollback(
              proot = proot,
              rootfsManager = rootfsManager,
              runtimeSlots = runtimeSlots,
              initialRootfs = knownRootfs ?: findActiveRootfs(),
              initialRuntime = knownRuntime ?: runtimeSlots.activeRuntime(),
            )
          val pairing =
            started.readiness.pairing
              ?: throw LocalHostException(
                "pairing_missing",
                "orcad readiness did not include a mobile pairing URL",
              )
          stateStore.markReady(pairing, started.runtime.version, supervisor.pid())
          if (!supervisor.isRunning()) {
            handleUnexpectedExit(-1, 0L)
          }
        } catch (error: Throwable) {
          shouldKeepRunning = false
          persistEngineWanted(false)
          unregisterNetwork()
          supervisor.stop()
          browser.shutdown()
          stopForegroundService()
          val local =
            error as? LocalHostException
              ?: LocalHostException("orcad_restart_failed", error.message ?: "orcad restart failed", error)
          stateStore.markError(local.code, local.message ?: local.code)
        }
      }
    }
  }

  @Synchronized private fun refreshAgentsInternal() {
    val rootfs = findActiveRootfs()
    val snapshot = AgentStatusAggregator.aggregate(rootfs = rootfs, updating = synchronized(updatingAgents) { updatingAgents.toSet() })
    stateStore.setAgents(snapshot)
  }

  private fun findActiveRootfs(): File? {
    knownRootfs?.takeIf { File(it, DebianRootfsManager.MARKER_FILE).isFile }?.let { return it }
    val active =
      DualSlotStore(storage.rootfsSlotsDir).activeDirectoryOrNull()
        ?: return null
    if (!File(active, DebianRootfsManager.MARKER_FILE).isFile) return null
    knownRootfs = active
    return active
  }

  private fun loadManifest(): OrcadArtifactManifest {
    storage.ensureBaseDirectories()
    return OrcadManifestLoader.load(storage.manifestFile, offlineAssets)
  }

  private fun prootPaths(): ProotPaths =
    cachedProot ?: ProotBinaries.resolve(
      nativeLibraryDir = File(appContext.applicationInfo.nativeLibraryDir),
      privateDataDir = storage.privateDataDir,
      abi = abi,
    ).also { cachedProot = it }

  private fun rootfsManager(proot: ProotPaths): DebianRootfsManager =
    DebianRootfsManager(
      storage = storage,
      abi = abi,
      proot = proot,
      downloader = downloader,
      textFetcher = textFetcher,
      offlineAssets = offlineAssets,
      runner = runner,
      resolvConfFile = storage.resolvConfFile,
    )

  private fun runtimeSlotManager(): OrcadRuntimeSlotManager =
    OrcadRuntimeSlotManager(
      slotsRoot = storage.runtimeSlotsDir,
      cacheDir = storage.cacheDir,
      downloader = downloader,
    )

  private fun agentInstallers(staging: File): AgentInstallers =
    AgentInstallers(
      cacheDir = staging,
      downloader = downloader,
      textFetcher = textFetcher,
    )

  private fun externalStorageRoot(): String =
    runCatching { android.os.Environment.getExternalStorageDirectory()?.absolutePath }
      .getOrNull()
      ?.takeIf { it.isNotBlank() }
      ?: StoragePaths.DEFAULT_EXTERNAL_STORAGE_ROOT

  private suspend fun stopForegroundService() {
    serviceMutex.withLock {
      hostActive = false
      if (!installActive) syncForeground()
    }
  }

  private fun resolveAbi(): String {
    val abis = Build.SUPPORTED_ABIS
    return abis.firstOrNull { it == "arm64-v8a" || it == "x86_64" } ?: abis.firstOrNull() ?: "arm64-v8a"
  }

  companion object {
    private const val READY_TIMEOUT_MILLIS = 120_000L
    private const val BASE_RESTART_DELAY_MILLIS = 1_000L
    private const val MAX_RESTART_DELAY_MILLIS = 15_000L
    private const val STABLE_RUN_MILLIS = 60_000L
    private const val MAX_LOG_READ_CHARS = 64 * 1024

    @Volatile private var instance: LocalHostController? = null

    fun get(context: Context): LocalHostController =
      instance ?: synchronized(this) {
        instance ?: LocalHostController(context.applicationContext).also { instance = it }
      }
  }
}
