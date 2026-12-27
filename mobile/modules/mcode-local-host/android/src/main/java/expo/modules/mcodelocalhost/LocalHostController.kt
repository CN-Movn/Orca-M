package expo.modules.mcodelocalhost

import android.content.Context
import android.os.Build
import android.os.SystemClock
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
import java.util.concurrent.atomic.AtomicInteger

class LocalHostController private constructor(context: Context) {
  private val appContext: Context = context.applicationContext
  private val storage = StoragePaths(appContext.filesDir)
  private val stateStore = LocalHostStateStore()
  private val downloader: ArtifactDownloader = HttpArtifactDownloader()
  private val textFetcher: HttpTextFetcher = HttpTextFetcherImpl()
  private val runner = LoggedProcessRunner()
  private val supervisor = OrcadProcessSupervisor()
  private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
  private val ensureMutex = Mutex()
  private val agentMutex = Mutex()
  private val crashCounter = AtomicInteger(0)
  private val updatingAgents: MutableSet<LocalHostAgentId> = Collections.synchronizedSet(mutableSetOf())
  private val abi: String = resolveAbi()

  @Volatile private var shouldKeepRunning = false
  @Volatile private var serviceRequested = false
  @Volatile private var eventSink: ((Map<String, Any?>) -> Unit)? = null
  @Volatile private var knownRootfs: File? = null
  @Volatile private var knownRuntime: InstalledOrcadRuntime? = null
  @Volatile private var cachedProot: ProotPaths? = null

  private val stateListener: (LocalHostState) -> Unit = { state ->
    eventSink?.invoke(state.toMap())
  }

  init {
    stateStore.addListener(stateListener)
  }

  fun attachEventSink(sink: ((Map<String, Any?>) -> Unit)?) {
    eventSink = sink
  }

  fun addStateListener(listener: (LocalHostState) -> Unit) {
    stateStore.addListener(listener)
  }

  fun removeStateListener(listener: (LocalHostState) -> Unit) {
    stateStore.removeListener(listener)
  }

  fun snapshot(): LocalHostState = stateStore.snapshot()

  fun snapshotMap(): Map<String, Any?> = snapshot().toMap()

  fun storagePaths(): Map<String, String> {
    storage.ensureBaseDirectories()
    return storage.storagePathsMap()
  }

  suspend fun getState(): Map<String, Any?> =
    withContext(Dispatchers.IO) {
      if (stateStore.snapshot().phase == LocalHostPhase.UNINITIALIZED) {
        runCatching { refreshAgentsInternal(probeMissing = false) }
      }
      snapshotMap()
    }

  suspend fun ensureRuntimeAndStart(): Map<String, Any?> =
    ensureMutex.withLock { ensureLocked(isRestart = false) }

  suspend fun restartOrcad(): Map<String, Any?> {
    shouldKeepRunning = false
    return ensureMutex.withLock {
      withContext(Dispatchers.IO) {
        stateStore.setStopping("Restarting orcad")
        supervisor.stop()
        crashCounter.set(0)
        ensureLocked(isRestart = true)
      }
    }
  }

  suspend fun stopOrcad(): Map<String, Any?> {
    shouldKeepRunning = false
    return ensureMutex.withLock {
      withContext(Dispatchers.IO) {
        crashCounter.set(0)
        stateStore.setStopping("Stopping orcad")
        supervisor.stop()
        stopForegroundService()
        stateStore.markStopped("Stopped")
        snapshotMap()
      }
    }
  }

  suspend fun refreshAgents(): Map<String, Any?> =
    withContext(Dispatchers.IO) {
      agentMutex.withLock {
        refreshAgentsInternal(probeMissing = true)
        snapshotMap()
      }
    }

