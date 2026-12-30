# Orca-M Android 本地宿主契约

Android 宿主负责 Debian 12 Bookworm PRoot 环境、orcad 生命周期、智能体安装队列和本机凭据管理。宿主读取已安装的二进制及版本标记，运行时可用能力由 orcad 探测。

## 文件与模块

- Expo 原生模块：`OrcaMLocalHost`（包名 `com.movn.orcam.host`）
- 事件：
  - `orcamLocalHostStateChanged`：完整状态快照
  - `orcamLocalHostCliInstallProgress`：CLI 二进制安装/卸载进度
- TS 契约与订阅辅助：`mobile/modules/orcam-local-host/src/index.ts`
- Android 源码：`mobile/modules/orcam-local-host/android/src/main/java/com/movn/orcam/host/`
- 原生 jniLibs：`mobile/modules/orcam-local-host/android/src/main/jniLibs/<abi>/`
- PRoot 载荷校验单：`mobile/modules/orcam-local-host/android/orcam-proot-payload.json`
- 原版图标：`mobile/assets/orcam-launcher/`
- Expo 配置插件：`mobile/plugins/android-orcam-local-host.js`

## 主要方法

| 方法                                                                  | 说明                                                                                      |
| --------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `getState()`                                                          | 返回状态快照（见下表）                                                                    |
| `ensureRuntimeAndStart()`                                             | 安装/校验 PRoot rootfs 与 orcad runtime 槽位并启动 `orcad`                                |
| `stopOrcad()`                                                         | 停止 `orcad` 与前台服务                                                                   |
| `restartOrcad()`                                                      | 停止后重新启动                                                                            |
| `getLogs()`                                                           | 返回 `orcad.log` 尾部、日志路径与日志目录                                                 |
| `getStoragePaths()`                                                   | 返回 `defaultProjectsRoot` 等路径，全部为字符串                                           |
| `getInstalledBinaries()`                                              | 只读列出宿主放在 Debian `/usr/local/bin` 的二进制：`[ { id, installed, path, version } ]` |
| `installAgentBinary(agentId)`                                         | `opencode` / `codex` / `antigravity` 二进制安装到 Debian PRoot PATH                       |
| `uninstallAgentBinary(agentId)`                                       | 删除对应二进制与本地安装标记                                                              |
| `enqueueAgentInstall` / `cancelAgentInstall` / `getAgentInstallQueue` | 串行安装、取消下载与读取队列快照                                                          |
| `readAgentAuth` / `saveAgentCredential` / `clearAgentCredential`      | 读取账号状态、保存和移除凭据                                                              |
| `refreshAgents()`                                                     | R1 兼容别名：重新读取本地二进制存在性并返回状态快照                                       |
| `installOrUpdateAgent(agentId)`                                       | R1 兼容别名：等同 `installAgentBinary`                                                    |

状态快照字段：`phase`、`progress`、`message`、`errorCode`、`errorMessage`、`pairing`、
`runtimeVersion`、`rootfsReady`、`orcadReady`、`orcadPid`、`agents`（兼容字段）、
`defaultProjectsRoot`（固定 `/sdcard/Download`）、`cliInstall`（`{ agentId, phase, progress,
message, errorCode }`）、`updatedAtMs`。

CLI 安装错误码：`agent_unknown`、`rootfs_not_ready`、`agent_install_failed`、
`agent_uninstall_failed`、`agent_release_failed`、`download_failed`、`checksum_mismatch`、
`agent_archive_invalid`、`unsupported_abi`、`network_error` 等；启动/运行时错误码：
`proot_missing`、`manifest_missing`、`manifest_invalid`、`rootfs_missing`、`runtime_missing`、
`orcad_start_failed`、`orcad_exited_before_ready`、`orcad_readiness_timeout`、`pairing_missing`。

## 三大 PRoot 宿主适配（不可省略）

1. **预创建 `agent-session-domain.db`**：每次启动 `orcad` 前，在 app 私有 ext4 数据目录
   `<orcam-local-host>/orcad-data/` 下确保存在普通空文件 `agent-session-domain.db`（权限
   `0600`）；rootfs/runtime 槽位切换与回滚不触碰该目录，避免 `--link2symlink` 把 sqlite 原子
   快照 hard-link 变成悬空符号链接。
2. **动态合成 `/proc/stat`**：每次启动前用
   `(System.currentTimeMillis() - SystemClock.elapsedRealtime()) / 1000` 计算 `btime` 写入
   私有文件，并通过 `-b <file>:/proc/stat` 绑定进 guest，避免 `untrusted_app` 读真实
   `/proc/stat` 得到 `EACCES` 导致 ACP identity 校验失败。
3. **App UID 进程内启动 + 无角标前台服务**：`orcad` 仅由 App 进程 `ProcessBuilder` 拉起
   PRoot（不依赖 `adb shell`），数据与 AF_UNIX socket 位于
   `/data/user/0/<pkg>/files/orcam-local-host/`；`LocalHostForegroundService` 使用独立渠道
   `orcam_local_host_runtime_v1`，`setShowBadge(false)`、静音、无振动、无呼吸灯。

## 默认项目目录与可访问存储

- 对外统一字段：`defaultProjectsRoot = "/sdcard/Download"`；同时保留兼容别名
  `defaultProjectsDir`（R1）与 `defaultProjectDir`（mobile-local）。
- PRoot 外部存储绑定：宿主把真实外部存储根（`Environment.getExternalStorageDirectory()`，
  缺省 `/storage/emulated/0`）以读写方式绑定到 guest `/sdcard` 与 `/storage/emulated/0`，
  因此 guest 内 `/sdcard/Download` 即用户文件管理器可见目录。
