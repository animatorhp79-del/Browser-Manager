import { PROXY_TYPES, type ProxyType } from './types'

/** Kết quả tách chuỗi proxy dán nhanh (S13). Trường vắng mặt = chuỗi không có phần đó. */
export interface ParsedProxyString {
  type?: ProxyType
  host: string
  port: number
  username?: string
  password?: string
}

function parsePort(text: string): number | null {
  if (!/^\d+$/.test(text)) return null
  const port = Number(text)
  return port >= 1 && port <= 65535 ? port : null
}

/** Host hợp lệ để tự điền: không khoảng trắng, không chứa ký tự của URL/chuỗi ghép. */
function isPlausibleHost(host: string): boolean {
  if (host.length === 0 || host.length > 253) return false
  if (/[\s/@;,?#]/.test(host)) return false
  // IPv6 phải nằm trong ngoặc vuông; dấu ':' trần là dấu phân tách của chuỗi ghép.
  if (host.includes(':')) return /^\[[0-9a-fA-F:.]+\]$/.test(host)
  return true
}

interface HostPort {
  host: string
  port: number
  /** Phần còn lại sau "host:port" (bắt đầu bằng ':'), rỗng nếu không có. */
  rest: string
}

/** Tách "host:port" ở đầu chuỗi, hỗ trợ IPv6 dạng [::1]:8080. */
function splitHostPort(text: string): HostPort | null {
  let host: string
  let afterHost: string
  if (text.startsWith('[')) {
    const close = text.indexOf(']')
    if (close === -1) return null
    host = text.slice(0, close + 1)
    afterHost = text.slice(close + 1)
    if (!afterHost.startsWith(':')) return null
    afterHost = afterHost.slice(1)
  } else {
    const colon = text.indexOf(':')
    if (colon === -1) return null
    host = text.slice(0, colon)
    afterHost = text.slice(colon + 1)
  }
  if (!isPlausibleHost(host)) return null
  const nextColon = afterHost.indexOf(':')
  const portText = nextColon === -1 ? afterHost : afterHost.slice(0, nextColon)
  const port = parsePort(portText)
  if (port === null) return null
  return { host, port, rest: nextColon === -1 ? '' : afterHost.slice(nextColon) }
}

function decodePart(text: string): string | null {
  try {
    return decodeURIComponent(text)
  } catch {
    return null
  }
}

/**
 * Tách chuỗi proxy người dùng dán vào ô Host:
 * - `host:port`
 * - `host:port:user:pass` — password chứa ':' thì phần còn lại sau user là password
 *   (`host:port:user:pa:ss` → password "pa:ss").
 * - `type://user:pass@host:port` — user/pass được decodeURIComponent
 *   (`socks5://u%40x:p@h.com:1080` → user "u@x").
 * Type lạ, port không phải số, hay chuỗi không đúng dạng → trả null để form
 * giữ nguyên chuỗi gốc cho người dùng tự sửa, không tự điền bừa.
 */
export function parseProxyString(raw: string): ParsedProxyString | null {
  const text = raw.trim()
  // Nhiều dòng = dán cả danh sách proxy: không đoán, kẻo các dòng sau lọt vào mật khẩu.
  if (text === '' || /[\r\n\t]/.test(text)) return null

  const schemeMatch = /^([a-zA-Z][a-zA-Z0-9+.-]*):\/\/(.+)$/.exec(text)
  if (schemeMatch !== null) {
    const type = schemeMatch[1].toLowerCase()
    if (!(PROXY_TYPES as readonly string[]).includes(type)) return null
    // Chép từ trình duyệt/trang bán proxy hay dính một dấu '/' ở cuối.
    const rest = schemeMatch[2].replace(/\/$/, '')
    // Dấu '/' còn lại là đường dẫn — proxy không có, coi như chuỗi lạ.
    if (rest.includes('/')) return null
    const at = rest.lastIndexOf('@')
    let username: string | undefined
    let password: string | undefined
    let hostPortText = rest
    if (at !== -1) {
      const userInfo = rest.slice(0, at)
      hostPortText = rest.slice(at + 1)
      const colon = userInfo.indexOf(':')
      const rawUser = colon === -1 ? userInfo : userInfo.slice(0, colon)
      const rawPass = colon === -1 ? undefined : userInfo.slice(colon + 1)
      const user = decodePart(rawUser)
      if (user === null || user === '') return null
      username = user
      if (rawPass !== undefined) {
        const pass = decodePart(rawPass)
        if (pass === null) return null
        password = pass
      }
    }
    const hostPort = splitHostPort(hostPortText)
    if (hostPort === null || hostPort.rest !== '') return null
    return { type: type as ProxyType, host: hostPort.host, port: hostPort.port, username, password }
  }
  // Có "://" nhưng không khớp mẫu trên (thiếu phần sau) → chuỗi lạ.
  if (text.includes('://')) return null

  const hostPort = splitHostPort(text)
  if (hostPort === null) return null
  if (hostPort.rest === '') return { host: hostPort.host, port: hostPort.port }
  // rest = ":user" hoặc ":user:pass..." — password lấy toàn bộ phần còn lại.
  const auth = hostPort.rest.slice(1)
  const colon = auth.indexOf(':')
  if (colon === -1) {
    return auth === ''
      ? { host: hostPort.host, port: hostPort.port }
      : { host: hostPort.host, port: hostPort.port, username: auth }
  }
  const username = auth.slice(0, colon)
  const password = auth.slice(colon + 1)
  return {
    host: hostPort.host,
    port: hostPort.port,
    username: username === '' ? undefined : username,
    password
  }
}
