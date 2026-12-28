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
  fun `original legacy mcode launcher assets are copied losslessly`() {
    val launcherDir = File(mobileDir(), "assets/orcam-launcher")
    val expectedSha256 =
      mapOf(
        "drawable-hdpi__mcode_icon_fg.png" to "a080b7dfd8e2089516f84aad7fa5fedb1edc5e1eaba4b0a21182254af89dfc92",
        "drawable-mdpi__mcode_icon_fg.png" to "a76a5a39856d8f3cbec2e31ac42cc8ee091ad8bd682d6de8c22514a3be953cbe",
        "drawable-xhdpi__mcode_icon_fg.png" to "b7c108cb745fbacec09fad8074588ac52c6f9f12578469a0e418ead01593e53a",
        "drawable-xxhdpi__mcode_icon_fg.png" to "a4341ceee336542b6954579524c567a648ad65603e89714f9263f9f72e47bf60",
        "drawable-xxxhdpi__mcode_icon_fg.png" to "5cfcf64ac489d83a7f571cba5c06bfe6a6ced8e2b493feaa07b7d360bb92bd36",
        "drawable__ic_notification.xml" to "24b49907a40fabb538c3f8decf4cefa7003f1ef0c4fb0311600e8214d76f84ae",
        "drawable__mcode_icon_bg.xml" to "cabe8b4da7b32ceb36d06cccd8ca8cbf323045752f811670934d6192280d66f1",
        "drawable__mcode_icon_mono.xml" to "712c185ea045fb9c67a6d4c5c979be3a737c2d7b1f667adce0a7cd8328c2c4e9",
        "mipmap-anydpi-v26__ic_launcher.xml" to "081f2572795d2ad0629fd683b9473860dfb0cf4934f1fde94d0ebcaeeb46d690",
        "mipmap-anydpi-v26__ic_launcher_round.xml" to "081f2572795d2ad0629fd683b9473860dfb0cf4934f1fde94d0ebcaeeb46d690",
        "mipmap-anydpi-v33__ic_launcher.xml" to "581a2239a3c50f14af55783ffdb95631499fe9241e8d07988b226d4ec8ffe386",
        "mipmap-anydpi-v33__ic_launcher_round.xml" to "581a2239a3c50f14af55783ffdb95631499fe9241e8d07988b226d4ec8ffe386",
        "mipmap-hdpi__ic_launcher.png" to "a2f31fc816de9423a0d8c0145cc5707b3b8174241ce3e7f145c746305421dca9",
        "mipmap-hdpi__ic_launcher_round.png" to "d8a2856ed90741072cd591e5e3d8555c6d79f5cd645d5a4f173434f4053024d5",
        "mipmap-mdpi__ic_launcher.png" to "a49e562dd3789f16517adf7f562deecf361c32c788b2e2d756640bce8fb87353",
        "mipmap-mdpi__ic_launcher_round.png" to "81aa7bab1757370065e0dd236b775f238f0bb2278643bb776ba9c1b2145fda58",
        "mipmap-xhdpi__ic_launcher.png" to "ea264ad2012af6fdde08e44696c0517b54d3083c6dd9482367db6c86f475155b",
        "mipmap-xhdpi__ic_launcher_round.png" to "ce46a033dbab567d8dc0c3c4408d4fac3710e2adebcc17eb52a42b8c482b2c30",
        "mipmap-xxhdpi__ic_launcher.png" to "446a5b402173be83f88aa33e243a583363818c335a826a98b35cbe1beee33b62",
        "mipmap-xxhdpi__ic_launcher_round.png" to "e284ef8fd994c826fb990ed669c2284a20059455f447fba18c2ceb49150cd3ea",
        "mipmap-xxxhdpi__ic_launcher.png" to "378638b643cd5e2e1bc3947d6a916d77f619a3f09f9d2c73e4fde8df373626cc",
        "mipmap-xxxhdpi__ic_launcher_round.png" to "02ea73f3d21fe6fceb2994fc8e35878c77c24b39be2a9e328cf276bb75c22215",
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
    assertTrue(File(launcherDir, "drawable__mcode_icon_bg.xml").readText().contains("#FFFFFFFF"))
    val mono = File(launcherDir, "drawable__mcode_icon_mono.xml").readText()
    assertTrue(mono.contains("#FF111317"))
    assertTrue(mono.contains("#FF68717E"))
    assertTrue(mono.contains("#FF949DAA"))
    assertTrue(File(launcherDir, "mipmap-anydpi-v33__ic_launcher.xml").readText().contains("<monochrome"))
    assertTrue(File(launcherDir, "drawable__ic_notification.xml").isFile)
  }

  @Test
  fun `app config registers orca-m package local host plugin and white adaptive icon`() {
    val mobile = mobileDir()
    val expo = JSONObject(File(mobile, "app.json").readText()).getJSONObject("expo")
    assertEquals("Orca-M", expo.getString("name"))
    val android = expo.getJSONObject("android")
    assertEquals("com.movn.orcam", android.getString("package"))
    assertEquals("./assets/orcam-launcher/mipmap-xxxhdpi__ic_launcher.png", expo.getString("icon"))
    assertEquals("./assets/orcam-launcher/mipmap-xxxhdpi__ic_launcher.png", android.getString("icon"))
    val adaptive = android.getJSONObject("adaptiveIcon")
    assertEquals("#FFFFFF", adaptive.getString("backgroundColor"))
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
