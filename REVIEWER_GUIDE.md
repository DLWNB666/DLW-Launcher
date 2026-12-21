# Allowlist Reviewer Guide — DLW Launcher

**Review build:** `0.2.0-allowlist-review` (`BUILD_CHANNEL = 'microsoft-only-review'`)
**Allowlist application:** submitted **2026-12-21**; awaiting review by Mojang Studios.
**Azure Application (client) ID:** `ac80edd2-b80a-43fe-95e9-c7f3b1c7f6a1` (public client identifier, not a secret)
**Allowlist contact:** `2162087001@qq.com` · **Public project contact:** `dlwlaunchernb@qq.com`

**NOT AN OFFICIAL MINECRAFT PRODUCT. NOT APPROVED BY OR ASSOCIATED WITH MOJANG OR MICROSOFT.**

This guide maps the review-build source files published in this repository to the authentication, data-handling, download and update claims in `README.md`, `PRIVACY.md`, and `SECURITY.md`. The repository publishes a review subset, not a complete buildable source snapshot; see §6 for remaining private scope.

## 1. Published source map

| Path | What a reviewer can verify |
| --- | --- |
| `app/release-flavor.mjs` | Review-build switch `BUILD_CHANNEL = 'microsoft-only-review'` and the single own Azure client ID. No public/third-party client ID fallback. |
| `app/msauth.mjs` | OAuth 2.0 device-code flow, token polling/single-flight, Xbox Live → XSTS → Minecraft token exchange, entitlement/profile check, skin/cape API calls. |
| `app/preload.cjs` | Electron `contextBridge` surface exposed to the renderer. Microsoft accounts only; no offline account creation method. |
| `app/secrets.mjs` | Encrypted local credential storage: Electron `safeStorage` → Windows DPAPI → AES-256-GCM local-key fallback. No plaintext token writes. |
| `app/paths.mjs` | Default game root, managed instance directory layout (`dlw-instance`), schema constant, root-path switching. |
| `app/redact.mjs` | Shared redaction for bearer tokens/JWTs, email addresses, Windows/Unix user paths and optional server hostnames/IPs. |
| `app/bundle.mjs` | Log reading and support-bundle generation; every exported file passes through `redact()`. |
| `app/downloader.mjs` | Unified download path with multi-source fallback, retries, `.part` resume, SHA-1/SHA-512 verification and mirror host `bmclapi2.bangbang93.com`. |
| `app/updater-schema.json`, `app/updater-schema.md` | Update manifest (`latest.json`) schema and documented update flow/limitations. |
| `app/updater-helper.ps1`, `app/updater-launch.ps1` | Self-update helper/launcher scripts (hash is verified by the launcher before these scripts are invoked). |
| `app/ui/`, `app/registry/` | Renderer UI and operation-mapping registry used by the review build. |

## 2. Authentication and ownership flow

1. **Own public client only** — `app/msauth.mjs` imports `MS_CLIENT_ID` from `app/release-flavor.mjs` and validates it as a GUID; it never reads a client ID from user configuration and never falls back to a public/third-party ID. No client secret is embedded.
2. **Device authorization** — `requestDeviceCode()` posts to `https://login.microsoftonline.com/consumers/oauth2/v2.0/devicecode` with `scope = XboxLive.signin offline_access`. The user completes sign-in in the system browser at Microsoft's official device-login page (`https://www.microsoft.com/link`). The launcher never asks for a Microsoft password, reset code or MFA code.
3. **Token polling** — `requestDeviceToken()` / `pollDeviceCode()` poll the OAuth token endpoint with `grant_type=urn:ietf:params:oauth:grant-type:device_code`. Single-flight maps prevent the poll loop and the UI button from redeeming the same device code twice.
4. **Xbox Live → XSTS → Minecraft** — `minecraftLoginFromMs()` uses `@xmcl/user` `MicrosoftAuthenticator`: `authenticateXboxLive()` → `authorizeXboxLive(..., 'rp://api.minecraftservices.com/')` → `loginMinecraftWithXBox(uhs, xsts.Token)`.
5. **Ownership/profile check** — after obtaining a Minecraft token, the launcher calls `GET https://api.minecraftservices.com/entitlements/mcstore` and rejects an empty entitlement list when the response is available, and requires a valid profile from `GET https://api.minecraftservices.com/minecraft/profile` (HTTP 404 rejects accounts without a Java profile). Skin/cape operations use the official `api.minecraftservices.com` profile endpoints with the Minecraft bearer token.
6. **No offline path** — `app/preload.cjs` exposes no offline account-add or offline login API. In this review build, account creation/login is Microsoft-only.

## 3. Local token storage and redaction

