import { promises as fs, type Dirent } from 'fs'
import { join } from 'path'
import type { DataSize } from '@shared/types'
import { getProfilesBaseDir } from '../utils/paths'
import * as log from '../utils/log'

// Thư mục 1 profile Chrome có thể có hàng chục nghìn file (S17):
// quét async bằng fs.promises, giới hạn ~16 thao tác song song, KHÔNG dùng
// hàm sync (treo cả app). Quá 30s → trả kết quả gần đúng kèm cờ approximate.
const CONCURRENCY = 16
const TIMEOUT_MS = 30_000

type Task = { kind: 'dir'; path: string } | { kind: 'file'; path: string }

async function computeProfilesSize(): Promise<DataSize> {
  const root = getProfilesBaseDir()
  const deadline = Date.now() + TIMEOUT_MS
  let bytes = 0
  let approximate = false

  const queue: Task[] = [{ kind: 'dir', path: root }]
  let active = 0
  const waiters: Array<() => void> = []
  const notify = (): void => {
    for (const resolve of waiters.splice(0)) resolve()
  }

  const handleDir = async (dir: string): Promise<void> => {
    let entries: Dirent[]
    try {
      entries = await fs.readdir(dir, { withFileTypes: true })
    } catch (err) {
      // Thư mục profiles chưa tồn tại (chưa tạo profile nào) → 0, không phải gần đúng.
      if (dir === root && (err as NodeJS.ErrnoException).code === 'ENOENT') return
      // EBUSY/EPERM/ENOENT (file/thư mục đang bị browser giữ hoặc vừa bị xoá): bỏ qua.
      approximate = true
      return
    }
    for (const entry of entries) {
      // Không theo symlink/junction: tránh vòng lặp và đếm trùng dữ liệu ngoài profiles.
      if (entry.isSymbolicLink()) continue
      const path = join(dir, entry.name)
      if (entry.isDirectory()) queue.push({ kind: 'dir', path })
      else if (entry.isFile()) queue.push({ kind: 'file', path })
    }
  }

  const handleFile = async (path: string): Promise<void> => {
    try {
      // lstat: không theo symlink (dù entry đã lọc, file có thể bị thay giữa chừng).
      const stat = await fs.lstat(path)
      if (stat.isFile()) bytes += stat.size
    } catch {
      // EBUSY/EPERM/ENOENT…: bỏ qua file này, kết quả coi như gần đúng.
      approximate = true
    }
  }

  const worker = async (): Promise<void> => {
    for (;;) {
      if (Date.now() >= deadline) {
        if (queue.length > 0 || active > 0) approximate = true
        queue.length = 0
        return
      }
      const task = queue.shift()
      if (task === undefined) {
        if (active === 0) return
        // Còn worker khác đang chạy, có thể sắp đẩy thêm việc: chờ được đánh thức.
        await new Promise<void>((resolve) => {
          waiters.push(resolve)
        })
        continue
      }
      active++
      try {
        if (task.kind === 'dir') await handleDir(task.path)
        else await handleFile(task.path)
      } finally {
        active--
        notify()
      }
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()))
  return { bytes, approximate }
}

// Mở Settings nhiều lần / đóng modal giữa chừng: dùng chung một lượt tính,
// không quét đĩa chồng nhau.
let inFlight: Promise<DataSize> | null = null

export function getProfilesDataSize(): Promise<DataSize> {
  if (inFlight) return inFlight
  inFlight = computeProfilesSize()
    .catch((err: unknown) => {
      log.warn('[data-size] Không tính được dung lượng profiles:', err)
      return { bytes: 0, approximate: true }
    })
    .finally(() => {
      inFlight = null
    })
  return inFlight
}
