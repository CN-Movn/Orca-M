# Orca-M orcaD 打包、验包与真机验收

本目录（`scripts/orcam-packaging/`）封装上游无桌面 `orcad` + 原版 `orca` CLI + Node 24.22.3 + 原生 prebuild slots 的构建、校验与 ARM64 真机验收流程，产物遵循 `orcad-artifact-manifest.json`（schemaVersion 1）统一契约，供 `android-host` 等宿主直接消费。

## 目录说明

| 路径 | 作用 |
| --- | --- |
| `scripts/orcam-packaging/build-orcad-packages.mjs` | 调用上游构建链路打包单目标 Orca-M orcad 包；默认输出 `.local/artifacts/`，支持 `--release-base-url` 生成 `downloadUrl` |
| `scripts/orcam-packaging/verify-elf-glibc.mjs` | 纯 Node、零外部依赖的 ELF64 解析器；校验包内全部原生二进制架构与 GLIBC 版本符号 ≤ 2.28（Windows/Linux 通用） |
| `scripts/orcam-packaging/build-manifest.mjs` | 校验包内 `orcaCommit`、`nodeVersion`、目标与 `.runtime-node`，计算 `sha256`/`sizeBytes`/`unpackedBytes` 并生成 `orcad-artifact-manifest.json` |
| `scripts/orcam-packaging/arm64-device-smoke.mjs` | 一键真机 ARM64 冒烟验收脚本（自动检查设备 ABI，跑三大宿主适配 + 六项核心门禁，输出 Markdown 验收单） |
| `scripts/orcam-packaging/arm64-device-smoke-guest.sh` | 真机 PRoot 客体内运行的探针（由宿主脚本自动上传，不建议单独手跑） |
| `scripts/orcam-packaging/lib/tar-gz.mjs` | 零依赖确定性 tar.gz 读写（固定 mtime/uid/gid、支持 ustar prefix） |
| `scripts/orcam-packaging/tests/*.test.mjs` | `node --test` 自动化单元测试 |
| `.github/workflows/orcam-orcad-artifacts.yml` | 原生双架构（`ubuntu-24.04-arm` / `ubuntu-24.04`）制品工作流：`workflow_dispatch` + `orcam-orcad-v*` tag 触发，不干扰上游 CI |
| `docs/orcam-packaging.md` | 本文档 |

所有本地临时文件、缓存、下载、产物均落在工作区 `.local/`（已由 `.git/info/exclude` 排除）；执行 Node/pnpm 时可通过进程级环境变量重定向 `TEMP`/`TMP`/`XDG_CACHE_HOME`/`ORCA_NODE_RUNTIME_CACHE_DIR` 到 `.local/`，不修改系统或用户全局环境变量。

## 统一 Manifest 契约（schemaVersion 1）

```json
{
  "schemaVersion": 1,
  "orcaCommit": "353909ba240f1d9787fc42dd5991bceb8b4c4024",
  "nodeVersion": "24.22.3",
  "targets": {
    "linux-arm64-glibc": {
      "filename": "orcam-orcad-linux-arm64-glibc.tar.gz",
      "sha256": "<64-hex>",
      "sizeBytes": 0,
      "unpackedBytes": 0,
      "minGlibc": "2.28",
      "downloadUrl": ""
    },
    "linux-x64-glibc": {
      "filename": "orcam-orcad-linux-x64-glibc.tar.gz",
      "sha256": "<64-hex>",
      "sizeBytes": 0,
      "unpackedBytes": 0,
      "minGlibc": "2.28",
      "downloadUrl": ""
    }
  }
}
```

- `orcaCommit`：取自包内 `orcad/out/package.json` 的 `commit`，必须为 40 位十六进制；CLI 默认与当前 `git rev-parse HEAD` 比对。
- `nodeVersion`：取自包内顶层 `VERSION` 的 `node <version>` 行，默认必须等于上游 pin `NODE_RUNTIME_PIN.version`（当前 `24.22.3`）。
- `unpackedBytes`：包内所有普通文件字节数之和（不含 tar 头部/padding）。
- `downloadUrl`：未传 `--release-base-url` 时为 `""`；传入后为 `<base>/<filename>`（自动去除 base 末尾 `/`）。
- 包顶层布局固定为：`orcad/`（无桌面服务端 + 原版 `orca` CLI + node-pty/watcher/ripgrep/原生 helper + mobile-web）、`runtimes/node-<executableSha256>/bin/node`、`runtimes/NODE-LICENSE`、`LICENSE`、`VERSION`。

## 本地打包与验包

