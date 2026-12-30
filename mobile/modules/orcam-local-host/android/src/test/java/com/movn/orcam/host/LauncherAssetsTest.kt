package com.movn.orcam.host

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class LauncherAssetsTest {
  private fun mobileDir(): File {
    var candidate: File? = File("").absoluteFile
    while (candidate != null) {
      val moduleDir = File(candidate, "mobile/modules/orcam-local-host/android")
      if (File(moduleDir, "src/main/jniLibs").isDirectory) {
        val mobile = File(candidate, "mobile").canonicalFile
        assertTrue("mobile/app.json missing at ${mobile.path}", File(mobile, "app.json").isFile)
        return mobile
      }
      if (File(candidate, "app.json").isFile && File(candidate, "modules/orcam-local-host/android/src/main/jniLibs").isDirectory) {
        return candidate.canonicalFile
      }
      candidate = candidate.parentFile
    }
    error("Unable to locate Orca-M mobile project directory")
  }

  @Test
  fun `Orca-M swoop launcher assets match the approved artwork`() {
    val launcherDir = File(mobileDir(), "assets/orcam-launcher")
    val expectedSha256 =
      mapOf(
        "drawable-hdpi__mcode_icon_fg.png" to "25635197c4c35f9dcaf2d6eb2dbcd0f37e4a3529dd32770f59da34d1b278dad5",
        "drawable-hdpi__splashscreen_logo.png" to "37a5779c193a3ed892e71d572c64730d2e178b845bad671395d32e1903e8e10b",
        "drawable-mdpi__mcode_icon_fg.png" to "0a0218414f227c516698b1a80d2c176692bd1f44974886f9f2d9d7beaecc50f1",
        "drawable-mdpi__splashscreen_logo.png" to "2d6b146557a511ceeb34898a689c74d9b259e2b98ff66de5cc0f1ef9eca9501a",
        "drawable-xhdpi__mcode_icon_fg.png" to "0aa95b716e034f01e04739d2a49018dae17e8f105eca7c5be71ff8569ba33122",
        "drawable-xhdpi__splashscreen_logo.png" to "80c3e741ae1ea7dbffb2a75d195d871ee65c8329a1e0e3e9b5d6b155a6b692ee",
        "drawable-xxhdpi__mcode_icon_fg.png" to "1374bcfc04cc1d15dadbec8a232ae902b1abc5c8143f1759d2b04ef474590997",
        "drawable-xxhdpi__splashscreen_logo.png" to "ba542ffcfae768f984d1344d78e50fb36b72e08404e17046959226af6be45835",
        "drawable-xxxhdpi__mcode_icon_fg.png" to "37a5779c193a3ed892e71d572c64730d2e178b845bad671395d32e1903e8e10b",
        "drawable-xxxhdpi__splashscreen_logo.png" to "7a654413c6b4ec22ce627b45570ccf95154a74e85d14f047c1f9acce21472ece",
        "drawable__ic_notification.xml" to "25fe051d827e6a6a8179cb10ee7ec8dd62b9be596143d95e6367fca1bdf3ca79",
        "drawable__mcode_icon_bg.xml" to "a409164e3e2812b4463e370d465d8a50f97f9c60a33be852014d45a54e94c0d2",
        "drawable__mcode_icon_mono.xml" to "54054bb8f250b0bd3d699eb010384c43b6a253a28eee4371416eeac5af2331ed",
        "mipmap-anydpi-v26__ic_launcher.xml" to "081f2572795d2ad0629fd683b9473860dfb0cf4934f1fde94d0ebcaeeb46d690",
        "mipmap-anydpi-v26__ic_launcher_round.xml" to "081f2572795d2ad0629fd683b9473860dfb0cf4934f1fde94d0ebcaeeb46d690",
        "mipmap-anydpi-v33__ic_launcher.xml" to "581a2239a3c50f14af55783ffdb95631499fe9241e8d07988b226d4ec8ffe386",
        "mipmap-anydpi-v33__ic_launcher_round.xml" to "581a2239a3c50f14af55783ffdb95631499fe9241e8d07988b226d4ec8ffe386",
        "mipmap-hdpi__ic_launcher.png" to "85e4cea544e8e50b55172ecccec4b3e7daa37277826d63e63feceb8a9c21b0e8",
        "mipmap-hdpi__ic_launcher_round.png" to "2cc83a31b2e8d16e7ea25c1dbdec428525e58694b6d1ede9ec036f13f63a0903",
        "mipmap-mdpi__ic_launcher.png" to "1250ce7023f70b924e9ba73121bb39c60fd15d9dcaa35f304aaf67e3cd2083f9",
        "mipmap-mdpi__ic_launcher_round.png" to "a7c18fe1100022835aafb310e2927981715d5addd2a5171023abe6a30d6fac99",
        "mipmap-xhdpi__ic_launcher.png" to "5f86b2f4994350cac2b45096635928bc91d4b862f4e943ccc24d0ab8e994dbe5",
        "mipmap-xhdpi__ic_launcher_round.png" to "e7b6b629b0ac2038fa0b63e6793802420a71262495dbc45edd82695a1bc31368",
        "mipmap-xxhdpi__ic_launcher.png" to "f2a2f28ecd553a4070d92acaa07444f40d64dfd3647a59cba3e47c216d258ca3",
        "mipmap-xxhdpi__ic_launcher_round.png" to "0bdc7fb9c09076ecb0d29638766779ad8758a2eb55b91ccaf1826c8ea94094b3",
        "mipmap-xxxhdpi__ic_launcher.png" to "d97788a240f2ea496d0ed4f120d44be37ef1ac93b2db48d3350d9ba74fcb6981",
        "mipmap-xxxhdpi__ic_launcher_round.png" to "5359de0059f997dece3e286c53cac94eede669e01c10344e5d5b07a869f6b845",
      )
    for ((name, expected) in expectedSha256) {
      val file = File(launcherDir, name)
      assertTrue("missing launcher asset $name", file.isFile)
      val actual =
        if (name.endsWith(".png")) {
          Hashing.sha256Hex(file)
        } else {
          Hashing.sha256Hex(file.readText().replace("\r\n", "\n").toByteArray(Charsets.UTF_8))
        }
      assertEquals("launcher asset changed: $name", expected, actual)
    }
    assertTrue(File(launcherDir, "drawable__mcode_icon_bg.xml").readText().contains("#FF000000"))
    val mono = File(launcherDir, "drawable__mcode_icon_mono.xml").readText()
    assertTrue(mono.contains("#FFFFFFFF"))
    assertTrue(File(launcherDir, "mipmap-anydpi-v33__ic_launcher.xml").readText().contains("<monochrome"))
    assertTrue(File(launcherDir, "drawable__ic_notification.xml").isFile)
  }

  @Test
  fun `app config registers orca-m package local host plugin and black adaptive icon`() {
    val mobile = mobileDir()
    val expo = JSONObject(File(mobile, "app.json").readText()).getJSONObject("expo")
    assertEquals("Orca-M", expo.getString("name"))
    val android = expo.getJSONObject("android")
    assertEquals("com.movn.orcam", android.getString("package"))
    assertEquals("./assets/orcam-launcher/mipmap-xxxhdpi__ic_launcher.png", expo.getString("icon"))
    assertEquals("./assets/orcam-launcher/mipmap-xxxhdpi__ic_launcher.png", android.getString("icon"))
    val adaptive = android.getJSONObject("adaptiveIcon")
    assertEquals("#000000", adaptive.getString("backgroundColor"))
    val foreground = File(mobile, adaptive.getString("foregroundImage").removePrefix("./"))
    val monochrome = File(mobile, adaptive.getString("monochromeImage").removePrefix("./"))
    val icon = File(mobile, android.getString("icon").removePrefix("./"))
    assertTrue(foreground.isFile)
    assertTrue(monochrome.isFile)
    assertTrue(icon.isFile)
    val plugins = expo.getJSONArray("plugins")
    val registered = (0 until plugins.length()).any { index ->
      val value = plugins.get(index)
      value == "./plugins/android-orcam-local-host.js" ||
        (value is org.json.JSONArray && value.length() > 0 && value.getString(0) == "./plugins/android-orcam-local-host.js")
    }
    assertTrue("android-orcam-local-host plugin must be registered", registered)

    val plugin = File(mobile, "plugins/android-orcam-local-host.js").readText()
    assertTrue(plugin.contains("useLegacyPackaging = true"))
    assertTrue(plugin.contains("copyLauncherResources"))
    assertTrue(plugin.contains("validateProotPayload"))
    assertTrue(plugin.contains("PROOT_REQUIRED_FILES"))
    assertTrue(plugin.contains("mipmap/ic_launcher"))
    assertNotNull(File(mobile, "modules/orcam-local-host/README.md").takeIf { it.isFile })
  }
}
