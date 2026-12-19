import { useCallback, useEffect, useRef, useState } from 'react'
import { Plus } from 'lucide-react'
import type { Proxy } from '@shared/types'
import { cn } from '../../lib/cn'
import { STRINGS } from '../../lib/strings'
import { confirm } from '../../stores/useConfirmStore'
import { useProxyStore } from '../../stores/useProxyStore'
import { Button } from '../ui/Button'
import { FOCUS_RING } from '../ui/focusRing'
import { Modal } from '../ui/Modal'
import { ProxyBadge } from '../ui/ProxyBadge'
import { ProxyForm } from './ProxyForm'

/**
 * Modal quản lý proxy 2 cột (UI_SPEC 6.3, REVIEW B7: 720px, cột trái 240px).
 * Mở độc lập với useUIStore.modal nên chồng được lên ProfileModal; Esc chỉ
 * đóng modal này, dữ liệu ProfileModal phía dưới còn nguyên.
 */
export function ProxyManagerModal(): React.JSX.Element {
  const proxies = useProxyStore((state) => state.proxies)
  const selectedId = useProxyStore((state) => state.selectedId)
  const managerOpen = useProxyStore((state) => state.managerOpen)
  const managerOpenId = useProxyStore((state) => state.managerOpenId)
  const select = useProxyStore((state) => state.select)
  const closeManager = useProxyStore((state) => state.closeManager)
  const onCreated = useProxyStore((state) => state.onCreated)

  const dirtyRef = useRef(false)
  // Đang hỏi "bỏ thay đổi chưa lưu?" thì chặn bấm đúp xếp thêm hộp xác nhận (S18).
  const confirmingLeaveRef = useRef(false)
  // Tăng khi bấm "+ Thêm proxy mới" lúc đang ở form mới: mount lại form trống.
  const [newNonce, setNewNonce] = useState(0)

  useEffect(() => {
    if (managerOpen) dirtyRef.current = false
  }, [managerOpen, managerOpenId])

  const handleDirtyChange = useCallback((dirty: boolean) => {
    dirtyRef.current = dirty
  }, [])

  const selectedProxy = proxies.find((proxy) => proxy.id === selectedId) ?? null

  /** true = được rời form (không sửa dở, hoặc người dùng đồng ý bỏ thay đổi). */
  const confirmLeave = async (): Promise<boolean> => {
    if (!dirtyRef.current) return true
    if (confirmingLeaveRef.current) return false
    confirmingLeaveRef.current = true
    try {
      const ok = await confirm({
        title: STRINGS.proxy.discardTitle,
        message: STRINGS.proxy.discardMessage,
        confirmText: STRINGS.proxy.discardConfirm,
        danger: true
      })
      if (ok) dirtyRef.current = false
      return ok
    } finally {
      confirmingLeaveRef.current = false
    }
  }

  /** Esc / bấm nền / × / Đóng: sửa dở cũng phải hỏi, kẻo mất mật khẩu vừa nhập. */
  const requestClose = async (): Promise<void> => {
    if (await confirmLeave()) closeManager()
  }

  /** Chuyển proxy / sang form mới. */
  const requestSelect = async (id: string | null): Promise<void> => {
    if (id === selectedId && id !== null) return
    if (!(await confirmLeave())) return
    if (id === null) setNewNonce((nonce) => nonce + 1)
    select(id)
  }

  const handleSaved = (proxy: Proxy, created: boolean): void => {
    dirtyRef.current = false
    // Mở từ ProfileModal: tạo xong quay lại đó với proxy mới chọn sẵn.
    if (created && onCreated !== null) {
      const callback = onCreated
      closeManager()
      callback(proxy)
    }
  }

  const handleDeleted = (id: string): void => {
    dirtyRef.current = false
    const remaining = proxies.filter((proxy) => proxy.id !== id)
    if (remaining.length > 0) select(remaining[0].id)
    else {
      setNewNonce((nonce) => nonce + 1)
      select(null)
    }
  }

  return (
    <Modal
      open={managerOpen}
      onClose={() => void requestClose()}
      width={720}
      title={STRINGS.proxy.managerTitle}
      subtitle={STRINGS.proxy.savedCount(proxies.length)}
      data-testid="proxy-manager-modal"
      footer={
        <div className="flex w-full items-center justify-between">
          <Button
            variant="ghost"
            leftIcon={<Plus className="h-4 w-4" />}
            onClick={() => void requestSelect(null)}
          >
            {STRINGS.proxy.addNew}
          </Button>
          <Button variant="link" onClick={() => void requestClose()}>
            {STRINGS.proxy.close}
          </Button>
        </div>
      }
    >
      <div className="grid h-[380px] grid-cols-[240px_1fr] gap-4">
        <div className="overflow-y-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5">
          {proxies.length === 0 ? (
            <div className="flex h-full items-center justify-center p-4 text-center text-sm text-[var(--text-muted)]">
              {STRINGS.proxy.emptyList}
            </div>
          ) : (
            proxies.map((proxy) => (
              <button
                key={proxy.id}
                type="button"
                data-testid="proxy-list-item"
                data-proxy-id={proxy.id}
                aria-current={selectedId === proxy.id || undefined}
                onClick={() => void requestSelect(proxy.id)}
                className={cn(
                  'mb-0.5 flex w-full flex-col items-start gap-0.5 rounded-md px-2.5 py-2 text-left transition-colors duration-150',
                  FOCUS_RING,
                  selectedId === proxy.id ? 'bg-[var(--bg-active)]' : 'hover:bg-[var(--bg-hover)]'
                )}
              >
                <span className="flex w-full items-center gap-1.5">
                  {proxy.lastTest !== null && (
                    <span
                      title={
                        proxy.lastTest.ok ? STRINGS.proxy.lastTestOk : STRINGS.proxy.lastTestFail
                      }
                      className={cn(
                        'h-2 w-2 shrink-0 rounded-full',
                        proxy.lastTest.ok ? 'bg-[var(--success)]' : 'bg-[var(--danger)]'
                      )}
                    />
                  )}
                  <span className="min-w-0 flex-1 truncate text-base font-medium text-[var(--text-primary)]">
                    {proxy.name}
                  </span>
                  <ProxyBadge type={proxy.type} className="shrink-0" />
                </span>
                <span className="select-text font-mono text-xs text-[var(--text-muted)]">
                  {proxy.host}:{proxy.port}
                </span>
              </button>
            ))
          )}
        </div>

        <div className="overflow-y-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4">
          {managerOpen && (
            <ProxyForm
              key={`${managerOpenId}-${selectedId ?? `new-${newNonce}`}`}
              proxy={selectedProxy}
              onDirtyChange={handleDirtyChange}
              onSaved={handleSaved}
              onDeleted={handleDeleted}
            />
          )}
        </div>
      </div>
    </Modal>
  )
}
