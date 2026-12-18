// ============================================================================
// Browser Profile Manager — Complete Interactive Implementation
// Dependencies: react, framer-motion, lucide-react, tailwindcss
// ============================================================================

import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Plus, Search, Play, Settings, Trash2, Globe, FileText, X,
  Check, AlertTriangle, MapPin, Ghost, Minus, Square,
  Zap, RotateCw, Layers, Sun, Moon, Square as SquareIcon,
} from 'lucide-react';

// ============================================================================
// 1. DESIGN TOKENS (Dark default + Light override via data-theme="light")
// ============================================================================

const TOKENS = `
  :root {
    /* ── Surface hierarchy ──────────────────────────────── */
    --bg-base:        #0B0D12;
    --bg-elevated:    #131722;
    --bg-surface:     #1A1F2E;
    --bg-hover:       #232A3D;
    --bg-active:      #2A3149;

    /* ── Borders ────────────────────────────────────────── */
    --border-subtle:  #1E2434;
    --border-default: #2A3149;
    --border-strong:  #3B4563;

    /* ── Text ───────────────────────────────────────────── */
    --text-primary:   #F1F5F9;
    --text-secondary: #A0AEC0;
    --text-muted:     #64748B;
    --text-disabled:  #475569;

    /* ── Accent (Indigo → Violet) ───────────────────────── */
    --accent-from:    #6366F1;
    --accent-to:      #8B5CF6;
    --accent-solid:   #7C6BF5;
    --accent-hover:   #8B7FF8;
    --accent-soft:    rgba(124, 107, 245, 0.15);

    /* ── Semantic ───────────────────────────────────────── */
    --success:        #10B981;
    --success-soft:   rgba(16, 185, 129, 0.15);
    --warning:        #F59E0B;
    --warning-soft:   rgba(245, 158, 11, 0.15);
    --danger:         #EF4444;
    --danger-soft:    rgba(239, 68, 68, 0.15);
    --info:           #3B82F6;
    --info-soft:      rgba(59, 130, 246, 0.15);

    /* ── Browser brand ──────────────────────────────────── */
    --chrome:         #4285F4;
    --edge:           #00A4EF;
    --coccoc:         #E9532B;

    /* ── Shadow ─────────────────────────────────────────── */
    --shadow-sm:      0 1px 2px rgba(0, 0, 0, 0.4);
    --shadow-md:      0 4px 12px rgba(0, 0, 0, 0.5);
    --shadow-lg:      0 12px 32px rgba(0, 0, 0, 0.6);
    --shadow-glow:    0 0 0 3px rgba(124, 107, 245, 0.25);

    /* ── Radius ─────────────────────────────────────────── */
    --r-sm:   6px;
    --r-md:   10px;
    --r-lg:   14px;
    --r-xl:   20px;
    --r-full: 9999px;
  }

  [data-theme="light"] {
    --bg-base:        #F7F8FB;
    --bg-elevated:    #FFFFFF;
    --bg-surface:     #F1F3F9;
    --bg-hover:       #E8EBF5;
    --bg-active:      #DFE3F0;

    --border-subtle:  #E5E8F0;
    --border-default: #D8DCE8;
    --border-strong:  #B8BED4;

    --text-primary:   #0F172A;
    --text-secondary: #475569;
    --text-muted:     #94A3B8;
    --text-disabled:  #CBD5E1;

    --shadow-sm:      0 1px 2px rgba(15, 23, 42, 0.06);
    --shadow-md:      0 4px 12px rgba(15, 23, 42, 0.08);
    --shadow-lg:      0 12px 32px rgba(15, 23, 42, 0.12);
  }

  * {
    font-family: 'Inter', 'Segoe UI', system-ui, -apple-system, sans-serif;
    box-sizing: border-box;
  }

  body {
    margin: 0;
    background: var(--bg-base);
    color: var(--text-primary);
    -webkit-font-smoothing: antialiased;
  }

  .font-mono {
    font-family: 'JetBrains Mono', 'Cascadia Code', 'Consolas', monospace;
  }

  ::-webkit-scrollbar {
    width: 8px;
    height: 8px;
  }
  ::-webkit-scrollbar-track {
    background: transparent;
  }
  ::-webkit-scrollbar-thumb {
    background: var(--border-default);
    border-radius: 4px;
  }
  ::-webkit-scrollbar-thumb:hover {
    background: var(--border-strong);
  }

  @keyframes ping-slow {
    75%, 100% {
      transform: scale(2.2);
      opacity: 0;
    }
  }
`;

// ============================================================================
// 2. INITIAL SAMPLE DATA
// ============================================================================

const INITIAL_PROXIES = [
  { id: 'px1', name: 'US East', type: 'socks5', host: '103.45.12.88', port: 8080, username: '', password: '' },
  { id: 'px2', name: 'VN Local', type: 'http', host: '113.171.5.22', port: 3128, username: '', password: '' },
  { id: 'px3', name: 'SG Premium', type: 'socks5', host: '45.117.99.10', port: 1080, username: '', password: '' },
  { id: 'px4', name: 'DE Datacenter', type: 'https', host: '185.220.101.5', port: 8443, username: '', password: '' },
];

const INITIAL_PROFILES = [
  {
    id: 'p1',
    name: 'Marketing FB #1',
    browserId: 'chrome',
    proxyId: 'px1',
    notes: 'Tài khoản chạy ads chính. Đăng nhập FB Business.',
    incognitoDefault: true,
    blockLocationDefault: true,
  },
  {
    id: 'p2',
    name: 'Shopee Seller VN',
    browserId: 'edge',
    proxyId: 'px2',
    notes: 'Quản lý gian hàng Shopee. Cần IP Việt Nam.',
    incognitoDefault: false,
    blockLocationDefault: true,
  },
  {
    id: 'p3',
    name: 'TikTok Ads US',
    browserId: 'chrome',
    proxyId: 'px3',
    notes: 'Chạy camp TikTok US.',
    incognitoDefault: true,
    blockLocationDefault: true,
  },
  {
    id: 'p4',
    name: 'Amazon Seller DE',
    browserId: 'coccoc',
    proxyId: 'px4',
    notes: 'Seller Central DE.',
    incognitoDefault: false,
    blockLocationDefault: false,
  },
  {
    id: 'p5',
    name: 'Gmail Backup',
    browserId: 'edge',
    proxyId: 'px1',
    notes: 'Email dự phòng.',
    incognitoDefault: false,
    blockLocationDefault: false,
  },
  {
    id: 'p6',
    name: 'Dev Testing',
    browserId: 'chrome',
    proxyId: '',
    notes: 'Không proxy. Test local.',
    incognitoDefault: false,
    blockLocationDefault: false,
  },
];

