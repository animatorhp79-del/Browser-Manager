import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, renameSync, rmSync } from 'node:fs'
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
import { isPermissionError, retryOnLocked } from '../utils/fs'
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
      await retryOnLocked(() => rmSync(userDataDir, { recursive: true, force: true }), 500)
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
 * Thư mục có được phép xoá không (chống xoá nhầm khi DB bị sửa tay):
 * - phải nằm BÊN TRONG thư mục profiles — dùng path.relative, KHÔNG startsWith
 *   (".../profiles2/..." sẽ lọt) — AGENTS 4b.5;
 * - phải đúng là thư mục của CHÍNH profile này: "profiles\chrome" hay thư mục của
 *   profile khác cũng nằm bên trong, nhưng xoá là mất dữ liệu của profile khác.
 * So sánh không phân biệt hoa/thường vì Windows.
 */
function isOwnProfileDir(profile: Profile): boolean {
  const base = resolve(getProfilesBaseDir()).toLowerCase()
  const target = resolve(profile.userDataDir).toLowerCase()
  const own = resolve(getProfileDir(profile.browserId, profile.id)).toLowerCase()
  const rel = relative(base, target)
  const inside = rel !== '' && rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel)
  return inside && target === own
}

/**
 * Xoá thư mục profile theo kiểu "được cả hoặc không mất gì": đổi tên sang
 * <dir>.deleting rồi mới xoá. Xoá thẳng bằng rmSync mà gặp 1 file bị khoá thì các
 * file trước nó (Cookies, Login Data…) đã mất, dù báo lỗi và record DB còn nguyên.
 * Windows từ chối đổi tên thư mục khi bên trong có file đang mở → dữ liệu còn đủ.
 */
async function removeProfileDir(dir: string): Promise<void> {
  const trash = `${dir}.deleting`
  const removeTrash = (): void => rmSync(trash, { recursive: true, force: true })
  // Sót lại từ lần xoá trước bị ngắt giữa chừng.
  await retryOnLocked(removeTrash, 500)
  if (!existsSync(dir)) return
  await retryOnLocked(() => renameSync(dir, trash), 500)
  await retryOnLocked(removeTrash, 500)
}

export async function deleteProfile(idInput: unknown): Promise<void> {
  const id = checkId(idInput)

  const existing = profilesRepo.get(id)
  if (!existing) throw new AppError('PROFILE_NOT_FOUND')

  if (isProfileRunning(id)) {
    throw new AppError('PROFILE_IS_RUNNING')
  }

  if (!isOwnProfileDir(existing)) {
    // DB bị sửa tay / dữ liệu lạ: từ chối xoá thư mục không phải của profile này.
    // Không có mã lỗi riêng cho trường hợp này trong SPEC §9 + REVIEW,
    // dùng DIR_PERMISSION_DENIED (chi tiết ghi log ở main).
    log.error(
      '[profiles] Từ chối xoá profile có userDataDir không phải thư mục của nó:',
      existing.userDataDir
    )
    throw new AppError('DIR_PERMISSION_DENIED')
  }

  // Xoá thư mục trước, xoá DB sau khi thành công: xoá thư mục lỗi thì
  // record DB còn nguyên để người dùng thử lại.
  // EBUSY/EPERM (file đang bị khoá) → thử lại 3 lần cách 500ms (AGENTS 4b.5).
  try {
    await removeProfileDir(existing.userDataDir)
  } catch (err) {
    log.warn('[profiles] Xoá thư mục profile thất bại:', existing.userDataDir, err)
    if (isPermissionError(err)) throw new AppError('DIR_PERMISSION_DENIED')
    throw err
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
