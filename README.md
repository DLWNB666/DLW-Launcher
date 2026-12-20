# DLW Launcher

DLW Launcher is a free, non-commercial, third-party desktop launcher for **Minecraft: Java Edition** on Windows, built with Electron and `@xmcl`.

> ## 内测版说明 / Internal Beta
>
> **当前版本是内测版，仍有很多 bug 待修复，功能和稳定性都可能随时变化。**
>
> **尚未申请 Minecraft: Java Edition Game Service API 允许列表（allowlist）**：本版本中的微软登录目前不可用，点击登录会提示未配置 Client ID，**无法登录正版账户，也无法启动游戏**。当前安装包仅供下载作参考，请勿当作正式可用版本。
>
> **Internal beta:** this version is still under active development and contains known bugs. The **Minecraft: Java Edition Game Service API allowlist** has **not** been applied for yet, so Microsoft sign-in is currently unavailable in packaged builds. The current build is provided for reference only.

> **Unofficial notice**  
> DLW Launcher is an independent, unofficial project. It is not made, endorsed, sponsored, or certified by Mojang Studios or Microsoft. It does not use official Minecraft logos or present itself as an official launcher. It does not sell Minecraft accounts, bypass ownership checks, or provide unauthorized copies of the game.

## Public repository scope / 公开范围

This is a **partial public source repository** for the **Microsoft-only internal beta / review build** (`BUILD_CHANNEL = 'microsoft-only-review'`). It is **not a complete source snapshot and cannot be built into a launcher by itself**.

Only these source areas are published here:

- `app/ui/` — UI layer source: renderer pages, styles, i18n dictionaries, 3D skin viewer and UI logic.
- `app/registry/` — operation mapping source: Ctrl+K command registry (`commands.js`), home scenario entries (`scenarios.js`) and tool page card entries (`tools.js`).

The remaining launcher source (main process, kernel, Microsoft authentication, downloader, updater, packaging and build scripts, etc.) is **not open-sourced** and is not included in this repository. The MIT license in `LICENSE` applies only to the files published here. See `CREDITS.md` for demo/screenshot asset credits.

## Review build status

- **Microsoft accounts only**: the review build is designed to sign in with Microsoft OAuth 2.0 Device Authorization Grant (device code flow) as a public client. No client secret is embedded.
- **Offline account creation is removed**: there is no offline-account button, modal, IPC handler, preload API, or account-creation function in the review build.
- **Own OAuth client only**: the review build does not fall back to any public or third-party Client ID.
- **No telemetry or ads**: no advertising, analytics, or third-party tracking SDKs.

> Build note: `MS_CLIENT_ID` is intentionally left empty in the current review build until the launcher's own Azure Application (client) ID is configured. When it is empty, the app opens normally, but Microsoft sign-in reports a clear configuration error without making a network request. **The current internal beta build cannot sign in to Microsoft accounts and cannot launch the game.**

## 内测版下载 / Beta download

- Release 页面：https://github.com/DLWNB666/DLW-Launcher/releases/tag/v0.2.0-beta.1
- 安装包：`DLW-0.2.0-win-x64-Setup-beta.exe`（113.35 MB）
- SHA-256：`ADA14869D7A21E368E2A264A967D21329A0B4C865CBCC9EEB9DC8CA6C2E2B546`

> 再次提醒：当前为内测版，仍有很多 bug 待修复；尚未申请 Minecraft: Java Edition Game Service API 允许列表，安装后微软登录不可用（提示未配置 Client ID），**无法启动游戏**。下载安装后仅可观看界面与作参考，请勿当作正式可用版本。

## Features

The following capabilities are implemented in the internal beta build, but Microsoft sign-in and game launch remain unavailable until the Minecraft: Java Edition Game Service API allowlist is approved:

- Microsoft account sign-in with the official OAuth device code flow and encrypted local token storage (`safeStorage` / Windows DPAPI)
- Installing and launching Vanilla, Fabric, Quilt, Forge and NeoForge versions
- Online mod/resource library via Modrinth, with dependency handling and local mod/resource management
- Multiple resource categories per instance (mods, resource packs, shaders, modpacks)
- Parallel downloads with progress, speed and time-remaining display
- Save management, direct multiplayer server joining and server list management
- Java runtime detection/download prompts, memory allocation settings and launch diagnostics
- Log viewing, redacted support bundles and local file shortcuts
- Light/dark glass UI, personalization, 3D skin preview and multi-language interface
- Update manifest hooks for release builds

## Requirements

- Windows 10 / 11 (x64) for the reference installer
- A legal Microsoft account that owns Minecraft: Java Edition for signing in and launching in approved builds

## Repository layout

```text
app/ui/                   UI layer source (published)
app/registry/             Operation mapping registry (published)
docs/                     GitHub Pages website
CREDITS.md                Screenshot/demo asset credits
PRIVACY.md                Privacy policy
SECURITY.md               Security policy
THIRD_PARTY_LICENSES.md   Third-party dependency license inventory
LICENSE                   MIT license (applies to published files only)
```

## Privacy and security

- [Privacy Policy](PRIVACY.md)
- [Security Policy](SECURITY.md)

DLW Launcher does not operate a user-account backend and does not upload Microsoft tokens, email addresses, game profiles, logs, or settings to any DLW-operated server. See `PRIVACY.md` for the complete description of local processing and third-party endpoints.

## License

The published UI source (`app/ui/`) and operation mapping registry (`app/registry/`) in this repository are licensed under the MIT License (see `LICENSE`). All other launcher source code and build materials are not published and remain all rights reserved by DLWNB666. Third-party assets and names remain the property of their respective owners; see `CREDITS.md` and `THIRD_PARTY_LICENSES.md`.

## Links

- Public repository (UI + operation mapping): `https://github.com/DLWNB666/DLW-Launcher`
- Website: `https://dlwnb666.github.io/DLW-Launcher/`
- Privacy policy: `https://github.com/DLWNB666/DLW-Launcher/blob/main/PRIVACY.md`
- Security policy: `https://github.com/DLWNB666/DLW-Launcher/blob/main/SECURITY.md`
- Contact: `dlwlaunchernb@qq.com`

## Third-party notices

Third-party dependency licenses are listed in `THIRD_PARTY_LICENSES.md`. Minecraft, Xbox, Microsoft, Modrinth and other names are trademarks of their respective owners.