const BROWSER_DEFS = [
  { id: 'chrome', name: 'Chrome', installed: true },
  { id: 'edge', name: 'Edge', installed: true },
  { id: 'coccoc', name: 'Cốc Cốc', installed: false },
];

const browserLabel = (id) =>
  id === 'chrome' ? 'Chrome' : id === 'edge' ? 'Edge' : 'Cốc Cốc';

// ============================================================================
// 3. BROWSER ICONS (Inline SVG)
// ============================================================================

function BrowserIcon({ id, size = 24 }) {
  if (id === 'chrome') {
    return (
      <svg width={size} height={size} viewBox="0 0 48 48" aria-label="Chrome">
        <path fill="#fff" d="M24 5a19 19 0 1 0 0 38 19 19 0 0 0 0-38z" />
        <path fill="#EA4335" d="M24 5a19 19 0 0 1 16.46 9.5H24c-2.5 0-4.9 1.3-6.4 3.4L9.13 5.5A19 19 0 0 1 24 5z" />
        <path fill="#FBBC05" d="M9.13 5.5L17.6 18a7.6 7.6 0 0 0-1.1 6L10.4 43.5A19 19 0 0 1 5 24c0-7 1.6-13.2 4.13-18.5z" />
        <path fill="#34A853" d="M10.4 43.5l6.1-10.7c1.4.8 3 1.2 5.5 1.2h16.46A19 19 0 0 1 24 43c-5 0-9.6-2-13.6-5.5z" />
        <circle cx="24" cy="24" r="8" fill="#4285F4" />
        <circle cx="24" cy="24" r="4" fill="#1A73E8" />
      </svg>
    );
  }
  if (id === 'edge') {
    return (
      <svg width={size} height={size} viewBox="0 0 48 48" aria-label="Edge">
        <defs>
          <linearGradient id="edg1" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#0078D4" />
            <stop offset="1" stopColor="#00BCF2" />
          </linearGradient>
        </defs>
        <circle cx="24" cy="24" r="19" fill="url(#edg1)" />
        <path
          d="M24 13c-6 0-11 5-11 11a11 11 0 0 0 11 11 11 11 0 0 0 11-11c0-2-1.5-3.5-3.5-3.5S28 22 28 24a4 4 0 1 1-8 0c0-3.5 2-6.5 4.5-7.5C27 15.5 32 19 33.5 24 32 17.5 28.5 13 24 13z"
          fill="#fff"
          opacity=".9"
        />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-label="Cốc Cốc">
      <circle cx="24" cy="24" r="19" fill="#E9532B" />
      <path
        d="M32 18a9 9 0 1 0 0 12"
        stroke="#fff"
        strokeWidth="4"
        fill="none"
        strokeLinecap="round"
      />
    </svg>
  );
}

// ============================================================================
// 4. MAIN APP
// ============================================================================

export default function App() {
  // Inject CSS Design Tokens
  useEffect(() => {
    const s = document.createElement('style');
    s.textContent = TOKENS;
    document.head.appendChild(s);
    return () => {
      document.head.removeChild(s);
    };
  }, []);

  // Theme state (Dark default, Light override via data-theme="light")
  const [theme, setTheme] = useState('dark');
  useEffect(() => {
    if (theme === 'light') {
      document.documentElement.setAttribute('data-theme', 'light');
    } else {
      document.documentElement.removeAttribute('data-theme');
    }
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      pushToast({
        type: 'info',
        title: `Đã chuyển sang giao diện ${next === 'dark' ? 'Tối' : 'Sáng'}`,
      });
      return next;
    });
  };

  // Core data state
  const [profiles, setProfiles] = useState(INITIAL_PROFILES);
  const [proxies, setProxies] = useState(INITIAL_PROXIES);
  const [runningIds, setRunningIds] = useState(() => new Set(['p1', 'p3']));

  // Filter state
  const [activeBrowser, setActiveBrowser] = useState(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  // Modal state
  const [launchTarget, setLaunchTarget] = useState(null);
  const [editTarget, setEditTarget] = useState(null); // null | 'new' | profile
  const [showProxy, setShowProxy] = useState(false);

  // Toast state
  const [toasts, setToasts] = useState([]);

  const pushToast = (t) => {
    const id = Math.random().toString(36).slice(2);
    setToasts((prev) => [...prev, { ...t, id }]);
    if (t.type !== 'error') {
      setTimeout(
        () => setToasts((prev) => prev.filter((x) => x.id !== id)),
        t.type === 'warning' ? 6000 : 4000
      );
    }
  };

  // Close modals on Escape key
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setLaunchTarget(null);
        setEditTarget(null);
        setShowProxy(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Derived browser counts
  const browserCounts = useMemo(() => {
    const counts = { chrome: 0, edge: 0, coccoc: 0 };
    profiles.forEach((p) => {
      if (counts[p.browserId] !== undefined) counts[p.browserId]++;
    });
    return counts;
  }, [profiles]);

  // Proxy lookup map
  const proxyMap = useMemo(() => {
    const map = {};
    proxies.forEach((px) => {
      map[px.id] = px;
    });
    return map;
  }, [proxies]);

  // Filtered profiles
  const filteredProfiles = useMemo(() => {
    return profiles.filter((p) => {
      if (activeBrowser && p.browserId !== activeBrowser) return false;
      if (statusFilter === 'running' && !runningIds.has(p.id)) return false;
      if (statusFilter === 'closed' && runningIds.has(p.id)) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const matchName = p.name.toLowerCase().includes(q);
        const matchNotes = (p.notes || '').toLowerCase().includes(q);
        if (!matchName && !matchNotes) return false;
      }
      return true;
    });
  }, [profiles, activeBrowser, statusFilter, runningIds, search]);

  // Profile actions
  const handleLaunch = (profile, opts) => {
    setRunningIds((prev) => {
      const next = new Set(prev);
      next.add(profile.id);
      return next;
    });
    setLaunchTarget(null);
    pushToast({
      type: 'success',
      title: `Profile "${profile.name}" đã mở`,
      message: `${browserLabel(profile.browserId)} • PID ${10000 + Math.floor(Math.random() * 9000)}${
        opts.incognito ? ' • Ẩn danh' : ''
      }${opts.blockLocation ? ' • Chặn GPS' : ''}`,
    });
  };

  const handleCloseProfile = (profile) => {
    setRunningIds((prev) => {
      const next = new Set(prev);
      next.delete(profile.id);
      return next;
    });
    pushToast({
      type: 'info',
      title: `Profile "${profile.name}" đã đóng`,
    });
  };

  const handleSaveProfile = (data) => {
    if (editTarget === 'new') {
      const newProfile = {
        ...data,
        id: 'p' + Date.now().toString(36),
      };
      setProfiles((prev) => [newProfile, ...prev]);
      pushToast({
        type: 'success',
        title: `Đã tạo profile "${data.name}"`,
      });
    } else if (editTarget) {
      setProfiles((prev) =>
        prev.map((p) => (p.id === editTarget.id ? { ...p, ...data } : p))
      );
      pushToast({
        type: 'success',
        title: `Đã lưu profile "${data.name}"`,
      });
    }
    setEditTarget(null);
  };

  const handleDeleteProfile = (profile) => {
    setProfiles((prev) => prev.filter((p) => p.id !== profile.id));
    setRunningIds((prev) => {
      const next = new Set(prev);
      next.delete(profile.id);
      return next;
    });
    pushToast({
      type: 'warning',
      title: `Đã xoá profile "${profile.name}"`,
    });
  };

  // Proxy actions
  const handleSaveProxy = (proxyData) => {
    setProxies((prev) => {
      const exists = prev.some((px) => px.id === proxyData.id);
      if (exists) {
        return prev.map((px) => (px.id === proxyData.id ? proxyData : px));
      }
      return [...prev, proxyData];
    });
    pushToast({
      type: 'success',
      title: `Đã lưu proxy "${proxyData.name}"`,
    });
  };

  const handleDeleteProxy = (proxyId) => {
    const target = proxyMap[proxyId];
    setProxies((prev) => prev.filter((px) => px.id !== proxyId));
    setProfiles((prev) =>
      prev.map((p) => (p.proxyId === proxyId ? { ...p, proxyId: '' } : p))
    );
    pushToast({
      type: 'warning',
      title: `Đã xoá proxy "${target?.name || ''}"`,
    });
  };

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[var(--bg-base)] text-[var(--text-primary)]">
      {/* 1. TitleBar */}
      <TitleBar />

      {/* 2. Body: Sidebar + Main Content */}
      <div className="flex flex-1 overflow-hidden">
        <Sidebar
          activeBrowser={activeBrowser}
          onSelectBrowser={setActiveBrowser}
          totalProfiles={profiles.length}
          browserCounts={browserCounts}
          proxyCount={proxies.length}
          onOpenProxy={() => setShowProxy(true)}
          theme={theme}
          onToggleTheme={toggleTheme}
        />

        <main className="flex flex-1 flex-col overflow-hidden">
          <Header
            search={search}
            onSearch={setSearch}
            statusFilter={statusFilter}
            onStatusFilter={setStatusFilter}
            onNew={() => setEditTarget('new')}
            activeBrowser={activeBrowser}
            totalCount={filteredProfiles.length}
          />

          <div className="flex-1 overflow-y-auto px-8 pb-6">
            {filteredProfiles.length === 0 ? (
              <EmptyState
                hasFilter={Boolean(search || statusFilter !== 'all' || activeBrowser)}
                onNew={() => setEditTarget('new')}
                onReset={() => {
                  setSearch('');
                  setStatusFilter('all');
                  setActiveBrowser(null);
                }}
              />
            ) : (
              <motion.div
                layout
                className="grid grid-cols-[repeat(auto-fill,minmax(320px,1fr))] gap-4"
              >
                <AnimatePresence mode="popLayout">
                  {filteredProfiles.map((p) => (
                    <ProfileCard
                      key={p.id}
                      profile={p}
                      proxy={p.proxyId ? proxyMap[p.proxyId] : null}
                      running={runningIds.has(p.id)}
                      onLaunch={() => setLaunchTarget(p)}
                      onClose={() => handleCloseProfile(p)}
                      onEdit={() => setEditTarget(p)}
                      onDelete={() => handleDeleteProfile(p)}
                    />
                  ))}
                </AnimatePresence>
              </motion.div>
            )}
          </div>
        </main>
      </div>

      {/* 3. StatusBar */}
      <StatusBar runningCount={runningIds.size} />

      {/* 4. Modals */}
      <AnimatePresence>
        {launchTarget && (
          <LaunchModal
            profile={launchTarget}
            proxy={launchTarget.proxyId ? proxyMap[launchTarget.proxyId] : null}
            onClose={() => setLaunchTarget(null)}
            onLaunch={(opts) => handleLaunch(launchTarget, opts)}
          />
        )}
        {editTarget && (
          <ProfileModal
            profile={editTarget === 'new' ? null : editTarget}
            proxies={proxies}
            onClose={() => setEditTarget(null)}
            onSave={handleSaveProfile}
          />
        )}
        {showProxy && (
          <ProxyModal
            proxies={proxies}
            onClose={() => setShowProxy(false)}
            onSaveProxy={handleSaveProxy}
            onDeleteProxy={handleDeleteProxy}
          />
        )}
      </AnimatePresence>

      {/* 5. ToastStack */}
      <ToastStack
        toasts={toasts}
        onDismiss={(id) => setToasts((t) => t.filter((x) => x.id !== id))}
      />
    </div>
  );
}

