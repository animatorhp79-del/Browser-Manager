import { domainToASCII } from 'node:url'
import { Server } from 'proxy-chain'
import { AppError } from '@shared/errors'
import type { ProxyType } from '@shared/types'
import * as log from '../utils/log'

// Local proxy forwarder cho proxy có xác thực (S16, REVIEW D1 — KHÔNG extension).
// Mỗi profile một server HTTP proxy cục bộ 127.0.0.1:<port ngẫu nhiên> không
// cần auth, chuyển tiếp lên upstream có user/pass. Browser chỉ thấy
// --proxy-server=http://127.0.0.1:<port> nên không hiện popup hỏi mật khẩu.
// Vòng đời: tạo khi launch, đóng khi monitor báo profile đã tắt (detach),
// đóng tất cả khi app thoát (main hỏi trước — REVIEW C5).
// Không bao giờ log upstreamUrl (chứa mật khẩu) — chỉ log type://***@host:port.

export interface UpstreamProxy {
  type: ProxyType
  host: string
  port: number
  username: string
  password: string
}

interface ForwarderEntry {
  server: Server
  port: number
  /** Nhãn an toàn để log: type://***@host:port (không username/password). */
  label: string
}

const LOG_REPEAT_MS = 60_000

/**
 * proxy-chain chỉ báo lỗi upstream (sai mật khẩu, không nối được…) qua log() khi verbose, mà
 * verbose thì in cả tên miền từng request. Lọc lấy đúng dòng lỗi; lỗi giống nhau mỗi phút 1 dòng.
 */
class ForwarderServer extends Server {
  onFailure: ((message: string) => void) | null = null

  override log(_connectionId: unknown, text: string): void {
    if (/^(?:Failed to |Request failed)/.test(text)) this.onFailure?.(text.split('\n')[0])
  }
}

const forwarders = new Map<string, ForwarderEntry>()

/** Host có dấu → punycode trước khi ghép URL. IPv6 giữ ngoặc vuông. */
function asciiHost(host: string): string {
  if (host.startsWith('[')) return host
  return domainToASCII(host) || host
}

/**
 * Scheme upstream gửi cho proxy-chain:
 * - socks5 → socks5h: DNS tra phía proxy (plain HTTP qua socks-proxy-agent;
 *   CONNECT thì chainSocks vốn gửi hostname). socks5 thường tra DNS trên máy này.
 * - socks4 → socks4a: gửi hostname cho proxy tra (SOCKS4 thường chỉ nhận IPv4).
 */
function upstreamScheme(type: ProxyType): string {
  switch (type) {
    case 'socks5':
      return 'socks5h'
    case 'socks4':
      return 'socks4a'
    default:
      return type
  }
}

/** Che mật khẩu (cả dạng encodeURIComponent) trong thông báo lỗi của thư viện. */
function redact(text: string, password: string): string {
  if (!password) return text
  return text.split(password).join('***').split(encodeURIComponent(password)).join('***')
}

export async function startForwarder(
  profileId: string,
  upstream: UpstreamProxy
): Promise<{ port: number }> {
  // SOCKS4 chỉ có userId, giao thức không có mật khẩu: có password mà cứ mở
  // thì mật khẩu bị bỏ qua lặng lẽ → báo rõ thay vì chạy sai kỳ vọng.
  if (upstream.type === 'socks4' && upstream.password) {
    throw new AppError('PROXY_FORWARDER_FAILED', {
      reason: 'SOCKS4 không hỗ trợ mật khẩu (chỉ có userId), hãy bỏ mật khẩu hoặc dùng SOCKS5'
    })
  }

  // Basic auth dùng ":" để ngăn username với mật khẩu nên proxy HTTP không nhận được username này.
  if ((upstream.type === 'http' || upstream.type === 'https') && upstream.username.includes(':')) {
    throw new AppError('PROXY_FORWARDER_FAILED', {
      reason: 'Username của proxy HTTP/HTTPS không được chứa dấu ":"'
    })
  }

  // Forwarder sót của lần mở trước (nếu có) → đóng cái cũ trước.
  await stopForwarder(profileId)

  const scheme = upstreamScheme(upstream.type)
  const host = asciiHost(upstream.host)
  const upstreamProxyUrl =
    `${scheme}://${encodeURIComponent(upstream.username)}:` +
    `${encodeURIComponent(upstream.password)}@${host}:${upstream.port}`
  const label = `${upstream.type}://***@${host}:${upstream.port}`

  const server = new ForwarderServer({
    port: 0,
    // CHỈ bind 127.0.0.1: máy khác trong LAN không dùng ké được proxy này.
    host: '127.0.0.1',
    verbose: false,
    prepareRequestFunction: () => ({ upstreamProxyUrl })
  })
  // Lỗi từng request không làm sập main; trang trong browser tự báo lỗi proxy.
  const lastLogged = new Map<string, number>()
  server.onFailure = (message) => {
    const now = Date.now()
    if (now - (lastLogged.get(message) ?? -Infinity) < LOG_REPEAT_MS) return
    if (lastLogged.size > 50) lastLogged.clear()
    lastLogged.set(message, now)
    log.warn(`[forwarder] Profile ${profileId} qua ${label}: ${redact(message, upstream.password)}`)
  }

  try {
    await server.listen()
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    throw new AppError('PROXY_FORWARDER_FAILED', {
      reason: redact(message, upstream.password)
    })
  }

  const port = server.port
  forwarders.set(profileId, { server, port, label })
  log.info(`[forwarder] Profile ${profileId}: 127.0.0.1:${port} → ${label}`)
  return { port }
}

export async function stopForwarder(profileId: string): Promise<void> {
  const entry = forwarders.get(profileId)
  if (!entry) return
  // Gỡ khỏi map trước: getForwarder/count đúng ngay cả khi close còn chờ.
  forwarders.delete(profileId)
  try {
    // close(true): đóng cả kết nối đang mở, nếu không port vẫn bị giữ.
    await entry.server.close(true)
    log.info(`[forwarder] Đã đóng forwarder profile ${profileId} (127.0.0.1:${entry.port})`)
  } catch (err) {
    log.warn(`[forwarder] Đóng forwarder profile ${profileId} lỗi:`, err)
  }
}

export async function stopAllForwarders(): Promise<void> {
  await Promise.all([...forwarders.keys()].map((profileId) => stopForwarder(profileId)))
}

export function getForwarder(profileId: string): { port: number } | null {
  const entry = forwarders.get(profileId)
  return entry ? { port: entry.port } : null
}

/** Số forwarder đang chạy — main dùng để hỏi trước khi thoát app (C5). */
export function countForwarders(): number {
  return forwarders.size
}
