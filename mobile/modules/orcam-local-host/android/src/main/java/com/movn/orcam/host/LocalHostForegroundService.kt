package com.movn.orcam.host

import android.app.Notification
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat

internal data class LocalHostForegroundNotification(val title: String, val text: String)

internal fun localHostForegroundNotification(
  state: LocalHostState,
  zh: Boolean,
): LocalHostForegroundNotification {
  val text =
    when (state.phase) {
      LocalHostPhase.UNINITIALIZED -> if (zh) "待机" else "Idle"
      LocalHostPhase.INSTALLING_RUNTIME -> if (zh) "准备中" else "Preparing"
      LocalHostPhase.STARTING_ORCAD -> if (zh) "启动中" else "Starting"
      LocalHostPhase.READY -> if (zh) "运行中" else "Running"
      LocalHostPhase.STOPPING -> if (zh) "停止中" else "Stopping"
      LocalHostPhase.ERROR -> if (zh) "运行异常" else "Engine error"
    }
  return LocalHostForegroundNotification(if (zh) "Orca-M 本机引擎" else "Orca-M Local Engine", text)
}

/**
 * App-UID foreground service with a no-badge silent channel. It keeps the process promoted while
 * LocalHostController launches orcad and supervises restarts; stopping the host stops the service.
 */
class LocalHostForegroundService : Service() {
  private lateinit var controller: LocalHostController
  private var stateListener: ((LocalHostState) -> Unit)? = null
  @Volatile private var inForeground = false
  private var authorized = false
  @Volatile private var selfStopping = false
  @Volatile private var taskRemoving = false
  @Volatile private var stopRequested = false
  @Volatile private var destroyed = false
  private val notificationLock = Any()