// ============================================================================
// 5. TitleBar (40px)
// ============================================================================

function TitleBar() {
  return (
    <div
      className="flex h-10 shrink-0 select-none items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-base)] pl-3"
      style={{ WebkitAppRegion: 'drag' }}
    >
      <div className="flex items-center gap-2">
        <div className="flex h-5 w-5 items-center justify-center rounded bg-gradient-to-br from-[var(--accent-from)] to-[var(--accent-to)]">
          <Layers className="h-3 w-3 text-white" />
        </div>
        <span className="text-[13px] font-semibold tracking-tight">Browser Manager</span>
      </div>
      <div className="flex items-center" style={{ WebkitAppRegion: 'no-drag' }}>
        <WinBtn title="Thu nhỏ">
          <Minus className="h-3.5 w-3.5" />
        </WinBtn>
        <WinBtn title="Phóng to">
          <SquareIcon className="h-3 w-3" />
        </WinBtn>
        <WinBtn title="Đóng" close>
          <X className="h-3.5 w-3.5" />
        </WinBtn>
      </div>
    </div>
  );
}

function WinBtn({ children, close, title }) {
  return (
    <button
      title={title}
      className={`flex h-10 w-11 items-center justify-center text-[var(--text-secondary)] transition-colors ${
        close
          ? 'hover:bg-[var(--danger)] hover:text-white'
          : 'hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
      }`}
    >
      {children}
    </button>
  );
}

