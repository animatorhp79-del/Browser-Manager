import { create } from 'zustand'
import { EVENTS } from '@shared/ipc'
import type { GoogleAccounts } from '@shared/types'

interface AccountState {
  accounts: GoogleAccounts
  load: () => Promise<void>
}

const REFRESH_MS = 5000

let loadInFlight = false
let lastJson = ''

/** Email Google theo profile (S22). Chỉ nằm trong bộ nhớ, không lưu ở đâu. */
export const useAccountStore = create<AccountState>((set) => ({
  accounts: { app: {}, native: {} },

  load: async () => {
    if (loadInFlight) return
    loadInFlight = true
    try {
      const accounts = await window.api.profiles.googleAccounts()
      // Không đổi thì không set: tránh vẽ lại toàn bộ thẻ mỗi 5 giây.
      const json = JSON.stringify(accounts)
      if (json !== lastJson) {
        lastJson = json
        set({ accounts })
      }
    } catch (err) {
      // Thông tin phụ: lỗi thì giữ kết quả cũ, không làm phiền bằng toast.
      console.error('[accounts] Không đọc được tài khoản Google:', err)
    } finally {
      loadInFlight = false
    }
  }
}))

// Trình duyệt ghi file trễ vài giây sau khi đăng nhập/đăng xuất → khi đang nhìn app thì xem lại đều
// đặn. Main chỉ đọc lại file đã đổi nên mỗi lượt rất nhẹ.
const reload = (): void => void useAccountStore.getState().load()
window.addEventListener('focus', reload)
window.setInterval(() => {
  if (document.hasFocus()) reload()
}, REFRESH_MS)
window.api.on(EVENTS.profileStatusChanged, reload)
window.api.on(EVENTS.nativeStatusChanged, reload)
