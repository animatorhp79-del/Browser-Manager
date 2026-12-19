import * as http from 'node:http'
import * as https from 'node:https'
import { domainToASCII } from 'node:url'
import { SocksProxyAgent } from 'socks-proxy-agent'
import { fetch, ProxyAgent } from 'undici'
import type { ProxyTestErrorCode, ProxyTestResult, ProxyType } from '@shared/types'
import { validateProxyInput } from '@shared/validation'
import * as proxiesRepo from '../db/repos/proxies.repo'
import * as log from '../utils/log'
import { checkProxyId, getProxyWithSecret, normalizeProxyInput } from './proxy-service'

// Test proxy (S12, SPEC 6.6 + REVIEW D6/D12).
// http/https: undici ProxyAgent + fetch IMPORT TỪ 'undici' (fetch toàn cục
// khác phiên bản undici → dispatcher không khớp). socks4/5: socks-proxy-agent
// + node:http/https.get. Main chỉ trả MÃ lỗi + detail gốc đã che mật khẩu;
// câu tiếng Việt nằm ở renderer (lib/strings.ts). Không bao giờ log password.

const TIMEOUT_MS = 8000
const MAX_BODY_BYTES = 64 * 1024
const PRIMARY_URL = 'http://ip-api.com/json?fields=status,message,query,countryCode'
const FALLBACK_URL = 'https://api.ipify.org?format=json'

interface ProxyConfig {
  type: ProxyType
  host: string
  port: number
  username: string | null
  password: string | null
}

interface EndpointOk {
  ip: string
  country?: string
  latencyMs: number
}

class TesterError extends Error {
  readonly code: ProxyTestErrorCode
  readonly latencyMs?: number

  constructor(code: ProxyTestErrorCode, detail: string, latencyMs?: number) {
    super(detail)
    this.name = 'TesterError'
    this.code = code
    this.latencyMs = latencyMs
  }
}

/** Che mật khẩu (và dạng encode/base64 của nó) khỏi detail/log — AGENTS 4b.10. */
function sanitize(text: string, config: ProxyConfig): string {
  let out = text
  const secrets: string[] = []
  if (config.password) {
    secrets.push(config.password, encodeURIComponent(config.password))
    if (config.username) {
      secrets.push(Buffer.from(`${config.username}:${config.password}`, 'utf8').toString('base64'))
    }
  }
  for (const secret of secrets) {
    if (secret) out = out.split(secret).join('***')
  }
  return out
}

function errorInfo(err: unknown): { codes: string[]; messages: string[] } {
  const codes: string[] = []
  const messages: string[] = []
  let current: unknown = err
  for (let depth = 0; depth < 6 && current !== null && current !== undefined; depth++) {
    if (current instanceof Error) {
      if (current.message) messages.push(current.message)
      const code = (current as { code?: unknown }).code
      if (typeof code === 'string') codes.push(code)
      current = (current as { cause?: unknown }).cause
    } else {
      messages.push(String(current))
      break
    }
  }
  return { codes, messages }
}

function classify(err: unknown, config: ProxyConfig, timedOut: boolean): ProxyTestErrorCode {
  const { codes, messages } = errorInfo(err)
  // Thư viện socks bọc lỗi gốc chỉ giữ lại message, mất code → dò mã trong cả chữ.
  const text = [...codes, ...messages].join(' ')
  if (
    timedOut ||
    // Không xét UND_ERR_ABORTED/AbortError: undici dùng chính mã đó khi proxy từ chối CONNECT (403, 407…).
    /\bETIMEDOUT\b|\bUND_ERR_(?:CONNECT|HEADERS|BODY)_TIMEOUT\b|timed?\s?out/i.test(text)
  ) {
    return 'TIMEOUT'
  }
  // Xét trước 407: "connect ECONNREFUSED 1.2.3.4:407" là cổng 407, không phải mã 407.
  if (/\bECONNREFUSED\b/.test(text)) return 'REFUSED'
  if (/\b(?:ENOTFOUND|EAI_AGAIN)\b/.test(text)) return 'NOT_FOUND'
  if (/\b407\b/.test(text)) return 'AUTH_FAILED'
  if ((config.type === 'socks4' || config.type === 'socks5') && /auth/i.test(text)) {
    return 'SOCKS_AUTH_FAILED'
  }
  return 'OTHER'
}