// ============================================================================
// 6. Sidebar (240px)
// ============================================================================

function Sidebar({
  activeBrowser,
  onSelectBrowser,
  totalProfiles,
  browserCounts,
  proxyCount,
  onOpenProxy,
  theme,
  onToggleTheme,
}) {
  return (
    <aside className="flex w-60 shrink-0 flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-elevated)]">
      <div className="flex-1 overflow-y-auto p-3">
        <SectionLabel>Trình duyệt</SectionLabel>
        <div className="mt-2 space-y-0.5">
          <SidebarItem
            active={activeBrowser === null}
            onClick={() => onSelectBrowser(null)}
            icon={<Layers className="h-4 w-4" />}
            label="Tất cả"
            count={totalProfiles}
          />
          {BROWSER_DEFS.map((b) => (
            <SidebarItem
              key={b.id}
              active={activeBrowser === b.id}
              onClick={() => onSelectBrowser(b.id)}
              icon={<BrowserIcon id={b.id} size={18} />}
              label={b.name}
              count={browserCounts[b.id]}
              warning={!b.installed}
            />
          ))}
        </div>

        <div className="my-4 h-px bg-[var(--border-subtle)]" />

        <SectionLabel>Proxy</SectionLabel>
        <div className="mt-2">
          <SidebarItem
            active={false}
            onClick={onOpenProxy}
            icon={<Globe className="h-4 w-4" />}
            label="Quản lý proxy"
            count={proxyCount}
          />
        </div>
      </div>

      <div className="border-t border-[var(--border-subtle)] p-3">
        <button
          onClick={onToggleTheme}
          title="Chuyển đổi giao diện Sáng / Tối"
          className="flex w-full items-center justify-between rounded-lg px-2 py-2 text-[13px] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
        >
          <span className="flex items-center gap-2">
            <Settings className="h-4 w-4" />
            <span>Cài đặt</span>
          </span>
          <span className="flex items-center gap-1 rounded-md bg-[var(--bg-surface)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--text-muted)]">
            {theme === 'dark' ? (
              <>
                <Moon className="h-3 w-3" /> Tối
              </>
            ) : (
              <>
                <Sun className="h-3 w-3" /> Sáng
              </>
            )}
          </span>
        </button>
      </div>
    </aside>
  );
}

function SectionLabel({ children }) {
  return (
    <div className="px-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
      {children}
    </div>
  );
}

function SidebarItem({ active, onClick, icon, label, count, warning }) {
  return (
    <button
      onClick={onClick}
      className={`group flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-[13px] transition-colors duration-150 ${
        active
          ? 'bg-[var(--accent-soft)] text-[var(--accent-solid)]'
          : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
      }`}
    >
      <span className="shrink-0">{icon}</span>
      <span className="flex-1 truncate text-left font-medium">{label}</span>
      {warning && (
        <AlertTriangle
          className="h-3.5 w-3.5 shrink-0 text-[var(--warning)]"
          title="Chưa cài đặt"
        />
      )}
      {count !== undefined && (
        <span
          className={`rounded-md px-1.5 py-0.5 text-[11px] font-medium ${
            active
              ? 'bg-[var(--accent-solid)]/20'
              : 'bg-[var(--bg-surface)] text-[var(--text-muted)]'
          }`}
        >
          {count}
        </span>
      )}
    </button>
  );
}

// ============================================================================
// 7. Header
// ============================================================================