  suspend fun installOrUpdateAgent(agentId: String): Map<String, Any?> {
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
        try {
          agentInstallers().installerFor(id).installOrUpdate(rootfs, abi) { _ -> }
        } catch (error: Throwable) {
          val local =
            error as? LocalHostException
              ?: LocalHostException("agent_install_failed", "Unable to install ${id.wire}: ${error.message}", error)
          updatingAgents.remove(id)
          stateStore.setAgentUpdating(id, false)
          refreshAgentsInternal(probeMissing = false)
          throw local
        }
        updatingAgents.remove(id)
        stateStore.setAgentUpdating(id, false)
        refreshAgentsInternal(probeMissing = false)
        snapshotMap()
      }
    }
  }

  fun onForegroundServiceStarted() {
    serviceRequested = true
  }

  fun onForegroundServiceStopRequested() {
    scope.launch { runCatching { stopOrcad() } }
  }

  fun onForegroundServiceDestroyed() {
    serviceRequested = false
    if (!shouldKeepRunning && supervisor.isRunning()) {
      supervisor.stop()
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
        val manifest = loadManifest()
        val proot = prootPaths()
        val rootfsManager =
          DebianRootfsManager(
            storage = storage,
            abi = abi,
            proot = proot,
            downloader = downloader,
            textFetcher = textFetcher,
            runner = runner,
          )
        val rootfs =
          rootfsManager.ensureInstalled { progress ->
            if (!isRestart) {
              stateStore.updateProgress(0.05 + progress * 0.35, "Preparing Debian rootfs")
            }
          }
        knownRootfs = rootfs
        stateStore.markRootfsReady(true)
        val runtime =
          runtimeSlotManager().ensureActive(manifest, abi) { progress ->
            if (!isRestart) {
              stateStore.updateProgress(0.4 + progress * 0.35, "Installing orcad runtime")
            }
          }
        knownRuntime = runtime
        stateStore.markRuntimeVersion(runtime.version)
        refreshAgentsInternal(probeMissing = false)

        // Host adaptations 1 and 2 are re-applied before every launch.
        DataDirectoryPreparer.ensureDataDirectory(storage.orcadDataDir)
        SyntheticProcStat.write(
          storage.syntheticProcStatFile,
          SyntheticProcStat.btimeSeconds(System.currentTimeMillis(), SystemClock.elapsedRealtime()),
          Runtime.getRuntime().availableProcessors(),
        )

        stateStore.setStartingOrcad(message = if (isRestart) "Restarting orcad" else "Starting orcad")
        if (!serviceRequested) {
          LocalHostForegroundService.start(appContext)
          serviceRequested = true
        }
        val readiness = startOrcadAndAwaitReadiness(proot, rootfs, runtime)
        val pairing =
          readiness.pairing
            ?: throw LocalHostException(
              "pairing_missing",
              "orcad readiness did not include a mobile pairing URL",
            )
        crashCounter.set(0)
        shouldKeepRunning = true
        stateStore.markReady(pairing, runtime.version, supervisor.pid())
        if (!supervisor.isRunning()) {
          handleUnexpectedExit(-1, 0L)
        }
        snapshotMap()
      } catch (error: Throwable) {
        shouldKeepRunning = false
        supervisor.stop()
        stopForegroundService()
        val local =
          error as? LocalHostException
            ?: LocalHostException("orcad_start_failed", error.message ?: "Unable to start local runtime", error)
        stateStore.markError(local.code, local.message ?: local.code)
        throw local
      }
    }

  private suspend fun startOrcadAndAwaitReadiness(
    proot: ProotPaths,
    rootfs: File,
    runtime: InstalledOrcadRuntime,
  ): OrcadReadiness {
    val readiness = CompletableDeferred<OrcadReadiness>()
    val logFile = File(storage.logsDir, "orcad.log")
    val spec =
      OrcadLaunchSpec(
        command =
          ProotCommandBuilder.orcadCommand(
            proot = proot,
            rootfs = rootfs,
            runtime = runtime,
            dataDirectory = storage.orcadDataDir,
            syntheticProcStat = storage.syntheticProcStatFile,
          ),
        environment = ProotCommandBuilder.orcadEnvironment(proot, storage.prootTmpDir, runtime),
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

  private fun handleUnexpectedExit(
    exitCode: Int,
    ranForMillis: Long,
  ) {
    if (!shouldKeepRunning) return
    scope.launch {
      ensureMutex.withLock {
        if (!shouldKeepRunning || supervisor.isRunning()) return@withLock
        if (stateStore.snapshot().phase != LocalHostPhase.READY) return@withLock
        val attempt =
          if (ranForMillis >= STABLE_RUN_MILLIS) {
            crashCounter.set(1)
            1
          } else {
            crashCounter.incrementAndGet().coerceAtLeast(1)
          }
        val backoffMillis =
          (BASE_RESTART_DELAY_MILLIS * (1L shl (attempt - 1).coerceIn(0, 4)))
            .coerceAtMost(MAX_RESTART_DELAY_MILLIS)
        stateStore.setStartingOrcad(
          message = "orcad exited ($exitCode); restarting in ${backoffMillis / 1000}s",
        )
        delay(backoffMillis)
        if (!shouldKeepRunning) return@withLock
        try {
          val proot = prootPaths()
          val rootfs =
            knownRootfs ?: findActiveRootfs()
              ?: throw LocalHostException("rootfs_missing", "The Debian rootfs is missing")
          val runtime =
            knownRuntime ?: runtimeSlotManager().activeRuntime()
              ?: throw LocalHostException("runtime_missing", "The orcad runtime is missing")
          DataDirectoryPreparer.ensureDataDirectory(storage.orcadDataDir)
          SyntheticProcStat.write(
            storage.syntheticProcStatFile,
            SyntheticProcStat.btimeSeconds(System.currentTimeMillis(), SystemClock.elapsedRealtime()),
            Runtime.getRuntime().availableProcessors(),
          )
          val readiness = startOrcadAndAwaitReadiness(proot, rootfs, runtime)
          val pairing =
            readiness.pairing
              ?: throw LocalHostException(
                "pairing_missing",
                "orcad readiness did not include a mobile pairing URL",
              )
          crashCounter.set(0)
          stateStore.markReady(pairing, runtime.version, supervisor.pid())
          if (!supervisor.isRunning()) {
            handleUnexpectedExit(-1, 0L)
          }
        } catch (error: Throwable) {
          shouldKeepRunning = false
          stopForegroundService()
          val local =
            error as? LocalHostException
              ?: LocalHostException("orcad_restart_failed", error.message ?: "orcad restart failed", error)
          stateStore.markError(local.code, local.message ?: local.code)
        }
      }
    }
  }

  private fun refreshAgentsInternal(probeMissing: Boolean) {
    val rootfs = findActiveRootfs()
    val overrides = mutableMapOf<LocalHostAgentId, String>()
    if (rootfs != null && probeMissing) {
      val markers = AgentVersionMarkers.read(rootfs)
      for (id in listOf(LocalHostAgentId.OPENCODE, LocalHostAgentId.CODEX)) {
        if (id in markers) continue
        if (!AgentBinaryPaths.binary(rootfs, id).isFile) continue
        val version = runCatching { probeVersion(rootfs, id) }.getOrNull() ?: continue
        overrides[id] = version
        runCatching { AgentVersionMarkers.write(rootfs, id, version) }
      }
    }
    val snapshot =
      AgentStatusAggregator.aggregate(
        rootfs = rootfs,
        updating = updatingAgents.toSet(),
        versionOverride = overrides,
      )
    stateStore.setAgents(snapshot)
  }

  private fun probeVersion(
    rootfs: File,
    id: LocalHostAgentId,
  ): String? {
    val proot = prootPaths()
    val binary = AgentBinaryPaths.binary(rootfs, id).absolutePath
    val command =
      ProotCommandBuilder.rootfsCommand(
        proot = proot,
        rootfs = rootfs,
        workingDirectory = "/root",
        command = listOf(binary, "--version"),
        includeSystemBind = false,
      )
    val output =
      runner.runCapture(
        command = command,
        environment = ProotCommandBuilder.guestEnvironment(proot, storage.prootTmpDir),
        timeoutMillis = VERSION_PROBE_TIMEOUT_MILLIS,
      )
    return AgentVersionParser.parse(output)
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
    val json =
      when {
        storage.manifestFile.isFile -> storage.manifestFile.readText()
        else ->
          try {
            appContext.assets.open(StoragePaths.MANIFEST_FILE_NAME)
              .bufferedReader(Charsets.UTF_8)
              .use { it.readText() }
          } catch (error: Exception) {
            throw LocalHostException(
              "manifest_missing",
              "orcad-artifact-manifest.json is missing from app assets and ${storage.manifestFile.absolutePath}",
              error,
            )
          }
      }
    return try {
      OrcadArtifactManifestParser.parse(json)
    } catch (error: Exception) {
      throw LocalHostException("manifest_invalid", error.message ?: "Invalid orcad-artifact-manifest.json", error)
    }
  }

  private fun prootPaths(): ProotPaths =
    cachedProot ?: ProotBinaries.resolve(
      nativeLibraryDir = File(appContext.applicationInfo.nativeLibraryDir),
      privateDataDir = storage.privateDataDir,
      abi = abi,
    ).also { cachedProot = it }

  private fun runtimeSlotManager(): OrcadRuntimeSlotManager =
    OrcadRuntimeSlotManager(
      slotsRoot = storage.runtimeSlotsDir,
      cacheDir = storage.cacheDir,
      downloader = downloader,
    )

  private fun agentInstallers(): AgentInstallers =
    AgentInstallers(
      cacheDir = storage.cacheDir,
      downloader = downloader,
      textFetcher = textFetcher,
    )

  private fun stopForegroundService() {
    serviceRequested = false
    LocalHostForegroundService.stop(appContext)
  }

  private fun resolveAbi(): String {
    val abis = Build.SUPPORTED_ABIS
    return abis.firstOrNull { it == "arm64-v8a" || it == "x86_64" } ?: abis.firstOrNull() ?: "arm64-v8a"
  }

  companion object {
    private const val READY_TIMEOUT_MILLIS = 120_000L
    private const val VERSION_PROBE_TIMEOUT_MILLIS = 12_000L
    private const val BASE_RESTART_DELAY_MILLIS = 1_000L
    private const val MAX_RESTART_DELAY_MILLIS = 15_000L
    private const val STABLE_RUN_MILLIS = 60_000L

    @Volatile private var instance: LocalHostController? = null

    fun get(context: Context): LocalHostController =
      instance ?: synchronized(this) {
        instance ?: LocalHostController(context.applicationContext).also { instance = it }
      }
  }
}
