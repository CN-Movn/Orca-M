# orcam-local-host

Android native host for the local Orca runtime: Debian 12 Bookworm glibc rootfs under PRoot,
`orcad` supervision in a no-badge foreground service, and thin binary install/remove helpers for
OpenCode / Codex / Antigravity inside the shared Debian PRoot rootfs.

## Native module contract

- Module name: `OrcaMLocalHost` (package `com.movn.orcam.host`)
- Events: `orcamLocalHostStateChanged` (state snapshot) and
  `orcamLocalHostCliInstallProgress` (CLI binary install progress)
- Methods: `getState`, `ensureRuntimeAndStart`, `stopOrcad`, `restartOrcad`, `getLogs`,
  `getStoragePaths`, `getInstalledBinaries`, `installAgentBinary(agentId)`,
  `uninstallAgentBinary(agentId)`, plus backward-compatible `refreshAgents` and
  `installOrUpdateAgent(agentId)`
- TS types, optional module handle and event helpers: `src/index.ts`
- State snapshot fields: `phase`, `progress`, `message`, `errorCode`, `errorMessage`, `pairing`,
  `runtimeVersion`, `rootfsReady`, `orcadReady`, `orcadPid`, `agents`, `defaultProjectsRoot`,
  `cliInstall`, `updatedAtMs`

## Responsibility boundary (single source of truth = `orcad`)

The host only owns the Android syscall/storage layer and binary files. It does **not** maintain a
second agent login, capability or update truth: after `installAgentBinary` / `uninstallAgentBinary`
writes or removes files under `/usr/local/bin` in the Debian rootfs, `orcad`'s native
`preflight.installedAgents` and `agentCliUpdate` own status, accounts/login and updates. The legacy
`agents[].signedIn` and `agents[].accountSummary` fields remain in the wire snapshot for backward
compatibility and are always `null`.

## Packaged payloads

1. **PRoot native payload**: `android/src/main/jniLibs/<abi>/` contains the verified legacy Termux
   `libopencode_android_proot.so`, `libopencode_android_proot_loader.so`,
   `libopencode_android_proot_loader32.so`, `libtalloc.so` and `libandroid-shmem.so` for
   `arm64-v8a` and `x86_64`. `android/orcam-proot-payload.json` records size, SHA-256 and ELF
   machine per file; `ProotPayloadTest` checks the actual binaries. `mobile/plugins/android-orcam-local-host.js`
   sets `useLegacyPackaging = true` so Android extracts them into `applicationInfo.nativeLibraryDir`,
   and validates the manifest at prebuild. A fallback lookup also checks
   `<filesDir>/orcam-local-host/proot/`.
2. **Launcher assets**: `mobile/assets/orcam-launcher/` holds the Orca-M D1-b2 icon set
   (all mipmap densities + round icons, `drawable-*dpi/mcode_icon_fg.png` white D1-b2 glyph on transparent,
   pure black `#000000` background vector, white `#FFFFFF` monochrome vector, notification vector and v26/v33
   adaptive XML). `mobile/app.json` configures `Orca-M` (`com.movn.orcam`) with the launcher
   icon, `#000000` black-background adaptive icon and monochrome white-M icon; the config plugin copies the original
   resources into `android/app/src/main/res/` so v33 `<monochrome>` is preserved byte-for-byte.
3. **Artifact manifest**: put `orcad-artifact-manifest.json` (schema 1, produced by
   `scripts/orcam-packaging/`) in `<filesDir>/orcam-local-host/orcad-artifact-manifest.json`
   (takes priority, usable for updates) or in the module/app assets as
   `orcad-artifact-manifest.json` or the built-in offline location
   `assets/orcam-offline/orcad-artifact-manifest.json`. Target entries may use HTTPS URLs or
   `asset://orcam-offline/<bare-filename>` URLs for embedded payloads (streamed with strict
   SHA-256/size verification into the same dual-slot + rollback pipeline). Payload files may use
   the `.tgz` extension in assets because AGP automatically ungzips any asset ending in `.gz`.
4. **Offline Debian rootfs**: `assets/orcam-offline/debian-rootfs-manifest.json` pins the per-ABI
   Debian Bookworm base rootfs (`debian-bookworm-slim-<abi>.tgz`), the flat offline apt repository
   (`debian-offline-repo-<abi>.tgz`, copied/extracted under the app cache and bind-mounted as
   `file:/var/cache/orcam-offline-repo`), and `bsdutils-<abi>.deb`. The manifest parser rejects
   any base/bsdutils digest that does not match the pinned ABI digest, so arm64 and x64 assets can
   never mix. Missing embedded files fall back to the existing HTTPS Docker/Debian downloads.
   Build helpers: `scripts/orcam-packaging/build-offline-debian-bundle.mjs` (per-ABI bundle from
   official Debian sources under `.local/`) and `mobile/scripts/build-orcam-offline-apk.mjs`
   (injects the temporary assets and ABI filter without dirtying the working tree).

## Host adaptations

- **Durable journal DB**: `<orcadDataDir>/agent-session-domain.db` is pre-created as an empty
  regular `0600` file before every launch and never deleted on slot switch/rollback. The data
  directory lives outside rootfs/runtime slots in app-private ext4.
- **Synthetic `/proc/stat`**: every launch writes a fresh synthetic `/proc/stat` with
  `btime = (System.currentTimeMillis() - SystemClock.elapsedRealtime()) / 1000` and binds it with
  `-b <file>:/proc/stat`.
- **App UID only**: PRoot/orcad always starts from the app process (`ProcessBuilder`, never
  `adb shell`); `orcad` data and AF_UNIX sockets stay under `/data/user/0/<pkg>/files/orcam-local-host`.
  The foreground service uses channel `orcam_local_host_runtime_v1` with `setShowBadge(false)`,
  no sound and no vibration.
- **Projects and storage**: `getStoragePaths()` and the state snapshot expose
  `defaultProjectsRoot = /sdcard/Download` (plus legacy aliases `defaultProjectsDir` /
  `defaultProjectDir`). PRoot binds external storage to `/sdcard` read-write, and the orcad
  environment receives `ORCA_DEFAULT_PROJECTS_ROOT=/sdcard/Download`,
  `GIT_CONFIG_KEY_0=safe.directory`, `GIT_CONFIG_VALUE_0=*`, `GIT_CONFIG_KEY_1=core.filemode`,
  `GIT_CONFIG_VALUE_1=false`.
- **Dual slots and rollback**: SHA-256 manifests gate every install; each rootfs/runtime has two
  atomic slots and the previous healthy slot stays intact. If a launch fails before readiness the
  controller flips back to the previous validated slot once.

## Verification

Kotlin/JVM tests live under `android/src/test/java/com/movn/orcam/host/` and cover the thin
contract, all three PRoot adaptations, dual-slot switch/rollback, `/sdcard/Download` + Git env,
the no-badge notification channel, thin CLI binary install/uninstall, ELF/SHA-256 `jniLibs`
validation and launcher asset integrity. See `docs/orcam-android-host.md` for integration notes and
real-device checks still required.
