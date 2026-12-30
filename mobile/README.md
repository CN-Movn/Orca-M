# Orca-M Android 开发指南

下列 Bash 命令从仓库根目录执行。使用 Node.js 24、`packageManager` 锁定的 pnpm、JDK 17、Android SDK（含 Build Tools、NDK 和 CMake），设置 `JAVA_HOME` 和 `ANDROID_HOME`。Windows 使用 PowerShell 时按对应语法设置进程环境变量，Gradle 使用 `gradlew.bat`。

## 工作目录

```sh
mkdir -p .local/{cache,temp,keys,artifacts}
export TMPDIR="$PWD/.local/temp" TEMP="$PWD/.local/temp" TMP="$PWD/.local/temp"
export GRADLE_USER_HOME="$PWD/.local/cache/gradle" XDG_CACHE_HOME="$PWD/.local/cache"
export npm_config_cache="$PWD/.local/cache/npm" ORCA_BACKGROUND_LAUNCH=1
pnpm install --frozen-lockfile --store-dir "$PWD/.local/cache/pnpm"
pnpm --dir mobile install --frozen-lockfile --store-dir "$PWD/.local/cache/pnpm"
pnpm --dir mobile exec expo prebuild --platform android --no-install
```

原生工程由 Expo 生成。若已有旧版签名插件生成的工程，先保存手工修改，再为 prebuild 添加 `--clean`。普通开发可在 `mobile/android` 运行 `./gradlew :orcam-local-host:testDebugUnitTest --max-workers=2`。

## 准备离线资产

按[引擎打包指南](../docs/orcam-packaging.md)或仓库的 Orca-M orcaD Linux artifacts 工作流，在同一提交的原生 Linux arm64、x64 环境构建。将两个 `orcam-orcad-linux-{arm64,x64}-glibc.tar.gz` 放入 `.local/artifacts/`。宿主要求清单包含两种架构，每个 APK 只嵌入对应架构的包。

```sh
node scripts/orcam-packaging/build-manifest.mjs
node scripts/orcam-packaging/build-offline-debian-bundle.mjs --abi arm64-v8a
```

## 签名与打包

在 `.local/keys/release-signing.properties` 填写以下四项。可用 `ORCA_ANDROID_SIGNING_PROPERTIES` 指向其他文件。环境变量逐项优先，密钥库相对路径以 properties 所在目录为基准。Windows 路径建议使用正斜线。

| 属性          | 环境变量                       |
| ------------- | ------------------------------ |
| storeFile     | ORCA_ANDROID_KEYSTORE_PATH     |
| storePassword | ORCA_ANDROID_KEYSTORE_PASSWORD |
| keyAlias      | ORCA_ANDROID_KEY_ALIAS         |
| keyPassword   | ORCA_ANDROID_KEY_PASSWORD      |

属性名也可直接使用右侧环境变量名。请将密钥和密码安全备份到仓库之外。仅本机开发且完全未配置时可以带警告使用调试签名。正式构建始终传入强制签名参数。

```sh
node mobile/scripts/build-orcam-offline-apk.mjs --abi arm64-v8a --require-release-signing
cd .local/artifacts
sha256sum -c Orca-M-v0.1.0-arm64-v8a.apk.sha256
```

脚本在复制 APK 前用 Android Build Tools 的 apksigner 验证 v2 和 v3 并打印证书指纹。升级包须沿用原签名，发布前同步更新版本和 Android versionCode。

## GitHub Actions

在仓库 Secrets 配置 `ORCA_ANDROID_KEYSTORE_BASE64`（密钥库的 Base64）、`ORCA_ANDROID_KEYSTORE_PASSWORD`、`ORCA_ANDROID_KEY_ALIAS`、`ORCA_ANDROID_KEY_PASSWORD`。先手动运行 [Orca-M Android Release](../.github/workflows/orcam-android-release.yml) 验证制品。推送与 app.json 版本一致的 `v*` 标签时工作流才会发布到 GitHub Releases，已有同名附件不会被覆盖。

## 许可

Orca-M 原创及修改部分采用 [MITNC-1.1](../LICENSE)（MIT + No Capture License，SPDX：`LicenseRef-MITNC-1.1`）；上游 stablyai/orca 原始代码继续遵循 [MIT 许可证](../LICENSE-UPSTREAM-MIT)（`Copyright (c) 2026 Lovecast Inc.`）。第三方组件保留各自许可，详见 [NOTICE](../NOTICE)。
