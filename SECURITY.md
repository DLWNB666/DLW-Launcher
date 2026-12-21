# Security Policy — DLW Launcher

**Project:** DLW Launcher — an independent, unofficial third-party launcher for Minecraft: Java Edition.  
**Public project contact:** dlwlaunchernb@qq.com  
**Allowlist application contact:** 2162087001@qq.com  
**Public source (review subset):** https://github.com/DLWNB666/DLW-Launcher

**NOT AN OFFICIAL MINECRAFT PRODUCT. NOT APPROVED BY OR ASSOCIATED WITH MOJANG OR MICROSOFT.**

## 1. Authentication security

- DLW Launcher uses Microsoft's official OAuth 2.0 Device Authorization Grant (device code flow) as a public client, with this application's own Azure Application (client) ID configured at build time.
- The user completes sign-in on Microsoft's official device-login page in their system browser. The Launcher never requests a Microsoft password, password-reset code, or multi-factor authentication code through its own interface.
- The app requests the `XboxLive.signin` and `offline_access` scopes. No client secret is embedded in the application or stored in the repository.
- After OAuth, the app performs Xbox Live / XSTS authentication and checks the Minecraft Services entitlement (`entitlements/mcstore`) before enabling game launch.
- Access and refresh tokens are stored locally and encrypted at rest with Electron `safeStorage` (Windows DPAPI on Windows).
- Tokens, email addresses and sensitive account identifiers are removed from logs and user-generated support bundles by a shared redaction function.

## 2. Account model and service isolation

This public repository publishes the UI layer (`app/ui/`), operation-mapping registry (`app/registry/`), and the authentication, preload, encrypted-storage, redaction, unified-downloader and updater manifest/helper modules used in the Minecraft: Java Edition Game Service API allowlist review build; it is not a complete source snapshot. See `REVIEWER_GUIDE.md` for the file map. Offline account support is not implemented or exposed in this build:

- there is no offline-account button, modal, IPC handler, preload API, or account-creation function;
- the configuration loader and writer discard non-Microsoft account entries, and account selection and launch accept Microsoft accounts only;
- translation dictionaries contain no offline-account creation entries; the only offline-related wording in the UI is an FAQ answer stating that offline accounts are not supported, a server-status label meaning the server is unreachable, and notes about offline-mode servers;
- the launch path requires an authenticated Microsoft/Minecraft: Java Edition account token and entitlement check; no other account type can reach game launch.

## 3. Application architecture

- The desktop shell is built with Electron. Renderer pages access privileged functionality through a preload bridge based on `contextBridge` (`contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`), rather than direct Node.js integration in web pages.
- The local UI server sends a restrictive Content-Security-Policy for HTML documents. In-app navigation is restricted to the local application origin, new windows are denied, and external links are opened only for allowlisted Microsoft HTTPS domains.
- The public repository contains the UI layer (`app/ui/`), operation mapping registry (`app/registry/`), authentication/preload/storage/redaction modules (`app/msauth.mjs`, `app/release-flavor.mjs`, `app/preload.cjs`, `app/secrets.mjs`, `app/redact.mjs`, `app/bundle.mjs`, `app/paths.mjs`), the unified downloader (`app/downloader.mjs`) and update manifest/helper files. The main-process entry (`app/main.mjs`), kernel orchestration (`app/kernel.mjs`), build scripts and other core implementation code are not open-sourced and are not present in the public repository; the published subset is not standalone-buildable.
- Launcher updates use HTTPS manifests, verify the downloaded package's SHA-256 before applying it, and restrict update package downloads to this project's GitHub Releases URLs (plus local loopback addresses for testing).
- Release artifacts are documented with version identifiers and SHA-256 hashes so users and reviewers can verify package integrity.

## 4. Data handling

- DLW Launcher does not operate a backend that receives Microsoft tokens, email addresses, game profiles or logs.
- Network requests are limited to official Microsoft/Xbox/Minecraft services and the content/download providers needed for the features the user selects: Mojang official metadata/resource endpoints first, with BMCLAPI (`bmclapi2.bangbang93.com`) only as a fallback mirror for public game metadata/assets and loader metadata; official loader Maven repositories, Modrinth API/CDN, the official Adoptium Java API and GitHub release downloads, and this project's GitHub Releases update endpoint.
- Support bundles are generated locally only when the user chooses to create one and are redacted before export.
- The project does not include advertising, analytics, or third-party tracking SDKs.

## 5. Dependency and release hygiene

- Third-party dependencies are pinned to known versions and documented in the project's third-party license inventory.
- Secrets, tokens, certificates, signing keys, local game data, logs and personal configuration are excluded from the public source repository.
- Before submitting a release for review, the final private source tree, public repository, website, privacy policy and build fingerprint are checked for consistency.

## 6. Reporting a vulnerability

If you believe you have found a security issue, please email `dlwlaunchernb@qq.com` with:

- a description of the issue and its potential impact;
- steps to reproduce;
- the affected version/commit;
- any relevant logs or screenshots with personal information removed.

Please do not publicly disclose an unpatched vulnerability before we have had a reasonable opportunity to review and address it. For Minecraft allowlist application correspondence, use `2162087001@qq.com`.

## 7. Scope

This policy covers DLW Launcher itself. It does not cover Microsoft, Xbox Live, Mojang, Modrinth, Adoptium, or third-party mods and modpacks, which are governed by their own policies and security practices.

DLW Launcher is an independent, unofficial project. **NOT AN OFFICIAL MINECRAFT PRODUCT. NOT APPROVED BY OR ASSOCIATED WITH MOJANG OR MICROSOFT.**