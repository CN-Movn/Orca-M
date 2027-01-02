<div align="center">

<sub><b>简体中文</b> · <a href="README.en.md">English</a></sub>

<br/><br/>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/readme/logo-dark.svg">
  <img src="docs/assets/readme/logo-light.svg" alt="Orca-M" width="272" height="88">
</picture>

<h2>把完整的 Orca，装进 Android 手机</h2>

<p>零服务器 · 零配对 · 本机离线运行<br/>
内置 Debian 12 PRoot 底座与原版 <code>orcad</code> 引擎，断网也能启动你的 AI 智能体工作台。<br/>
内核同步升级至上游 <code>stablyai/orca v1.4.329</code>，延续悬浮胶囊 UI、物理弹簧动效与 Android 深度性能加固，并焕新「黑底白 M」几何居中 D1-b2 品牌标志与开屏视觉。</p>

<p>
  <a href="https://github.com/CN-Movn/Orca-M/releases/tag/v0.3.1"><img src="https://img.shields.io/github/v/release/CN-Movn/Orca-M?style=flat&amp;label=release&amp;color=0E1116" alt="Release v0.3.1"></a>
  <img src="https://img.shields.io/badge/Android-arm64--v8a%20%7C%20x86__64-3DDC84?style=flat&amp;logo=android&amp;logoColor=white" alt="Android arm64-v8a and x86_64">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MITNC--1.1-0E1116?style=flat" alt="License: MITNC-1.1"></a>
  <img src="https://img.shields.io/badge/GitHub%20Store-verified%20signing-24292F?style=flat&amp;logo=github&amp;logoColor=white" alt="GitHub Store · verified signing">
</p>

<h3><a href="https://github.com/CN-Movn/Orca-M/releases/download/v0.3.1/Orca-M-v0.3.1-arm64-v8a.apk"><ins>下载 v0.3.1 APK</ins></a> &nbsp;·&nbsp; <a href="https://github.com/komi-store/komi-store"><ins>GitHub Store</ins></a> &nbsp;·&nbsp; <a href="https://github.com/CN-Movn/Orca-M/releases">更新日志</a> &nbsp;·&nbsp; <a href="PRIVACY.md">隐私说明</a> &nbsp;·&nbsp; <a href="README.en.md">English</a></h3>

</div>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/readme/hero-showcase-dark.png">
    <img src="docs/assets/readme/hero-showcase-light.png" alt="Orca-M 实机界面：项目与 Git Worktree、本地产物 Markdown 预览、三家智能体按需安装" width="100%">
  </picture>
</p>

## v0.3.1 更新亮点

- **全新品牌 Logo 升级（`D1-b2` 几何居中版）**：全面升级 Orca-M 黑底白 M 品牌标志——保留纯粹两笔极简骨架，精雕左右两竖人眼光学等粗与双脚流线斜弧，并将右上方长撇打磨出更流畅的跃水虎鲸弧线，同时严格按几何包围盒校准上下左右居中留白；同步覆盖 Android 桌面 / 自适应 / 通知图标、冷启开屏、浅 / 深色应用内徽标及仓库 README 品牌资产。
- **无缝覆盖升级**：完整保留 `v0.3.0` 全部悬浮胶囊 UI、物理弹簧动效、Android 深度性能加固与上游 `stablyai/orca v1.4.329` 内核能力；继续使用同一永久正式签名证书（`b43b673e…`），可从 `v0.3.0` 及更早正式版原地无缝覆盖升级，项目、Bot、会话、设置与本地数据全部保留。

## 亮点

<table>
<tr>
<td width="50%" valign="top">

### 完整本机运行时

Debian 12 PRoot 与原版 `orcad` 引擎离线内置，首次启动即就绪，无需电脑或扫码配对。

</td>
<td width="50%" valign="top">

### 三家智能体，按需选装

OpenCode、Codex 与 Antigravity 后台排队安装，完成后在卡片内直接登录自己的账号。

</td>
</tr>
<tr>
<td width="50%" valign="top">

### 多 Bot 编排与聊天

模型与思考强度随手切换，头像工坊定制形象，原生流式 Markdown 渲染。

</td>
<td width="50%" valign="top">

### 项目与 Git Worktree

直接打开 `/sdcard/Download` 里的项目，以树形视图管理主分支与子工作区。

</td>
</tr>
<tr>
<td width="50%" valign="top">

### 本地产物工作台

富文本 Markdown 预览、代码高亮与一键系统分享，文件始终留在本机。

</td>
<td width="50%" valign="top">

### 顺滑更新

GitHub Store 规范正式签名；基于 302 跳转检查新版本，不消耗 GitHub API 配额。

</td>
</tr>
<tr>
<td width="50%" valign="top">

### 可控后台保活与优雅停机

默认关闭的保活总开关，可按需让引擎在后台持续运行；显式「停止本机引擎」、通知栏停止或划掉任务时优雅 `SIGTERM` 退出并清零通知。

</td>
<td width="50%" valign="top">

### Android 原生内置浏览器

一期零包体增长的 Android 原生 WebView 浏览器，经本机 `127.0.0.1` + Bearer Token 鉴权 Bridge 完整打通 `orca browser` 核心命令，App 内可视化可接管页面。

</td>
</tr>
</table>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/readme/features-showcase-dark.png">
    <img src="docs/assets/readme/features-showcase-light.png" alt="Orca-M 功能特写：设置中心、三家智能体排队安装与产物列表" width="100%">
  </picture>
