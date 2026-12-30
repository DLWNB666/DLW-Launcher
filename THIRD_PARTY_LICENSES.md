# 第三方许可证清单

生成时间：2026-12-18　·　项目：dlw-launcher@1.0（依赖清单生成自公开构建）

> 本文件保留自 DLW 启动器构建时的依赖扫描清单，列出随发布包分发的第三方 npm 依赖及其许可证类型；生成脚本与未公开核心源码不随公开仓库发布。
> Java 运行时口径：启动器内置 Java 按需获取/绑定功能，默认不随包预置约 425MB 运行时；内置的是检测 + 一键下载/绑定，不是离线内置运行时。仅当打包时显式设置 `DLW_BUNDLE_JAVA=1` 才复制 `vendor/java` 到 `resources/java`：其中 `jre8` 为 Eclipse Temurin JRE 8u514，`jre17`、`jre21` 为 OpenJDK 17.0.2 / 21.0.2 经 `jlink` 生成的精简运行时，均适用 GPLv2 + Classpath Exception；启用 Java 预置打包时需一并附上对应许可证原文，默认构建不随包分发 Java 运行时。
> 发布前请复核每个组件的许可证全文（见各包内 LICENSE 文件），本清单不替代许可证原文。

| 组件 | 版本 | 许可证 | 仓库 |
| --- | --- | --- | --- |
| @fastify/busboy | 2.1.1 | MIT | git+https://github.com/fastify/busboy.git |
| @types/http-cache-semantics | 4.2.0 | MIT | https://github.com/DefinitelyTyped/DefinitelyTyped.git |
| @types/node | 26.6.12 | MIT | https://github.com/DefinitelyTyped/DefinitelyTyped.git |
| @types/yauzl | 2.10.3 | MIT | https://github.com/DefinitelyTyped/DefinitelyTyped.git |
| @xmcl/asm | 1.0.1 | MIT | git+https://github.com/Voxelum/minecraft-launcher-core-node.git |
| @xmcl/core | 2.13.0 | MIT | git+https://github.com/Voxelum/minecraft-launcher-core-node.git |
| @xmcl/core | 2.16.3 | MIT | git+https://github.com/Voxelum/x-minecraft-launcher.git |
| @xmcl/file-transfer | 1.0.6 | MIT | git+https://github.com/Voxelum/minecraft-launcher-core-node.git |
| @xmcl/forge-site-parser | 2.0.9 | MIT | git+https://github.com/Voxelum/minecraft-launcher-core-node.git |
| @xmcl/installer | 5.4.0 | MIT | git+https://github.com/Voxelum/minecraft-launcher-core-node.git |
| @xmcl/task | 4.1.0 | MIT | git+https://github.com/Voxelum/minecraft-launcher-core-node.git |
| @xmcl/unzip | 2.1.2 | MIT | git+https://github.com/Voxelum/minecraft-launcher-core-node.git |
| @xmcl/user | 4.4.2 | MIT | git+https://github.com/Voxelum/x-minecraft-launcher.git |
| boolbase | 1.0.0 | ISC | https://github.com/fb55/boolbase |
| buffer-crc32 | 0.2.13 | MIT | git://github.com/brianloveswords/buffer-crc32.git |
| css-select | 5.2.2 | BSD-2-Clause | git://github.com/fb55/css-select.git |
| css-what | 6.2.2 | BSD-2-Clause | https://github.com/fb55/css-what |
| dom-serializer | 2.0.0 | MIT | git://github.com/cheeriojs/dom-serializer.git |
| domelementtype | 2.3.0 | BSD-2-Clause | git://github.com/fb55/domelementtype.git |
| domhandler | 5.0.3 | BSD-2-Clause | git://github.com/fb55/domhandler.git |
| domutils | 3.2.2 | BSD-2-Clause | git://github.com/fb55/domutils.git |
| electron | 45.7.0 | MIT | https://github.com/electron/electron |
| entities | 4.5.0 | BSD-2-Clause | git://github.com/fb55/entities.git |
| fd-slicer | 1.1.0 | MIT | git://github.com/andrewrk/node-fd-slicer.git |
| he | 1.2.0 | MIT | https://github.com/mathiasbynens/he.git |
| http-cache-semantics | 4.3.0 | BSD-2-Clause | git+https://github.com/kornelski/http-cache-semantics.git |
| node-html-parser | 6.1.13 | MIT | https://github.com/taoqf/node-fast-html-parser.git |
| nth-check | 2.1.1 | BSD-2-Clause | https://github.com/fb55/nth-check |
| pend | 1.2.0 | MIT | git://github.com/andrewrk/node-pend.git |
| undici | 6.0.1 | MIT | git+https://github.com/nodejs/undici.git |
| undici | 7.30.5 | MIT | git+https://github.com/nodejs/undici.git |
| undici-types | 8.9.0 | MIT | git+https://github.com/nodejs/undici.git |
| uuid | 14.0.3 | MIT | https://github.com/uuidjs/uuid.git |
| yauzl | 2.10.0 | MIT | https://github.com/thejoshwolfe/yauzl.git |
| yazl | 2.5.1 | MIT | https://github.com/thejoshwolfe/yazl.git |

## 运行期按需下载的第三方组件

| 组件 | 版本 | 许可证 | 仓库 | 说明 |
| --- | --- | --- | --- | --- |
| authlib-injector | 1.2.8（build 56） | AGPL-3.0-or-later（附 authlib-injector exception） | https://github.com/yushijinhun/authlib-injector | 外置登录（Yggdrasil）启动时首次按需下载，官方源失败回退 BMCLAPI，校验大小 349681 与 SHA-256 `9c7f4343e6c82034958ffb48c14a2cb0c85928be7283103ce17da00c6d5a7b10`，缓存到数据目录 `runtime/authlib-injector/authlib-injector-1.2.8.jar`，不打包进安装包。 |

## 说明

- 共 35 个生产依赖组件（含传递依赖与 Electron 运行时）。
- 游戏本体（Minecraft）及其资源文件不随启动器分发，由用户在首次安装时从 Mojang 官方服务器下载，版权归 Mojang / Microsoft 所有。
- 本启动器使用的模组、材质包、光影、背景素材等用户内容，其许可证由各自作者决定；随包内置的第三方素材会在发布前清理或在此补充署名。
- 发布前请再次核对依赖版本与许可证文本；如发现遗漏，请补充到本清单。
