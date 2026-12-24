# Privacy Policy — DLW Launcher

**Effective date:** 2026-12-24  
**Developer:** DLWNB666  
**Public project contact:** dlwlaunchernb@qq.com  
**Allowlist contact:** 2162087001@qq.com  
**Public source (published subset):** https://github.com/DLWNB666/DLW-Launcher

DLW Launcher ("the Launcher") is a free, non-commercial, third-party desktop launcher for Minecraft: Java Edition. This policy explains what information the Launcher processes and how it is handled. The public repository publishes the UI layer, operation-mapping registry and selected authentication, security, download and update-integrity modules (see `REVIEWER_GUIDE.md`); the remaining launcher source is not open-sourced.

**NOT AN OFFICIAL MINECRAFT PRODUCT. NOT APPROVED BY OR ASSOCIATED WITH MOJANG OR MICROSOFT.**

**Genuine copy requirement:** A purchased copy of Minecraft: Java Edition is required to use DLW Launcher. Offline mode is available only to owners of a genuine copy for local or offline play; it does not bypass authentication or ownership checks and cannot be used to impersonate a genuine account on online-mode servers.

## 1. Summary

- The Launcher does not operate a user-account backend.
- We do not sell, rent, or share personal information.
- We do not include advertising, analytics, or third-party tracking SDKs.
- Microsoft sign-in is performed on Microsoft's official pages. The Launcher never asks for your Microsoft password, password-reset code, or two-factor authentication code.

## 2. Information processed on your device

To provide launcher functionality, the Launcher processes and stores the following locally:

- Microsoft OAuth access and refresh tokens obtained through Microsoft's official OAuth device code flow.
- Local offline profile names and identifiers you create for offline play (no Microsoft tokens are requested or stored for offline profiles).
- Basic Minecraft profile information returned by official Minecraft services, such as your Minecraft UUID, username, skin and cape metadata.
- Launcher settings, such as memory allocation, Java path, window settings, server list entries, installed version metadata and local mod/resource records.
- Locally imported skin PNG files and avatars, when you choose to import them.
- Local game logs, crash reports and (when you explicitly create one) a support bundle generated on your device.

OAuth tokens are encrypted at rest using Electron `safeStorage`, which uses the operating system's protected credential storage (Windows DPAPI on Windows), with a Windows DPAPI and AES-256-GCM local fallback when the OS facility is unavailable. Logs and support bundles are passed through a redaction routine before export to remove tokens, email addresses and other sensitive account identifiers.

## 3. Network requests and third parties

The Launcher contacts service endpoints only as needed for the features you use:

- **Microsoft identity platform** (`login.microsoftonline.com`) — for OAuth device code sign-in and token refresh.
- **Xbox Live, XSTS and Minecraft Services** — to authenticate your Microsoft account, verify Minecraft: Java Edition ownership (`entitlements/mcstore`) and retrieve your Minecraft profile, skin and cape data.
- **Mojang official metadata/download endpoints** (`piston-meta.mojang.com`, `resources.download.minecraft.net`, `libraries.minecraft.net`) and the official loader repositories (`maven.minecraftforge.net`, `maven.neoforged.net`, `maven.fabricmc.net`, `maven.quiltmc.org`, `meta.fabricmc.net`, `meta.quiltmc.org`, `files.minecraftforge.net`) — to list game versions and download game files, loaders, libraries and assets.
- **BMCLAPI mirror** (`bmclapi2.bangbang93.com`) — optional fallback mirror for public Mojang game metadata/assets and loader metadata when official endpoints are slow or unavailable; no account or personal data is sent.
- **Modrinth API and CDN** — when you search for, install or update mods, resource packs, shader packs or modpacks.
- **Adoptium official Java API and GitHub release downloads** (only if you choose to download a missing Java runtime) — to fetch the selected runtime archive and its official SHA-256 checksum.
- **GitHub Releases update endpoint**, if an update manifest is configured in your build — to check for and download launcher updates over HTTPS. Update package URLs are restricted to this project's GitHub Releases and verified by SHA-256.

These requests are subject to the respective third parties' own privacy policies. We do not receive copies of your Microsoft tokens, email address, game profile, logs or settings, and the Launcher does not upload such data to any server operated by us.

## 4. How information is used

Information processed by the Launcher is used only to:

- Sign you in with your Microsoft account and maintain your session.
- Verify game access and retrieve your Minecraft profile for launching and display.
- Provide launcher features you request, such as installing versions or mods, managing saves, viewing logs and generating a support bundle at your request.
- Check for launcher updates when an update endpoint is configured.

## 5. Data sharing and disclosure

We do not sell personal information. We do not share information with third parties except as necessary to communicate with the service endpoints listed above when you use the corresponding feature, or when required by law. Support bundles are created locally and are only shared if you choose to send them to someone.

## 6. Data retention and deletion

Account tokens, profile data and settings remain on your device until you remove the account, delete the Launcher's local data, or uninstall the Launcher. You can revoke the Launcher's Microsoft access from your Microsoft account privacy settings at any time.

## 7. Children's privacy

The Launcher is a general-purpose game launcher and is not directed to children under the age of 13 (or the minimum age required in your jurisdiction). We do not knowingly collect personal information from children.

## 8. Security

We use reasonable technical measures to protect locally stored credentials, including operating-system credential encryption and log redaction. No method of storage or transmission is completely secure; please protect access to your computer and Microsoft account.

## 9. Changes to this policy

We may update this policy to reflect changes to the Launcher or legal requirements. The effective date at the top will be updated, and material changes will be noted in the project repository or website.

## 10. Contact

Questions about this policy can be sent to `dlwlaunchernb@qq.com`. For Minecraft allowlist compliance correspondence, use `2162087001@qq.com`.

DLW Launcher is an independent, unofficial third-party project. **NOT AN OFFICIAL MINECRAFT PRODUCT. NOT APPROVED BY OR ASSOCIATED WITH MOJANG OR MICROSOFT.**