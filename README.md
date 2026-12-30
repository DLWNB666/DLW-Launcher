# DLW Launcher

**NOT AN OFFICIAL MINECRAFT PRODUCT. NOT APPROVED BY OR ASSOCIATED WITH MOJANG OR MICROSOFT.**

> ## ⬇ 下载后先看这里（必读）
>
> 1. **下载位置**：直接下载免安装压缩包 [`DLW-0.1.0-win-x64.zip`](https://github.com/DLWNB666/DLW-Launcher/releases/download/v0.1.0/DLW-0.1.0-win-x64.zip)，并核对下方 SHA-256。
> 2. **解压位置**：下载后请**完整解压到除 C 盘以外的位置**（例如 `D:\DLW`），路径尽量不含中文；**不要只单独拖出 `DLW.exe` 运行**。
> 3. **启动**：双击解压目录里的 **`DLW.exe`** 打开启动器。
> 4. **创建快捷方式**：打开启动器后进入「**设置 → 快捷方式**」（设置页第一个入口），点击「一键创建」即可在桌面生成快捷方式。
> 5. **安全警告**：首次打开可能出现 Windows 安全警告 / 未知发布者提示，这是因为本项目**没有购买代码签名证书**，属于正常情况；确认从官方页面下载并核对 SHA-256 后，选择「更多信息 → 仍要运行」即可。

DLW Launcher 是一个免费、非商业的 Windows 第三方 Minecraft: Java Edition 启动器，基于 Electron 与 `@xmcl` 构建。本项目与 Mojang Studios、Microsoft 及其关联公司无任何隶属、合作或背书关系，不使用官方 Minecraft 标志，也不以官方启动器自居。

> ## V0.1.0 版本说明
>
> 当前版本为 **DLW Launcher V0.1.0**。本应用已通过 **Minecraft: Java Edition Game Service API 允许列表（allowlist）审核**，Microsoft 正版登录使用本应用自有的 Azure Application (client) ID 与官方 OAuth 2.0 设备码流程，不内置客户端密钥，不索取 Microsoft 密码。
>
> **使用 DLW 前需先购买正版 Minecraft: Java Edition。** 支持 Microsoft 正版账户登录，以及用于支持 Yggdrasil 认证的第三方服务器的外置登录（外置登录不能进入微软正版验证服），不提供绕过正版验证或伪装正版进入在线服务器的功能。
>
> **Release status:** DLW Launcher **V0.1.0**. The application has passed the Minecraft: Java Edition Game Service API allowlist review. A genuine, purchased copy of Minecraft: Java Edition is required to use DLW, with Microsoft account sign-in. DLW also supports Yggdrasil / authlib-injector external login for third-party servers using that authentication; it cannot be used to join Microsoft-authenticated online-mode servers. DLW does not bypass authentication or ownership checks, or allow profiles to impersonate genuine accounts on online-mode servers.

## 主要功能

- **Modrinth 在线资源库**：模组、光影、材质与整合包搜索、筛选、安装和更新，结果按当前 MC 版本与加载器过滤，兼容卡片自动禁用。
- **一键推荐配置**：按当前 MC 版本与加载器安装性能优化、基础体验、光影加载器（Iris / Oculus）与推荐光影包 Complementary Shaders - Reimagined；基础体验组包含 Xaero's Minimap 与 Xaero's World Map（按 M 打开全屏地图）；同一项目已有文件时只跳过重复前置，避免 Iris 锁定依赖造成 Sodium 重复模组。
- **整合包拖入即玩**：拖入 `.zip` / `.mrpack` 自动创建独立实例并可直接启动；下载阶段显示进度百分比并支持取消，取消无残留，实例与整合包合并为单一条目显示。
- **扫描电脑中的我的世界**：在「存档」页顶部点「扫描电脑中的世界」可直达扫描卡片，也可在「目录与日志」页首使用（勾选要扫描的磁盘，支持 C 盘及多盘同时勾选），只读深度查找 `level.dat` 世界、`mods` 中的 jar、`shaderpacks` 光影包与 `resourcepacks` 材质包；扫描和复制导入均有进度条与取消按钮，世界按副本默认保留 1 个并可再选第 2 个，光影包和材质包复制到当前实例并跳过已有同名文件，导入失败自动回滚且不改动原目录。
- **自动 Java**：检测本机 Java，缺失时按需下载并绑定；支持按 MC 版本匹配 Java 8 / 17 / 21 / 25，也可手动指定本地 Java；首次启动及 Java 下载/解压进度会实时显示在启动按钮，下载失败保留已完成分片供续传。
- **正版账户**：Microsoft OAuth 2.0 设备码登录，Xbox Live / XSTS / Minecraft Services 校验与本地令牌加密存储，不保存账号密码。
- **外置登录（Yggdrasil）**：内置 LittleSkin 预设与自定义认证服务器，支持单角色自动登录、多角色选择；登录后自动缓存认证服务器皮肤用于启动器头像与 3D 预览（披风暂不启用）；启动前静默刷新令牌，失败阻止启动并提示检查网络或重新登录；authlib-injector 首次外置启动按需下载并校验 SHA-256，不随安装包分发。外置登录仅用于支持该认证方式的第三方服务器，不能进入微软正版验证服。
- **启动体验**：开始游戏后显示加载进度条与实时阶段文字（含首次下载 Java 的百分比）；启动时自动切换英文输入法，游戏内被 Ctrl+Space 切回中文输入法时自动恢复英文并关闭该窗口输入法；支持自动内存分配、JVM 高级选项和启动前快照。
- **多游戏目录与实例管理**：支持多个游戏根目录切换、版本隔离、实例复制 / 重命名 / 删除、导出整合包、收藏、置顶与标签。
- **存档与快照**：退出游戏后自动备份有改动的存档，按世界保留最近多份备份，支持时间线还原与启动前快照。
- **主页与个性化**：首次启动选择简洁版 / 繁华版主页；3D 皮肤预览与本地 PNG 皮肤导入；明暗、玻璃质感、背景色环、圆角、字号、背景图片 / 视频和主题包导入导出。
- **排错与联机**：`--server` / `--port` 服务器直连与状态检测、12 条规则崩溃分析、启动前体检、日志查看与脱敏求助包。
- **下载、自动更新与快捷方式**：下载中心统一管理进度与取消，支持分段下载、失败源回退、HTTP 代理与 IPv6；启动时自动检查官网更新清单，有新版本自动弹窗，可选择「立即更新」或「拒绝更新」，更新包校验 SHA-256 且失败可回滚；设置页第一个入口可一键创建桌面快捷方式。
- **多语言界面**：简体中文、繁体中文、英语、日语、韩语、德语、法语、西班牙语、俄语等 30+ 语言。

## 界面预览

以下为 V0.1.0 当前界面截图（演示数据，不包含真实账户、房间或联机记录）：

| 首页（简洁版） | 在线资源 |
| --- | --- |
| <img src="docs/shot-home.png" alt="首页（简洁版）" width="100%"> | <img src="docs/shot-modrinth.png" alt="在线资源" width="100%"> |
| **版本管理** | **设置（快捷方式排第一）** |
| <img src="docs/shot-instance.png" alt="版本管理" width="100%"> | <img src="docs/shot-settings.png" alt="设置" width="100%"> |
| **个性化** | |
| <img src="docs/shot-personalize.png" alt="个性化" width="100%"> | |

## 公开仓库范围

本仓库公开的是启动器的部分源码子集，完整启动器源码单独维护，不代表完整可构建快照。

公开区域包括：

- `app/ui/`：渲染层页面、样式、多语言字典、3D 皮肤预览与界面逻辑。
- `app/registry/`：操作映射注册表（命令、主页场景入口、工具页卡片）。
- `app/release-flavor.mjs`、`app/msauth.mjs`、`app/yggdrasil.mjs`：客户端公开配置、Microsoft OAuth 设备码流程、Xbox Live / XSTS / Minecraft 服务交换，以及 Yggdrasil 外置登录协议与安全校验。
- `app/preload.cjs`：暴露给渲染层的 Electron `contextBridge` API。
- `app/secrets.mjs`、`app/redact.mjs`、`app/bundle.mjs`、`app/paths.mjs`：本地令牌加密、日志 / 求助包脱敏与路径处理。
- `app/downloader.mjs`：统一下载器，支持 `.part` 续传、多源重试与 SHA-1 / SHA-512 校验。
- `app/updater-schema.json`、`app/updater-schema.md`、`app/updater-helper.ps1`、`app/updater-launch.ps1`：更新清单格式与自更新辅助脚本。
- `docs/`：官网页面与预览站点。
- `PRIVACY.md`、`SECURITY.md`、`REVIEWER_GUIDE.md`：隐私、安全与项目说明。

`LICENSE` 中的 MIT 协议仅适用于本仓库公开的文件；其余未公开源码保留全部权利。

## 下载

- 版本：`0.1.0`
- 免安装版：`DLW-0.1.0-win-x64.zip`
- 文件大小：156.0 MB（163,548,256 字节）
- SHA-256：`aefbb659fee9f2e00d69a11c9cb1597fc423aa1be418b1b908a954782d79109e`
- 本次修订：外置登录（Yggdrasil / authlib-injector）、微软正版登录登录码复制修复与截图复制修复。外置登录内置 LittleSkin 预设与自定义服务器，自动缓存认证服务器皮肤用于启动器头像/3D 预览（披风暂不启用），单角色自动登录、多角色弹窗选择，启动前静默刷新令牌、失败阻止启动并提示重新登录；authlib-injector 1.2.8（build 56）首次外置启动按需下载并校验 SHA-256，不随安装包分发；外置登录仅用于支持该认证方式的第三方服务器，不能进入微软正版验证服。登录码复制改由主进程 Electron clipboard 写入并回读校验，成功才提示已复制、失败提示手动复制；同时适配 Electron 45 剪贴板异步 API，修复截图画廊复制图片失败。此前 V0.1.0 修订保留：安全与边界加固——资源文件名、版本 ID、快照 ID 与存档备份名改为单段白名单校验，阻止相对路径越界重命名/删除并避免快照 ID 为 `.` 时误删整个快照目录；崩溃日志只允许读取/清空 `crash-reports` 下的 `.txt` 并校验真实路径，求助包强制走系统保存对话框；下载仅允许 HTTPS（本机回环测试例外）且重定向后再次校验、严格解析 `Content-Length`；整合包与更新包解压前拒绝路径穿越、绝对路径、盘符、NTFS 数据流和符号链接条目，应用更新前校验更新包位于更新目录且非符号链接；密钥回退不再写入明文 key，旧密文自动迁移并清理旧 key；主窗口启用 `contextIsolation` 与 `sandbox`，禁用 `nodeIntegration` / `webviewTag`，拦截外部导航与新窗口并拒绝页面权限请求，远程预设地址仅允许 HTTPS。此前修订保留：本机扫描导入重做为「扫描电脑中的我的世界」，在「存档」页顶部提供「扫描电脑中的世界」直达入口，也可从「目录与日志」页首进入；可多选磁盘深度扫描 `level.dat` 世界、`mods` 模组、`shaderpacks` 光影包与 `resourcepacks` 材质包，扫描/导入均有进度条和取消，世界按副本默认保留 1 个并可再选 1 个，光影/材质包跳过同名文件，复制导入失败回滚且不修改原目录；首次启动缺少 Java 17/21/25 时启动进度条不再停在 5%，改为在启动按钮实时显示 Java 下载/解压进度，且下载失败保留 `.part` 与已完成分片供续传；修复英文界面侧栏「截图」未翻译；清理未使用的旧日志读取、旧下载兼容接口、重复辅助函数与未引用素材，重新打包并刷新源码指纹。此前修复一并保留：NeoForge 依赖预下载与 jar/模组扫描超时兜底、底部下载中心整任务总进度条、Xaero's World Map（按 M 打开全屏地图）、启动输入法守护重做、整合包与稳定性修复、1.20.1 Fabric Sodium 重复模组修复及推荐光影包 Complementary Shaders - Reimagined。
- 系统要求：Windows 10 / 11 / Server 2016 及以上 x64；免安装版运行后会在 `DLW.exe` 同级生成 `.minecraft` 数据目录。
- 官网直链下载（推荐）：<https://dlwnb666.github.io/DLW-Launcher/DLW-0.1.0-win-x64.7z>
- GitHub 备用下载：<https://github.com/DLWNB666/DLW-Launcher/releases/download/v0.1.0/DLW-0.1.0-win-x64.zip>
- GitHub Release：<https://github.com/DLWNB666/DLW-Launcher/releases/tag/v0.1.0>
- 官网：<https://dlwnb666.github.io/DLW-Launcher/>

> 免安装压缩包（156.0 MB）通过 GitHub Releases 发布，不直接提交到 Git 仓库（GitHub 普通文件上限 100 MB）。
>
> **再次提醒：** 下载后请完整解压到除 C 盘以外的位置（例如 `D:\DLW`），双击解压目录里的 `DLW.exe` 运行；创建快捷方式在启动器「设置 → 快捷方式」（设置页第一个入口）；首次打开出现 Windows 安全警告是因为没有购买代码签名证书，属于正常情况，确认来源并核对 SHA-256 后选择「更多信息 → 仍要运行」即可。

请从正式发布渠道下载并核对 SHA-256。启动器不重新分发 Minecraft 专有客户端本体，安装游戏版本时从官方服务获取元数据与文件；首次运行需联网下载游戏文件、Java 与 Modrinth 资源。

## 环境要求

- Windows 10 / 11 / Server 2016 及以上，64 位（x64）。
- 8 GB 及以上内存，推荐 16 GB。
- 支持 OpenGL 3.2 的显卡。
- 使用前需先购买正版 Minecraft: Java Edition。

## 仓库结构

```text
app/ui/                   界面层源码（公开子集）
app/registry/             操作映射注册表（公开子集）
app/*.mjs, app/preload.cjs, app/updater-*  认证 / 安全 / 下载 / 更新模块（公开子集）
docs/                     官网页面与预览站点
REVIEWER_GUIDE.md         项目说明与公开源码地图
PRIVACY.md                隐私政策
SECURITY.md               安全策略
THIRD_PARTY_LICENSES.md   第三方依赖与素材许可
CREDITS.md                截图 / 演示素材说明
LICENSE                   MIT 协议（仅适用于公开文件）
```

## 隐私与安全

- [隐私政策](PRIVACY.md)
- [安全策略](SECURITY.md)

DLW Launcher 不运营用户账户后端，不上传 Microsoft 令牌、邮箱、游戏资料、日志或设置到 DLW 服务器。OAuth 令牌仅保存于本地，并使用 Electron `safeStorage`（Windows DPAPI）加密；日志与求助包导出前会脱敏。所有游戏文件、Java 与资源请求均直接发往对应官方或第三方公开服务。

## 许可

本仓库 `app/` 下公开的 UI、操作映射及认证 / 安全 / 下载 / 更新模块源码使用 MIT 协议（见 `LICENSE`）。其余启动器源码、构建材料与未公开资源保留所有权利。第三方依赖与名称归各自权利人所有，详见 `THIRD_PARTY_LICENSES.md` 与 `CREDITS.md`。

## 链接

- 公开仓库：<https://github.com/DLWNB666/DLW-Launcher>
- 官网：<https://dlwnb666.github.io/DLW-Launcher/>
- 隐私政策：<https://github.com/DLWNB666/DLW-Launcher/blob/main/PRIVACY.md>
- 安全策略：<https://github.com/DLWNB666/DLW-Launcher/blob/main/SECURITY.md>
- Minecraft 使用准则：<https://www.minecraft.net/en-us/usage-guidelines>
- Minecraft EULA：<https://www.minecraft.net/en-us/eula>
- 项目联系：`dlwlaunchernb@qq.com`

## 必须保留的声明

**NOT AN OFFICIAL MINECRAFT PRODUCT. NOT APPROVED BY OR ASSOCIATED WITH MOJANG OR MICROSOFT.**

Minecraft、Xbox、Microsoft、Modrinth 等名称与商标归各自权利人所有。第三方依赖许可清单见 `THIRD_PARTY_LICENSES.md`。