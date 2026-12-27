package expo.modules.mcodelocalhost

import android.app.NotificationChannel
import android.app.NotificationManager
import android.os.Build

object NotificationChannels {
  const val LOCAL_HOST_CHANNEL_ID = "mcode_local_host_runtime_v1"

  fun localHostChannel(): NotificationChannel =
    NotificationChannel(
      LOCAL_HOST_CHANNEL_ID,
      "MCode local host",
      NotificationManager.IMPORTANCE_LOW,
    ).apply {
      description = "Keeps the local Orca runtime and its agent CLIs running."
      setShowBadge(false)
      setSound(null, null)
      enableVibration(false)
      enableLights(false)
    }

  fun ensureChannels(manager: NotificationManager?) {
    if (manager == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    manager.createNotificationChannel(localHostChannel())
  }
}
