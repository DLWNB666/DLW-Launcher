# Security Policy — DLW Launcher

**Project:** DLW Launcher — an independent, unofficial third-party launcher for Minecraft: Java Edition.  
**Contact:** dlwlaunchernb@qq.com  
**Public source (UI + operation mapping):** https://github.com/DLWNB666/DLW-Launcher

## 1. Authentication security

- DLW Launcher uses Microsoft's official OAuth 2.0 Device Authorization Grant (device code flow) as a public client.
- The user completes sign-in on Microsoft's official device-login page in their system browser. The Launcher never requests a Microsoft password, password-reset code, or multi-factor authentication code through its own interface.
- The app requests the `XboxLive.signin` and `offline_access` scopes. No client secret is embedded in the application or stored in the repository.
- Access and refresh tokens are stored locally and encrypted at rest with Electron `safeStorage` (Windows DPAPI on Windows).
- Tokens, email addresses and sensitive account identifiers are removed from logs and user-generated support bundles by a shared redaction function.

## 2. Offline profiles and service isolation

This public repository publishes only the UI layer source (`app/ui/`) and operation mapping registry (`app/registry/`) for the Microsoft-only build used in the Minecraft: Java Edition Game Service API allowlist review; it is not a complete or buildable source snapshot. Offline account support is not exposed in this build:

- there is no offline-account button, modal, IPC handler, preload API, or account-creation function;
- the configuration loader and writer discard non-Microsoft account entries, and account selection and launch accept Microsoft accounts only;
- any historical offline wording retained in tutorial text, translation dictionaries, or non-account defensive helper branches does not create an offline login or launch path;
- no account type other than an authenticated Microsoft/Minecraft: Java Edition account can reach the launch path.

## 3. Application architecture

- The desktop shell is built with Electron. Renderer pages access privileged functionality through a preload bridge based on `contextBridge`, rather than direct Node.js integration in web pages.
- Only the UI layer (`app/ui/`) and operation mapping registry (`app/registry/`) are published in this repository. Authentication, preload, redaction, updater and other core implementation code is not open-sourced and is not present in the public repository.
- Release artifacts are documented with version identifiers and SHA-256 hashes so users and reviewers can verify package integrity.

## 4. Data handling

- DLW Launcher does not operate a backend that receives Microsoft tokens, email addresses, game profiles or logs.
- Network requests are limited to official Microsoft/Xbox/Minecraft services and the content/download providers needed for the features the user selects (Mojang/BMCLAPI metadata, Modrinth, Java runtime mirror, and an HTTPS update endpoint if configured).
- Support bundles are generated locally only when the user chooses to create one and are redacted before export.
- The project does not include advertising, analytics, or third-party tracking SDKs.

## 5. Dependency and release hygiene

- Third-party dependencies are pinned to known versions and documented in the project's third-party license inventory.
- Secrets, tokens, certificates, signing keys, local game data, logs and personal configuration are excluded from the public source repository.
- Before submitting a release for review, the final private source tree, public repository, website, privacy policy and build fingerprint are checked for consistency.

## 6. Reporting a vulnerability

If you believe you have found a security issue, please email dlwlaunchernb@qq.com with:

- a description of the issue and its potential impact;
- steps to reproduce;
- the affected version/commit;
- any relevant logs or screenshots with personal information removed.

Please do not publicly disclose an unpatched vulnerability before we have had a reasonable opportunity to review and address it.

## 7. Scope

This policy covers DLW Launcher itself. It does not cover Microsoft, Xbox Live, Mojang, Modrinth, Java runtime mirrors, or third-party mods and modpacks, which are governed by their own policies and security practices.

DLW Launcher is an independent, unofficial project and is not affiliated with, endorsed by, or sponsored by Mojang Studios or Microsoft.