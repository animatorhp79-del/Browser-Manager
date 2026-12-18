import { AppError } from './errors'
import type { CreateProfileInput, ProxyInput, UpdateProfileInput } from './types'

// Luật REVIEW C8. Hàm thuần, không phụ thuộc Electron — dùng cả main (nguồn sự thật) lẫn renderer.

function validateName(name: string): void {
  const trimmed = name.trim()
  if (trimmed.length < 1 || trimmed.length > 80) {
    throw new AppError('VALIDATION_ERROR', { field: 'name' })
  }
}

export function validateProfileInput(input: CreateProfileInput | UpdateProfileInput): void {
  if (input.name !== undefined) validateName(input.name)
  if (input.notes !== undefined && input.notes.length > 500) {
    throw new AppError('VALIDATION_ERROR', { field: 'notes' })
  }
}

export function validateProxyInput(input: ProxyInput): void {
  validateName(input.name)
  if (!input.host || /\s/.test(input.host)) {
    throw new AppError('VALIDATION_ERROR', { field: 'host' })
  }
  if (!Number.isInteger(input.port) || input.port < 1 || input.port > 65535) {
    throw new AppError('VALIDATION_ERROR', { field: 'port' })
  }
}