前提：在 Linux 原生 runner（x64 或 arm64）或 CI 上执行；根目录已 `pnpm install`，mobile 依赖已安装并可构建移动 Web（`.github/actions/build-mobile-web-bundle` 会执行 `mobile` 的 frozen install 与 `pnpm run build:mobile-web`），原生槽位需要 Rust toolchain 与 C/C++ 编译器（上游 `build-orcad-prebuilds` 依赖 `node-pty` patch）。

```bash
# 1) 构建当前宿主架构的完整包（上游 build-workspace-packages → 原生 prebuild slot → orcad template → pinned Node 24 → tar.gz）
node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON \
  scripts/orcam-packaging/build-orcad-packages.mjs \
  --targets linux-x64-glibc \
  --out-dir .local/artifacts \
  --no-manifest

# 2) 校验 ELF64 架构（aarch64/x86_64）与最高 GLIBC 符号 ≤ 2.28
node scripts/orcam-packaging/verify-elf-glibc.mjs \
  --package .local/artifacts/orcam-orcad-linux-x64-glibc.tar.gz \
  --target linux-x64-glibc

# 3) 两个架构制品齐备后生成统一 manifest（可带下载基址）
node scripts/orcam-packaging/build-manifest.mjs \
  --arm64 .local/artifacts/orcam-orcad-linux-arm64-glibc.tar.gz \
  --x64 .local/artifacts/orcam-orcad-linux-x64-glibc.tar.gz \
  --out .local/artifacts/orcad-artifact-manifest.json \
  --release-base-url https://downloads.example.com/orcam/orcad
```

常用参数：

- `build-orcad-packages.mjs`：`--targets`（默认当前宿主 `linux-<arch>-glibc`）、`--out-dir`（默认 `.local/artifacts`）、`--release-base-url`、`--source-date-epoch`、`--orca-commit`、`--skip-packages`、`--skip-mobile-web`、`--skip-prebuilds`、`--skip-template`、`--no-manifest`、`--with-agent-browser`。仅允许在匹配的原生 Linux 架构上构建（拒绝交叉伪造）。
- `verify-elf-glibc.mjs`：`--arm64 <tar.gz> --x64 <tar.gz>`、`--package <tar.gz> --target <target>`、`--dir <dir> --target <target>`、`--max-glibc 2.28`、`--json`；不带参数时默认校验 `.local/artifacts/orcam-orcad-linux-{arm64,x64}-glibc.tar.gz`。必查 8 个原生二进制：`node`、`pty.node`、`journal-file-lock`、`watcher.node`、`orca-provider-exec`、`orca-terminal-host`、`orca-worktree-cow-clone`、`rg`；同时扫描包内其他所有 ELF，忽略 weak GLIBC 需求（与上游 `verify-linux-glibc-floor.cjs` 一致），拒绝非数字 `GLIBC_*` 标记。
- `build-manifest.mjs`：`--arm64`、`--x64`、`--out`、`--out-dir`、`--release-base-url`、`--orca-commit`、`--node-version`、`--json`；默认输入/输出均位于 `.local/artifacts/`。

### 本机 Spike 预构建包实测

对 Spike 参考包 `pkg-arm64-exact.tar.gz`（71,120,485 B）与 `pkg-x64-exact.tar.gz`（71,745,532 B）复制为契约文件名后实跑：

```bash
cp D:/Workspace/MCode/.local/artifacts/orcad-prebuilds/pkg-arm64-exact.tar.gz \
  .local/artifacts/orcam-orcad-linux-arm64-glibc.tar.gz
cp D:/Workspace/MCode/.local/artifacts/orcad-prebuilds/pkg-x64-exact.tar.gz \
  .local/artifacts/orcam-orcad-linux-x64-glibc.tar.gz

node scripts/orcam-packaging/verify-elf-glibc.mjs \
  --arm64 .local/artifacts/orcam-orcad-linux-arm64-glibc.tar.gz \
  --x64 .local/artifacts/orcam-orcad-linux-x64-glibc.tar.gz

node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON \
  scripts/orcam-packaging/build-manifest.mjs \
  --orca-commit 353909ba240f1d9787fc42dd5991bceb8b4c4024
```

> `build-manifest.mjs` 默认用当前 `git rev-parse HEAD` 校验包内 `orcad/out/package.json` 的 `commit`；Spike 参考包由上游锁定提交 `353909ba...` 构建，因此在本分支提交历史上校验参考包时需显式传 `--orca-commit 353909ba...`。正式 CI 在锁定提交上构建时无需覆盖。

实测结果：两包 8/8 原生二进制架构正确、最高 GLIBC 均为 `2.28`；`build-manifest.mjs` 校验 `orcaCommit=353909ba240f1d9787fc42dd5991bceb8b4c4024`、`nodeVersion=24.22.3` 通过并输出 `.local/artifacts/orcad-artifact-manifest.json`（目标文件名已是 `orcam-orcad-linux-{arm64,x64}-glibc.tar.gz`）。注意：Spike 包的原生槽位来自官方 `v1.4.324` server artifact（见 Spike 报告 §1.2），正式发布必须由本仓库双架构工作流在锁定提交上原生重编全部槽位。

