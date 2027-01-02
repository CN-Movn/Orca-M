<div align="center">

<sub><a href="README.md">简体中文</a> · <b>English</b></sub>

<br/><br/>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/readme/logo-dark.svg">
  <img src="docs/assets/readme/logo-light.svg" alt="Orca-M" width="272" height="88">
</picture>

<h2>The full Orca, right in your Android phone</h2>

<p>No server · No pairing · Fully on-device<br/>
A bundled Debian 12 PRoot base and the original <code>orcad</code> engine start your AI agent workspace even offline.<br/>
Powered by upstream <code>stablyai/orca v1.4.329</code>, with the new floating capsule UI, physical spring motion and Android performance hardening, plus the black-background white-M brand icon and splash screen.</p>

<p>
  <a href="https://github.com/CN-Movn/Orca-M/releases/tag/v0.3.0"><img src="https://img.shields.io/github/v/release/CN-Movn/Orca-M?style=flat&amp;label=release&amp;color=0E1116" alt="Release v0.3.0"></a>
  <img src="https://img.shields.io/badge/Android-arm64--v8a%20%7C%20x86__64-3DDC84?style=flat&amp;logo=android&amp;logoColor=white" alt="Android arm64-v8a and x86_64">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MITNC--1.1-0E1116?style=flat" alt="License: MITNC-1.1"></a>
  <img src="https://img.shields.io/badge/GitHub%20Store-verified%20signing-24292F?style=flat&amp;logo=github&amp;logoColor=white" alt="GitHub Store · verified signing">
</p>

<h3><a href="https://github.com/CN-Movn/Orca-M/releases/download/v0.3.0/Orca-M-v0.3.0-arm64-v8a.apk"><ins>Download v0.3.0 APK</ins></a> &nbsp;·&nbsp; <a href="https://github.com/komi-store/komi-store"><ins>GitHub Store</ins></a> &nbsp;·&nbsp; <a href="https://github.com/CN-Movn/Orca-M/releases">Changelog</a> &nbsp;·&nbsp; <a href="PRIVACY.md">Privacy</a> &nbsp;·&nbsp; <a href="README.md">简体中文</a></h3>

</div>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/readme/hero-showcase-dark.png">
    <img src="docs/assets/readme/hero-showcase-light.png" alt="Orca-M on a phone: projects and Git worktrees, local Markdown artifact preview, and three agents installed on demand" width="100%">
  </picture>
</p>

## v0.3.0 Highlights

- **Upstream Orca v1.4.329 sync + brand-new floating capsule UI and physical spring motion**: the bottom bar is now a floating capsule tab bar with a flowing capsule selection indicator, paired with a floating search capsule, circular `+` and settings buttons, and a floating bottom drawer, fully adapted to light and dark themes.
- **Android deep performance hardening (good looks, buttery smooth)**: expensive real-time large-area Gaussian blur, `backdrop-filter`, and `RenderEffect` blur are disabled across Android native and WebView in favor of semi-transparent fills + 1px fine strokes + a lightweight single-layer soft shadow; capsule sliding and interaction animations run 100% on Reanimated UI-thread physical spring worklets. Same-session hardware GPU measurements: bottom-bar 4-tab switch jank dropped from `41.30%` to `1.96%`, More drawer open/close jank from `16.34% / 15.38%` to `6.86% / 7.71%` (`p95 69–73ms → 53ms`), chat input `p99` steady at `29ms`, and cold start `485ms`.
- **All Orca-M customizations retained**: on-demand installation of the three agents, the black-background white-M brand spec, controllable background keep-alive (off by default), the native WebView built-in browser, the R2 desktop-aligned project tree and project/directory removal (`repo.rm`), the usage page `usage.call`, the personal assistant pinned template, the bottom `ConfirmModal`, and live todo badge clearing without a restart.

## Highlights

<table>
<tr>
<td width="50%" valign="top">

### Complete on-device runtime

Debian 12 PRoot and the original `orcad` engine ship inside the APK, ready at first launch with no desktop or QR pairing.

</td>
<td width="50%" valign="top">

### Three agents, installed on demand

Install OpenCode, Codex, and Antigravity through a background queue, then sign in straight from each card.

</td>
</tr>
<tr>
<td width="50%" valign="top">

### Multi-bot orchestration and chat

Switch models and reasoning effort on the fly, design custom avatars, and read native streaming Markdown.

</td>
<td width="50%" valign="top">

### Projects and Git worktrees on your phone

Open projects under `/sdcard/Download` and manage the main branch and child workspaces in a clean tree.

</td>
</tr>
<tr>
<td width="50%" valign="top">

### Local artifacts workspace

Rich Markdown preview, syntax-highlighted code, and one-tap system sharing — your files never leave the device.

</td>
<td width="50%" valign="top">

### Effortless updates

Permanent release signing that follows GitHub Store conventions, with 302-based update checks that never hit GitHub API limits.

</td>
</tr>
<tr>
<td width="50%" valign="top">

### Controllable background keep-alive and graceful stop

A default-off keep-alive master switch lets the engine stay alive in the background when you want it; explicit Stop Local Engine, notification Stop, or swiping the task away exits gracefully via `SIGTERM` and clears notifications.

</td>
<td width="50%" valign="top">

### Android native built-in browser

