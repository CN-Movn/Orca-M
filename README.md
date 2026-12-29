# Orca-M

在 Android 手机上打开项目，让多个 AI 智能体一起工作。Orca-M 把精简的 Debian 12、PRoot 和原版 `orcad` 引擎打进 APK，直接在手机上运行，无需电脑、云端宿主或扫码配对。

[下载 Android 版](https://github.com/CN-Movn/Orca-M/releases/latest) · [构建指南](mobile/README.md) · [隐私说明](PRIVACY.md) · [English](#english)

## 从一个本地项目开始

- **准备环境**　首次启动离线解压底座。按需联网安装 OpenCode、Codex 或 Antigravity，使用自己的账号或模型服务。
- **分配任务**　创建多个 Bot，在头像工坊定制头像，让不同 Bot 分工协作。
- **隔离修改**　打开本地项目，在 Git Worktree 中并行开发，分开保存不同任务的修改。
- **查看结果**　在手机上预览、分享本地产物。应用可自动检查 GitHub Releases 上的新版本。

## 安装

1. 在 64 位 ARM Android 手机上打开 [GitHub Releases](https://github.com/CN-Movn/Orca-M/releases)，或在 GitHub Store 搜索 `CN-Movn/Orca-M`。选择 `Orca-M-v0.1.0-arm64-v8a.apk`，同时下载同名 `.sha256` 文件。
2. 在下载目录运行 `sha256sum -c Orca-M-v0.1.0-arm64-v8a.apk.sha256`。也可用文件管理器计算 APK 的 SHA-256，与校验文件第一列逐字比对。若不一致，请重新下载。
3. 按系统提示允许当前下载来源安装应用，安装后可关闭该授权。首次启动请留出解压空间，等待本机引擎就绪。按需允许通知和项目文件访问。
4. 选择智能体并完成登录。离线底座可以在断网时初始化，下载智能体、调用在线模型和检查更新需要网络。

正式版签名证书 SHA-256 为 `B43B673ECE2DD178F7216075F578D20F813192C59CE059F001AD1F24D20CA858`。若以前安装过不同签名的测试版，请先导出项目和重要数据，再卸载旧版。

## 本地构建

使用 Node.js 24、仓库锁定的 pnpm、JDK 17 和 Android SDK。将下载、缓存、双架构引擎包及清单放入已忽略的 `.local/`。在 `.local/keys/release-signing.properties` 配置自己的签名密钥，按[移动端指南](mobile/README.md)准备依赖、Expo 原生工程和离线载荷后，在仓库根目录执行：

```sh
node mobile/scripts/build-orcam-offline-apk.mjs --abi arm64-v8a --require-release-signing
```

APK 与 SHA-256 校验文件位于 `.local/artifacts/`。

## 致谢与许可

Orca-M 由 CN-Movn 基于 [stablyai/orca](https://github.com/stablyai/orca) 独立维护。感谢上游作者和贡献者。项目沿用 [MIT 许可证](LICENSE)，第三方组件保留各自的许可，详见 [NOTICE](NOTICE)。

## English

Orca-M is an on-device AI agent workspace for Android. A bundled Debian 12 environment runs the original Orca daemon through PRoot. No desktop, hosted server or pairing is required. Install OpenCode, Codex or Antigravity on demand, coordinate bots across Git worktrees and preview or share files locally.

Download the arm64 APK and matching checksum from [Releases](https://github.com/CN-Movn/Orca-M/releases). Verify the SHA-256 digest before installation. Initial runtime setup works offline. Agent downloads, hosted models and update checks require a network connection.