### 自动化单元测试

```bash
node --test scripts/orcam-packaging/tests/*.test.mjs
```

覆盖：tar.gz 确定性读写与长路径、ELF64 解析（架构、GLIBC 上下限、weak/非数字标记、静态二进制）、合成包验证门禁、manifest 字段/下载链接/commit/node/target 校验与拒绝路径。

## 真机 ARM64 冒烟验收

前提：

1. 实体 ARM64 手机已连接并授权：`adb devices -l` 显示 `device`（`ro.product.cpu.abilist` 含 `arm64-v8a`，`uname -m` 为 `aarch64`）。
2. 本地产物已就绪：`.local/artifacts/orcam-orcad-linux-arm64-glibc.tar.gz`（建议同时先生成 `orcad-artifact-manifest.json` 以便脚本校验 sha256）。
3. Orca-M 设备侧已具备：
   - 可 `adb run-as <pkg>` 的调试/测试包（默认 `com.movn.orcam`），确保以 app uid（`untrusted_app`）运行，**禁止从 `adb shell`（shell 域）启动 PRoot**；脚本会拒绝非 app uid 的 shell 模式。
   - app 私有目录（默认 `/data/user/0/<pkg>/files`）下存在 Debian glibc rootfs（含 `etc/debian_version` 与可执行 `/bin/bash`）和 PRoot 资产（`*proot*.so` + `*loader*.so`），可用 `--rootfs` / `--proot-dir` 显式指定或由脚本自动探测。
   - 不要在 `/sdcard`（FUSE）上放运行数据或 PRoot 临时目录：FUSE 无法 bind AF_UNIX socket。

运行：

```bash
node scripts/orcam-packaging/arm64-device-smoke.mjs \
  --package .local/artifacts/orcam-orcad-linux-arm64-glibc.tar.gz \
  --app-package com.movn.orcam \
  --cold-runs 5 \
  --max-idle-pss-mb 1024 \
  --report .local/artifacts/arm64-device-smoke-report.md
```

可选参数：`--serial <adb-serial>`、`--app-uid-mode run-as|shell`（`shell` 仅作诊断且会被 `app-uid` 前置检查拒绝）、`--work-dir <app 私有路径>`、`--rootfs <路径>`、`--proot-dir <路径>`、`--cold-runs <n>`、`--max-idle-pss-mb <n>`、`--timeout <秒>`、`--report <md 路径>`；环境变量 `ORCAM_ANDROID_PACKAGE`、`ORCAM_DEVICE_ROOTFS`、`ORCAM_DEVICE_PROOT_DIR` 可作为默认值。无在线设备时脚本退出码为 `2` 并提示连接步骤。

脚本自动执行并写入 Markdown 验收单（默认 `.local/artifacts/arm64-device-smoke-report.md`）：

- **宿主预检**：设备 ABI（`arm64-v8a`/`aarch64`）、制品 ELF/GLIBC 预检、manifest sha256 一致性（若存在）、`adb run-as` app uid、rootfs `/bin/bash`、包上传字节数、PRoot 参数、探针完成状态。
- **三大必做宿主适配**：
  1. 首次启动前在 app 私有 `data-*` 目录预创建普通空文件 `agent-session-domain.db`（`chmod 600`，非软链），绕开 PRoot `--link2symlink` 把 `linkSync` 变悬空软链的问题；冷启后再次确认它仍是普通文件。
  2. 宿主按 `btime = floor(now - /proc/uptime)` 生成稳定的合成 `/proc/stat` 并通过 `-b <file>:/proc/stat` 绑定，guest 内核对 `btime` 可读且与宿主期望一致。
  3. app-uid（`uid >= 10000`，非 `2000(shell)`）运行 PRoot，且参数包含 `--kill-on-exit --link2symlink -0 -r <rootfs> -b /dev -b /proc -b /sys -b /system -b <synthetic>:/proc/stat`。
