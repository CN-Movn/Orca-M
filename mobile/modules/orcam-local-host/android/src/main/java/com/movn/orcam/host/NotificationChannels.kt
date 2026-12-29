package com.movn.orcam.host

import android.app.NotificationChannel
import android.app.NotificationManager
import android.os.Build

data class NotificationChannelSpec(
  val id: String,
  val name: String,
  val description: String,
  val importance: Int,
  val showBadge: Boolean,
  val sound: Boolean,
  val vibration: Boolean,
  val lights: Boolean,
)

object NotificationChannels {
  const val LOCAL_HOST_CHANNEL_ID = "orcam_local_host_runtime_v1"

  val LOCAL_HOST_SPEC: NotificationChannelSpec get() = spec(java.util.Locale.getDefault())

  private fun spec(locale: java.util.Locale): NotificationChannelSpec {
    val zh = locale.language == "zh"
    val traditional = zh && (locale.script == "Hant" || (locale.script.isEmpty() && locale.country in listOf("TW", "HK", "MO")))
    return NotificationChannelSpec(
      id = LOCAL_HOST_CHANNEL_ID,
      name = if (traditional) "Orca-M 本機引擎" else if (zh) "Orca-M 本机引擎" else "Orca-M Local Engine",
      description = if (traditional) "保持本機引擎運作" else if (zh) "保持本机引擎运行" else "Keeps the local engine running.",
      importance = NotificationManager.IMPORTANCE_LOW,
      showBadge = false,
      sound = false,
      vibration = false,
      lights = false,
    )
  }

  fun localHostChannel(spec: NotificationChannelSpec = LOCAL_HOST_SPEC): NotificationChannel =
    NotificationChannel(spec.id, spec.name, spec.importance).apply {
      description = spec.description
      setShowBadge(spec.showBadge)
      if (spec.sound) {
        setSound(android.media.RingtoneManager.getDefaultUri(android.media.RingtoneManager.TYPE_NOTIFICATION), null)
      } else {
        setSound(null, null)
      }
      enableVibration(spec.vibration)
      enableLights(spec.lights)
    }

  fun ensureChannels(manager: NotificationManager?) {
    if (manager == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    manager.createNotificationChannel(localHostChannel())
  }
}
