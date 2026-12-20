// Đọc email Google đang đăng nhập từ nội dung file Preferences của Chrome (S22, REVIEW D21).
// Hàm thuần. CHỈ lấy email: không trả tên, ảnh, mã tài khoản hay trường nào khác.
//
// Nguồn (đo trên Chrome thật):
// - gaia_cookie.last_list_accounts_binary_data: danh sách tài khoản Google trên web, base64 của
//   protobuf {1: Account{3: email, 14: đã đăng xuất}}.
// - account_info[].email: tài khoản đăng nhập vào chính trình duyệt.

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

type ProtoField = [field: number, value: number | Buffer]

/** Đọc các trường của 1 message protobuf; dữ liệu cụt/lạ → ném lỗi. */
function readProto(data: Buffer): ProtoField[] {
  const fields: ProtoField[] = []
  let at = 0
  const varint = (): number => {
    let value = 0
    for (let scale = 1; ; scale *= 128) {
      if (at >= data.length || scale > 2 ** 63) throw new Error('protobuf hỏng')
      const byte = data[at++]
      value += (byte & 127) * scale
      if (byte < 128) return value
    }
  }
  while (at < data.length) {
    const tag = varint()
    const field = Math.floor(tag / 8)
    const type = tag % 8
    if (type === 0) {
      fields.push([field, varint()])
      continue
    }
    const size = type === 2 ? varint() : type === 1 ? 8 : type === 5 ? 4 : -1
    if (size < 0 || at + size > data.length) throw new Error('protobuf hỏng')
    if (type === 2) fields.push([field, data.subarray(at, at + size)])
    at += size
  }
  return fields
}

function parseWebAccounts(encoded: unknown): { email: string; signedOut: boolean }[] {
  if (typeof encoded !== 'string' || encoded === '') return []
  try {
    return readProto(Buffer.from(encoded, 'base64')).flatMap(([field, value]) => {
      if (field !== 1 || typeof value === 'number') return []
      const account = new Map(readProto(value))
      const email = account.get(3)
      if (!Buffer.isBuffer(email)) return []
      return [{ email: email.toString('utf8'), signedOut: account.get(14) === 1 }]
    })
  } catch {
    // Trình duyệt đổi định dạng: vẫn còn account_info.
    return []
  }
}

/** Email Google đang đăng nhập, không trùng. JSON hỏng → ném lỗi. */
export function parseGoogleAccounts(text: string): string[] {
  const root: unknown = JSON.parse(text)
  if (!isRecord(root)) throw new Error('Preferences: gốc không phải object')
  const web = parseWebAccounts(
    isRecord(root.gaia_cookie) ? root.gaia_cookie.last_list_accounts_binary_data : undefined
  )
  const signedOut = new Set(web.filter((a) => a.signedOut).map((a) => a.email.toLowerCase()))
  const browser = (Array.isArray(root.account_info) ? root.account_info : []).map(
    (item: unknown) => (isRecord(item) ? item.email : undefined)
  )

  const emails = new Map<string, string>()
  for (const email of [...web.map((a) => a.email), ...browser]) {
    if (typeof email !== 'string' || !/^[^\s@]{1,64}@[^\s@]{1,190}$/.test(email)) continue
    const key = email.toLowerCase()
    if (!signedOut.has(key) && !emails.has(key)) emails.set(key, email)
  }
  return [...emails.values()]
}