function Header({
  search,
  onSearch,
  statusFilter,
  onStatusFilter,
  onNew,
  activeBrowser,
  totalCount,
}) {
  return (
    <div className="shrink-0 px-8 pb-4 pt-6">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            {activeBrowser ? browserLabel(activeBrowser) : 'Tất cả profile'}
          </h1>
          <p className="mt-1 text-[13px] text-[var(--text-muted)]">
            {totalCount} profile được tìm thấy
          </p>
        </div>
        <button
          onClick={onNew}
          className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-[var(--accent-from)] to-[var(--accent-to)] px-4 py-2.5 text-[13px] font-medium text-white shadow-[var(--shadow-glow)] transition-all duration-150 hover:opacity-90 active:scale-[0.98]"
        >
          <Plus className="h-4 w-4" />
          Tạo profile
        </button>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] max-w-md flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            value={search}
            onChange={(e) => onSearch(e.target.value)}
            placeholder="Tìm theo tên, ghi chú..."
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-2 pl-9 pr-3 text-[13px] text-[var(--text-primary)] outline-none transition-all duration-150 placeholder:text-[var(--text-muted)] focus:border-[var(--accent-solid)] focus:shadow-[var(--shadow-glow)]"
          />
        </div>
        <div className="flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1">
          {[
            ['all', 'Tất cả'],
            ['running', 'Đang mở'],
            ['closed', 'Đã đóng'],
          ].map(([val, label]) => (
            <button
              key={val}
              onClick={() => onStatusFilter(val)}
              className={`rounded-lg px-3 py-1.5 text-[12px] font-medium transition-colors ${
                statusFilter === val
                  ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 8. ProfileCard
// ============================================================================

const ProfileCard = React.forwardRef(function ProfileCard(
  { profile, proxy, running, onLaunch, onClose, onEdit, onDelete },
  ref
) {
  return (
    <motion.div
      ref={ref}
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      className={`group relative overflow-hidden rounded-[14px] border p-4 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[var(--shadow-md)] ${
        running
          ? 'border-[var(--success)]/40 bg-[var(--bg-elevated)]'
          : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[var(--border-strong)]'
      }`}
    >
      {running && (
        <div className="absolute bottom-3 left-0 top-3 w-[3px] rounded-r bg-[var(--success)]" />
      )}

      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[var(--bg-surface)]">
          <BrowserIcon id={profile.browserId} size={22} />
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-[15px] font-semibold">{profile.name}</h3>
          <p className="text-[12px] text-[var(--text-muted)]">
            {browserLabel(profile.browserId)}
          </p>
        </div>
        <StatusDot running={running} />
      </div>

      {proxy ? (
        <div className="mt-3 flex items-center gap-2 font-mono text-[12px] text-[var(--text-secondary)]">
          <Globe className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">
            {proxy.host}:{proxy.port}
          </span>
          <ProxyBadge type={proxy.type} />
        </div>
      ) : (
        <div className="mt-3 flex items-center gap-2 text-[12px] text-[var(--text-muted)]">
          <Globe className="h-3.5 w-3.5 shrink-0" />
          <span>Không dùng proxy</span>
        </div>
      )}

      <div className="mt-2 flex min-h-[34px] items-start gap-2 text-[12px] text-[var(--text-secondary)]">
        <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
        <p className="line-clamp-2">
          {profile.notes || <span className="text-[var(--text-muted)]">Chưa có ghi chú</span>}
        </p>
      </div>

      <div className="mt-4 flex items-center gap-2">
        <button
          onClick={running ? onClose : onLaunch}
          className={`flex flex-1 items-center justify-center gap-2 rounded-[10px] px-3 py-2 text-[13px] font-medium transition-all ${
            running
              ? 'bg-[var(--danger-soft)] text-[var(--danger)] hover:bg-[var(--danger)]/25'
              : 'bg-gradient-to-r from-[var(--accent-from)] to-[var(--accent-to)] text-white hover:opacity-90'
          }`}
        >
          <Play className="h-3.5 w-3.5" />
          {running ? 'Đóng' : 'Mở'}
        </button>
        <IconBtn title="Sửa profile" onClick={onEdit}>
          <Settings className="h-4 w-4" />
        </IconBtn>
        <IconBtn title="Xoá profile" danger onClick={onDelete}>
          <Trash2 className="h-4 w-4" />
        </IconBtn>
      </div>
    </motion.div>
  );
});

function StatusDot({ running }) {
  return (
    <div className="relative flex h-3 w-3 shrink-0" title={running ? 'Đang mở' : 'Đã đóng'}>
      {running && (
        <span
          className="absolute inline-flex h-full w-full rounded-full bg-[var(--success)] opacity-60"
          style={{ animation: 'ping-slow 1.5s cubic-bezier(0,0,0.2,1) infinite' }}
        />
      )}
      <span
        className={`relative inline-flex h-3 w-3 rounded-full ${
          running ? 'bg-[var(--success)]' : 'bg-[var(--text-muted)]'
        }`}
      />
    </div>
  );
}

function IconBtn({ children, title, danger, onClick }) {
  return (
    <button
      title={title}
      aria-label={title}
      onClick={onClick}
      className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors duration-150 ${
        danger
          ? 'text-[var(--text-secondary)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]'
          : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
      }`}
    >
      {children}
    </button>
  );
}

// ============================================================================
// 9. EmptyState
// ============================================================================

function EmptyState({ hasFilter, onNew, onReset }) {
  return (
    <div className="flex h-full flex-col items-center justify-center py-20 text-center">
      <div className="mb-6 flex h-20 w-20 items-center justify-center rounded-2xl bg-[var(--bg-elevated)] opacity-60">
        <Layers className="h-10 w-10 text-[var(--text-muted)]" />
      </div>
      <h3 className="text-xl font-semibold">
        {hasFilter ? 'Không tìm thấy profile phù hợp' : 'Chưa có profile nào'}
      </h3>
      <p className="mt-2 text-[13px] text-[var(--text-muted)]">
        {hasFilter
          ? 'Thử thay đổi từ khoá tìm kiếm hoặc bộ lọc trạng thái'
          : 'Bắt đầu bằng cách tạo profile đầu tiên'}
      </p>
      <div className="mt-6 flex items-center gap-2">
        {hasFilter && <GhostBtn onClick={onReset}>Xoá bộ lọc</GhostBtn>}
        <PrimaryBtn onClick={onNew}>
          <Plus className="h-4 w-4" /> Tạo profile đầu tiên
        </PrimaryBtn>
      </div>
    </div>
  );
}

// ============================================================================
// 10. StatusBar (28px)
// ============================================================================

function StatusBar({ runningCount }) {
  return (
    <div className="flex h-7 shrink-0 items-center justify-between border-t border-[var(--border-subtle)] bg-[var(--bg-base)] px-4 text-[11px] text-[var(--text-muted)]">
      <div className="flex items-center gap-3">
        <span className="flex items-center gap-1.5">
          <span className="h-1.5 w-1.5 rounded-full bg-[var(--success)]" />
          {runningCount} profile đang mở
        </span>
        <span className="text-[var(--border-strong)]">•</span>
        <span className="flex items-center gap-1.5 text-[var(--warning)]">
          <AlertTriangle className="h-3 w-3" />
          Cốc Cốc chưa cài đặt
        </span>
      </div>
      <span className="font-mono">v1.0.0</span>
    </div>
  );
}

// ============================================================================
// 11. LaunchModal (440px)
// ============================================================================

function LaunchModal({ profile, proxy, onClose, onLaunch }) {
  const [incognito, setIncognito] = useState(profile.incognitoDefault);
  const [blockLoc, setBlockLoc] = useState(profile.blockLocationDefault);
  const installed = BROWSER_DEFS.find((b) => b.id === profile.browserId)?.installed ?? true;

  return (
    <Modal onClose={onClose} width={440} titleId="launch-modal-title">
      <div className="flex items-start justify-between">
        <div>
          <h2 id="launch-modal-title" className="text-lg font-semibold">
            Mở profile
          </h2>
          <p className="mt-0.5 text-[13px] text-[var(--text-muted)]">"{profile.name}"</p>
        </div>
        <ModalClose onClick={onClose} />
      </div>

      <div className="mt-5 space-y-3 rounded-xl bg-[var(--bg-surface)] p-3">
        <InfoRow
          icon={<BrowserIcon id={profile.browserId} size={16} />}
          label="Trình duyệt"
          value={browserLabel(profile.browserId)}
        />
        <InfoRow
          icon={<Globe className="h-4 w-4" />}
          label="Proxy"
          value={
            proxy
              ? `${proxy.host}:${proxy.port} (${proxy.type.toUpperCase()})`
              : 'Không dùng proxy'
          }
        />
      </div>

      {!installed && (
        <div className="mt-4 flex items-start gap-2 rounded-lg bg-[var(--danger-soft)] p-3 text-[12px] text-[var(--danger)]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <div className="font-medium">Trình duyệt chưa được cài đặt</div>
            <div className="mt-0.5 opacity-80">
              Cài {browserLabel(profile.browserId)} trước khi mở profile này.
            </div>
          </div>
        </div>
      )}

      <div className="mt-5">
        <div className="mb-2 text-[12px] font-medium text-[var(--text-secondary)]">
          Tuỳ chọn lần mở này
        </div>
        <div className="space-y-2">
          <CheckCard
            checked={incognito}
            onChange={setIncognito}
            icon={<Ghost className="h-4 w-4" />}
            title="Ẩn danh (Incognito)"
            desc="Mở trong cửa sổ ẩn danh"
          />
          <CheckCard
            checked={blockLoc}
            onChange={setBlockLoc}
            icon={<MapPin className="h-4 w-4" />}
            title="Chặn truy cập vị trí"
            desc="Website không thể đọc GPS"
          />
        </div>
      </div>

      <div className="mt-6 flex justify-end gap-2">
        <GhostBtn onClick={onClose}>Huỷ</GhostBtn>
        <PrimaryBtn
          disabled={!installed}
          onClick={() => onLaunch({ incognito, blockLocation: blockLoc })}
        >
          <Play className="h-4 w-4" /> Mở ngay
        </PrimaryBtn>
      </div>
    </Modal>
  );
}

function InfoRow({ icon, label, value }) {
  return (
    <div className="flex items-center gap-3 text-[13px]">
      <span className="shrink-0 text-[var(--text-muted)]">{icon}</span>
      <span className="w-24 shrink-0 text-[var(--text-muted)]">{label}</span>
      <span className="flex-1 truncate font-medium">{value}</span>
    </div>
  );
}

function CheckCard({ checked, onChange, icon, title, desc }) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className={`flex w-full items-start gap-3 rounded-lg border p-3 text-left transition-colors ${
        checked
          ? 'border-[var(--accent-solid)] bg-[var(--accent-soft)]'
          : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[var(--border-strong)]'
      }`}
    >
      <div
        className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
          checked
            ? 'border-[var(--accent-solid)] bg-[var(--accent-solid)]'
            : 'border-[var(--border-strong)]'
        }`}
      >
        {checked && <Check className="h-3 w-3 text-white" strokeWidth={3} />}
      </div>
      <span className="shrink-0 text-[var(--text-secondary)]">{icon}</span>
      <div className="min-w-0 flex-1">
        <div className="text-[13px] font-medium">{title}</div>
        <div className="text-[11px] text-[var(--text-muted)]">{desc}</div>
      </div>
    </button>
  );
}

// ============================================================================
// 12. ProfileModal (560px)
// ============================================================================

function ProfileModal({ profile, proxies, onClose, onSave }) {
  const [name, setName] = useState(profile?.name ?? '');
  const [browserId, setBrowserId] = useState(profile?.browserId ?? 'chrome');
  const [proxyId, setProxyId] = useState(profile?.proxyId ?? '');
  const [notes, setNotes] = useState(profile?.notes ?? '');
  const [incognitoDefault, setIncognitoDefault] = useState(profile?.incognitoDefault ?? false);
  const [blockLocationDefault, setBlockLocationDefault] = useState(
    profile?.blockLocationDefault ?? false
  );
  const isNew = !profile;

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    onSave({
      name: name.trim(),
      browserId,
      proxyId,
      notes,
      incognitoDefault,
      blockLocationDefault,
    });
  };

  return (
    <Modal onClose={onClose} width={560} titleId="profile-modal-title">
      <form onSubmit={handleSubmit}>
        <div className="flex items-start justify-between">
          <h2 id="profile-modal-title" className="text-lg font-semibold">
            {isNew ? 'Tạo profile mới' : 'Sửa profile'}
          </h2>
          <ModalClose onClick={onClose} />
        </div>

        <div className="mt-5 space-y-4">
          <Field label="Tên profile" required>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="VD: Marketing FB #1"
              autoFocus
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-[13px] text-[var(--text-primary)] outline-none transition-all duration-150 placeholder:text-[var(--text-muted)] focus:border-[var(--accent-solid)] focus:shadow-[var(--shadow-glow)]"
            />
          </Field>

          <Field label="Trình duyệt" required>
            <div className="grid grid-cols-3 gap-2">
              {BROWSER_DEFS.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setBrowserId(b.id)}
                  className={`relative flex flex-col items-center gap-1.5 rounded-lg border p-3 transition-all ${
                    browserId === b.id
                      ? 'border-[var(--accent-solid)] bg-[var(--accent-soft)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <BrowserIcon id={b.id} size={26} />
                  <span className="text-[12px] font-medium">{b.name}</span>
                  {!b.installed && (
                    <span
                      title="Chưa cài đặt"
                      className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-[var(--warning)] text-[10px] font-semibold text-black"
                    >
                      ⚠
                    </span>
                  )}
                </button>
              ))}
            </div>
            {!BROWSER_DEFS.find((b) => b.id === browserId)?.installed && (
              <p className="mt-2 flex items-center gap-1.5 text-[11px] text-[var(--warning)]">
                <AlertTriangle className="h-3 w-3" />
                {browserLabel(browserId)} chưa được cài đặt trên máy tính
              </p>
            )}
          </Field>

          <Field label="Proxy">
            <select
              value={proxyId}
              onChange={(e) => setProxyId(e.target.value)}
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-[13px] text-[var(--text-primary)] outline-none focus:border-[var(--accent-solid)]"
            >
              <option value="">Không dùng proxy</option>
              {proxies.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} — {p.host}:{p.port} ({p.type.toUpperCase()})
                </option>
              ))}
            </select>
          </Field>

          <Field label="Ghi chú">
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value.slice(0, 500))}
              rows={3}
              placeholder="Thông tin thêm về profile này..."
              className="w-full resize-none rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-[13px] text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] focus:border-[var(--accent-solid)]"
            />
            <div className="mt-1 text-right text-[11px] text-[var(--text-muted)]">
              {notes.length}/500
            </div>
          </Field>

          <Field label="Tuỳ chọn mặc định">
            <div className="space-y-2">
              <CheckCard
                checked={incognitoDefault}
                onChange={setIncognitoDefault}
                icon={<Ghost className="h-4 w-4" />}
                title="Mở ở chế độ ẩn danh"
                desc="Mặc định khi mở profile này"
              />
              <CheckCard
                checked={blockLocationDefault}
                onChange={setBlockLocationDefault}
                icon={<MapPin className="h-4 w-4" />}
                title="Chặn truy cập vị trí"
                desc="Chặn website đọc GPS"
              />
            </div>
          </Field>
        </div>

        <div className="mt-6 flex justify-end gap-2">
          <GhostBtn onClick={onClose}>Huỷ</GhostBtn>
          <PrimaryBtn type="submit" disabled={!name.trim()}>
            {isNew ? 'Tạo profile' : 'Lưu thay đổi'}
          </PrimaryBtn>
        </div>
      </form>
    </Modal>
  );
}

