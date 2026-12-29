package com.movn.orcam.host

data class MuslRuntimeLib(
  val filename: String,
  val sha256: String,
  val sizeBytes: Long,
  val apkUrl: String,
  val apkSha256: String,
  val apkSizeBytes: Long,
  val apkEntry: String,
)

/**
 * OpenCode publishes musl binaries that link a musl-built libstdc++/libgcc. Debian only ships the
 * glibc variants under /usr/lib/<triple>-linux-gnu, so bundle Alpine's musl runtime libraries.
 */
object MuslRuntimeLibs {
  private fun lib(
    abi: String,
    name: String,
    sha256: String,
    sizeBytes: Long,
    apkUrl: String,
    apkSha256: String,
    apkSizeBytes: Long,
    apkEntry: String,
  ) = MuslRuntimeLib(
    filename = "musl-$name-$abi.so",
    sha256 = sha256,
    sizeBytes = sizeBytes,
    apkUrl = apkUrl,
    apkSha256 = apkSha256,
    apkSizeBytes = apkSizeBytes,
    apkEntry = apkEntry,
  )

  private val libstdcxx =
    mapOf(
      "x86_64" to
        lib(
          abi = "x86_64",
          name = "libstdcxx",
          sha256 = "3d302ea75eee195ed28e974e8f79a75db6abd5f4b86e807afdf157c0d273babb",
          sizeBytes = 2_398_664L,
          apkUrl = "https://dl-cdn.alpinelinux.org/alpine/v3.17/main/x86_64/libstdc++-12.2.1_git20220924-r4.apk",
          apkSha256 = "495a88687dbc7a63e44c6555f1b6aca6ba80f772d359623f4da5edc362afae08",
          apkSizeBytes = 800_687L,
          apkEntry = "usr/lib/libstdc++.so.6.0.30",
        ),
      "arm64-v8a" to
        lib(
          abi = "arm64-v8a",
          name = "libstdcxx",
          sha256 = "1ea5e2a290a59dcb1952dfce49288614c88b436d58119948c17eacc9c02140b8",
          sizeBytes = 2_361_696L,
          apkUrl = "https://dl-cdn.alpinelinux.org/alpine/v3.17/main/aarch64/libstdc++-12.2.1_git20220924-r4.apk",
          apkSha256 = "57b51627a9694bcf3c2a664b57e5d3626b3b0d74e0a030ba24a93b2160836c70",
          apkSizeBytes = 767_340L,
          apkEntry = "usr/lib/libstdc++.so.6.0.30",
        ),
    )

  private val libgcc =
    mapOf(
      "x86_64" to
        lib(
          abi = "x86_64",
          name = "libgcc",
          sha256 = "129f75c688ae122d337692697ff1d9f29bc5c601ddb8e9e5da8b25574b075711",
          sizeBytes = 120_672L,
          apkUrl = "https://dl-cdn.alpinelinux.org/alpine/v3.17/main/x86_64/libgcc-12.2.1_git20220924-r4.apk",
          apkSha256 = "2c0282ec5c2d78fe94b1e0ab676d6fe675e6656796b8a92e29ce4b17234add6a",
          apkSizeBytes = 54_809L,
          apkEntry = "usr/lib/libgcc_s.so.1",
        ),
      "arm64-v8a" to
        lib(
          abi = "arm64-v8a",
          name = "libgcc",
          sha256 = "6b424cf79aa3c814757096a7f7e2cb3c5d54dd5cb60f77523b9cb98ff82f15c1",
          sizeBytes = 132_808L,
          apkUrl = "https://dl-cdn.alpinelinux.org/alpine/v3.17/main/aarch64/libgcc-12.2.1_git20220924-r4.apk",
          apkSha256 = "4247daeec6d4f005c2c5e420c49b12f3deadb5640f0eb58e8e1a3c8cd0a32206",
          apkSizeBytes = 43_319L,
          apkEntry = "usr/lib/libgcc_s.so.1",
        ),
    )

  fun libstdcxxFor(abi: String): MuslRuntimeLib =
    libstdcxx[abi]
      ?: throw LocalHostException("unsupported_abi", "Unsupported ABI for musl libstdc++: $abi")

  fun libgccFor(abi: String): MuslRuntimeLib =
    libgcc[abi]
      ?: throw LocalHostException("unsupported_abi", "Unsupported ABI for musl libgcc: $abi")

  fun muslTriple(abi: String): String =
    when (abi) {
      "arm64-v8a" -> "aarch64"
      "x86_64" -> "x86_64"
      else -> throw LocalHostException("unsupported_abi", "Unsupported ABI for musl runtime: $abi")
    }
}
