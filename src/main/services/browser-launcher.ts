import { spawn, type ChildProcess } from 'node:child_process'
import { existsSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { domainToASCII } from 'node:url'
import { AppError } from '@shared/errors'
import { FORWARDER_SWITCH } from '@shared/process-scan'
import { privateSwitch } from '@shared/private-switch'
import type { BrowserId } from '@shared/types'
import { validateLaunchOptions } from '@shared/validation'
import * as browsersRepo from '../db/repos/browsers.repo'
import * as profilesRepo from '../db/repos/profiles.repo'
import { errorCode, isPermissionError } from '../utils/fs'
import * as log from '../utils/log'
import { isPidAlive } from '../utils/process'
import { mergePreferences } from './prefs-manager'
import { clearProxyLost, scanNow } from './process-monitor'
import { startForwarder, stopForwarder } from './proxy-forwarder'
import { normalizePathKey } from './process-scanner'
import { getProxyWithSecret, type ProxyWithSecret } from './proxy-service'
import * as registry from './runtime-registry'

// Mở trình duyệt theo profile (S14, SPEC 6.3 đã sửa theo REVIEW D1/D5/D13/D14).
// Proxy có username/password đi qua local forwarder (S16, không extension).
// Chỉ ghi Preferences khi profile KHÔNG chạy (registry + lockfile kiểm trước).

/** Báo cho IPC gửi event profile:launched (kiểm isDestroyed ở tầng IPC). */
let launchNotifier: ((profileId: string, pid: number) => void) | null = null

export function setLaunchNotifier(fn: (profileId: string, pid: number) => void): void {
  launchNotifier = fn
}

/** Host có dấu → punycode trước khi ghép --proxy-server (ghi chú S12). IPv6 giữ ngoặc vuông. */
function asciiHost(host: string): string {
  if (host.startsWith('[')) return host
  return domainToASCII(host) || host
}

function buildArgs(
  browserId: BrowserId,
  userDataDir: string,
  incognito: boolean,
  /** Giá trị --proxy-server (proxy thẳng hoặc 127.0.0.1:<forwarder>), null = không proxy. */
  proxyServer: string | null
): string[] {
  // KHÔNG tự thêm dấu nháy quanh đường dẫn: Node tự quote khi có dấu cách,
  // thêm tay sẽ thành ""C:\..."" và S15 không nhận diện được (AGENTS 4b.6).
  const args = [
    `--user-data-dir=${userDataDir}`,
    '--profile-directory=Default',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-features=ChromeWhatsNewUI'
  ]
  if (incognito) args.push(privateSwitch(browserId))
  if (proxyServer !== null) {
    args.push(
      `--proxy-server=${proxyServer}`,
      '--proxy-bypass-list=<-loopback>',
      // REVIEW D13: chống lộ IP thật qua WebRTC khi dùng proxy. Tên có tiền tố
      // --force- bị Chrome/Edge/Cốc Cốc bỏ qua (đo ở S20).
      '--webrtc-ip-handling-policy=disable_non_proxied_udp'
    )
  }
  return args
}

/**
 * Môi trường cho trình duyệt: bỏ __COMPAT_LAYER (Windows gắn vào app đang chạy qua lớp tương
 * thích, process con thừa kế). Edge thấy biến này thì tự mở lại thành process KHÁC và process
 * ta giữ thoát ngay → app tưởng profile đã đóng trong khi cửa sổ vẫn mở.
 */
function browserEnv(): NodeJS.ProcessEnv {
  return Object.fromEntries(
    Object.entries(process.env).filter(([key]) => key.toUpperCase() !== '__COMPAT_LAYER')
  )
}

/** Spawn và chờ sự kiện 'spawn'/'error' để biết chắc process đã lên hay lỗi ngay. */
export function spawnBrowser(exePath: string, args: string[]): Promise<ChildProcess> {
  return new Promise((resolve, reject) => {
    const child = spawn(exePath, args, {
      detached: true,
      stdio: 'ignore',
      windowsHide: false,
      env: browserEnv()
    })
    child.once('error', (err) => {
      reject(new AppError('SPAWN_FAILED', { err: err.message }))
    })
    child.once('spawn', () => {
      if (child.pid === undefined) {
        reject(new AppError('SPAWN_FAILED', { err: 'Không lấy được PID của trình duyệt' }))
        return
      }
      resolve(child)
    })
  })
}

export async function launchProfile(optsInput: unknown): Promise<{ pid: number }> {
  const opts = validateLaunchOptions(optsInput)

  // Đánh dấu "đang mở" ngay đầu hàm, trước mọi await: lần gọi thứ 2 trong lúc
  // đang mở → PROFILE_ALREADY_RUNNING, không mở 2 cửa sổ.
  if (!registry.beginLaunch(opts.profileId)) {
    throw new AppError('PROFILE_ALREADY_RUNNING')
  }
  try {
    const profile = profilesRepo.get(opts.profileId)
    if (!profile) throw new AppError('PROFILE_NOT_FOUND')

    const browser = browsersRepo.get(profile.browserId)
    if (!browser || !browser.installed || !browser.exePath || !existsSync(browser.exePath)) {
      throw new AppError('BROWSER_NOT_INSTALLED', {
        name: browser?.displayName ?? profile.browserId
      })
    }

    // Proxy: đã bị xoá khỏi DB → mở không proxy + log warn (không chặn mở).
    let proxy: ProxyWithSecret | null = null
    if (profile.proxyId !== null) {
      try {
        proxy = getProxyWithSecret(profile.proxyId)
      } catch (err) {
        if (err instanceof AppError && err.code === 'PROXY_NOT_FOUND') {
          log.warn(`[launcher] Profile ${profile.id} trỏ tới proxy đã bị xoá, mở không proxy`)
          proxy = null
        } else {
          throw err
        }
      }
    }
    // Proxy có xác thực: kiểm tra giải mã được mật khẩu TRƯỚC khi đụng
    // Preferences/spawn. hasPassword mà password null = không giải mã được
    // (DB copy từ máy khác…); không có mật khẩu thì password rỗng là bình thường.
    const proxyNeedsAuth = proxy !== null && Boolean(proxy.username)
    if (proxy !== null && proxy.username && proxy.hasPassword && proxy.password === null) {
      throw new AppError('PROXY_FORWARDER_FAILED', {
        reason: 'Không giải mã được mật khẩu, hãy nhập lại mật khẩu proxy'
      })
    }

    // Xoá lockfile sót TRƯỚC khi ghi Preferences: EBUSY/EPERM nghĩa là profile
    // thật sự đang chạy ngoài tầm theo dõi → không ghi Preferences, báo đang mở.
    try {
      rmSync(join(profile.userDataDir, 'lockfile'), { force: true })
    } catch (err) {
      const code = errorCode(err)
      if (code === 'EBUSY' || code === 'EPERM' || code === 'EACCES') {
        throw new AppError('PROFILE_ALREADY_RUNNING')
      }
      throw err
    }

    // Một lần mergePreferences: geolocation theo D5 (chặn = 2, không chặn =
    // xoá key, KHÔNG ghi 0) + exit_type/exited_cleanly theo D14 để không hiện
    // hộp "Khôi phục trang" sau khi bị đóng cưỡng bức.
    try {
      await mergePreferences(profile.userDataDir, {
        profile: {
          exit_type: 'Normal',
          exited_cleanly: true,
          default_content_setting_values: {
            geolocation: opts.blockLocation ? 2 : undefined
          }
        }
      })
    } catch (err) {
      // File bị khoá / thiếu quyền (đã thử lại 3 lần): báo đúng nguyên nhân thay vì UNKNOWN.
      if (isPermissionError(err)) throw new AppError('DIR_PERMISSION_DENIED')
      throw err
    }

    // Proxy có xác thực → local forwarder (REVIEW D1): browser nối vào
    // 127.0.0.1:<port> không auth, forwarder chuyển lên upstream có user/pass.
    // Proxy không auth truyền thẳng như S14.
    let proxyServer: string | null = null
    let forwarderStarted = false
    if (proxy !== null && proxyNeedsAuth) {
      const { port } = await startForwarder(profile.id, {
        type: proxy.type,
        host: proxy.host,
        port: proxy.port,
        username: proxy.username as string,
        password: proxy.password ?? ''
      })
      forwarderStarted = true
      proxyServer = `http://127.0.0.1:${port}`
      // Mở lại thành công qua forwarder mới: hết trạng thái mất proxy (C6).
      clearProxyLost(profile.id)
    } else if (proxy !== null) {
      proxyServer = `${proxy.type}://${asciiHost(proxy.host)}:${proxy.port}`
    }

    const args = buildArgs(profile.browserId, profile.userDataDir, opts.incognito, proxyServer)
    // Để lần mở app sau biết browser này đang trỏ vào forwarder đã mất (C6).
    if (forwarderStarted) args.push(FORWARDER_SWITCH)
    let child: ChildProcess
    try {
      child = await spawnBrowser(browser.exePath, args)
    } catch (err) {
      // Spawn lỗi → đóng forwarder vừa mở, không để port sót (rollback).
      if (forwarderStarted) await stopForwarder(profile.id)
      throw err
    }
    const pid = child.pid as number
    const startedAt = Date.now()

    child.on('exit', (code, signal) => {
      const livedMs = Date.now() - startedAt
      if (livedMs < 2000) {
        // Child thoát gần như ngay: có thể browser đã chuyển giao cho instance
        // khác đang giữ user-data-dir này. Monitor quét ngay để xác nhận,
        // không detach vội (tránh báo đã đóng trong khi cửa sổ vẫn mở).
        log.warn(
          `[launcher] Profile ${profile.id} (PID ${pid}) thoát sau ${livedMs}ms ` +
            `(code=${code}, signal=${signal}) — có thể đã chuyển giao cho instance khác, monitor sẽ quét xác nhận`
        )
      } else {
        log.info(`[launcher] Profile ${profile.id} (PID ${pid}) đã đóng (code=${code})`)
      }
      registry.notifyChildExit(profile.id, pid)
    })
    // Sau khi spawn thành công, lỗi muộn của child không được làm sập main.
    child.on('error', (err) => {
      log.warn(`[launcher] Lỗi process profile ${profile.id} (PID ${pid}):`, err)
      registry.notifyChildExit(profile.id, pid)
    })
    child.unref()

    registry.attach(profile.id, pid, child)
    profilesRepo.setLastLaunched(profile.id)
    log.info(
      `[launcher] Đã mở profile ${profile.id} bằng ${browser.displayName} PID ${pid}` +
        `${opts.incognito ? ' (ẩn danh)' : ''}${
          proxy
            ? proxyNeedsAuth
              ? ` qua forwarder ${proxyServer} → ${proxy.type}://***@${asciiHost(proxy.host)}:${proxy.port}`
              : ` qua proxy ${proxyServer}`
            : ''
        }`
    )
    launchNotifier?.(profile.id, pid)
    return { pid }
  } finally {
    registry.endLaunch(opts.profileId)
  }
}

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

/** Chạy taskkill, chờ xong, không parse output (output bị dịch theo ngôn ngữ Windows). */
function runTaskkill(args: string[]): Promise<number | null> {
  return new Promise((resolvePromise) => {
    const child = spawn('taskkill', args, { windowsHide: true, stdio: 'ignore', timeout: 5000 })
    child.on('error', () => resolvePromise(null))
    child.on('close', (code) => resolvePromise(code))
  })
}

/**
 * Đóng profile êm (S15, REVIEW D4): taskkill /PID (KHÔNG /T, không /F — gửi
 * WM_CLOSE), 2,5s còn sống gửi lại 1 lần, poll tối đa 5s, còn thì /T /F.
 * Không chạy → im lặng thành công. Không đóng được → PROFILE_CLOSE_FAILED, giữ trạng thái đang mở.
 * Gọi lại trong lúc đang đóng → chờ chung lần đang chạy.
 */
export function closeProfile(idInput: unknown): Promise<void> {
  if (typeof idInput !== 'string') return doCloseProfile(idInput)
  const current = closing.get(idInput)
  if (current) return current
  const promise = doCloseProfile(idInput).finally(() => closing.delete(idInput))
  closing.set(idInput, promise)
  return promise
}

const closing = new Map<string, Promise<void>>()

async function doCloseProfile(idInput: unknown): Promise<void> {
  if (typeof idInput !== 'string' || idInput.length === 0) {
    throw new AppError('VALIDATION_ERROR', { field: 'id' })
  }
  const profile = profilesRepo.get(idInput)
  if (!profile) throw new AppError('PROFILE_NOT_FOUND')

  // Registry chưa biết (profile mồ côi chưa kịp quét) → quét ngay 1 lượt.
  if (!registry.get(profile.id)) await scanNow()
  const entry = registry.get(profile.id)
  if (!entry) return // Không chạy: im lặng thành công.

  // Process do chính app spawn: app còn giữ handle nên Windows không tái sử dụng PID → đóng luôn.
  // Còn lại (profile mồ côi, browser tự chuyển process): quét lại để chắc PID vẫn là browser của
  // đúng user-data-dir này. Quét hỏng thì không biết chắc → báo lỗi, không kill và không báo đã đóng.
  if (entry.child?.pid !== entry.pid || !isPidAlive(entry.pid)) {
    const found = await scanNow()
    if (found === null && isPidAlive(entry.pid)) throw new AppError('PROFILE_CLOSE_FAILED')
    const key = normalizePathKey(profile.userDataDir)
    const proc = found?.find((p) => normalizePathKey(p.userDataDir) === key && isPidAlive(p.pid))
    if (!proc) {
      log.info(`[launcher] Đóng profile ${profile.id}: browser đã tắt từ trước, không kill`)
      registry.detach(profile.id)
      return
    }
    entry.pid = proc.pid
  }
  const pid = entry.pid

  const startedAt = Date.now()
  const gentleCode = await runTaskkill(['/PID', String(pid)])
  log.info(`[launcher] Đóng êm profile ${profile.id} (PID ${pid}): taskkill trả ${gentleCode}`)
  let resent = false
  while (Date.now() - startedAt < 5000) {
    if (!isPidAlive(pid)) break
    if (!resent && Date.now() - startedAt >= 2500) {
      // Thỉnh thoảng lệnh đóng đầu trả 0 nhưng browser không đóng (đo ở S14).
      resent = true
      log.info(
        `[launcher] Profile ${profile.id} (PID ${pid}) còn sống sau 2,5s — gửi lại lệnh đóng êm`
      )
      const resendCode = await runTaskkill(['/PID', String(pid)])
      log.info(`[launcher] Gửi lại đóng êm profile ${profile.id}: taskkill trả ${resendCode}`)
    }
    await sleep(250)
  }

  if (isPidAlive(pid)) {
    log.warn(
      `[launcher] Profile ${profile.id} (PID ${pid}) không đóng êm sau 5s — đóng cưỡng bức /T /F`
    )
    await runTaskkill(['/PID', String(pid), '/T', '/F'])
    const forceStartedAt = Date.now()
    while (isPidAlive(pid) && Date.now() - forceStartedAt < 3000) {
      await sleep(250)
    }
  }

  if (isPidAlive(pid)) {
    log.error(`[launcher] Profile ${profile.id} (PID ${pid}) vẫn còn sống sau đóng cưỡng bức`)
    throw new AppError('PROFILE_CLOSE_FAILED')
  }
  log.info(`[launcher] Đã đóng profile ${profile.id} (PID ${pid}) sau ${Date.now() - startedAt}ms`)
  registry.detach(profile.id)
}