function detailOf(err: unknown, config: ProxyConfig): string {
  const { messages } = errorInfo(err)
  const unique = [...new Set(messages.map((m) => m.trim()).filter(Boolean))]
  return sanitize(unique.join(': ') || 'Unknown error', config)
}

interface RawResponse {
  status: number
  text: string
  latencyMs: number
}

/**
 * Tên miền có dấu → punycode: URL socks*:// không tự đổi như http://, sẽ tra nhầm "t%C3%AAn…".
 * Host không đổi được (hoặc IPv6 trong ngoặc) giữ nguyên.
 */
function asciiHost(config: ProxyConfig): string {
  return config.host.startsWith('[') ? config.host : domainToASCII(config.host) || config.host
}

async function fetchViaHttpProxy(
  url: string,
  config: ProxyConfig,
  signal: AbortSignal,
  startedAt: number
): Promise<RawResponse> {
  const token = config.username
    ? 'Basic ' +
      Buffer.from(`${config.username}:${config.password ?? ''}`, 'utf8').toString('base64')
    : undefined
  const agent = new ProxyAgent({
    uri: `${config.type}://${asciiHost(config)}:${config.port}`,
    token
  })
  try {
    const res = await fetch(url, {
      dispatcher: agent,
      signal,
      headers: { accept: 'application/json', 'user-agent': 'BrowserManager/1.0' }
    })
    const latencyMs = Date.now() - startedAt
    let text = ''
    if (res.body) {
      const reader = res.body.getReader()
      const decoder = new TextDecoder()
      let size = 0
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        size += value.byteLength
        if (size > MAX_BODY_BYTES) {
          await reader.cancel().catch(() => undefined)
          throw new TesterError('BAD_RESPONSE', 'Response body too large', latencyMs)
        }
        text += decoder.decode(value, { stream: true })
      }
      text += decoder.decode()
    }
    const raw = { status: res.status, text, latencyMs }
    await agent.close().catch(() => undefined)
    return raw
  } catch (err) {
    // Lỗi/abort: destroy ngay thay vì close() chờ socket chết hẳn
    // (close sau abort từng làm ca TIMEOUT kéo dài hơn hạn 8s).
    await agent.destroy().catch(() => undefined)
    throw err
  }
}

function fetchViaSocksProxy(
  url: string,
  config: ProxyConfig,
  signal: AbortSignal,
  startedAt: number
): Promise<RawResponse> {
  // SOCKS4 chỉ có userId, không có mật khẩu (ghi chú detail xử lý ở runTest).
  const auth = config.username
    ? encodeURIComponent(config.username) +
      (config.type === 'socks5' && config.password
        ? `:${encodeURIComponent(config.password)}`
        : '') +
      '@'
    : ''
  // socks5h: để proxy tự tra tên miền, giống Chrome (socks5 thường tra DNS ngay trên máy này).
  const scheme = config.type === 'socks5' ? 'socks5h' : 'socks4'
  // Timeout mặc định của thư viện là 30s và nó không nghe signal → truyền đúng thời gian còn lại.
  const agent = new SocksProxyAgent(`${scheme}://${auth}${asciiHost(config)}:${config.port}`, {
    timeout: Math.max(1, TIMEOUT_MS - (Date.now() - startedAt))
  })
  const get = url.startsWith('https:') ? https.get : http.get
  return new Promise<RawResponse>((resolve, reject) => {
    // Đang bắt tay SOCKS thì abort không làm request báo lỗi ngay → tự kết thúc đúng hạn.
    signal.addEventListener('abort', () => reject(new Error('Proxy test timed out')), {
      once: true
    })
    const req = get(
      url,
      {
        agent,
        signal,
        headers: { accept: 'application/json', 'user-agent': 'BrowserManager/1.0' }
      },
      (res) => {
        const latencyMs = Date.now() - startedAt
        const chunks: Buffer[] = []
        let size = 0
        res.on('data', (chunk: Buffer) => {
          size += chunk.byteLength
          if (size > MAX_BODY_BYTES) {
            req.destroy()
            reject(new TesterError('BAD_RESPONSE', 'Response body too large', latencyMs))
            return
          }
          chunks.push(chunk)
        })
        res.on('end', () => {
          resolve({
            status: res.statusCode ?? 0,
            text: Buffer.concat(chunks).toString('utf8'),
            latencyMs
          })
        })
        res.on('error', reject)
      }
    )
    req.on('error', reject)
  }).finally(() => {
    // Đóng socket còn giữ để không rò kết nối khi test liên tiếp.
    agent.destroy()
  })
}

