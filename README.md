# DLW Launcher

**NOT AN OFFICIAL MINECRAFT PRODUCT. NOT APPROVED BY OR ASSOCIATED WITH MOJANG OR MICROSOFT.**

DLW Launcher is a free, non-commercial, third-party desktop launcher for **Minecraft: Java Edition** on Windows, built with Electron and `@xmcl`. It is an independent project and does not use official Minecraft logos or present itself as an official launcher.

> ## 允许列表审核版说明 / Allowlist Review Notice
>
> **当前发布为允许列表审核版，功能与稳定性仍在持续改进。**
>
> 本构建配置本应用自有的 Microsoft Azure Application (client) ID，用于 **Minecraft: Java Edition Game Service API 允许列表（allowlist）** 审核；仅使用 Microsoft 官方 OAuth 设备码流程和 Minecraft 官方服务，不提供离线账户，不绕过正版验证。正式申请已于 **2026-12-21** 提交，等待 Mojang Studios 审核；申请联系邮箱：`2162087001@qq.com`。
>
> **Review build:** this build is configured with this application's own Azure Application (client) ID and is prepared for the **Minecraft: Java Edition Game Service API allowlist** review. The launcher does not bypass ownership checks or provide offline account access. **Allowlist application status: submitted on December 21, 2026 and awaiting review by Mojang Studios.** Allowlist contact: `2162087001@qq.com`.

## Public repository scope / 公开范围

This repository publishes the UI layer (`app/ui/`), operation-mapping registry (`app/registry/`), and the authentication, security, download and update-integrity modules used in the allowlist review build (`BUILD_CHANNEL = 'microsoft-only-review'`). The full launcher source is maintained separately; this is a reviewable source subset, not a complete buildable snapshot.

Published source areas:

- `app/ui/` — UI layer source: renderer pages, styles, i18n dictionaries, 3D skin viewer and UI logic.
- `app/registry/` — operation mapping source: Ctrl+K command registry (`commands.js`), home scenario entries (`scenarios.js`) and tool page card entries (`tools.js`).
- `app/release-flavor.mjs`, `app/msauth.mjs` — review-build public client configuration, Microsoft OAuth device-code flow, Xbox Live/XSTS/Minecraft token exchange and entitlement/profile check.
- `app/preload.cjs` — Electron `contextBridge` API surface exposed to the renderer (Microsoft accounts only; no offline account API).
- `app/secrets.mjs`, `app/redact.mjs`, `app/bundle.mjs`, `app/paths.mjs` — encrypted local token storage, log/support-bundle redaction and local path handling.
- `app/downloader.mjs` — unified downloader with `.part` resume, multi-source retry and SHA-1/SHA-512 verification.
- `app/updater-schema.json`, `app/updater-schema.md`, `app/updater-helper.ps1`, `app/updater-launch.ps1` — update manifest schema and self-update helper/launcher scripts.
- `REVIEWER_GUIDE.md` — English reviewer map of the published source, authentication flow, storage/redaction, endpoints and release verification.

The MIT license in `LICENSE` applies only to the files published here. See `CREDITS.md` for demo/screenshot asset credits.

## Allowlist review quick facts (English)

- **Application:** DLW Launcher — free, non-commercial, Windows x64 third-party launcher for Minecraft: Java Edition, built with Electron and `@xmcl`; independent project, not affiliated with Mojang or Microsoft.
- **Allowlist status:** submitted on **2026-12-21**; awaiting review by Mojang Studios. Allowlist contact: `2162087001@qq.com`.
- **Authentication flow:** Microsoft OAuth 2.0 Device Authorization Grant (public client, no client secret) → Xbox Live → XSTS (`rp://api.minecraftservices.com/`) → Minecraft Services `login_with_xbox` → Minecraft entitlement check (`entitlements/mcstore`) before launch. Microsoft accounts only; no offline accounts; no authentication or ownership bypass.
- **Data flow:** DLW Launcher does not operate a user-account backend and does not sell, rent, or share user data. There are no ads, analytics, or third-party tracking SDKs. OAuth tokens are encrypted locally with Electron `safeStorage` (Windows DPAPI); logs and support bundles are redacted before export. See `PRIVACY.md` and `SECURITY.md`.
- **Source scope:** this repository publishes the UI layer (`app/ui/`), operation-mapping registry (`app/registry/`), authentication/security modules (`app/msauth.mjs`, `app/release-flavor.mjs`, `app/preload.cjs`, `app/secrets.mjs`, `app/redact.mjs`, `app/bundle.mjs`, `app/paths.mjs`), the unified downloader (`app/downloader.mjs`) and update manifest/helper files. The full launcher source (including `app/main.mjs`, `app/kernel.mjs` and the complete module graph) is maintained separately and is not a standalone buildable snapshot. See `REVIEWER_GUIDE.md` for the source map.

