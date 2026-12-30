# Project & Allowlist Guide — DLW Launcher

**Current public release:** `V0.1.0` (portable ZIP `DLW-0.1.0-win-x64.zip`, 2026-12-30)  
**Allowlist status:** Minecraft: Java Edition Game Service API allowlist review **approved**  
**Azure Application (client) ID:** `ac80edd2-b80a-43fe-95e9-c7f3b1c7f6a1` (public client identifier, not a secret)  
**Allowlist compliance contact:** `2162087001@qq.com` · **Public project contact:** `dlwlaunchernb@qq.com`

**NOT AN OFFICIAL MINECRAFT PRODUCT. NOT APPROVED BY OR ASSOCIATED WITH MOJANG OR MICROSOFT.**

This guide maps the source subset published in this repository and explains how it relates to the launcher's authentication, data-handling, download and update behavior. The repository publishes a reviewable source subset, not a complete buildable source snapshot; see §6 for the private scope. The published subset originates from the allowlist-review build and may not match every file of the current V0.1.0 build; the complete V0.1.0 source is maintained privately.

## 1. Published source map

| Path | What a reviewer can verify |
| --- | --- |
| `app/release-flavor.mjs` | Allowlist-review build switch `BUILD_CHANNEL = 'microsoft-only-review'` and the single own Azure client ID. No public/third-party client ID fallback. |
| `app/msauth.mjs` | OAuth 2.0 device-code flow, token polling/single-flight, Xbox Live → XSTS → Minecraft token exchange, entitlement/profile check, skin/cape API calls. |
| `app/yggdrasil.mjs` | Yggdrasil / authlib-injector external-login protocol: HTTPS server metadata resolution (loopback HTTP allowed for local tests), login/refresh/profile requests, skin-domain allowlist and error mapping. |
| `app/preload.cjs` | Electron `contextBridge` surface exposed to the renderer, including Microsoft and Yggdrasil account APIs. |
| `app/secrets.mjs` | Encrypted local credential storage: Electron `safeStorage` → Windows DPAPI → AES-256-GCM local-key fallback. No plaintext token writes. |
| `app/paths.mjs` | Default game root, managed instance directory layout (`dlw-instance`), schema constant, root-path switching. |
| `app/redact.mjs` | Shared redaction for bearer tokens/JWTs, email addresses, Windows/Unix user paths and optional server hostnames/IPs. |
| `app/bundle.mjs` | Log reading and support-bundle generation; every exported file passes through `redact()`. |
| `app/downloader.mjs` | Unified download path with multi-source fallback, retries, `.part` resume, SHA-1/SHA-512 verification and mirror host `bmclapi2.bangbang93.com`. |
| `app/updater-schema.json`, `app/updater-schema.md` | Update manifest (`latest.json`) schema and documented update flow/limitations. |
| `app/updater-helper.ps1`, `app/updater-launch.ps1` | Self-update helper/launcher scripts (hash is verified by the launcher before these scripts are invoked). |
| `app/ui/`, `app/registry/` | Renderer UI and operation-mapping registry included in the published subset. |

## 2. Authentication and ownership flow

1. **Own public client only** — `app/msauth.mjs` imports `MS_CLIENT_ID` from `app/release-flavor.mjs` and validates it as a GUID; it never reads a client ID from user configuration and never falls back to a public/third-party ID. No client secret is embedded.
2. **Device authorization** — `requestDeviceCode()` posts to `https://login.microsoftonline.com/consumers/oauth2/v2.0/devicecode` with `scope = XboxLive.signin offline_access`. The user completes sign-in in the system browser at Microsoft's official device-login page (`https://www.microsoft.com/link`). The launcher never asks for a Microsoft password, reset code or MFA code.
3. **Token polling** — `requestDeviceToken()` / `pollDeviceCode()` poll the OAuth token endpoint with `grant_type=urn:ietf:params:oauth:grant-type:device_code`. Single-flight maps prevent the poll loop and the UI button from redeeming the same device code twice.
4. **Xbox Live → XSTS → Minecraft** — `minecraftLoginFromMs()` uses `@xmcl/user` `MicrosoftAuthenticator`: `authenticateXboxLive()` → `authorizeXboxLive(..., 'rp://api.minecraftservices.com/')` → `loginMinecraftWithXBox(uhs, xsts.Token)`.
5. **Ownership/profile check** — after obtaining a Minecraft token, the launcher calls `GET https://api.minecraftservices.com/entitlements/mcstore` and rejects an empty entitlement list when the response is available, and requires a valid profile from `GET https://api.minecraftservices.com/minecraft/profile` (HTTP 404 rejects accounts without a Java profile). Skin/cape operations use the official `api.minecraftservices.com` profile endpoints with the Minecraft bearer token.
6. **External login (Yggdrasil / authlib-injector)** — DLW also supports third-party Yggdrasil authentication servers (LittleSkin preset or custom HTTPS server). Credentials are used only for that login request and are never stored; access tokens are stored encrypted, skins are fetched only from allowlisted `skinDomains`, and authlib-injector 1.2.8 (build 56) is downloaded on first external launch with size and SHA-256 verification. External login can only join servers using that authentication and cannot join Microsoft-authenticated online-mode servers.
7. **Genuine copy requirement** — a genuine, purchased copy of Minecraft: Java Edition is required to use DLW Launcher, with Microsoft account sign-in for official servers. DLW does not bypass authentication or ownership checks and cannot be used to impersonate a genuine account on online-mode servers.