async function attemptEndpoint(
  url: string,
  config: ProxyConfig,
  signal: AbortSignal,
  startedAt: number,
  timedOut: () => boolean
): Promise<EndpointOk> {
  let raw: RawResponse
  try {
    raw =
      config.type === 'socks4' || config.type === 'socks5'
        ? await fetchViaSocksProxy(url, config, signal, startedAt)
        : await fetchViaHttpProxy(url, config, signal, startedAt)
  } catch (err) {
    if (err instanceof TesterError) throw err
    throw new TesterError(classify(err, config, timedOut()), detailOf(err, config))
  }

  if (raw.status === 407) {
    throw new TesterError(
      'AUTH_FAILED',
      'Proxy response (407) Proxy Authentication Required',
      raw.latencyMs
    )
  }
  if (raw.status !== 200) {
    const snippet = sanitize(raw.text.trim().slice(0, 200), config)
    throw new TesterError(
      'BAD_RESPONSE',
      `HTTP ${raw.status}${snippet ? `: ${snippet}` : ''}`,
      raw.latencyMs
    )
  }

  let data: unknown
  try {
    data = JSON.parse(raw.text)
  } catch {
    throw new TesterError('BAD_RESPONSE', 'Response is not JSON', raw.latencyMs)
  }
  const record = (typeof data === 'object' && data !== null ? data : {}) as Record<string, unknown>

  if (url === PRIMARY_URL) {
    if (record.status === 'success' && typeof record.query === 'string' && record.query) {
      return {
        ip: record.query,
        country: typeof record.countryCode === 'string' ? record.countryCode : undefined,
        latencyMs: raw.latencyMs
      }
    }
    const message = typeof record.message === 'string' ? record.message : 'ip-api status fail'
    throw new TesterError('BAD_RESPONSE', sanitize(message, config), raw.latencyMs)
  }

  if (typeof record.ip === 'string' && record.ip) {
    return { ip: record.ip, latencyMs: raw.latencyMs }
  }
  throw new TesterError('BAD_RESPONSE', 'Response has no ip field', raw.latencyMs)
}

async function runTest(config: ProxyConfig, notes: string[]): Promise<ProxyTestResult> {
  const startedAt = Date.now()
  const controller = new AbortController()
  let timedOut = false
  const timer = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, TIMEOUT_MS)

  let firstError: TesterError | null = null
  let firstLatencyMs: number | undefined
  try {
    for (const url of [PRIMARY_URL, FALLBACK_URL]) {
      if (controller.signal.aborted) break
      try {
        const ok = await attemptEndpoint(url, config, controller.signal, startedAt, () => timedOut)
        return {
          ok: true,
          ip: ok.ip,
          country: ok.country,
          latencyMs: firstLatencyMs ?? ok.latencyMs,
          detail: notes.length > 0 ? notes.join('; ') : undefined
        }
      } catch (err) {
        const testerError =
          err instanceof TesterError
            ? err
            : new TesterError(classify(err, config, timedOut), detailOf(err, config))
        if (!firstError) firstError = testerError
        if (firstLatencyMs === undefined) firstLatencyMs = testerError.latencyMs
        if (timedOut) break
        // Lỗi/không phải JSON ở endpoint chính → thử fallback trong hạn 8s.
      }
    }
  } finally {
    clearTimeout(timer)
  }

  const error = firstError ?? new TesterError('TIMEOUT', 'Proxy test timed out')
  return {
    ok: false,
    error: error.code,
    detail: [...notes, error.message].join('; '),
    latencyMs: firstLatencyMs
  }
}

