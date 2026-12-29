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

  val LOCAL_HOST_SPEC =
    NotificationChannelSpec(
      id = LOCAL_HOST_CHANNEL_ID,
      name = if (java.util.Locale.getDefault().language == "zh") "Orca-M 本机引擎" else "Orca-M Local Engine",
      description = if (java.util.Locale.getDefault().language == "zh") "保持本机引擎运行" else "Keeps the local engine running.",
      importance = NotificationManager.IMPORTANCE_LOW,
      showBadge = false,
      sound = false,
      vibration = false,
      lights = false,
    )

  fun localHostChannel(): NotificationChannel =
    NotificationChannel(LOCAL_HOST_SPEC.id, LOCAL_HOST_SPEC.name, LOCAL_HOST_SPEC.importance).apply {
      description = LOCAL_HOST_SPEC.description
      setShowBadge(LOCAL_HOST_SPEC.showBadge)
      if (LOCAL_HOST_SPEC.sound) {
        setSound(android.media.RingtoneManager.getDefaultUri(android.media.RingtoneManager.TYPE_NOTIFICATION), null)
      } else {
        setSound(null, null)
      }
      enableVibration(LOCAL_HOST_SPEC.vibration)
      enableLights(LOCAL_HOST_SPEC.lights)
    }

  fun ensureChannels(manager: NotificationManager?) {
    if (manager == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    manager.createNotificationChannel(localHostChannel())
  }
}