function Field({ label, required, children }) {
  return (
    <div>
      <label className="mb-2 block text-[12px] font-medium text-[var(--text-secondary)]">
        {label}
        {required && <span className="ml-1 text-[var(--danger)]">*</span>}
      </label>
      {children}
    </div>
  );
}

// ============================================================================
// 13. ProxyModal (720px, two-column layout)
// ============================================================================

function ProxyModal({ proxies, onClose, onSaveProxy, onDeleteProxy }) {
  const [selectedId, setSelectedId] = useState(proxies[0]?.id ?? 'new');
  const [form, setForm] = useState(() =>
    proxies[0]
      ? { ...proxies[0] }
      : { id: 'px' + Date.now().toString(36), name: '', type: 'socks5', host: '', port: 8080, username: '', password: '' }
  );
  const [testResult, setTestResult] = useState(null);
  const [testing, setTesting] = useState(false);

  const selectProxy = (px) => {
    setSelectedId(px.id);
    setForm({ ...px });
    setTestResult(null);
  };

  const handleAddNew = () => {
    const newId = 'px' + Date.now().toString(36);
    setSelectedId('new');
    setForm({ id: newId, name: '', type: 'socks5', host: '', port: 8080, username: '', password: '' });
    setTestResult(null);
  };

  const handleTest = () => {
    setTesting(true);
    setTestResult(null);
    setTimeout(() => {
      setTesting(false);
      setTestResult({
        ok: true,
        ip: form.host || '103.45.12.88',
        country: form.name.includes('VN') ? 'VN' : form.name.includes('SG') ? 'SG' : form.name.includes('DE') ? 'DE' : 'US',
        latency: 48 + Math.floor(Math.random() * 140),
      });
    }, 350);
  };

  const handleSave = () => {
    if (!form.name.trim() || !form.host.trim()) return;
    onSaveProxy({
      ...form,
      name: form.name.trim(),
      host: form.host.trim(),
      port: Number(form.port) || 8080,
    });
    setSelectedId(form.id);
  };

  const handleDelete = () => {
    if (selectedId === 'new') return;
    onDeleteProxy(selectedId);
    const remaining = proxies.filter((p) => p.id !== selectedId);
    if (remaining.length > 0) {
      selectProxy(remaining[0]);
    } else {
      handleAddNew();
    }
  };

  return (
    <Modal onClose={onClose} width={720} titleId="proxy-modal-title">
      <div className="flex items-start justify-between">
        <div>
          <h2 id="proxy-modal-title" className="text-lg font-semibold">
            Quản lý proxy
          </h2>
          <p className="mt-0.5 text-[13px] text-[var(--text-muted)]">
            {proxies.length} proxy đã lưu
          </p>
        </div>
        <ModalClose onClick={onClose} />
      </div>

      <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-[240px_1fr]" style={{ minHeight: 380 }}>
        {/* Left List */}
        <div className="h-[220px] overflow-y-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5 sm:h-[380px]">
          {proxies.length === 0 ? (
            <div className="flex h-full items-center justify-center p-4 text-center text-[12px] text-[var(--text-muted)]">
              Chưa có proxy nào
            </div>
          ) : (
            proxies.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => selectProxy(p)}
                className={`mb-0.5 flex w-full flex-col items-start gap-0.5 rounded-lg px-2.5 py-2 text-left transition-colors ${
                  selectedId === p.id ? 'bg-[var(--bg-active)]' : 'hover:bg-[var(--bg-hover)]'
                }`}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="truncate text-[13px] font-medium">{p.name}</span>
                  <ProxyBadge type={p.type} />
                </div>
                <span className="font-mono text-[11px] text-[var(--text-muted)]">
                  {p.host}:{p.port}
                </span>
              </button>
            ))
          )}
        </div>

        {/* Right Form */}
        <div className="overflow-y-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4 sm:h-[380px]">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h3 className="text-[14px] font-semibold">
              {selectedId === 'new' ? 'Thêm proxy mới' : 'Sửa proxy'}
            </h3>
            <button
              type="button"
              onClick={handleTest}
              disabled={testing || !form.host.trim()}
              className="flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[12px] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] disabled:opacity-50"
            >
              <RotateCw className={`h-3 w-3 ${testing ? 'animate-spin' : ''}`} />
              {testing ? 'Đang kiểm tra...' : 'Test kết nối'}
            </button>
          </div>

          <div className="space-y-3">
            <Field label="Tên" required>
              <input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="VD: US East"
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-[13px] text-[var(--text-primary)] outline-none focus:border-[var(--accent-solid)]"
              />
            </Field>

            <Field label="Loại">
              <div className="flex gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1">
                {['http', 'https', 'socks4', 'socks5'].map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setForm({ ...form, type: t })}
                    className={`flex-1 rounded-md px-2 py-1.5 text-[11px] font-medium uppercase transition-colors ${
                      form.type === t
                        ? 'bg-[var(--accent-solid)] text-white'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </Field>

            <div className="grid grid-cols-[1fr_120px] gap-3">
              <Field label="Host" required>
                <input
                  value={form.host}
                  onChange={(e) => setForm({ ...form, host: e.target.value })}
                  placeholder="103.45.12.88"
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 font-mono text-[13px] text-[var(--text-primary)] outline-none focus:border-[var(--accent-solid)]"
                />
              </Field>
              <Field label="Port">
                <input
                  value={form.port}
                  onChange={(e) => setForm({ ...form, port: e.target.value })}
                  type="number"
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 font-mono text-[13px] text-[var(--text-primary)] outline-none focus:border-[var(--accent-solid)]"
                />
              </Field>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Field label="Username (tuỳ chọn)">
                <input
                  value={form.username || ''}
                  onChange={(e) => setForm({ ...form, username: e.target.value })}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-[13px] text-[var(--text-primary)] outline-none focus:border-[var(--accent-solid)]"
                />
              </Field>
              <Field label="Password (tuỳ chọn)">
                <input
                  type="password"
                  value={form.password || ''}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-[13px] text-[var(--text-primary)] outline-none focus:border-[var(--accent-solid)]"
                />
              </Field>
            </div>

            {testResult && (
              <div className="flex items-center gap-2 rounded-lg bg-[var(--success-soft)] p-2.5 text-[12px] text-[var(--success)]">
                <Check className="h-4 w-4 shrink-0" />
                <span>
                  Kết nối thành công • IP: <span className="font-mono">{testResult.ip}</span> •{' '}
                  {testResult.country} • {testResult.latency}ms
                </span>
              </div>
            )}
          </div>

          <div className="mt-4 flex items-center justify-between gap-2">
            <div>
              {selectedId !== 'new' && (
                <button
                  type="button"
                  onClick={handleDelete}
                  className="flex items-center gap-1.5 rounded-lg bg-[var(--danger-soft)] px-3 py-2 text-[12px] font-medium text-[var(--danger)] transition-colors hover:bg-[var(--danger)]/25"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Xoá
                </button>
              )}
            </div>
            <div className="flex gap-2">
              <GhostBtn onClick={onClose}>Huỷ</GhostBtn>
              <PrimaryBtn onClick={handleSave} disabled={!form.name.trim() || !form.host.trim()}>
                Lưu
              </PrimaryBtn>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between border-t border-[var(--border-subtle)] pt-4">
        <button
          type="button"
          onClick={handleAddNew}
          className="flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] px-3 py-2 text-[12px] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
        >
          <Plus className="h-3.5 w-3.5" /> Thêm proxy mới
        </button>
        <button
          type="button"
          onClick={onClose}
          className="text-[12px] text-[var(--text-muted)] transition-colors hover:text-[var(--text-secondary)]"
        >
          Đóng
        </button>
      </div>
    </Modal>
  );
}

function ProxyBadge({ type }) {
  const colors = {
    http: 'text-blue-400 bg-blue-400/15',
    https: 'text-purple-400 bg-purple-400/15',
    socks4: 'text-amber-400 bg-amber-400/15',
    socks5: 'text-emerald-400 bg-emerald-400/15',
  };
  return (
    <span
      className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
        colors[type] || 'bg-[var(--bg-surface)] text-[var(--text-muted)]'
      }`}
    >
      {type}
    </span>
  );
}