- `app/secrets.mjs` encrypts account secrets before writing `dlw-secrets.json`; writes use a temporary file and `mode: 0o600`.
- Encryption preference: Electron `safeStorage` (Windows DPAPI) → direct Windows DPAPI via `ProtectedData` (`CurrentUser`) → AES-256-GCM with a per-root local key (`dlw-secrets.key`, `mode: 0o600`) derived from machine attributes if no OS facility is available. No plaintext token is written to `dlw-config.json` or logs.
- `app/redact.mjs` is the single redaction helper used by `app/bundle.mjs` for launcher/game logs, crash reports, system info and config snapshots in support bundles. Server addresses can be additionally hidden with the bundle option; `sanitizeConfigForBundle()` removes server addresses/ports before export when selected.
- `app/bundle.mjs` only writes generated support bundles when the user explicitly invokes that feature; temp files are removed after archiving.

## 4. Downloads, updates and integrity

- **Unified downloader** — `app/downloader.mjs` is the single download implementation used by the launcher. It supports `.part` resume, bounded concurrency/rate limits, source health tracking, multi-source retry and SHA-1/SHA-512 verification before a downloaded file is accepted. `bmclapi2.bangbang93.com` is used only as a fallback mirror for public game metadata/assets and loader metadata; official endpoints are tried first where applicable.
- **Update manifest** — `latest.json` follows `app/updater-schema.json` and must carry `version`, `url`, `sha256` (64 hex) and `signature` (may be empty). The launcher downloads the update zip while computing SHA-256 and discards a mismatching file; it re-checks the on-disk zip SHA-256 before applying. Update application excludes `.minecraft` user data and rolls back on copy failure.
- **Documented limitation** — as noted in `app/updater-schema.md`, the current version verifies SHA-256 only; the `signature` field is recorded/reserved and public-key signature verification is not yet implemented. This guide does not claim signature verification.
- **Update sources** — the review build's update manifest and release assets are hosted on this project's GitHub Pages / GitHub Releases (`https://dlwnb666.github.io/DLW-Launcher/latest.json`, `https://github.com/DLWNB666/DLW-Launcher/releases`).

## 5. Network endpoints in the published modules

Official Microsoft/Minecraft authentication endpoints referenced by `app/msauth.mjs`:

- `https://login.microsoftonline.com/consumers/oauth2/v2.0/devicecode` and `/token`
- `https://www.microsoft.com/link` (user sign-in page)
- `https://api.minecraftservices.com/entitlements/mcstore`
- `https://api.minecraftservices.com/minecraft/profile`
- `https://api.minecraftservices.com/minecraft/profile/skins`
- `https://api.minecraftservices.com/minecraft/profile/capes/active`

Xbox Live / XSTS calls are made through `@xmcl/user` `MicrosoftAuthenticator` (pinned version in `THIRD_PARTY_LICENSES.md`). Apart from official Mojang and loader Maven hosts, the only mirror hostname in the published downloader is the public BMCLAPI fallback mirror `https://bmclapi2.bangbang93.com`. Other user-initiated download providers (Modrinth, official Adoptium Java API, official loader Maven repositories, this project's GitHub Releases) are listed in `PRIVACY.md`.

## 6. Scope, build inputs and release verification

**Review build inputs (documented for provenance):** `dlw-launcher@0.2.0`, Electron `45.7.0`, `@xmcl/core 2.16.3`, `@xmcl/installer 5.4.0`, `@xmcl/unzip 2.1.2`, `@xmcl/user 4.4.2`. Full third-party license inventory: `THIRD_PARTY_LICENSES.md`.

**Partial source notice:** this repository publishes the files in §1. `app/main.mjs`, `app/kernel.mjs` (the full launch/account orchestration and updater command flow), build scripts and other core modules remain private, so the repository is **not** a standalone buildable copy of the launcher. The published files are the exact review-build versions for the security-relevant areas listed above.

**Release assets** (tag `v0.2.0-allowlist-review`):

- `DLW-Launcher-0.2.0-Review-Setup.exe` — SHA-256 `1164d2b20ff24eb8a871fc7380c47a6c7a7fd1bfce9372a6b32097951181feb0`
- `DLW-Launcher-0.2.0-Review-win-x64.zip` — SHA-256 `a092099f10222d8742f47841028ccba2e385aa5aedcbe7ef2a7bbb6de27aafe0`

Verify after download (PowerShell):

```powershell
Get-FileHash .\DLW-Launcher-0.2.0-Review-Setup.exe -Algorithm SHA256
Get-FileHash .\DLW-Launcher-0.2.0-Review-win-x64.zip -Algorithm SHA256
```

Compare the output with the values above and with `https://dlwnb666.github.io/DLW-Launcher/latest.json`. The review build is not Authenticode-signed; integrity is published via SHA-256 hashes. Windows SmartScreen may show an unknown-publisher warning.

## 7. Review documents

- `README.md` — review notice, quick facts, release hashes and scope.
- `PRIVACY.md` — local data processing, storage and network providers.
- `SECURITY.md` — authentication, account model, architecture and reporting.
- `CREDITS.md` — demo/screenshot asset notes.
- `THIRD_PARTY_LICENSES.md` — dependency license inventory.
- Release: `https://github.com/DLWNB666/DLW-Launcher/releases/tag/v0.2.0-allowlist-review`
- Website: `https://dlwnb666.github.io/DLW-Launcher/`