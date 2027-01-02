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
  fun `Orca-M D1-b2 launcher assets match the approved artwork`() {
    val launcherDir = File(mobileDir(), "assets/orcam-launcher")
    val expectedSha256 =
      mapOf(
        "drawable-hdpi__mcode_icon_fg.png" to "3791a15ca12b33f4bfe05517dfd75fdad006ffcb8ff95a2ea7b75e7ab51e2735",
        "drawable-hdpi__splashscreen_logo.png" to "032e6b4c8b94c79b654e77fb42a9a610af625f37e76939def469939e7893cb34",
        "drawable-mdpi__mcode_icon_fg.png" to "46819317659ce3f1a9f13ade936ae16c1a2a34c81ad82b51ad11319cc78b7db2",
        "drawable-mdpi__splashscreen_logo.png" to "82b093dc55739dd257fc2db1c2443c795ec5c13f8eeaf3679f4eb0d623f868db",
        "drawable-xhdpi__mcode_icon_fg.png" to "f7b4921e232c0ac4f5b99c6ff039dfd93e551194ffdecbf8836571c469dba60f",
        "drawable-xhdpi__splashscreen_logo.png" to "92d01a2f80370dd439ed2fe3f7673ce8d585f2a8717a0beed51e2f447a6a098a",
        "drawable-xxhdpi__mcode_icon_fg.png" to "105456c854943f12f56441e0d80f0ec841dbefa40994bcae82bdbb30884d65cb",
        "drawable-xxhdpi__splashscreen_logo.png" to "6ecca80f88417bf5142afd7966e7dfc83ca18f36fc6dca031690694d437503cc",
        "drawable-xxxhdpi__mcode_icon_fg.png" to "c276f2489aa93588852bea12263e4c275e80a11be296e5741564565317ef2c83",
        "drawable-xxxhdpi__splashscreen_logo.png" to "0d62b6b36c54af486bb03d38e353d67b901a2098ec1c23fb8a45ed419a538757",
        "drawable__ic_notification.xml" to "52d74f4512360ff30ee394e0da05a062b5f055b6989ec46437b49b3b159b211c",
        "drawable__mcode_icon_bg.xml" to "a409164e3e2812b4463e370d465d8a50f97f9c60a33be852014d45a54e94c0d2",
        "drawable__mcode_icon_mono.xml" to "a30292a13669ade28c4a1fce786a113593b0aa7701ef62a5d07829ec3ccb0647",
        "mipmap-anydpi-v26__ic_launcher.xml" to "081f2572795d2ad0629fd683b9473860dfb0cf4934f1fde94d0ebcaeeb46d690",
        "mipmap-anydpi-v26__ic_launcher_round.xml" to "081f2572795d2ad0629fd683b9473860dfb0cf4934f1fde94d0ebcaeeb46d690",
        "mipmap-anydpi-v33__ic_launcher.xml" to "581a2239a3c50f14af55783ffdb95631499fe9241e8d07988b226d4ec8ffe386",
        "mipmap-anydpi-v33__ic_launcher_round.xml" to "581a2239a3c50f14af55783ffdb95631499fe9241e8d07988b226d4ec8ffe386",
        "mipmap-hdpi__ic_launcher.png" to "752128d67fd60cc7d6f891682771f10ccf1976052ec17878ea77b2165e61f764",
        "mipmap-hdpi__ic_launcher_round.png" to "a55b0e7bbf8101eb31dbebebaccbf39fc42e1f6861cee8dcfa66ac7db7fd8d0e",
        "mipmap-mdpi__ic_launcher.png" to "5838cc4bd20db935005f15543940f21699b01e94af8800ccede4f1dff669f870",
        "mipmap-mdpi__ic_launcher_round.png" to "52b5c279d96d476fbf5341581f77d21ab23a4e73d602eb2c7b23612e20bbb712",
        "mipmap-xhdpi__ic_launcher.png" to "c53b6ff75416d5117bed736a1d249657708d9a6387029fe1502e10406b08e124",
        "mipmap-xhdpi__ic_launcher_round.png" to "1627ce86f73fe45787e445b70befc7175b60516c2cfe84a633c523604e12ac19",
        "mipmap-xxhdpi__ic_launcher.png" to "0f4da387ee7237b8a14e3cd2aca0210c2c9cf672b9977a03c019588a589a7c30",
        "mipmap-xxhdpi__ic_launcher_round.png" to "1a14708d2f9b2ee0829165174cff5344bb0e6cd49ceaef80d03e46a35aa328b6",
        "mipmap-xxxhdpi__ic_launcher.png" to "059067c5e330c1c6199084143b8337c9883ec808d2eada5c531d0e97d8284891",
        "mipmap-xxxhdpi__ic_launcher_round.png" to "4e5a0df053e1dff08c79812466234c4dac82f868a44ae1f1adddb2f3a739c207",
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
