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
        "drawable-hdpi__mcode_icon_fg.png" to "3e793a5090f6758629b075ae437128097dad34b88ace2ab5d750727f9a6ceeeb",
        "drawable-mdpi__mcode_icon_fg.png" to "270a0ed4489091dd23d7b4f336b480edf9af37ce10e2ff496fa702114a016278",
        "drawable-xhdpi__mcode_icon_fg.png" to "61d7564d9e5dabfa0b2c0381a439cf20f0802a941c437d3bf4d81edcc0cb6ea4",
        "drawable-xxhdpi__mcode_icon_fg.png" to "fdac8664d50ddced2fe2d7446805a552a942f2fd935fbc07eb077db83722928c",
        "drawable-xxxhdpi__mcode_icon_fg.png" to "10f1851554f596be9e5bce588a8cc962292c39a32bb0d0a6ece34ff9f9de0fbd",
        "drawable__ic_notification.xml" to "25fe051d827e6a6a8179cb10ee7ec8dd62b9be596143d95e6367fca1bdf3ca79",
        "drawable__mcode_icon_bg.xml" to "cabe8b4da7b32ceb36d06cccd8ca8cbf323045752f811670934d6192280d66f1",
        "drawable__mcode_icon_mono.xml" to "214c67fe9f701ca21b2d1cab84b0b41c56574fa94330269bcbff705f2e4620a5",
        "mipmap-anydpi-v26__ic_launcher.xml" to "081f2572795d2ad0629fd683b9473860dfb0cf4934f1fde94d0ebcaeeb46d690",
        "mipmap-anydpi-v26__ic_launcher_round.xml" to "081f2572795d2ad0629fd683b9473860dfb0cf4934f1fde94d0ebcaeeb46d690",
        "mipmap-anydpi-v33__ic_launcher.xml" to "581a2239a3c50f14af55783ffdb95631499fe9241e8d07988b226d4ec8ffe386",
        "mipmap-anydpi-v33__ic_launcher_round.xml" to "581a2239a3c50f14af55783ffdb95631499fe9241e8d07988b226d4ec8ffe386",
        "mipmap-hdpi__ic_launcher.png" to "a565025576ddb4ea2aadcb769df4b1094f0ee7c21e7fac12bbae2ef0fa80b190",
        "mipmap-hdpi__ic_launcher_round.png" to "ef672d8130bf160b5460357360e804c481f7f45ccbeb1ee4b1a0ccce81f849ac",
        "mipmap-mdpi__ic_launcher.png" to "fd418abaef8b833328cc39dccca5d563a9a0b0b446721e028a10d88365ffd9e6",
        "mipmap-mdpi__ic_launcher_round.png" to "e8c089ccdd245b1aa4d80e0d6fed3a26193bcd1efd877cb473337fbf3939807a",
        "mipmap-xhdpi__ic_launcher.png" to "6ef6a5780b410949745ce608671819be87fcdf51e5116dedd8d214ca17220f54",
        "mipmap-xhdpi__ic_launcher_round.png" to "e6615aabe6e068797f4af5c689a48191b4a572acc964d92dd87cdf8044514b49",
        "mipmap-xxhdpi__ic_launcher.png" to "36c27ce0c164bf02c51dd964e6b2fa8a7dbda042d5dd8b76115ed46fcf5168a7",
        "mipmap-xxhdpi__ic_launcher_round.png" to "6790b873b0adf843ec49881b57d93a233a84f06590ae42e258471bd62f82eded",
        "mipmap-xxxhdpi__ic_launcher.png" to "b1ccc9297344d71750e18a00a38d6e094459f67fa70af4350253b1fe26e08140",
        "mipmap-xxxhdpi__ic_launcher_round.png" to "f020d9c7fd1ac0add6139869896d144f186a4f44d52bdac725e4f38078fc001c",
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
