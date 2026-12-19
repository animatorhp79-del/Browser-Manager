import type { ChildProcess } from 'node:child_process'
import { EventEmitter } from 'node:events'
import type { ProfileStatus } from '@shared/types'
import { setIsProfileRunning } from './profile-service'

// Nguồn sự thật tạm thời cho trạng thái chạy (S14): chỉ biết profile do chính
// app này mở và còn giữ child process. S15 mở rộng bằng polling process hệ
// thống (nhận diện cả instance mở ngoài app / chuyển giao instance).

export interface RuntimeEntry {
  profileId: string
  pid: number
  startedAt: string
  child?: ChildProcess
}

export interface RuntimeChanged {
  profileId: string
  running: boolean
  pid: number | null
}

const entries = new Map<string, RuntimeEntry>()
// Profile đang trong quá trình mở (chưa spawn xong): chặn bấm Mở 2 lần liên
// tiếp và chặn xoá profile trong lúc đang mở.
const launching = new Set<string>()

const emitter = new EventEmitter()

export function onRuntimeChanged(listener: (change: RuntimeChanged) => void): void {
  emitter.on('changed', listener)
}

function emitChanged(change: RuntimeChanged): void {
  emitter.emit('changed', change)
}

/**
 * Đánh dấu "đang mở" ngay đầu launchProfile (trước mọi await).
 * Trả false nếu profile đang chạy hoặc đang mở dở → PROFILE_ALREADY_RUNNING.
 */
export function beginLaunch(profileId: string): boolean {
  if (entries.has(profileId) || launching.has(profileId)) return false
  launching.add(profileId)
  return true
}

export function endLaunch(profileId: string): void {
  launching.delete(profileId)
}

export function attach(profileId: string, pid: number, child?: ChildProcess): RuntimeEntry {
  const entry: RuntimeEntry = {
    profileId,
    pid,
    startedAt: new Date().toISOString(),
    child
  }
  entries.set(profileId, entry)
  emitChanged({ profileId, running: true, pid })
  return entry
}

export function detach(profileId: string): void {
  if (!entries.delete(profileId)) return
  emitChanged({ profileId, running: false, pid: null })
}

/** Đang chạy thật hoặc đang mở dở — dùng để chặn mở trùng và chặn xoá. */
export function isRunning(profileId: string): boolean {
  return entries.has(profileId) || launching.has(profileId)
}

export function get(profileId: string): RuntimeEntry | null {
  return entries.get(profileId) ?? null
}

export function all(): RuntimeEntry[] {
  return [...entries.values()]
}

/** Trạng thái cho renderer (profiles:statuses): chỉ profile đang chạy. */
export function statuses(): Record<string, ProfileStatus> {
  const result: Record<string, ProfileStatus> = {}
  for (const entry of entries.values()) {
    result[entry.profileId] = { profileId: entry.profileId, running: true, pid: entry.pid }
  }
  return result
}

// profile-service hỏi qua hàm đăng ký này để chặn xoá profile đang mở
// (thay hàm mặc định luôn false của S09).
setIsProfileRunning(isRunning)