// ============================================================================
// 14. Modal & Reusable Buttons
// ============================================================================

function Modal({ children, onClose, width = 480, titleId }) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.15 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        initial={{ scale: 0.96, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.96, opacity: 0 }}
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        onClick={(e) => e.stopPropagation()}
        style={{ width, maxWidth: '100%' }}
        className="max-h-[90vh] overflow-y-auto rounded-2xl border border-[var(--border-default)] bg-[var(--bg-elevated)] p-5 shadow-[var(--shadow-lg)]"
      >
        {children}
      </motion.div>
    </motion.div>
  );
}

function ModalClose({ onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Đóng"
      className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
    >
      <X className="h-4 w-4" />
    </button>
  );
}

function PrimaryBtn({ children, onClick, disabled, type = 'button' }) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className="flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[var(--accent-from)] to-[var(--accent-to)] px-4 py-2 text-[13px] font-medium text-white shadow-[var(--shadow-glow)] transition-all duration-150 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none"
    >
      {children}
    </button>
  );
}

function GhostBtn({ children, onClick, type = 'button' }) {
  return (
    <button
      type={type}
      onClick={onClick}
      className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-4 py-2 text-[13px] font-medium text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)]"
    >
      {children}
    </button>
  );
}

// ============================================================================
// 15. ToastStack
// ============================================================================

