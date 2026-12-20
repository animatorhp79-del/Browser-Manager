import { readFile, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { parseGoogleAccounts } from '@shared/google-accounts'
import { nativeProfileKey } from '@shared/native-profiles'
import type { GoogleAccounts } from '@shared/types'
import * as profilesRepo from '../db/repos/profiles.repo'
import { errorCode } from '../utils/fs'
import * as log from '../utils/log'
import { getNativeRootDirs } from '../utils/paths'
import { readBrowserNative } from './native-profile-service'
import { getPreferencesPath } from './prefs-manager'

// Email Google đang đăng nhập của từng profile Chrome (S22, REVIEW D21).
//
// ⚠ RIÊNG TƯ: chỉ ĐỌC file Preferences, chỉ lấy email để hiện lên màn hình. Không ghi vào DB,
// không ghi log (kể cả khi lỗi), không gửi ra mạng.
// Chỉ Chrome: trong Edge và Cốc Cốc các trường này là tài khoản Microsoft / Cốc Cốc, không phải Google.

interface CacheEntry {
  stamp: string
  emails: string[]
}

/** Chỉ đọc lại file khi nó đổi; giữ trong bộ nhớ, mất khi tắt app. */
const cache = new Map<string, CacheEntry>()
let lastFailed = 0

/** null = không đọc được (trình duyệt đang ghi…); chưa có file (chưa mở lần nào) → []. */
async function readAccounts(file: string): Promise<string[] | null> {
  try {
    const info = await stat(file)
    const stamp = `${info.mtimeMs}:${info.size}`
    const cached = cache.get(file)
    if (cached?.stamp === stamp) return cached.emails
    const emails = parseGoogleAccounts(await readFile(file, 'utf8'))
    cache.set(file, { stamp, emails })
    return emails
  } catch (err) {
    if (errorCode(err) === 'ENOENT') return []
    // Đang ghi dở thì dùng kết quả gần nhất, lượt sau đọc lại.
    return cache.get(file)?.emails ?? null
  }
}

export async function listGoogleAccounts(): Promise<GoogleAccounts> {
  const result: GoogleAccounts = { app: {}, native: {} }
  const jobs = profilesRepo.list({ browserId: 'chrome' }).map(async ({ id, userDataDir }) => {
    result.app[id] = await readAccounts(getPreferencesPath(userDataDir))
  })
  const root = getNativeRootDirs().chrome
  if (root !== undefined) {
    const { entries } = await readBrowserNative('chrome')
    for (const { dirName } of entries) {
      jobs.push(
        readAccounts(join(root, dirName, 'Preferences')).then((emails) => {
          result.native[nativeProfileKey('chrome', dirName)] = emails
        })
      )
    }
  }
  await Promise.all(jobs)

  const failed = [...Object.values(result.app), ...Object.values(result.native)].filter(
    (emails) => emails === null
  ).length
  if (failed !== lastFailed) {
    lastFailed = failed
    if (failed > 0) log.warn(`[accounts] Không đọc được tài khoản của ${failed} profile`)
  }
  return result
}
