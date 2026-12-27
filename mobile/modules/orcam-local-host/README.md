# orcam-local-host

Android native host for the local Orca runtime: Debian 12 Bookworm glibc rootfs under PRoot,
`orcad` supervision in a no-badge foreground service, and OpenCode / Codex / Antigravity managed
inside the single shared rootfs view.

## Native module contract

- Module name: `OrcaMLocalHost`
- Event: `orcamLocalHostStateChanged` (payload is the state snapshot object below)
- Methods: `getState`, `ensureRuntimeAndStart`, `stopOrcad`, `restartOrcad`, `refreshAgents`,
  `installOrUpdateAgent(agentId)`, `getStoragePaths`
- TS types and optional module handle: `src/index.ts`
- State snapshot fields: `phase`, `progress`, `message`, `errorCode`, `errorMessage`, `pairing`,
  `runtimeVersion`, `rootfsReady`, `orcadReady`, `orcadPid`, `agents`, `updatedAtMs`

## Integration requirements

1. **PRoot payload**: place the embedded binaries from the legacy backup payload in the APK jniLibs
   with the existing names `libopencode_android_proot.so`, `libopencode_android_proot_loader.so`
   (optional `libopencode_android_proot_loader32.so`) plus `libtalloc.so` / `libandroid-shmem.so`.
   `mobile/plugins/android-orcam-local-host.js` sets `useLegacyPackaging = true` so Android
   extracts them into `applicationInfo.nativeLibraryDir` where `ProotBinaries.resolve` expects them.
   A fallback lookup also checks `<filesDir>/orcam-local-host/proot/`.
2. **Artifact manifest**: put `orcad-artifact-manifest.json` (schema 1, produced by
   `scripts/orcam-packaging/`) in `<filesDir>/orcam-local-host/orcad-artifact-manifest.json`
   (takes priority, usable for updates) or in the module/app assets as
   `orcad-artifact-manifest.json`. Target filenames are
   `orcam-orcad-linux-arm64-glibc.tar.gz` and `orcam-orcad-linux-x64-glibc.tar.gz`.
3. **Storage**: rootfs slots, orcad runtime slots and durable data all stay under
   `/data/user/0/<pkg>/files/orcam-local-host/` (app-private ext4). `getStoragePaths()` reports
   `defaultProjectsDir = /sdcard/Download` and that private data directory.
4. **Host adaptations**:
   - `<dataDir>/agent-session-domain.db` is pre-created as an empty regular 0600 file before each
     launch and never deleted on runtime switch/rollback.
   - Every PRoot launch writes a fresh synthetic `/proc/stat` with
     `btime = (System.currentTimeMillis() - SystemClock.elapsedRealtime()) / 1000` and binds it as
     `/proc/stat` (in addition to `--kill-on-exit --link2symlink -0`).
   - `orcad --json --mobile-pairing --pairing-address 127.0.0.1 --bind 127.0.0.1 --port 0` runs from
     the app UID inside `LocalHostForegroundService` (channel `orcam_local_host_runtime_v1`,
     `setShowBadge(false)`). Unexpected exits restart with backoff; explicit stop cleans up.

## Verification

Kotlin/JVM unit tests cover manifest parsing + SHA-256, dual-slot switch/rollback, synthetic
`proc-stat` `btime`, `agent-session-domain.db` pre-creation, readiness JSON + pairing URL decoding,
state machine transitions, and agent status aggregation. Tests live under
`android/src/test/java/com/movn/orcam/host/`.