## 3. Local token storage and redaction

- `app/secrets.mjs` encrypts account secrets before writing `dlw-secrets.json`; writes use a temporary file and `mode: 0o600`.
- Encryption preference: Electron `safeStorage` (Windows DPAPI) → direct Windows DPAPI via `ProtectedData` (`CurrentUser`) → AES-256-GCM with a per-root local key (`dlw-secrets.key`, `mode: 0o600`) derived from machine attributes if no OS facility is available. No plaintext token is written to `dlw-config.json` or logs.
- `app/redact.mjs` is the single redaction helper used by `app/bundle.mjs` for launcher/game logs, crash reports, system info and config snapshots in support bundles. Server addresses can be additionally hidden with the bundle option; `sanitizeConfigForBundle()` removes server addresses/ports before export when selected.
- `app/bundle.mjs` only writes generated support bundles when the user explicitly invokes that feature; temp files are removed after archiving.

## 4. Downloads, updates and integrity

- **Unified downloader** — `app/downloader.mjs` is the single download implementation used by the launcher. It supports `.part` resume, bounded concurrency/rate limits, source health tracking, multi-source retry and SHA-1/SHA-512 verification before a downloaded file is accepted. `bmclapi2.bangbang93.com` is used only as a fallback mirror for public game metadata/assets and loader metadata; official endpoints are tried first where applicable.
- **Update manifest** — `latest.json` follows `app/updater-schema.json` and carries `version` (three-part semantic version, e.g. `1.0.0`), `url`, `sha256` (64 hex) and `signature` (empty string; reserved). The launcher downloads the update zip while computing SHA-256 and discards a mismatching file; it re-checks the on-disk zip SHA-256 before applying. Update application verifies the package is a direct regular file under the update directory, pre-validates every ZIP entry (rejecting absolute/drive paths, `..` traversal, NTFS streams and symlinks) before extraction, excludes `.minecraft` user data and rolls back on copy failure.
- **Documented limitation** — as noted in `app/updater-schema.md`, the current version verifies SHA-256 only; the `signature` field is recorded/reserved and public-key signature verification is not yet implemented. This guide does not claim signature verification.
- **Update sources** — the official update manifest is hosted at `https://dlwnb666.github.io/DLW-Launcher/latest.json`, and release assets are hosted on this project's GitHub Releases (`https://github.com/DLWNB666/DLW-Launcher/releases`). The launcher restricts update package URLs to this project's GitHub Releases (plus local loopback addresses for testing).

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

**Published source subset inputs (documented for provenance):** `dlw-launcher@0.2.0`, Electron `45.7.0`, `@xmcl/core 2.16.3`, `@xmcl/installer 5.4.0`, `@xmcl/unzip 2.1.2`, `@xmcl/user 4.4.2`. Current public release: `dlw-launcher@0.1.0`. Full third-party license inventory: `THIRD_PARTY_LICENSES.md`.

**Partial source notice:** this repository publishes the files in §1. `app/main.mjs`, `app/kernel.mjs` (the full launch/account orchestration and updater command flow), build scripts and other core modules remain private, so the repository is **not** a standalone buildable copy of the launcher. The published files are the review-subset versions for the security-relevant areas listed above; the full V0.1.0 source is maintained privately.

**Current release asset** (tag `v0.1.0`):

- `DLW-0.1.0-win-x64.zip` — portable ZIP only (no installer), SHA-256 `aefbb659fee9f2e00d69a11c9cb1597fc423aa1be418b1b908a954782d79109e`

The previous allowlist-review build remains available under tag `v0.2.0-allowlist-review` for historical reference.

Verify after download (PowerShell):

```powershell
Get-FileHash .\DLW-0.1.0-win-x64.zip -Algorithm SHA256
```

Compare the output with the value above and with `https://dlwnb666.github.io/DLW-Launcher/latest.json`. DLW Launcher is not Authenticode-signed; integrity is published via SHA-256 hashes. Windows SmartScreen may show an unknown-publisher warning.

## 7. Project documents

- `README.md` — release overview, features, download info, scope and compliance notices.
- `PRIVACY.md` — local data processing, storage and network providers.
- `SECURITY.md` — authentication, account model, architecture and reporting.
- `CREDITS.md` — demo/screenshot asset notes.
- `THIRD_PARTY_LICENSES.md` — dependency license inventory.
- Release: `https://github.com/DLWNB666/DLW-Launcher/releases/tag/v0.1.0`
- Website: `https://dlwnb666.github.io/DLW-Launcher/`