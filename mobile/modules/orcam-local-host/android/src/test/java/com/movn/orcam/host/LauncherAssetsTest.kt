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
        "drawable-hdpi__mcode_icon_fg.png" to "60722a4c2a51ac955fdee6b235b1c2e43c49620d8db83ed41592b40ae94c587e",
        "drawable-hdpi__splashscreen_logo.png" to "557ba57a77b220bb26059f6aea9f9ec23997916d22ee0c8a9b2e85d8979e42e5",
        "drawable-mdpi__mcode_icon_fg.png" to "8ed82caee683f813c4860760496dace15f71a017a3b4d2d7574feb19172f443e",
        "drawable-mdpi__splashscreen_logo.png" to "064d4bf080e5adb7b5bbd06285ae551e8398d6db6d580808f827b950bbd597dd",
        "drawable-xhdpi__mcode_icon_fg.png" to "3fac709025bc6d3e794e6b791d6bb44f0dd1dc56e674f450d93d26eb9ff6bdb0",
        "drawable-xhdpi__splashscreen_logo.png" to "7ddf7479160b86c1edf0517eb92744dea74ac30bfc6ffaf9f173953259b321c0",
        "drawable-xxhdpi__mcode_icon_fg.png" to "7b485a689c9b0a7eb723a671bd6216020a642dc2885b5c3cfae8ad6b8974da62",
        "drawable-xxhdpi__splashscreen_logo.png" to "6a04fff10461924f11a9433860b0a6f2ed836520c66a9e14ca1be6adffac1b4c",
        "drawable-xxxhdpi__mcode_icon_fg.png" to "02ba020e075250f2c92ca4bab2b561ae03ea5ef8675f8004379114fe14bc847f",
        "drawable-xxxhdpi__splashscreen_logo.png" to "14c16bfbdaf09e560dd6227c8c831abfba6ebf4a234a6c86e8c97cb8df5eca7e",
        "drawable__ic_notification.xml" to "25fe051d827e6a6a8179cb10ee7ec8dd62b9be596143d95e6367fca1bdf3ca79",
        "drawable__mcode_icon_bg.xml" to "a409164e3e2812b4463e370d465d8a50f97f9c60a33be852014d45a54e94c0d2",
        "drawable__mcode_icon_mono.xml" to "5e2dc3bbae0e5eff8fb21debcdd270100b561d8fbd3b776612ee6a10656850c4",
        "mipmap-anydpi-v26__ic_launcher.xml" to "081f2572795d2ad0629fd683b9473860dfb0cf4934f1fde94d0ebcaeeb46d690",
        "mipmap-anydpi-v26__ic_launcher_round.xml" to "081f2572795d2ad0629fd683b9473860dfb0cf4934f1fde94d0ebcaeeb46d690",
        "mipmap-anydpi-v33__ic_launcher.xml" to "581a2239a3c50f14af55783ffdb95631499fe9241e8d07988b226d4ec8ffe386",
        "mipmap-anydpi-v33__ic_launcher_round.xml" to "581a2239a3c50f14af55783ffdb95631499fe9241e8d07988b226d4ec8ffe386",
        "mipmap-hdpi__ic_launcher.png" to "ae5a11bea024ce77667eeb35dd1b54bf99635455d3ab8b6e7e997d5c435c61ba",
        "mipmap-hdpi__ic_launcher_round.png" to "78ffc78fb1b4aba743c7080ec7220b84050f42dd22794e25dd49df6e9835f26a",
        "mipmap-mdpi__ic_launcher.png" to "b31c7701e99efd4b24812445601f1f7e13810db67986cb159329173a0f68ae7b",
        "mipmap-mdpi__ic_launcher_round.png" to "e4fc903f2a7cb05e345a9a2da6de67b2f9d556aae9addf1f62cb660de2c8b9cb",
        "mipmap-xhdpi__ic_launcher.png" to "01c05699a6abd4b5eea2b695eb2cad57f48b995552ff56196a1463e92ccd72a2",
        "mipmap-xhdpi__ic_launcher_round.png" to "745af16024308e054be2db770dea66e6915e2a67f3afe60d3fa272c11b1f4bc2",
        "mipmap-xxhdpi__ic_launcher.png" to "afdc5d6705dfd6ecabc4f4e2ad0ee5d7b298cf4cc38280f4b46fe04292b4fb9b",
        "mipmap-xxhdpi__ic_launcher_round.png" to "c7e8342c2a197767c96968dfeb787cac0ba91a0dce26be5d728fd78b8d721ca3",
        "mipmap-xxxhdpi__ic_launcher.png" to "5c9a10a9d9193dd6dcae3457aaf67684d0fda42e95c1eeabf3cf2f9ae49518c3",
        "mipmap-xxxhdpi__ic_launcher_round.png" to "014a1ebc159a7ee706ccf7ba3e83c99adf16977cbbec34e99632887b312701ed",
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