function ToastStack({ toasts, onDismiss }) {
  return (
    <div className="pointer-events-none fixed bottom-12 right-4 z-40 flex w-[380px] max-w-[calc(100vw-2rem)] flex-col gap-2">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            initial={{ opacity: 0, x: 40, scale: 0.96 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: 40, scale: 0.96 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            className="pointer-events-auto flex items-start gap-3 overflow-hidden rounded-xl border border-[var(--border-default)] bg-[var(--bg-elevated)] p-3 shadow-[var(--shadow-lg)]"
          >
            <ToastIcon type={t.type} />
            <div className="min-w-0 flex-1">
              <div className="text-[13px] font-medium">{t.title}</div>
              {t.message && (
                <div className="mt-0.5 text-[12px] text-[var(--text-muted)]">{t.message}</div>
              )}
            </div>
            <button
              type="button"
              onClick={() => onDismiss(t.id)}
              aria-label="Đóng thông báo"
              className="text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

function ToastIcon({ type }) {
  const map = {
    success: {
      bg: 'var(--success-soft)',
      fg: 'var(--success)',
      icon: <Check className="h-4 w-4" />,
    },
    warning: {
      bg: 'var(--warning-soft)',
      fg: 'var(--warning)',
      icon: <AlertTriangle className="h-4 w-4" />,
    },
    error: {
      bg: 'var(--danger-soft)',
      fg: 'var(--danger)',
      icon: <X className="h-4 w-4" />,
    },
    info: {
      bg: 'var(--accent-soft)',
      fg: 'var(--accent-solid)',
      icon: <Zap className="h-4 w-4" />,
    },
  }[type];

  return (
    <div
      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
      style={{ background: map.bg, color: map.fg }}
    >
      {map.icon}
    </div>
  );
}