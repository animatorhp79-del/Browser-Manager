/** Che phần tên, độ dài cố định để không lộ số ký tự: "••••••@gmail.com". */
export function maskEmail(email: string): string {
  return `••••••${email.slice(email.lastIndexOf('@'))}`
}
