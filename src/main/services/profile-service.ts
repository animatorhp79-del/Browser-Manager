import { randomUUID } from 'node:crypto'
import { mkdirSync, rmSync } from 'node:fs'
import { isAbsolute, relative, resolve, sep } from 'node:path'
import { AppError } from '@shared/errors'
import type { Profile } from '@shared/types'
import {
  validateCreateProfileInput,
  validateProfileFilter,
  validateUpdateProfileInput
} from '@shared/validation'
import * as profilesRepo from '../db/repos/profiles.repo'
import * as proxiesRepo from '../db/repos/proxies.repo'
import { getProfileDir, getProfilesBaseDir } from '../utils/paths'
import * as log from '../utils/log'
import { setGeolocationBlocked } from './prefs-manager'

// Nghiệp vụ profile phía main (S09, SPEC 6.2).
// Dữ liệu từ renderer là không tin cậy (AGENTS 4b.3): mọi hàm nhận unknown
// và kiểm bằng src/shared/validation.ts trước khi dùng.

/**
 * Kiểm tra profile có đang chạy không. Mặc định luôn false;
 * process monitor ở S15 đăng ký hàm thật qua setIsProfileRunning().
 */
let isProfileRunning: (id: string) => boolean = () => false

export function setIsProfileRunning(fn: (id: string) => boolean): void {
  isProfileRunning = fn
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolveSleep) => setTimeout(resolveSleep, ms))
}

function errorCode(err: unknown): string | undefined {
  return err instanceof Error && 'code' in err ? String(err.code) : undefined
}

function isPermissionError(err: unknown): boolean {
  const code = errorCode(err)
  return code === 'EPERM' || code === 'EACCES' || code === 'EBUSY'
}

/** id từ IPC: phải là chuỗi không rỗng, sai kiểu → VALIDATION_ERROR (AGENTS 4b.3). */
function checkId(id: unknown): string {
  if (typeof id !== 'string' || id.length === 0) {
    throw new AppError('VALIDATION_ERROR', { field: 'id' })
  }
  return id
}

function assertProxyExists(proxyId: string): void {
  if (!proxiesRepo.get(proxyId)) {
    throw new AppError('PROXY_NOT_FOUND')
  }
}

export async function createProfile(input: unknown): Promise<Profile> {
  validateCreateProfileInput(input)

  const proxyId = input.proxyId ?? null
  if (proxyId !== null) assertProxyExists(proxyId)

  // REVIEW D11: crypto.randomUUID() có sẵn, không dùng thư viện uuid (ESM-only).
  const id = randomUUID()
  const userDataDir = getProfileDir(input.browserId, id)

  try {
    mkdirSync(userDataDir, { recursive: true })
  } catch (err) {
    if (isPermissionError(err)) throw new AppError('DIR_PERMISSION_DENIED')
    throw err
  }

  try {
    if (input.blockLocationDefault) {
      await setGeolocationBlocked(userDataDir, true)
    }
    const now = new Date().toISOString()
    const profile: Profile = {
      id,
      name: input.name.trim(),
      browserId: input.browserId,
      proxyId,
      notes: input.notes ?? '',
      userDataDir,
      incognitoDefault: input.incognitoDefault ?? false,
      blockLocationDefault: input.blockLocationDefault ?? false,
      createdAt: now,
      updatedAt: now,
      lastLaunchedAt: null
    }
    profilesRepo.insert(profile)
    return profile
  } catch (err) {
    // Rollback: insert/ghi Preferences lỗi thì xoá thư mục vừa tạo,
    // không để thư mục mồ côi không có record DB.
    try {
      rmSync(userDataDir, { recursive: true, force: true })
    } catch (rollbackErr) {
      log.warn('[profiles] Rollback xoá thư mục thất bại:', userDataDir, rollbackErr)
    }
    if (err instanceof AppError) throw err
    if (isPermissionError(err)) throw new AppError('DIR_PERMISSION_DENIED')
    throw err
  }
}

