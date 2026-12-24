# DLW Launcher

**NOT AN OFFICIAL MINECRAFT PRODUCT. NOT APPROVED BY OR ASSOCIATED WITH MOJANG OR MICROSOFT.**

DLW Launcher 是一个免费、非商业的 Windows 第三方 Minecraft: Java Edition 启动器，基于 Electron 与 `@xmcl` 构建。本项目与 Mojang Studios、Microsoft 及其关联公司无任何隶属、合作或背书关系，不使用官方 Minecraft 标志，也不以官方启动器自居。

> ## 正式版 1.0 说明
>
> 当前版本为 **DLW Launcher 1.0**。本应用已通过 **Minecraft: Java Edition Game Service API 允许列表（allowlist）审核**，Microsoft 正版登录使用本应用自有的 Azure Application (client) ID 与官方 OAuth 2.0 设备码流程，不内置客户端密钥，不索取 Microsoft 密码。
>
> **使用 DLW 前需先购买正版 Minecraft: Java Edition。** 支持 Microsoft 正版账户登录与离线模式；离线模式仅限已购买正版的玩家在本地或无网络环境使用，不提供绕过正版验证或伪装正版进入在线服务器的功能。
>
> **Release status:** DLW Launcher **1.0**. The application has passed the Minecraft: Java Edition Game Service API allowlist review. A genuine, purchased copy of Minecraft: Java Edition is required to use DLW. Offline mode is available only to owners of a genuine copy for local/offline play and does not bypass authentication or ownership checks.

## 主要功能

- **Modrinth 在线资源库**：模组、光影、材质与整合包搜索、筛选、安装和更新，结果按当前 MC 版本与加载器过滤，兼容卡片自动禁用。
- **整合包拖入即玩**：拖入 `.zip` / `.mrpack` 自动创建独立实例并可直接启动；下载阶段显示进度百分比并支持取消，取消无残留，实例与整合包合并为单一条目显示。
- **本机内容一键导入**：可添加 PCL / HMCL / 官方启动器等目录，只读扫描存档世界与 `mods` 中的 jar，一键复制到当前实例，已有同名模组自动跳过。
- **自动 Java**：检测本机 Java，缺失时按需下载并绑定；支持按 MC 版本匹配 Java 8 / 17 / 21，也可手动指定本地 Java。
- **正版账户**：Microsoft OAuth 2.0 设备码登录，Xbox Live / XSTS / Minecraft Services 校验与本地令牌加密存储，不保存账号密码。
- **启动体验**：开始游戏后显示加载进度条；启动时自动切换英文输入法；支持自动内存分配、JVM 高级选项和启动前快照。
- **多游戏目录与实例管理**：支持多个游戏根目录切换、版本隔离、实例复制 / 重命名 / 删除、导出整合包、收藏、置顶与标签。
- **存档与快照**：退出游戏后自动备份有改动的存档，按世界保留最近多份备份，支持时间线还原与启动前快照。
- **主页与个性化**：首次启动选择简洁版 / 繁华版主页；3D 皮肤预览与本地 PNG 皮肤导入；明暗、玻璃质感、背景色环、圆角、字号、背景图片 / 视频和主题包导入导出。
- **排错与联机**：`--server` / `--port` 服务器直连与状态检测、12 条规则崩溃分析、启动前体检、日志查看与脱敏求助包。
- **下载与更新**：下载中心统一管理进度与取消，支持分段下载、失败源回退、HTTP 代理与 IPv6；更新清单使用 SHA-256 校验，失败可回滚。
- **多语言界面**：简体中文、繁体中文、英语、日语、韩语、德语、法语、西班牙语、俄语等 30+ 语言。

## 公开仓库范围

本仓库公开的是启动器的部分源码子集，完整启动器源码单独维护，不代表完整可构建快照。

公开区域包括：

- `app/ui/`：渲染层页面、样式、多语言字典、3D 皮肤预览与界面逻辑。
- `app/registry/`：操作映射注册表（命令、主页场景入口、工具页卡片）。
- `app/release-flavor.mjs`、`app/msauth.mjs`：客户端公开配置、Microsoft OAuth 设备码流程与 Xbox Live / XSTS / Minecraft 服务交换。
- `app/preload.cjs`：暴露给渲染层的 Electron `contextBridge` API。
- `app/secrets.mjs`、`app/redact.mjs`、`app/bundle.mjs`、`app/paths.mjs`：本地令牌加密、日志 / 求助包脱敏与路径处理。
- `app/downloader.mjs`：统一下载器，支持 `.part` 续传、多源重试与 SHA-1 / SHA-512 校验。
- `app/updater-schema.json`、`app/updater-schema.md`、`app/updater-helper.ps1`、`app/updater-launch.ps1`：更新清单格式与自更新辅助脚本。
- `docs/`：官网页面与预览站点。
- `PRIVACY.md`、`SECURITY.md`、`REVIEWER_GUIDE.md`：隐私、安全与项目说明。

`LICENSE` 中的 MIT 协议仅适用于本仓库公开的文件；其余未公开源码保留全部权利。

## 下载

- 版本：`1.0`
- 免安装版：`DLW-1.0-win-x64.zip`
- 文件大小：155.9 MB（163,507,226 字节）
- SHA-256：`ab106f7e44e8bc2e82e90bc71c8f05a75d7f82bf89b104892f059e9abea4d62a`
- 系统要求：Windows 10 / 11 / Server 2016 及以上 x64；免安装版运行后会在 `DLW.exe` 同级生成 `.minecraft` 数据目录。
- GitHub Release：<https://github.com/DLWNB666/DLW-Launcher/releases/tag/v1.0>
- 官网：<https://dlwnb666.github.io/DLW-Launcher/>

> 免安装压缩包（155.9 MB）通过 GitHub Releases 发布，不直接提交到 Git 仓库（GitHub 普通文件上限 100 MB）。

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