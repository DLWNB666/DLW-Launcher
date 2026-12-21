/**
 * DLW Launcher · 公开发布版构建开关
 *
 * 本目录是提交 Minecraft: Java Edition Game Service API 白名单审核的版本：
 * - 只允许 Microsoft 正版账户登录，不提供任何离线账户入口（账户逻辑已固定为仅微软）
 * - 不使用任何第三方/公共 OAuth Client ID，只使用本应用自己的 Azure App Registration
 *
 * 拿到自有 Azure 应用的 Application (client) ID 后，只改下面 MS_CLIENT_ID 一处并重新构建。
 */

export const BUILD_CHANNEL = 'microsoft-only-review'

/**
 * 本应用自有的 Microsoft OAuth Client ID（Azure Portal → 应用注册 → 应用程序(客户端) ID）。
 * 仅用于本构建；不会回退到任何公共/第三方 Client ID，也不从用户配置文件读取。
 */
export const MS_CLIENT_ID = 'ac80edd2-b80a-43fe-95e9-c7f3b1c7f6a1'