## Allowlist review build status

- **Microsoft accounts only**: sign-in uses Microsoft OAuth 2.0 Device Authorization Grant (device code flow) as a public client. No client secret is embedded, and the launcher never asks for a Microsoft password, password-reset code or multi-factor authentication code.
- **Own OAuth client only**: the review build is configured with this application's own Azure Application (client) ID `ac80edd2-b80a-43fe-95e9-c7f3b1c7f6a1` (a public OAuth client identifier, not a secret). The code does not fall back to any public or third-party Client ID.
- **Offline accounts are not implemented or exposed**: there is no offline-account button, modal, IPC handler, preload API or account-creation function. The configuration loader/writer keep only Microsoft accounts, and the launch path rejects non-Microsoft accounts.
- **Ownership verification**: after Microsoft OAuth, the launcher authenticates through Xbox Live / XSTS and checks the Minecraft Services entitlement (`entitlements/mcstore`) before allowing profile use and game launch. Launching is only available for an authenticated Microsoft account that owns Minecraft: Java Edition.
- **No bundled preset skins**: no preset skin library or third-party skin images are shipped. The preset-skin list loads only user-imported local PNG files (64×64 or 64×32, under 2 MB); a single original Steve-style neutral placeholder texture is used only for preview when no skin is available.
- **No telemetry or ads**: no advertising, analytics or third-party tracking SDKs.
- **Official sources first**: game metadata and files are requested from Mojang's official piston-meta / piston-data / resources / libraries endpoints first, with BMCLAPI (`bmclapi2.bangbang93.com`) used only as a fallback mirror for public game metadata/assets and loader metadata when official endpoints are slow or unavailable; Java runtimes use the official Adoptium API with SHA-256 verification; mods and modpacks use Modrinth; launcher updates use this project's GitHub Releases with SHA-256 verification.

## 允许列表审核版下载 / Allowlist review build

- Release：https://github.com/DLWNB666/DLW-Launcher/releases/tag/v0.2.0-allowlist-review
- 安装版：`DLW-Launcher-0.2.0-Review-Setup.exe`（约 113.3 MB）
  - SHA-256：`1164d2b20ff24eb8a871fc7380c47a6c7a7fd1bfce9372a6b32097951181feb0`
- 免安装版：`DLW-Launcher-0.2.0-Review-win-x64.zip`（约 155.8 MB）
  - SHA-256：`a092099f10222d8742f47841028ccba2e385aa5aedcbe7ef2a7bbb6de27aafe0`
- 系统要求：Windows 10 / 11 x64；安装版数据目录为 `%APPDATA%\DLW`，免安装版数据目录为程序目录下的 `.minecraft`。
- 请从本仓库 Releases 下载并核对 SHA-256。当前构建仅用于允许列表审核与测试；登录与启动前请确保使用拥有 Minecraft: Java Edition 的 Microsoft 账户。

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
app/*.mjs, app/preload.cjs, app/updater-*  Auth/security/download/update modules (published review subset)
REVIEWER_GUIDE.md         English allowlist reviewer guide and source map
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

The published source files under `app/` in this repository (UI, operation mapping, and the authentication/security/download/update modules listed above) are licensed under the MIT License (see `LICENSE`). Other launcher source code and build materials not published here remain all rights reserved by DLWNB666. Third-party assets and names remain the property of their respective owners; see `CREDITS.md` and `THIRD_PARTY_LICENSES.md`.

## Links

- Public repository (review source subset): `https://github.com/DLWNB666/DLW-Launcher`
- Allowlist reviewer guide: `https://github.com/DLWNB666/DLW-Launcher/blob/main/REVIEWER_GUIDE.md`
- Website: `https://dlwnb666.github.io/DLW-Launcher/`
- Privacy policy: `https://github.com/DLWNB666/DLW-Launcher/blob/main/PRIVACY.md`
- Security policy: `https://github.com/DLWNB666/DLW-Launcher/blob/main/SECURITY.md`
- Minecraft Usage Guidelines: `https://www.minecraft.net/en-us/usage-guidelines`
- Minecraft EULA: `https://www.minecraft.net/en-us/eula`
- Public project contact: `dlwlaunchernb@qq.com`
- Allowlist application contact: `2162087001@qq.com`

## Required disclaimer

**NOT AN OFFICIAL MINECRAFT PRODUCT. NOT APPROVED BY OR ASSOCIATED WITH MOJANG OR MICROSOFT.**

Third-party dependency licenses are listed in `THIRD_PARTY_LICENSES.md`. Minecraft, Xbox, Microsoft, Modrinth and other names are trademarks of their respective owners.