- **六项核心门禁**：
  1. `cold_start`：多次冷启（默认 5 次，首次为全新 profile 初始化），记录 readiness / CLI reachable 耗时与 p50/p95/max，要求 CLI 首条 `status --json` 即 reachable 且进程存活。
  2. `sqlite_wal_kill9`：创建 repo/worktree/terminal/run/task/dispatch/message，记录 WAL 大小与表行数，`kill -9` 主进程后校验 `orcad` 已退出、复制 DB+WAL+SHM 后 `PRAGMA integrity_check=ok`（含 profile-state.db），重启同 data 目录验证 repo/worktree/run/task/dispatch/inbox 与行数 100% 留存。
  3. `pty_resize_winch`：guest Node 加载 `node-pty`，验证初始 `24 80`、resize 到 `120 40` 后 `stty size` 为 `40 120`、子 shell 收到并打印 `GOT_WINCH`、`kill` 后子进程消失。
  4. `watcher`：加载 `@parcel/watcher`，验证 create/update/rename(create b)/delete 全部事件到达。
  5. `cli_worktree_mailbox`：原版 `orca` CLI 完成 repo add、worktree create/list/rm（主分支与主工作树保持 clean 且 HEAD 不变）、再次 create、terminal create、run/task/dispatch、run mailbox send 与 inbox 校验。
  6. `pss_memory`：采样 orcad 进程树 `/proc/<pid>/smaps_rollup` 的 PSS/RSS 总和（含子进程明细），要求空闲稳态 PSS 不超过 `--max-idle-pss-mb`（默认 1024 MiB）。
- 判定：全部宿主预检 + 3 项适配 + 6 项门禁为 `PASS` 时总判定 `PASS`，否则脚本退出码 `1` 并输出失败原因；Markdown 验收单包含设备/制品信息、表格、Runner 参数与完整原始探针输出。

## 双槽升级与回滚规范

- **包与数据分离**：`orcad` 包只读/可替换，运行数据固定放 app 私有目录（如 `files/runtime/orcad-data`），绝不随包覆盖或放在 `/sdcard`；升级/回滚必须保留 `agent-session-domain.db`、`orchestration.db*`、`profiles/`、`orca-runtime.json`、`oauth`/secrets 与配置。
- **证据驱动的正式门禁**：正式发布只接受 `.github/workflows/orcam-orcad-artifacts.yml` 在锁定 commit 上原生构建的双架构产物与 `orcad-artifact-manifest.json`；分发前校验 `sha256`、`sizeBytes`、目标文件名、`orcaCommit`、`nodeVersion` 与 `minGlibc=2.28`，并用 `verify-elf-glibc.mjs` 复盘。真机 ARM64 冒烟必须 `PASS` 后才允许切换。
- **下载与 staging**：先按 manifest 的 `downloadUrl` 下载到 staging 临时目录（app 私有 ext4），核对压缩大小与 `sha256`；解包到同级临时目录（如 `slots/.staging-<version>`），校验 `VERSION`、`orcad/.version`、`orcad/.server-target` 与解包后字节数，写入 `.install-complete` 后才原子 rename 到目标槽位目录。
- **双槽布局与切换**：采用 A/B 双槽（如 `slots/a`、`slots/b` 或 `current`/`previous` 指针），新版本只写非活动槽；切换通过原子 rename/symlink 更新 `current` 指针，并重启 orcad（旧进程确认退出后新进程再启动）。保留旧槽用于即时回滚。
- **磁盘预算**：单槽稳态约 190 MiB（ARM64：Node 118 MiB + orcad 68 MiB）；升级双槽峰值约 190（旧）+ 190（新 staging）+ 68（压缩包）≈ 450 MiB 临时占用，完成后回落到 ~190 MiB（保留回滚旧槽约 ~380 MiB）。GC 只清理非 current/previous 的槽与 staging，且至少保留上一版。
- **宿主适配保留**：每次启动前（包括升级后首次）确保数据目录存在普通文件 `agent-session-domain.db`（`chmod 600`，不要重建/覆盖已有内容），并重新生成绑定用的合成 `/proc/stat`（`btime` 稳定）；PRoot 参数保持 `--kill-on-exit --link2symlink -0 ...` 与 app-uid 启动。升级不得删除/替换已有 `agent-session-domain.db`。
- **升级前备份**：对 `agent-session-domain.db`、`orchestration.db`（连同 `-wal`/`-shm` 一致快照）与 `profiles/local-default/profile-state.db*` 做一致性备份，保留上一版本备份一份；备份失败则中止升级。
- **回滚触发与流程**：新槽首次启动失败、门禁/真机冒烟失败、冷启/内存超预算、SQLite 完整性异常或用户回退时，原子切回 `previous` 槽并重启；回滚前同样确认旧进程已退出并清理新槽 staging；回滚后验证 `orca status --json` reachable、数据完整可读。数据文件只由旧版/新版兼容 schema 正向迁移，回滚前如需恢复旧库应使用升级前备份，不手工删除用户数据。
- **发布与标签**：推送 `orcam-orcad-v*` tag 或手动 `workflow_dispatch` 触发双架构工作流，产物通过 `verify-elf-glibc.mjs` 与 manifest 校验后在 Actions artifact `orcam-orcad-artifacts` 发布；若需写入下载链接，传入 `release_base_url` 输入（或本地 `build-manifest.mjs --release-base-url`）。本流程仅本地提交，不自动 push/创建 PR。
