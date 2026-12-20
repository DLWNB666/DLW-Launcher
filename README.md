# DLW Launcher

**NOT AN OFFICIAL MINECRAFT PRODUCT. NOT APPROVED BY OR ASSOCIATED WITH MOJANG OR MICROSOFT.**

DLW Launcher is a free, non-commercial, third-party desktop launcher for **Minecraft: Java Edition** on Windows, built with Electron and `@xmcl`. It is an independent project and does not use official Minecraft logos or present itself as an official launcher.

> ## 内测版说明 / Beta Notice
>
> **当前版本为内测版，功能与稳定性仍在持续改进。**
>
> 正式使用 Microsoft 登录与启动功能前，需要在构建时配置本应用自有的 Microsoft Azure Application (client) ID，并完成 **Minecraft: Java Edition Game Service API 允许列表（allowlist）** 审核。本仓库与官网展示的是允许列表审核构建所使用的界面与说明材料；构建产物仅使用 Microsoft 官方 OAuth 设备码流程和 Minecraft 官方服务。
>
> **Beta:** this build is still under active development. Microsoft sign-in and game launch require this application's own Azure Application (client) ID to be configured at build time and are intended for the **Minecraft: Java Edition Game Service API allowlist** review build. The launcher does not bypass ownership checks or provide offline account access.

## Public repository scope / 公开范围

This repository contains the UI layer source (`app/ui/`) and operation-mapping registry (`app/registry/`) used in the allowlist review build (`BUILD_CHANNEL = 'allowlist-review'`). Other implementation modules are maintained separately and are not included in this repository.

Published source areas:

- `app/ui/` — UI layer source: renderer pages, styles, i18n dictionaries, 3D skin viewer and UI logic.
- `app/registry/` — operation mapping source: Ctrl+K command registry (`commands.js`), home scenario entries (`scenarios.js`) and tool page card entries (`tools.js`).

The MIT license in `LICENSE` applies only to the files published here. See `CREDITS.md` for demo/screenshot asset credits.

## Allowlist review build status

- **Microsoft accounts only**: sign-in uses Microsoft OAuth 2.0 Device Authorization Grant (device code flow) as a public client. No client secret is embedded, and the launcher never asks for a Microsoft password, password-reset code or multi-factor authentication code.
- **Own OAuth client only**: `MS_CLIENT_ID` is this application's own Azure Application (client) ID, configured in the local build. The code does not fall back to any public or third-party Client ID.
- **Offline accounts are not implemented or exposed**: there is no offline-account button, modal, IPC handler, preload API or account-creation function. The configuration loader/writer keep only Microsoft accounts, and the launch path rejects non-Microsoft accounts.
- **Ownership verification**: after Microsoft OAuth, the launcher authenticates through Xbox Live / XSTS and checks the Minecraft Services entitlement (`entitlements/mcstore`) before allowing profile use and game launch. Launching is only available for an authenticated Microsoft account that owns Minecraft: Java Edition.
- **No telemetry or ads**: no advertising, analytics or third-party tracking SDKs.
- **Official sources only**: game metadata and files are requested from Mojang's official piston-meta / piston-data / resources / libraries endpoints; Java runtimes use the official Adoptium API with SHA-256 verification; mods and modpacks use Modrinth; launcher updates use this project's GitHub Releases with SHA-256 verification.

## 内测版下载 / Beta download

- Release 页面：https://github.com/DLWNB666/DLW-Launcher/releases/tag/v0.2.0-beta.1
- 安装包：`DLW-0.2.0-win-x64-Setup-beta.exe`（约 113 MB）
- SHA-256：`ADA14869D7A21E368E2A264A967D21329A0B4C865CBCC9EEB9DC8CA6C2E2B546`

请从本仓库 Releases 下载并核对 SHA-256。当前为内测版，功能与稳定性仍在持续改进；允许列表审核通过前，请勿将安装包用于正式发布或商业分发。

## Features

- Microsoft account sign-in with the official OAuth device code flow, Xbox Live / XSTS authentication, Minecraft ownership check and encrypted local token storage (`safeStorage` / Windows DPAPI)
- Installing and launching Vanilla, Fabric, Quilt, Forge and NeoForge versions
- Online mod/resource library via Modrinth, with dependency handling and local mod/resource management
- Multiple resource categories per instance (mods, resource packs, shaders, modpacks)
- Parallel downloads with progress, speed and time-remaining display
- Save management, direct multiplayer server joining and server list management
- Java runtime detection and official Adoptium JRE download with SHA-256 verification, plus memory allocation settings and launch diagnostics
- Log viewing, redacted support bundles and local file shortcuts
- Light/dark glass UI, personalization, 3D skin preview and multi-language interface
- Update manifest check with SHA-256 verification, restricted to this repository's GitHub Releases download URLs

## Requirements

- Windows 10 / 11 (x64)
- A Microsoft account that owns Minecraft: Java Edition for signing in and launching in allowlist-approved builds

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
- Minecraft Usage Guidelines: `https://www.minecraft.net/en-us/usage-guidelines`
- Minecraft EULA: `https://www.minecraft.net/en-us/eula`
- Contact: `dlwlaunchernb@qq.com`

## Required disclaimer

**NOT AN OFFICIAL MINECRAFT PRODUCT. NOT APPROVED BY OR ASSOCIATED WITH MOJANG OR MICROSOFT.**

Third-party dependency licenses are listed in `THIRD_PARTY_LICENSES.md`. Minecraft, Xbox, Microsoft, Modrinth and other names are trademarks of their respective owners.