function logResult(config: ProxyConfig, result: ProxyTestResult): void {
  const auth = config.username ? 'user:***' : 'none'
  const line =
    `proxy test ${config.type} ${config.host}:${config.port} auth=${auth} ` +
    `ok=${result.ok}` +
    (result.ok
      ? ` ip=${result.ip ?? ''} country=${result.country ?? ''} latencyMs=${result.latencyMs ?? ''}`
      : ` error=${result.error ?? ''} detail=${result.detail ?? ''}`)
  if (result.ok) log.info(line)
  else log.warn(line)
}

function notesFor(config: ProxyConfig, hasPassword: boolean): string[] {
  const notes: string[] = []
  if (config.type === 'socks4' && hasPassword) {
    notes.push('SOCKS4 does not support password; password ignored')
  }
  if (hasPassword && config.password === null) {
    notes.push('Stored password could not be decrypted; tested without password')
  }
  return notes
}

function sameConnection(
  a: proxiesRepo.ProxyRowInternal | null,
  b: proxiesRepo.ProxyRowInternal | null
): boolean {
  return (
    a !== null &&
    b !== null &&
    a.type === b.type &&
    a.host === b.host &&
    a.port === b.port &&
    a.username === b.username &&
    a.passwordEnc === b.passwordEnc
  )
}

/**
 * Test proxy đã lưu. KHÔNG throw khi proxy lỗi — trả { ok:false, error }.
 * Chỉ throw AppError khi id sai kiểu (VALIDATION_ERROR) hoặc proxyId không
 * tồn tại (PROXY_NOT_FOUND). Kết quả lưu DB kể cả khi thất bại,
 * trừ khi kết nối đã bị sửa/xoá trong lúc đang test.
 */
export async function testProxy(id: unknown): Promise<ProxyTestResult> {
  const proxyId = checkProxyId(id)
  const proxy = getProxyWithSecret(proxyId)
  const before = proxiesRepo.get(proxyId)
  const config: ProxyConfig = {
    type: proxy.type,
    host: proxy.host,
    port: proxy.port,
    username: proxy.username,
    password: proxy.password
  }
  const result = await runTest(config, notesFor(config, proxy.hasPassword))
  try {
    // Test mất tới 8s: trong lúc đó người dùng sửa kết nối thì kết quả này là của cấu hình CŨ, bỏ.
    if (sameConnection(before, proxiesRepo.get(proxyId))) {
      proxiesRepo.setTestResult(proxyId, result)
    }
  } catch (err) {
    log.warn(`proxy test: không lưu được kết quả vào DB: ${detailOf(err, config)}`)
  }
  logResult(config, result)
  return result
}

/**
 * Test proxy chưa lưu (form S13) — validate như create, không ghi DB.
 * Tên được phép để trống khi test (chưa lưu nên không cần tên).
 */
export async function testProxyDraft(input: unknown): Promise<ProxyTestResult> {
  const normalized = normalizeProxyInput(input)
  if (
    typeof normalized === 'object' &&
    normalized !== null &&
    !Array.isArray(normalized) &&
    ((normalized as Record<string, unknown>).name === undefined ||
      (typeof (normalized as Record<string, unknown>).name === 'string' &&
        ((normalized as Record<string, unknown>).name as string).trim() === ''))
  ) {
    ;(normalized as Record<string, unknown>).name = 'draft'
  }
  validateProxyInput(normalized)
  const config: ProxyConfig = {
    type: normalized.type,
    host: normalized.host,
    port: normalized.port,
    username: normalized.username ?? null,
    password: normalized.password ?? null
  }
  const result = await runTest(config, notesFor(config, Boolean(normalized.password)))
  logResult(config, result)
  return result
}