A phase-one, zero-APK-growth Android native WebView browser wired through a loopback `127.0.0.1` + Bearer Token authenticated Bridge, fully supporting core `orca browser` commands with an in-app, takeover-ready visible page.

</td>
</tr>
</table>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/readme/features-showcase-dark.png">
    <img src="docs/assets/readme/features-showcase-light.png" alt="Orca-M close-ups: settings, the three-agent install queue, and the local artifacts list" width="100%">
  </picture>
</p>

## Install

**1. Download the APK** — grab [`Orca-M-v0.3.0-arm64-v8a.apk`](https://github.com/CN-Movn/Orca-M/releases/download/v0.3.0/Orca-M-v0.3.0-arm64-v8a.apk) (196.49 MiB) for modern ARM64 phones. Emulators and x86_64 devices can use the [`x86_64` build](https://github.com/CN-Movn/Orca-M/releases/download/v0.3.0/Orca-M-v0.3.0-x86_64.apk) (200.64 MiB).

**2. First launch** — allow installs from the download source, then wait for the local runtime to finish extracting. The offline base needs no network to initialize.

**3. Pick your agents** — install OpenCode, Codex, or Antigravity under Settings → Agents and sign in with your own accounts or model providers. Agent downloads, hosted models, and update checks need a network connection.

You can also find `CN-Movn/Orca-M` in [GitHub Store](https://github.com/komi-store/komi-store) to follow releases. The release key is permanent, so this release installs straight over v0.2.5 and earlier.

<details>
<summary>Checksums and release signing fingerprint</summary>

<br>

**SHA-256** (also in [`SHA256SUMS.txt`](https://github.com/CN-Movn/Orca-M/releases/download/v0.3.0/SHA256SUMS.txt))

```text
5397698a9db2357a33f9eec4fc113c1c0e9d2956ff0e2c7656e1eb4e1b673de0  Orca-M-v0.3.0-arm64-v8a.apk
eabac02ca4478502721a0e57767e0abba7db839985a5f004755bf8cee19e9e99  Orca-M-v0.3.0-x86_64.apk
```

Run `sha256sum Orca-M-v0.3.0-arm64-v8a.apk` in your download folder and compare it with the value above or `SHA256SUMS.txt`. If it differs, download the APK again.

**Release signing certificate** (permanent)

- SHA-256: `B43B673ECE2DD178F7216075F578D20F813192C59CE059F001AD1F24D20CA858`
- DN: `CN=Orca-M, O=CN-Movn`
- Upgrades in place from `v0.1.0` / `v0.1.1` / `v0.2.0` / `v0.2.1` / `v0.2.2` / `v0.2.3` / `v0.2.4` / `v0.2.5`. Coming from an earlier test build with a different signature? Export your projects and important data first, uninstall the old build, then install `v0.3.0`.

</details>

## Architecture

```mermaid
flowchart LR
  A["Android Shell<br/>React Native · Expo"] --> B["PRoot<br/>Debian 12 Bookworm"]
  B --> C["orcad<br/>original Orca engine"]
  C --> D["orca CLI<br/>sessions and workspaces"]
  D --> E["OpenCode"]
  D --> F["Codex"]
  D --> G["Antigravity"]
  S["/sdcard/Download<br/>projects and worktrees"] <--> B
```

<details>
<summary>Build locally</summary>

<br>

You need Node.js 24, the repo-pinned pnpm, JDK 17, and the Android SDK (Build Tools, NDK, CMake). Keep downloads, caches, keys, and build output inside the git-ignored `.local/`:

```sh
node scripts/orcam-packaging/build-manifest.mjs
node scripts/orcam-packaging/build-offline-debian-bundle.mjs --abi arm64-v8a
node mobile/scripts/build-orcam-offline-apk.mjs --abi arm64-v8a --require-release-signing
```

- Dependency setup, offline payloads, and signing config (`.local/keys/release-signing.properties`) are covered in the [mobile guide](mobile/README.md) and the [engine packaging guide](docs/orcam-packaging.md).
- Release builds require the release signing key and verify the v2 / v3 signature and certificate fingerprint with `apksigner` before packaging.
- APKs and SHA-256 checksum files land in `.local/artifacts/`.

</details>

## License

- **Orca-M original material and modifications**: licensed under [MITNC-1.1](LICENSE) (MIT + No Capture License, SPDX: `LicenseRef-MITNC-1.1`).
- **Original `stablyai/orca` code**: remains under the [MIT License](LICENSE-UPSTREAM-MIT), with `Copyright (c) 2026 Lovecast Inc.` fully preserved. This release syncs the engine to upstream `stablyai/orca v1.4.329`; the dual license attribution is unchanged.
- Third-party components (Debian packages, PRoot, Node.js, and separately installed agents) keep their own licenses — see [NOTICE](NOTICE).

---

<div align="center">

**Orca-M** is independently maintained by [CN-Movn](https://github.com/CN-Movn) as a fork of [stablyai/orca](https://github.com/stablyai/orca). Thanks to the upstream authors and contributors.<br/>
Orca-M original material and modifications use [MITNC-1.1](LICENSE); original upstream code stays under [MIT](LICENSE-UPSTREAM-MIT).<br/>
[MITNC-1.1](LICENSE) · [Upstream MIT](LICENSE-UPSTREAM-MIT) · [Credits](NOTICE) · [Privacy](PRIVACY.md) · [Mobile build guide](mobile/README.md) · [简体中文](README.md)

</div>
