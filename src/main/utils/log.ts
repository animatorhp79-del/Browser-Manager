import { appendFileSync, existsSync, mkdirSync, renameSync, statSync } from 'fs'
import { dirname } from 'path'
import { getLogPath } from './paths'

const MAX_LOG_BYTES = 5 * 1024 * 1024

function write(level: string, args: unknown[]): void {
  const line = `[${new Date().toISOString()}] [${level}] ${args
    .map((a) => (a instanceof Error ? (a.stack ?? a.message) : typeof a === 'string' ? a : JSON.stringify(a)))
    .join(' ')}\n`
  if (level === 'error') console.error(line.trimEnd())
  else if (level === 'warn') console.warn(line.trimEnd())
  else console.log(line.trimEnd())
  try {
    const path = getLogPath()
    mkdirSync(dirname(path), { recursive: true })
    if (existsSync(path) && statSync(path).size > MAX_LOG_BYTES) {
      renameSync(path, `${path}.1`)
    }
    appendFileSync(path, line, 'utf8')
  } catch {
    // Ghi log lỗi không được làm sập app.
  }
}

export function info(...args: unknown[]): void {
  write('info', args)
}

export function warn(...args: unknown[]): void {
  write('warn', args)
}

export function error(...args: unknown[]): void {
  write('error', args)
}
