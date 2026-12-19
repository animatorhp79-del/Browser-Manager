import { errorCode } from './fs'

/** Process còn sống không: kill(pid, 0) ném ESRCH khi đã chết, EPERM khi còn sống nhưng khác quyền. */
export function isPidAlive(pid: number): boolean {
  try {
    process.kill(pid, 0)
    return true
  } catch (err) {
    return errorCode(err) === 'EPERM'
  }
}
