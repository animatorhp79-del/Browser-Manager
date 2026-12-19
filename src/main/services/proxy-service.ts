import { randomUUID } from 'node:crypto'
import { AppError } from '@shared/errors'
import type { Proxy } from '@shared/types'
import { validateProxyInput } from '@shared/validation'
import { getDb } from '../db/index'
import * as proxiesRepo from '../db/repos/proxies.repo'
import { decryptPassword, encryptPassword } from '../utils/crypto'

// Nghiệp vụ proxy phía main (S11, SPEC 6.6 + REVIEW D7).
// Renderer không bao giờ nhận password/passwordEnc: mọi hàm trả ra ngoài
// đều qua toPublicProxy (chỉ hasPassword). getProxyWithSecret là nội bộ main.
// Không log object proxy nguyên khối (AGENTS 4b.10).

/** Proxy kèm mật khẩu đã giải mã — CHỈ dùng nội bộ main (launcher/test), không expose IPC. */
export interface ProxyWithSecret extends Proxy {
  password: string | null
}

/** id từ IPC: phải là chuỗi không rỗng, sai kiểu → VALIDATION_ERROR (AGENTS 4b.3). */
export function checkProxyId(id: unknown): string {
  if (typeof id !== 'string' || id.length === 0) {
    throw new AppError('VALIDATION_ERROR', { field: 'id' })
  }
  return id
}

/**
 * Chuẩn hoá TRƯỚC khi validate: trim name/host/username; username '' → null;
 * password ''/null → undefined (giữ nguyên khi sửa, không có mật khẩu khi tạo).
 * KHÔNG tự lowercase type — validation đòi đúng giá trị trong PROXY_TYPES.
 * Không trim password (khoảng trắng có thể là một phần mật khẩu).
 */
/** Dùng chung cho create/update và testDraft (S12) — cùng một cách chuẩn hoá. */
export function normalizeProxyInput(input: unknown): unknown {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) return input
  const normalized: Record<string, unknown> = { ...(input as Record<string, unknown>) }
  for (const field of ['name', 'host', 'username'] as const) {
    if (typeof normalized[field] === 'string') {
      normalized[field] = (normalized[field] as string).trim()
    }
  }
  if (normalized.username === '') normalized.username = null
  if (normalized.password === '' || normalized.password === null) {
    delete normalized.password
  }
  return normalized
}

export function listProxies(): Proxy[] {
  return proxiesRepo.list().map(proxiesRepo.toPublicProxy)
}

export function getProxyPublic(id: unknown): Proxy | null {
  const row = proxiesRepo.get(checkProxyId(id))
  return row ? proxiesRepo.toPublicProxy(row) : null
}

export function createProxy(input: unknown): Proxy {
  const normalized = normalizeProxyInput(input)
  validateProxyInput(normalized)

  const now = new Date().toISOString()
  const row: proxiesRepo.ProxyRowInternal = {
    id: randomUUID(),
    name: normalized.name,
    type: normalized.type,
    host: normalized.host,
    port: normalized.port,
    username: normalized.username ?? null,
    passwordEnc: normalized.password ? encryptPassword(normalized.password) : null,
    lastTestAt: null,
    lastTestIp: null,
    lastTestCountry: null,
    lastTestOk: null,
    lastTestLatencyMs: null,
    createdAt: now,
    updatedAt: now
  }
  proxiesRepo.insert(row)
  return proxiesRepo.toPublicProxy(row)
}

/**
 * Sửa proxy. password undefined/'' = giữ nguyên; có giá trị = mã hoá mới;
 * clearPassword=true = xoá mật khẩu (thắng nếu gửi cả hai).
 * Đổi host/port/type/username/password → xoá kết quả test cũ.
 * Lưu ý: sửa proxy khi có profile đang chạy dùng nó → profile đó vẫn dùng
 * cấu hình cũ tới khi mở lại (forwarder ở S16 sẽ xử lý).
 */
export function updateProxy(id: unknown, input: unknown): Proxy {
  const proxyId = checkProxyId(id)
  const existing = proxiesRepo.get(proxyId)
  if (!existing) throw new AppError('PROXY_NOT_FOUND')

  const normalized = normalizeProxyInput(input)
  validateProxyInput(normalized)
  // Không gửi username = giữ nguyên (như password); null = xoá ('' đã chuẩn hoá thành null).
  const username = normalized.username === undefined ? existing.username : normalized.username

  let passwordEnc: string | null | undefined
  let passwordChanged = false
  if (normalized.clearPassword === true) {
    passwordEnc = null
    passwordChanged = existing.passwordEnc !== null
  } else if (normalized.password) {
    const newPassword = normalized.password
    const sameAsExisting =
      existing.passwordEnc !== null && decryptPassword(existing.passwordEnc) === newPassword
    if (!sameAsExisting) {
      passwordEnc = encryptPassword(newPassword)
      passwordChanged = true
    }
  }

  const connectionChanged =
    existing.host !== normalized.host ||
    existing.port !== normalized.port ||
    existing.type !== normalized.type ||
    existing.username !== username ||
    passwordChanged

  getDb().transaction(() => {
    proxiesRepo.update(proxyId, {
      name: normalized.name,
      type: normalized.type,
      host: normalized.host,
      port: normalized.port,
      username,
      passwordEnc
    })
    if (connectionChanged) proxiesRepo.clearTestResult(proxyId)
  })()

  const updated = proxiesRepo.get(proxyId)
  if (!updated) throw new AppError('PROXY_NOT_FOUND')
  return proxiesRepo.toPublicProxy(updated)
}

/**
 * Xoá proxy: đếm profile bị ảnh hưởng + xoá trong cùng 1 transaction.
 * FK profiles.proxy_id ON DELETE SET NULL tự gỡ proxy khỏi profile.
 */
export function deleteProxy(id: unknown): { affectedProfiles: number } {
  const proxyId = checkProxyId(id)
  return getDb().transaction(() => {
    if (!proxiesRepo.get(proxyId)) throw new AppError('PROXY_NOT_FOUND')
    const affectedProfiles = proxiesRepo.countProfilesUsingProxy(proxyId)
    proxiesRepo.remove(proxyId)
    return { affectedProfiles }
  })()
}

export function countProfilesUsingProxy(id: string): number {
  return proxiesRepo.countProfilesUsingProxy(id)
}

/**
 * NỘI BỘ main (launcher S14/S16, test S12): proxy kèm mật khẩu đã giải mã.
 * Giải mã lỗi → password null (đã log warn trong decryptPassword), không crash.
 * KHÔNG expose qua IPC (REVIEW D7), không log kết quả hàm này nguyên khối.
 */
export function getProxyWithSecret(id: string): ProxyWithSecret {
  const row = proxiesRepo.get(id)
  if (!row) throw new AppError('PROXY_NOT_FOUND')
  return {
    ...proxiesRepo.toPublicProxy(row),
    password: row.passwordEnc ? decryptPassword(row.passwordEnc) : null
  }
}