export async function updateProfile(idInput: unknown, patchInput: unknown): Promise<Profile> {
  const id = checkId(idInput)
  // validate cấm browserId/userDataDir (không cho đổi browser/thư mục sau khi tạo).
  validateUpdateProfileInput(patchInput)

  const existing = profilesRepo.get(id)
  if (!existing) throw new AppError('PROFILE_NOT_FOUND')

  if (patchInput.proxyId !== undefined && patchInput.proxyId !== null) {
    assertProxyExists(patchInput.proxyId)
  }

  const patch: profilesRepo.ProfilePatch = {}
  if (patchInput.name !== undefined) patch.name = patchInput.name.trim()
  if (patchInput.proxyId !== undefined) patch.proxyId = patchInput.proxyId
  if (patchInput.notes !== undefined) patch.notes = patchInput.notes
  if (patchInput.incognitoDefault !== undefined) {
    patch.incognitoDefault = patchInput.incognitoDefault
  }
  if (patchInput.blockLocationDefault !== undefined) {
    patch.blockLocationDefault = patchInput.blockLocationDefault
  }
  // Repo tự set updated_at = ISO UTC có Z. Lưu ý: đổi blockLocationDefault ở
  // đây chưa ghi lại Preferences — launcher S14 áp dụng khi mở profile.
  profilesRepo.update(id, patch)

  const updated = profilesRepo.get(id)
  if (!updated) throw new AppError('PROFILE_NOT_FOUND')
  return updated
}

/**
 * userDataDir có nằm BÊN TRONG thư mục profiles không (chống xoá nhầm).
 * Dùng path.relative, KHÔNG startsWith (".../profiles2/..." sẽ lọt) — AGENTS 4b.5.
 * So sánh không phân biệt hoa/thường vì Windows.
 */
function isInsideProfilesBaseDir(userDataDir: string): boolean {
  const base = resolve(getProfilesBaseDir()).toLowerCase()
  const target = resolve(userDataDir).toLowerCase()
  const rel = relative(base, target)
  return rel !== '' && rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel)
}

export async function deleteProfile(idInput: unknown): Promise<void> {
  const id = checkId(idInput)

  const existing = profilesRepo.get(id)
  if (!existing) throw new AppError('PROFILE_NOT_FOUND')

  if (isProfileRunning(id)) {
    throw new AppError('PROFILE_IS_RUNNING')
  }

  if (!isInsideProfilesBaseDir(existing.userDataDir)) {
    // DB bị sửa tay / dữ liệu lạ: từ chối xoá thư mục ngoài vùng an toàn.
    // Không có mã lỗi riêng cho trường hợp này trong SPEC §9 + REVIEW,
    // dùng DIR_PERMISSION_DENIED (chi tiết ghi log ở main).
    log.error(
      '[profiles] Từ chối xoá profile có userDataDir ngoài thư mục profiles:',
      existing.userDataDir
    )
    throw new AppError('DIR_PERMISSION_DENIED')
  }

  // Xoá thư mục trước, xoá DB sau khi thành công: xoá thư mục lỗi thì
  // record DB còn nguyên để người dùng thử lại.
  // EBUSY/EPERM (file đang bị khoá) → thử lại 3 lần cách 500ms (AGENTS 4b.5).
  for (let attempt = 0; ; attempt++) {
    try {
      rmSync(existing.userDataDir, { recursive: true, force: true })
      break
    } catch (err) {
      if (isPermissionError(err) && attempt < 3) {
        await sleep(500)
        continue
      }
      if (isPermissionError(err)) throw new AppError('DIR_PERMISSION_DENIED')
      throw err
    }
  }

  profilesRepo.remove(id)
}

export async function listProfiles(filterInput?: unknown): Promise<Profile[]> {
  // Không lọc status ở đây (status là chuyện của process monitor S15;
  // renderer tự lọc theo profiles.statuses()).
  const filter = validateProfileFilter(filterInput)
  return profilesRepo.list(filter)
}

export async function getProfile(idInput: unknown): Promise<Profile | null> {
  const id = checkId(idInput)
  return profilesRepo.get(id)
}
