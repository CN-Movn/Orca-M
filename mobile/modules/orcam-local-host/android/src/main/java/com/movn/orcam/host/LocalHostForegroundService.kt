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
  private var inForeground = false

  override fun onCreate() {
    super.onCreate()
    controller = LocalHostController.get(applicationContext)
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
      stopSelf()
      return
    }
    activeService = this
    val listener: (LocalHostState) -> Unit = { state ->
      runCatching {
        getSystemService(NotificationManager::class.java)?.notify(NOTIFICATION_ID, buildNotification(state))
      }
    }
    stateListener = listener
    controller.addStateListener(listener)
    inForeground = true
    isForeground = true
    if (pendingStop) {
      pendingStop = false
      stopSelf()
    }
  }

  override fun onStartCommand(
    intent: Intent?,
    flags: Int,
    startId: Int,
  ): Int {
    if (intent?.action == ACTION_STOP) {
      controller.onForegroundServiceStopRequested()
      stopSelf()
      return START_NOT_STICKY
    }
    if (inForeground) {
      controller.onForegroundServiceStarted()
    }
    return START_NOT_STICKY
  }

  override fun onDestroy() {
    if (activeService === this) {
      activeService = null
    }
    stateListener?.let(controller::removeStateListener)
    stateListener = null
    isForeground = false
    if (inForeground) {
      runCatching { stopForeground(STOP_FOREGROUND_REMOVE) }
      inForeground = false
    }
    controller.onForegroundServiceDestroyed()
    super.onDestroy()
  }

  override fun onBind(intent: Intent?): IBinder? = null

  internal fun postCurrentNotification(): Boolean {
    if (!inForeground) {
      return false
    }
    val manager = getSystemService(NotificationManager::class.java) ?: return false
    return runCatching {
      manager.notify(NOTIFICATION_ID, buildNotification(controller.snapshot()))
      true
    }.getOrElse { error ->
      Log.w(TAG, "Unable to refresh foreground notification", error)
      false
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
    val copy = localHostForegroundNotification(state, zh)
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
    contentIntent?.let(builder::setContentIntent)
    val progress = state.progress
    if (state.phase == LocalHostPhase.INSTALLING_RUNTIME && progress != null) {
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
    @Volatile private var isForeground = false

    @Volatile private var pendingStop = false

    fun start(context: Context) {
      pendingStop = false
      val intent =
        Intent(context, LocalHostForegroundService::class.java).setAction(ACTION_START)
      try {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
          ContextCompat.startForegroundService(context, intent)
        } else {
          context.startService(intent)
        }
      } catch (error: Exception) {
        throw LocalHostException(
          "foreground_service_start_failed",
          "Unable to start local host foreground service: ${error.message}",
          error,
        )
      }
    }

    fun stop(context: Context) {
      if (isForeground) {
        runCatching { context.stopService(Intent(context, LocalHostForegroundService::class.java)) }
      } else {
        pendingStop = true
      }
    }
  }
}