</p>

## 安装

**1. 下载 APK** — 推荐 [`Orca-M-v0.3.1-arm64-v8a.apk`](https://github.com/CN-Movn/Orca-M/releases/download/v0.3.1/Orca-M-v0.3.1-arm64-v8a.apk)（196.50 MiB，适用于主流 ARM64 手机）。模拟器与 x86_64 设备可使用 [`x86_64` 版本](https://github.com/CN-Movn/Orca-M/releases/download/v0.3.1/Orca-M-v0.3.1-x86_64.apk)（200.65 MiB）。

**2. 首次启动** — 按系统提示允许当前来源安装应用，打开后等待本机运行时解压完成。离线底座无需联网即可初始化。

**3. 选装智能体** — 在「设置 → 智能体」中按需安装 OpenCode、Codex 或 Antigravity，并登录自己的账号或模型服务。下载智能体、调用在线模型和检查更新需要网络。

也可以在 [GitHub Store](https://github.com/komi-store/komi-store) 搜索 `CN-Movn/Orca-M` 订阅更新。正式版使用永久固定签名，可直接覆盖安装 `v0.3.0` 及更早正式版。

<details>
<summary>校验和与正式签名指纹</summary>

<br>

**SHA-256**（亦见 [`SHA256SUMS.txt`](https://github.com/CN-Movn/Orca-M/releases/download/v0.3.1/SHA256SUMS.txt)）

```text
f8a902df41d9de31b4897955f45a86976c92960e0a534ba9274bce4038e34896  Orca-M-v0.3.1-arm64-v8a.apk
73804b32df9d50fa5b875b140ffbfca1bef131ff5e50587a1c0ccb46781a0e4e  Orca-M-v0.3.1-x86_64.apk
```

在下载目录执行 `sha256sum Orca-M-v0.3.1-arm64-v8a.apk`，与上方数值或 `SHA256SUMS.txt` 逐字比对；若不一致请重新下载。

**正式签名证书**（永久固定）

- SHA-256：`B43B673ECE2DD178F7216075F578D20F813192C59CE059F001AD1F24D20CA858`
- DN：`CN=Orca-M, O=CN-Movn`
- 支持从 `v0.1.0` / `v0.1.1` / `v0.2.0` / `v0.2.1` / `v0.2.2` / `v0.2.3` / `v0.2.4` / `v0.2.5` / `v0.3.0` 无缝原地覆盖升级；曾安装过其他签名测试版的设备，请先导出项目与重要数据，卸载旧版后再安装 `v0.3.1`。

</details>

## 架构

```mermaid
flowchart LR
  A["Android Shell<br/>React Native · Expo"] --> B["PRoot<br/>Debian 12 Bookworm"]
  B --> C["orcad<br/>原版 Orca 引擎"]
  C --> D["orca CLI<br/>会话与工作区"]
  D --> E["OpenCode"]
  D --> F["Codex"]
  D --> G["Antigravity"]
  S["/sdcard/Download<br/>项目与 Worktree"] <--> B
```

<details>
<summary>本地构建</summary>

<br>

需要 Node.js 24、仓库锁定的 pnpm、JDK 17 与 Android SDK（Build Tools、NDK、CMake）。下载、缓存、密钥与构建产物统一放在已忽略的 `.local/`：

```sh
node scripts/orcam-packaging/build-manifest.mjs
node scripts/orcam-packaging/build-offline-debian-bundle.mjs --abi arm64-v8a
node mobile/scripts/build-orcam-offline-apk.mjs --abi arm64-v8a --require-release-signing
```

- 依赖安装、离线载荷准备与签名配置（`.local/keys/release-signing.properties`）见 [移动端指南](mobile/README.md) 与 [引擎打包指南](docs/orcam-packaging.md)。
- 正式构建强制使用发布签名，并在打包前用 `apksigner` 校验 v2 / v3 签名与证书指纹。
- APK 与 SHA-256 校验文件输出到 `.local/artifacts/`。

</details>

## 开源协议

- **Orca-M 原创及修改部分**：采用 [MITNC-1.1](LICENSE)（MIT + No Capture License，SPDX：`LicenseRef-MITNC-1.1`）。
- **上游 `stablyai/orca` 原始代码**：继续遵循 [MIT 许可证](LICENSE-UPSTREAM-MIT)，完整保留 `Copyright (c) 2026 Lovecast Inc.`。本版内核同步至上游 `stablyai/orca v1.4.329`，双层协议归属保持不变。
- 第三方组件（Debian 软件包、PRoot、Node.js 及单独安装的智能体等）保留各自许可，详见 [NOTICE](NOTICE)。

---

<div align="center">

**Orca-M** 由 [CN-Movn](https://github.com/CN-Movn) 基于 [stablyai/orca](https://github.com/stablyai/orca) 独立维护，感谢上游作者与贡献者。<br/>
Orca-M 原创及修改部分采用 [MITNC-1.1](LICENSE)，上游原始代码遵循 [MIT](LICENSE-UPSTREAM-MIT)。<br/>
[MITNC-1.1](LICENSE) · [上游 MIT](LICENSE-UPSTREAM-MIT) · [致谢](NOTICE) · [隐私说明](PRIVACY.md) · [移动端构建指南](mobile/README.md) · [English](README.en.md)

</div>
