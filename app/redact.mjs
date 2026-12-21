/**
 * 统一脱敏：日志、求助包、崩溃分析、构建清单写出前都必须过这里。
 * 禁止各模块自己写一套正则。
 */

const JWT_RE = /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g
const MS_TOKEN_RE = /\bEw[A-Za-z0-9_~.-]{30,}\b/g
const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g
const WIN_USER_PATH_RE = /([A-Za-z]:[\\/]+Users[\\/]+)([^\\/\s"'<>:|]+)/gi
const UNIX_HOME_RE = /(\/(?:home|Users)\/)([^/\s"'<>:]+)/g
const IP_PORT_RE = /\b(?:\d{1,3}\.){3}\d{1,3}(?::\d{1,5})?\b/g
// 服务器域名（带可选端口）：只匹配常见域名后缀，避免把 dlw-config.json / 日志文件名误当域名
const DOMAIN_PORT_RE = /\b(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:com|net|org|cn|hk|tw|io|gg|me|tv|xyz|top|cc|co|uk|jp|de|fr|ru|info|biz|dev|app|cloud|site|online|fun|club|pro|edu|gov|mil|us|ca|au|eu|asia|moe|link|live|world)(?::\d{1,5})?\b/gi
const LOCALHOST_PORT_RE = /\blocalhost(?::\d{1,5})?\b/gi

export function redact(text, opts = {}) {
  let s = String(text ?? '')
  const mark = opts.mark ?? '[已隐藏]'

  // Authorization: Bearer <token>
  s = s.replace(/\b(Bearer\s+)[A-Za-z0-9._~+/=-]{8,}/gi, `$1${mark}`)

  // JSON / query / env 形式里的敏感键值
  s = s.replace(
    /((?:access_?token|refresh_?token|accessToken|refreshToken|msAccessToken|msRefreshToken|graphRefreshToken|client_?secret|authorization|xbl|xsts|sessionToken|id_token|password|token|api[_-]?key)["']?\s*[:=]\s*["']?)([^"'\s,&}\]]{4,})/gi,
    `$1${mark}`
  )

  // 裸 token：JWT、Microsoft OAuth 长串（Ew...）
  s = s.replace(JWT_RE, mark)
  s = s.replace(MS_TOKEN_RE, mark)

  // 邮箱
  s = s.replace(EMAIL_RE, '[邮箱已隐藏]')

  // Windows 用户目录 C:\Users\<name>（兼容正反斜杠）
  s = s.replace(WIN_USER_PATH_RE, `$1[用户]`)

  // Linux/macOS 用户目录 /home/<name>、/Users/<name>
  s = s.replace(UNIX_HOME_RE, `$1[用户]`)

  // 可选：隐藏服务器 IP（联机地址）/ 端口
  if (opts.hideServers || opts.hideServerIps) {
    s = s.replace(IP_PORT_RE, '[服务器IP]')
    s = s.replace(DOMAIN_PORT_RE, '[服务器地址已隐藏]')
    s = s.replace(LOCALHOST_PORT_RE, '[服务器地址已隐藏]')
  }

  return s
}

export default redact