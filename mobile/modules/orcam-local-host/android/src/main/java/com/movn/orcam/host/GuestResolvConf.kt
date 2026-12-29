package com.movn.orcam.host

import android.content.Context
import android.net.ConnectivityManager
import java.io.File

/** Mirrors Android's live DNS servers into the PRoot guest instead of hardcoding public resolvers. */
object GuestResolvConf {
  private val FALLBACK = listOf("1.1.1.1", "8.8.8.8")

  fun render(context: Context): String {
    val servers = linkedSetOf<String>()
    runCatching {
      val manager =
        context.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
          ?: return@runCatching
      val active = manager.activeNetwork
      val networks = buildList {
        if (active != null) add(active)
        runCatching { manager.allNetworks.forEach { add(it) } }
      }
      for (network in networks) {
        val properties = manager.getLinkProperties(network) ?: continue
        for (address in properties.dnsServers) {
          val host = address.hostAddress?.substringBefore('%')?.trim().orEmpty()
          if (host.isNotEmpty()) servers += host
        }
      }
    }
    if (servers.isEmpty()) servers += FALLBACK
    return servers.joinToString("") { "nameserver $it\n" }
  }

  fun write(context: Context, file: File, rootfs: File? = null) {
    val content = render(context)
    runCatching {
      file.parentFile?.mkdirs()
      AgentAuthStore.writeAtomic(file, content)
    }
    if (rootfs != null && rootfs.isDirectory) {
      runCatching {
        val guest = File(rootfs, "etc/resolv.conf")
        guest.parentFile?.mkdirs()
        guest.writeText(content)
      }
    }
  }
}