- `orcad` 环境注入：
  - `ORCA_DEFAULT_PROJECTS_ROOT=/sdcard/Download`
  - `ORCA_MOBILE_DEFAULT_PROJECTS_ROOT=/sdcard/Download`
  - `GIT_CONFIG_COUNT=2`、`GIT_CONFIG_KEY_0=safe.directory`、`GIT_CONFIG_VALUE_0=*`
  - `GIT_CONFIG_KEY_1=core.filemode`、`GIT_CONFIG_VALUE_1=false`
- 移动端新建项目时使用 `getStoragePaths().defaultProjectsRoot` 作为父目录，使新项目落盘到
  `/sdcard/Download/<项目名>`；`orcad` 数据库、rootfs、runtime 槽位严格留在 App 私有 ext4。

## 双槽位、SHA-256 与自动回滚

- rootfs 与 orcad runtime 各自使用 `DualSlotStore` 双槽位（`slot-a` / `slot-b`）加原子指针
  `active-slot`；新版本在 staging 完整校验后才切换，旧槽位保留用于回滚。
- rootfs 基础层、bsdutils、orcad runtime 均校验 SHA-256（orcad artifact manifest schema 1），
  runtime 同时校验 `orcaCommit`、`nodeVersion`、target、filename。
- 安装校验失败或运行前验证失败时不会覆盖仍健康的槽位；若启动 `orcad` 在 readiness 前失败，
  `LocalHostController` 会尝试把 rootfs/runtime 分别回滚到上一健康槽位并重试一次。

## 运行与更新

连续短时退出最多自动重启五次，达到上限后报告 `orcad_restart_limit`，可手动重试。停止宿主时解绑网络回调。
OpenCode 优先从 GitHub 最新发布重定向获取版本，严格匹配对应 musl 压缩包的 SHA256SUMS。仅重定向失败时使用 REST API，校验失败直接停止。

## PRoot 原生载荷与图标资产

- `jniLibs/arm64-v8a` 与 `jniLibs/x86_64` 各包含 5 个 ELF（proot、loader、loader32、libtalloc、
  libandroid-shmem），源自旧版 APK 的 `lib/<abi>/`。`orcam-proot-payload.json` 记录每个文件的 size / SHA-256 / ELF
  machine；入口 `ProotPayloadTest` 校验 ELF 魔数、位宽、字节序、架构与 SHA-256。`loader32`
  为 32 位辅助 loader（arm64 的 ELF machine 40 / x86_64 的 3），主 proot 为 183 / 62。
- `mobile/assets/orcam-launcher/` 包含掠影方案的全部 22 个图标资源；`app.json` 配置
  `name = Orca-M`、`android.package = com.movn.orcam`、Android `icon` 与 `adaptiveIcon`
  （白色前景、`#000000` 纯黑背景、monochrome）。配置插件在 prebuild 时再次把原始 mipmap/drawable/adaptive
  XML 写入 `android/app/src/main/res/`，保留 v33 `<monochrome>` 矢量。

## 内置离线资产（`orcam-offline/`）

- `assets/orcam-offline/orcad-artifact-manifest.json` 使用 `asset://orcam-offline/<filename>` 协议引用内置
  `orcad` 载荷；`OfflineArtifactDownloader` 以流式复制 + 严格 SHA-256/size 校验写入缓存，再走原有双槽位
  原子切换/回滚。HTTPS URL 原样委托给 `HttpArtifactDownloader`，后续切回线上发布无需改调用方。
- `assets/orcam-offline/debian-rootfs-manifest.json` 按 ABI 绑定官方 Debian Bookworm 基础 rootfs
  （`debian-bookworm-slim-<abi>.tgz`）、离线扁平 apt 仓库（`debian-offline-repo-<abi>.tgz`）与
  `bsdutils-<abi>.deb`；解析时强校验 base/bsdutils 摘要与 `DebianRootfsManifest` 固定值一致，禁止
  arm64/x64 混用。仓库解压到 App 私有缓存并通过 PRoot bind 到 `/var/cache/orcam-offline-repo`，
  `sources.list` 仅指向该本地仓库，`apt-get`/`dpkg` 全程离线；内置文件缺失时自动回退原有 HTTPS
  在线安装。
- AGP 会把 `.gz` 结尾的 asset 自动解压并去掉后缀，因此 APK 内置载荷统一使用 `.tgz` 文件名，确保
  APK 内字节与 manifest 的 SHA-256 完全一致；`noCompress` 保持其原样存储，便于 AssetManager 流式读取。
- 构建脚本：`scripts/orcam-packaging/build-offline-debian-bundle.mjs --abi <abi>` 生成双架构离线
  Debian 包到 `.local/artifacts/offline-debian/<abi>/`；`mobile/scripts/build-orcam-offline-apk.mjs
  --abi <abi>` 通过临时 Gradle init 脚本注入 assets 与 ABI 过滤并输出 `.local/artifacts/` 下的 APK，
  构建结束清理暂存，不污染 Git。

## 真机验证清单

1. 物理 `arm64-v8a` 真机冷启动、登录后 OpenCode/Codex/Antigravity 完整对话、低内存/Doze 恢复；
   `x86_64` 仅在模拟器/旧设备验证。
2. 使用 Expo prebuild 生成原生工程并验证正式签名 APK。
3. Android 11+ `MANAGE_EXTERNAL_STORAGE` 授权流程与 `/sdcard/Download` 实际读写；orcad 侧新建项目
   父目录是否按 `defaultProjectsRoot` / 环境变量落盘。
4. 真实 `orcad` artifact manifest 与两架构 tarball 的下载、SHA-256 校验、双槽位升级/回滚以及
   `orcad --json --mobile-pairing` readiness 配对握手。