  override fun onCreate() {
    super.onCreate()
    controller = LocalHostController.get(applicationContext)
    authorized = controller.isServiceAuthorized()
    val manager = getSystemService(NotificationManager::class.java)
    NotificationChannels.ensureChannels(manager)
    inForeground = try {
      val notification = buildNotification(controller.snapshot())
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
        startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
      } else {
        startForeground(NOTIFICATION_ID, notification)
      }
      true
    } catch (error: Throwable) {
      Log.e(TAG, "Unable to enter foreground", error)
      false
    }
    if (!inForeground) {
      synchronized(Companion) {
        starting = false
        wanted = false
      }
      stopSelf()
      return
    }
    if (!authorized) {
      // The Android 5-second startForeground contract is already satisfied; leave no idle ghost.
      Log.i(TAG, "Stopping unauthorized orcam local-host foreground service")
      selfStopping = true
      synchronized(Companion) {
        starting = false
        wanted = false
      }
      stopSelf()
      return
    }
    val listener: (LocalHostState) -> Unit = { state ->
      synchronized(notificationLock) {
        if (
          !destroyed &&
          inForeground &&
          !selfStopping &&
          !taskRemoving &&
          !stopRequested &&
          LocalHostBackgroundPolicy.shouldUpdateLiveNotification(
            phase = state.phase,
            authorized = controller.isServiceAuthorized(),
            alive = true,
          )
        ) {
          runCatching {
            getSystemService(NotificationManager::class.java)?.notify(NOTIFICATION_ID, buildNotification(state))
          }
        }
      }
    }
    stateListener = listener
    controller.addStateListener(listener)
    synchronized(Companion) { activeService = this }
  }

  override fun onStartCommand(
    intent: Intent?,
    flags: Int,
    startId: Int,
  ): Int {
    if (intent?.action == ACTION_STOP) {
      selfStopping = true
      synchronized(Companion) {
        starting = false
        wanted = false
      }
      controller.onForegroundServiceStopRequested()
      stopSelf()
      return START_NOT_STICKY
    }
    if (!authorized || selfStopping || intent == null) {
      if (intent == null && authorized && !selfStopping) {
        // OEM/service recreation with a persisted permission: recover the real engine, never idle.
        controller.onForegroundServiceRecreated()
        return START_NOT_STICKY
      }
      if (!authorized) {
        selfStopping = true
        synchronized(Companion) {
          starting = false
          wanted = false
        }
        stopSelf()
      }
      return START_NOT_STICKY
    }
    synchronized(Companion) {
      if (intent.getLongExtra("generation", -1) == generation) {
        starting = false
        if (!wanted) stopSelfResult(startId)
      }
    }
    return START_NOT_STICKY
  }

  override fun onTaskRemoved(rootIntent: Intent?) {
    if (LocalHostBackgroundPolicy.shouldStopOnTaskRemoved(controller.isBackgroundEnabledBlocking())) {
      taskRemoving = true
      controller.onForegroundServiceTaskRemoved { runCatching { stopSelf() } }
    }
    super.onTaskRemoved(rootIntent)
  }

  override fun onDestroy() {
    destroyed = true
    stateListener?.let(controller::removeStateListener)
    stateListener = null
    val lost = synchronized(Companion) {
      if (activeService === this) activeService = null
      val unexpected = wanted && !starting && !selfStopping && !taskRemoving
      if (unexpected) wanted = false
      unexpected
    }
    if (inForeground) {
      runCatching { stopForeground(STOP_FOREGROUND_REMOVE) }
      inForeground = false
    }
    synchronized(notificationLock) {
      runCatching { getSystemService(NotificationManager::class.java)?.cancel(NOTIFICATION_ID) }
    }
    if (lost) controller.onForegroundServiceDestroyed()
    super.onDestroy()
  }

  override fun onBind(intent: Intent?): IBinder? = null

  internal fun postCurrentNotification(): Boolean {
    val state = controller.snapshot()
    synchronized(notificationLock) {
      if (
        destroyed ||
        !inForeground ||
        selfStopping ||
        taskRemoving ||
        stopRequested ||
        !LocalHostBackgroundPolicy.shouldUpdateLiveNotification(
          phase = state.phase,
          authorized = controller.isServiceAuthorized(),
          alive = true,
        )
      ) {
        return false
      }
      val manager = getSystemService(NotificationManager::class.java) ?: return false
      return runCatching {
        manager.notify(NOTIFICATION_ID, buildNotification(state))
        true
      }.getOrElse { error ->
        Log.w(TAG, "Unable to refresh foreground notification", error)
        false
      }
    }
  }

  private fun buildNotification(state: LocalHostState): Notification {
    val openIntent = packageManager.getLaunchIntentForPackage(packageName)
    val contentIntent =
      openIntent?.let {
        PendingIntent.getActivity(
          this,
          0,
          it,
          PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
      }
    val zh = resources.configuration.locales[0].language == "zh"
    // Never show the initial idle copy in the shade; a live service is starting or running.
    val displayState = state.copy(phase = LocalHostBackgroundPolicy.notificationPhase(state.phase))
    val copy = localHostForegroundNotification(displayState, zh)
    val stopIntent =
      PendingIntent.getService(
        this,
        1,
        Intent(this, LocalHostForegroundService::class.java).setAction(ACTION_STOP),
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
      )
    val builder =
      NotificationCompat.Builder(this, NotificationChannels.LOCAL_HOST_CHANNEL_ID)
        .setSmallIcon(
          resources.getIdentifier("notification_icon", "drawable", packageName)
            .takeIf { it != 0 } ?: android.R.drawable.stat_notify_sync
        )
        .setGroup("orcam_local_service_group")
        .setContentTitle(copy.title)
        .setContentText(copy.text)
        .setOngoing(true)
        .setOnlyAlertOnce(true)
        .setSilent(true)
        .setShowWhen(false)
        .setCategory(NotificationCompat.CATEGORY_SERVICE)
        .addAction(0, if (zh) "停止" else "Stop", stopIntent)
    contentIntent?.let(builder::setContentIntent)
    val progress = displayState.progress
    if (displayState.phase == LocalHostPhase.INSTALLING_RUNTIME && progress != null) {
      builder.setProgress(100, (progress.coerceIn(0.0, 1.0) * 100).toInt(), false)
    }
    return builder.build()
  }

  companion object {
    private const val TAG = "LocalHostForegroundService"
    const val ACTION_START = "com.movn.orcam.host.LOCAL_HOST_START"
    const val ACTION_STOP = "com.movn.orcam.host.LOCAL_HOST_STOP"
    const val NOTIFICATION_ID = 7319

    @Volatile private var activeService: LocalHostForegroundService? = null

    /** Re-posts the current foreground notification after the user grants notification permission. */
    fun refreshNotification(): Boolean {
      val service = activeService ?: return false
      return service.postCurrentNotification()
    }

    // stopService() before onCreate calls startForeground triggers an
    // immediate ForegroundServiceDidNotStartInTimeException, so defer stops until then.
    private var wanted = false
    private var starting = false
    private var generation = 0L

    @Synchronized fun requested() = wanted

    @Synchronized fun start(context: Context) {
      wanted = true
      starting = true
      val intent = Intent(context, LocalHostForegroundService::class.java)
        .setAction(ACTION_START).putExtra("generation", ++generation)
      try {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
          ContextCompat.startForegroundService(context, intent)
        } else {
          context.startService(intent)
        }
      } catch (error: Exception) {
        wanted = false
        starting = false
        throw LocalHostException(
          "foreground_service_start_failed",
          "Unable to start local host foreground service: ${error.message}",
          error,
        )
      }
    }

    @Synchronized fun stop(context: Context) {
      wanted = false
      val service = activeService
      service?.stopRequested = true
      if (service != null && !starting) {
        runCatching { context.stopService(Intent(context, LocalHostForegroundService::class.java)) }
      }
    }
  }
}
