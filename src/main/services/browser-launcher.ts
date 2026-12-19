import { spawn, type ChildProcess } from 'node:child_process'
import { existsSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { domainToASCII } from 'node:url'
import { AppError } from '@shared/errors'
import { validateLaunchOptions } from '@shared/validation'
import * as browsersRepo from '../db/repos/browsers.repo'
import * as profilesRepo from '../db/repos/profiles.repo'
import { errorCode, isPermissionError } from '../utils/fs'
import * as log from '../utils/log'
import { mergePreferences } from './prefs-manager'
import { getProxyWithSecret, type ProxyWithSecret } from './proxy-service'
import * as registry from './runtime-registry'

// Mở trình duyệt theo profile (S14, SPEC 6.3 đã sửa theo REVIEW D1/D5/D13/D14).
// CHƯA xử lý proxy có username/password (S16 local forwarder, không extension).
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
  userDataDir: string,
  incognito: boolean,
  proxy: ProxyWithSecret | null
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
  if (incognito) args.push('--incognito')
  if (proxy !== null) {
    args.push(
      `--proxy-server=${proxy.type}://${asciiHost(proxy.host)}:${proxy.port}`,
      '--proxy-bypass-list=<-loopback>',
      // REVIEW D13: chống lộ IP thật qua WebRTC khi dùng proxy.
      '--force-webrtc-ip-handling-policy=disable_non_proxied_udp'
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
function spawnBrowser(exePath: string, args: string[]): Promise<ChildProcess> {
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
    if (proxy !== null && proxy.username) {
      // TODO(S16): proxy có xác thực đi qua local forwarder (REVIEW D1), không extension.
      throw new AppError('PROXY_FORWARDER_FAILED', { reason: 'Chưa hỗ trợ (S16)' })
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

    const args = buildArgs(profile.userDataDir, opts.incognito, proxy)
    const child = await spawnBrowser(browser.exePath, args)
    const pid = child.pid as number
    const startedAt = Date.now()

    child.on('exit', (code, signal) => {
      const livedMs = Date.now() - startedAt
      if (livedMs < 2000) {
        // Child thoát gần như ngay: có thể browser đã chuyển giao cho instance
        // khác đang giữ user-data-dir này. S15 polling sẽ xác nhận chắc chắn.
        log.warn(
          `[launcher] Profile ${profile.id} (PID ${pid}) thoát sau ${livedMs}ms ` +
            `(code=${code}, signal=${signal}) — có thể đã chuyển giao cho instance khác, S15 polling sẽ xác nhận`
        )
      } else {
        log.info(`[launcher] Profile ${profile.id} (PID ${pid}) đã đóng (code=${code})`)
      }
      registry.detach(profile.id)
    })
    // Sau khi spawn thành công, lỗi muộn của child không được làm sập main.
    child.on('error', (err) => {
      log.warn(`[launcher] Lỗi process profile ${profile.id} (PID ${pid}):`, err)
      registry.detach(profile.id)
    })
    child.unref()

    registry.attach(profile.id, pid, child)
    profilesRepo.setLastLaunched(profile.id)
    log.info(
      `[launcher] Đã mở profile ${profile.id} bằng ${browser.displayName} PID ${pid}` +
        `${opts.incognito ? ' (ẩn danh)' : ''}${proxy ? ` qua proxy ${proxy.type}://${asciiHost(proxy.host)}:${proxy.port}` : ''}`
    )
    launchNotifier?.(profile.id, pid)
    return { pid }
  } finally {
    registry.endLaunch(opts.profileId)
  }
}
