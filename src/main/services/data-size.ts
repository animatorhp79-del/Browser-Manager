import { promises as fs, type Dirent } from 'fs'
import { join } from 'path'
import type { DataSize } from '@shared/types'
import { getProfilesBaseDir } from '../utils/paths'

// Thư mục 1 profile Chrome có thể có hàng chục nghìn file (S17):
// quét async bằng fs.promises, giới hạn ~16 thao tác song song, KHÔNG dùng
// hàm sync (treo cả app). Quá 30s → trả kết quả gần đúng kèm cờ approximate.
const CONCURRENCY = 16
const TIMEOUT_MS = 30_000

type Task = { kind: 'dir'; path: string } | { kind: 'file'; path: string }

async function computeProfilesSize(): Promise<DataSize> {
  const root = getProfilesBaseDir()
  let timedOut = false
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
      // Không đọc được cả thư mục gốc: báo lỗi, đừng trả "0 B" như thể không có dữ liệu.
      if (dir === root) throw err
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
      if (timedOut) return
      // pop (không shift): shift trên mảng hàng trăm nghìn phần tử phải dời cả mảng
      // mỗi lần lấy, quét không kịp 30s. Duyệt theo chiều sâu cũng giữ hàng đợi ngắn.
      const task = queue.pop()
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

  // Đua với đồng hồ thật: một thao tác đĩa bị treo (ổ mạng, ổ ngủ) không bao giờ
  // trả về thì worker cũng không tự kiểm tra giờ được.
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<void>((resolve) => {
    timer = setTimeout(() => {
      timedOut = true
      approximate = true
      resolve()
    }, TIMEOUT_MS)
  })
  try {
    await Promise.race([Promise.all(Array.from({ length: CONCURRENCY }, () => worker())), timeout])
  } finally {
    clearTimeout(timer)
    // Hết giờ hoặc lỗi: worker còn lại dừng, kể cả worker đang chờ việc.
    timedOut = true
    notify()
  }
  return { bytes, approximate }
}

// Mở Settings nhiều lần / đóng modal giữa chừng: dùng chung một lượt tính,
// không quét đĩa chồng nhau.
let inFlight: Promise<DataSize> | null = null

export function getProfilesDataSize(): Promise<DataSize> {
  if (inFlight) return inFlight
  inFlight = computeProfilesSize().finally(() => {
    inFlight = null
  })
  return inFlight
}
