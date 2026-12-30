# DLW 启动器自动更新 · 清单格式与发布流程

对应代码：`app/kernel.mjs`（自动更新区）、`app/updater-schema.json`（JSON Schema）、`app/updater-helper.ps1`、`app/updater-launch.ps1`；界面：设置 → 关于与更新。

## 1. 更新清单 `latest.json`

放到任意 https 静态地址（也可本机 `http://127.0.0.1` 测试），在「设置 → 关于与更新 → 更新清单地址」填入并保存（写入 `config.updateUrl`；也支持环境变量 `DLW_UPDATE_URL`）。

```json
{
  "version": "0.2.1",
  "url": "https://你的发布页/DLW-0.2.1-win-x64.zip",
  "sha256": "<更新包 zip 的 64 位 SHA256 小写十六进制>",
  "signature": "<可选：对 version+url+sha256 的签名 base64，当前仅记录，验签接口预留>",
  "notes": "更新说明（可选）"
}
```

字段要求（对应 `updater-schema.json`）：

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `version` | 是 | 形如 `0.2.1`（可带 `-beta.1` 后缀）；比当前版本大才提示更新 |
| `url` | 是 | 更新包 zip 下载地址；非本机必须是 https |
| `sha256` | 是 | 更新包 zip 的 SHA256（下载后边下边算，不匹配直接丢弃） |
| `signature` | 是（可为空字符串） | 预留验签字段 |
| `notes` | 否 | 显示在设置页的更新说明 |

## 2. 发布一次新版本的步骤

1. 修改 `package.json` 的 `version`（例如 `0.2.1`），完成改动后 `npm run fingerprint`，再用 OpenSSL 向 DigiCert 申请新的 `SOURCE_FINGERPRINT.tsq/.tsr`（命令见 `ORIGINALITY.md`）。
2. `npm run pack` —— 生成 `dist\DLW-win-x64\`（含 `build-manifest.json`）与 `dist\DLW-<version>-win-x64.zip`。
3. 计算 zip 的 SHA256：`Get-FileHash dist\DLW-0.2.1-win-x64.zip -Algorithm SHA256`。
4. 把 zip 上传到 https 地址，并发布 `latest.json`（version / url / sha256 / signature / notes）。
5. 在旧版启动器的「设置 → 关于与更新」里确认更新清单地址可用，点「检查更新 → 下载更新包 → 重启并更新」。

## 3. 更新流程（打包态）

1. 检查更新：拉取清单（10 秒超时）→ 校验字段 → 与 `package.json` 的版本比较。
2. 下载更新包：存到 `.minecraft/updates/DLW-<version>.zip.part`，边下边算 SHA256；长度或哈希不符删除 `.part` 并报具体错误，旧版本不受影响；通过后改名为 `.zip` 并写入 `.minecraft/updates/update-state.json`。
3. 重启并更新：确认弹窗 → 再次校验磁盘 zip 的 SHA256 → 通过 `updater-launch.ps1`（WMI `Win32_Process.Create`）拉起 `updater-helper.ps1`，脱离启动器进程树；主进程 1.2 秒后退出。
4. 替换脚本：校验待执行更新包是更新目录直接子文件且不是符号链接 → 等待旧进程退出并复查（超时仍在运行则中止、不动安装文件）→ 解压前预检 zip 全部条目（拒绝绝对路径、盘符、`..`、`:` 数据流、符号链接和越出暂存目录的目标）→ 解压到临时目录 → 校验包结构（`DLW-win-x64/DLW.exe` 与 `build-manifest.json`）→ robocopy `/E` 备份当前程序文件（排除 `.minecraft`）→ 校验安装目录与更新源不重叠 → robocopy `/E` 覆盖程序文件（排除 `.minecraft`）→ 按旧 `build-manifest.json` 仅删除新版已废弃的旧程序文件（不镜像删除用户文件）→ 写 `update-result.json` → 启动新 `DLW.exe` → 清理临时目录。复制失败自动回滚，结果写 `ok:false` 与具体错误。
5. 下次启动：设置页「关于与更新」显示「上次更新结果」。开发模式（源码 `electron .`）只允许检查/下载，点替换会明确提示仅安装版支持。

## 4. 数据与限制

- 更新只覆盖程序文件；`.minecraft`（存档、模组、账户、配置、已下载的更新包记录）不会被更新包覆盖。
- 更新包 zip 必须是免安装版目录结构，顶层为 `DLW-win-x64/`，内含 `DLW.exe` 与 `resources/app/`。
- 当前版本尚未实现 `signature` 验签（仅校验 SHA256）；后续可在 `checkAppUpdate` / `downloadAppUpdate` 中接入公钥验签。