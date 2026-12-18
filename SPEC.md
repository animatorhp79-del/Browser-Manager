# Browser Profile Manager — Full Specification

> **Dự án:** Ứng dụng desktop Windows quản lý profile trình duyệt (Chrome, Cốc Cốc, Microsoft Edge).
> **Ngôn ngữ giao diện:** Tiếng Việt (có hỗ trợ i18n để mở rộng).
> **Mục tiêu:** Đây là tài liệu đặc tả đầy đủ để AI coding agent (Codex) triển khai toàn bộ ứng dụng.

---

## 1. TỔNG QUAN

Xây dựng app desktop **chạy trên Windows 10/11**, cho phép người dùng:
- Phát hiện trình duyệt đã cài trên máy
- Tạo/xoá/quản lý nhiều profile độc lập (mỗi profile có `user-data-dir` riêng)
- Gán proxy riêng cho từng profile (HTTP/HTTPS/SOCKS4/SOCKS5, có/không auth)
- Mở trình duyệt theo profile với tuỳ chọn: ẩn danh (incognito), chặn truy cập vị trí
- Ghi chú cho từng profile
- Theo dõi trạng thái mở/tắt realtime
- Cảnh báo khi trình duyệt chưa được cài đặt

**Đối tượng người dùng:** Marketer, MMO, tester, người dùng nhiều tài khoản cần tách biệt môi trường.

---

## 2. TECH STACK (BẮT BUỘC)

| Layer | Công nghệ | Version |
|---|---|---|
| Desktop shell | **Electron** | ^30.0.0 |
| Ngôn ngữ | **TypeScript** | ^5.4 |
| UI Framework | **React** | ^18.3 |
| Build tool | **Vite** | ^5.2 |
| Styling | **TailwindCSS** | ^3.4 |
| Component primitives | **Radix UI** (`@radix-ui/react-*`) | latest |
| Icons | **lucide-react** | ^0.4 |
| Animation | **framer-motion** | ^11 |
| State | **Zustand** | ^4.5 |
| Database | **better-sqlite3** | ^11 |
| Process info | **ps-list** + PowerShell fallback | latest |
| Packaging | **electron-builder** | ^24 |
| HTTP test | native `fetch` (Node 20+) | built-in |
| Encryption | Electron `safeStorage` | built-in |

**Nguyên tắc:**
- **Không dùng** native module không cần thiết (giữ bundle nhẹ).
- **Context isolation ON**, `nodeIntegration OFF`, dùng `preload` + `contextBridge`.
- Tất cả IPC phải có trong `src/preload/preload.ts` với type rõ ràng.

---

## 3. DESIGN SYSTEM

### 3.1. Triết lý thiết kế

**Modern dark-first, glassmorphism nhẹ, accent gradient, chuyển động mượt.**
Cảm hứng: Linear, Raycast, Arc Browser, Vercel Dashboard.

### 3.2. Color Tokens (CSS Variables)

Tất cả màu định nghĩa trong `src/renderer/styles/tokens.css`:

```css
:root {
  /* === Dark theme (default) === */
  --bg-base:        #0B0D12;   /* Nền toàn app */
  --bg-elevated:    #131722;   /* Card, panel */
  --bg-surface:     #1A1F2E;   /* Input, hover */
  --bg-hover:       #232A3D;   /* Hover state */
  --bg-active:      #2A3149;   /* Selected */

  --border-subtle:  #1E2434;
  --border-default: #2A3149;
  --border-strong:  #3B4563;

  --text-primary:   #F1F5F9;
  --text-secondary: #A0AEC0;
  --text-muted:     #64748B;
  --text-disabled:  #475569;

  /* Accent — Indigo → Violet gradient */
  --accent-from:    #6366F1;
  --accent-to:      #8B5CF6;
  --accent-solid:   #7C6BF5;
  --accent-hover:   #8B7FF8;
  --accent-soft:    rgba(124, 107, 245, 0.15);

  /* Semantic */
  --success:        #10B981;
  --success-soft:   rgba(16, 185, 129, 0.15);
  --warning:        #F59E0B;
  --warning-soft:   rgba(245, 158, 11, 0.15);
  --danger:         #EF4444;
  --danger-soft:    rgba(239, 68, 68, 0.15);
  --info:           #3B82F6;
  --info-soft:      rgba(59, 130, 246, 0.15);

  /* Browser brand colors */
  --chrome:         #4285F4;
  --edge:           #00A4EF;
  --coccoc:         #E9532B;

  /* Shadow */
  --shadow-sm:      0 1px 2px rgba(0,0,0,0.4);
  --shadow-md:      0 4px 12px rgba(0,0,0,0.5);
  --shadow-lg:      0 12px 32px rgba(0,0,0,0.6);
  --shadow-glow:    0 0 0 3px rgba(124,107,245,0.25);

  /* Radius */
  --r-sm: 6px;
  --r-md: 10px;
  --r-lg: 14px;
  --r-xl: 20px;
  --r-full: 9999px;
}

/* === Light theme override (data-theme="light") === */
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
  --shadow-md:      0 4px 12px rgba(15,23,42,0.08);
  --shadow-lg:      0 12px 32px rgba(15,23,42,0.12);
}
```

### 3.3. Typography

```css
--font-sans: 'Inter', 'Segoe UI', system-ui, sans-serif;
--font-mono: 'JetBrains Mono', 'Cascadia Code', monospace;

/* Scale */
--text-xs:   11px;  /* uppercase labels */
--text-sm:   13px;  /* body small */
--text-base: 14px;  /* body default */
--text-lg:   16px;  /* card title */
--text-xl:   20px;  /* section heading */
--text-2xl:  26px;  /* page title */
--text-3xl:  32px;  /* hero */
```

**Quy tắc:**
- Body text: `14px / line-height 1.6 / weight 400`.
- Heading: weight `600`, letter-spacing `-0.01em`.
- Mono cho: URL proxy, đường dẫn, PID, user-data-dir.
- **Không dùng font-weight < 400**.

### 3.4. Spacing Scale

`4, 8, 12, 16, 20, 24, 32, 40, 48, 64` px (Tailwind mặc định `1=4px`).

### 3.5. Motion

```css
--ease-out:    cubic-bezier(0.16, 1, 0.3, 1);
--ease-spring: cubic-bezier(0.34, 1.56, 0.64, 1);
--dur-fast:    120ms;
--dur-base:    200ms;
--dur-slow:    320ms;
```

- Hover: `120ms ease-out`.
- Modal enter/exit: `200ms`, fade + scale `0.96→1`.
- Sidebar collapse: `200ms ease-out`.
- Toast: slide from right + fade `320ms`.

---

## 4. UI LAYOUT & COMPONENTS

### 4.1. Window Chrome

- **Custom title bar** (frameless window): height `40px`, draggable region.
- Left: app icon (16px) + tên "Browser Manager".
- Right: nút minimize / maximize / close với hover đỏ cho close.
- Nền title bar: `--bg-base`, border-bottom `--border-subtle`.

### 4.2. Cấu trúc màn hình chính

```
┌──────────────────────────────────────────────────────────────────┐
│  ● Browser Manager                              ─  □  ✕         │  ← Title bar
├────────────────┬─────────────────────────────────────────────────┤
│                │                                                 │
│   SIDEBAR      │           MAIN CONTENT                          │
│   (240px)      │           (flex-1)                              │
│                │                                                 │
│  [Browsers]    │   ┌─────────────────────────────────────────┐   │
│  ▸ Chrome  ●   │   │  Header: "Profiles" + Search + [+ New]  │   │
│  ▸ Edge    ●   │   ├─────────────────────────────────────────┤   │
│  ▸ Cốc Cốc ⚠  │   │                                         │   │
│                │   │  Grid / List of profile cards           │   │
│  ─────────     │   │                                         │   │
│                │   │  ┌──────────┐ ┌──────────┐ ┌────────┐  │   │
│  [Proxies]     │   │  │ Profile 1│ │ Profile 2│ │ Prof 3 │  │   │
│  ▸ 5 proxies   │   │  │ 🟢 open  │ │ ⚪ closed│ │ ...    │  │   │
│                │   │  └──────────┘ └──────────┘ └────────┘  │   │
│  ─────────     │   │                                         │   │
│                │   │                                         │   │
│  [Settings]    │   └─────────────────────────────────────────┘   │
│  ▸ Dark mode   │                                                 │
│  ▸ Ngôn ngữ    │                                                 │
├────────────────┴─────────────────────────────────────────────────┤
│  🟢 3 profiles đang mở  •  ⚠ Cốc Cốc chưa cài đặt     v1.0.0    │  ← Status bar (28px)
└──────────────────────────────────────────────────────────────────┘
```

### 4.3. Sidebar (240px, collapsible → 64px)

**Nền:** `--bg-elevated`, border-right `--border-subtle`.

**Sections:**

1. **Browsers** (label uppercase `11px`, tracking wide, màu `--text-muted`)
   - Mỗi item là 1 button: `[icon] Tên browser` + status dot bên phải
   - Dot xanh (`--success`) = đã cài; đỏ (`--danger`) = chưa cài; hover hiện tooltip
   - Click vào → filter danh sách profile theo browser đó
   - Badge số lượng profile cạnh tên browser

2. **Proxies** (divider trước)
   - 1 item duy nhất "Quản lý Proxy" → mở modal quản lý proxy
   - Hiển thị số proxy đang có

3. **Settings** (ở dưới cùng, cố định)
   - Toggle dark/light mode
   - Nút mở thư mục data
   - Version label

**Animation:** hover item → background `--bg-hover`, text sáng hơn.

### 4.4. Header của Main Content

- **Left:** Tiêu đề "Profiles" (`--text-2xl`, weight 600) + subtitle nhỏ số lượng.
- **Center/Right:** 
  - Search input (rounded-full, có icon kính lúp, placeholder "Tìm theo tên, ghi chú...")
  - Filter chips: `Tất cả | Đang mở | Đã đóng`
  - **Button primary** "+ Tạo profile" — gradient `--accent-from → --accent-to`, có icon `Plus`, shadow `--shadow-glow` khi focus.

### 4.5. Profile Card

Kích thước grid: `repeat(auto-fill, minmax(320px, 1fr))`, gap `16px`.

**Cấu trúc card:**

```
┌─────────────────────────────────────────────────┐
│  [Browser Icon]  Tên Profile           🟢       │  ← Header row
│  ─────────────────────────────────────          │
│  🌐 103.45.12.88 : 8080  (SOCKS5)               │  ← Proxy info (mono)
│  📝 Ghi chú ngắn (2 dòng, ellipsis)             │  ← Note preview
│                                                 │
│  ┌───────────────┐  ┌────┐  ┌────┐              │
│  │  ▶  Mở        │  │ ⚙  │  │ 🗑 │              │  ← Actions
│  └───────────────┘  └────┘  └────┘              │
└─────────────────────────────────────────────────┘
```

**Chi tiết styling:**
- Background: `--bg-elevated`, border `1px --border-subtle`.
- Border-radius: `--r-lg` (14px).
- Padding: `16px`.
- Hover: border → `--border-strong`, nâng `translateY(-2px)`, shadow `--shadow-md`.
- Status dot 🟢: `--success` có animation pulse (ring lan toả) khi đang mở.
- Status dot ⚪: `--text-muted`.
- Đang mở → viền trái `3px solid --success` (accent bar).
- **Khi profile đang mở:** nút "Mở" đổi thành "Đóng" (màu `--danger`), card viền xanh mềm.

**Browser Icon:**
- Chrome: SVG logo Chrome màu `--chrome`
- Edge: SVG logo Edge màu `--edge`  
- Cốc Cốc: SVG logo Cốc Cốc màu `--coccoc`
- Kích thước `24px`, đặt trong badge `40x40` nền `--bg-surface` bo `--r-md`.

### 4.6. Modal tạo/sửa Profile

**Kích thước:** `max-width: 560px`, backdrop `rgba(0,0,0,0.6)` + `backdrop-blur(4px)`.

**Sections trong modal:**
1. **Header:** "Tạo profile mới" / "Sửa profile" + nút ✕
2. **Form fields** (mỗi field có label nhỏ `--text-sm`, spacing `16px`):
   - **Tên profile** (input text, required)
   - **Trình duyệt** (Radio group 3 lựa chọn dạng card ngang: Chrome / Edge / Cốc Cốc; hiển thị badge "⚠ Chưa cài" nếu chưa có)
   - **Proxy** (select dropdown có nút "＋ Thêm proxy mới" inline; option "Không dùng proxy")
   - **Ghi chú** (textarea 4 rows, character counter `0/500`)
   - **Tuỳ chọn mặc định** (checkbox list):
     - `☐ Mở ở chế độ ẩn danh`
     - `☐ Chặn truy cập vị trí`
3. **Footer:** nút "Huỷ" (ghost) + "Tạo profile" (primary gradient).

### 4.7. Modal Launch Profile (dialog nhỏ khi bấm "Mở")

Kích thước `max-width: 420px`:

```
┌────────────────────────────────────────┐
│  Mở profile: "Marketing FB #1"         │
│  ─────────────────────────────────     │
│  Trình duyệt: [icon] Chrome            │
│  Proxy: 103.45.12.88:8080 (SOCKS5)     │
│  ─────────────────────────────────     │
│  Tuỳ chọn lần mở này:                  │
│    ☑ Ẩn danh (Incognito)               │
│    ☑ Chặn truy cập vị trí              │
│  ─────────────────────────────────     │
│  [ Huỷ ]              [ 🚀 Mở ngay ]   │
└────────────────────────────────────────┘
```

- Checkbox mặc định lấy từ profile settings.
- Nếu browser chưa cài → nút mở bị disable + text cảnh báo đỏ.

### 4.8. Modal Quản lý Proxy

**Layout:** 2 cột — danh sách trái (300px) + form phải (flex-1).

**Danh sách proxy:** table nhỏ với columns `Name | Type | Host:Port | Actions`.
- Nút test proxy: ping icon, kết quả hiển thị `✅ IP: x.x.x.x` hoặc `❌ Timeout`.
- Badge màu: SOCKS5 xanh lá, HTTP xanh dương, HTTPS tím.

**Form proxy:**
- Name, Type (segmented control 4 nút: HTTP / HTTPS / SOCKS4 / SOCKS5)
- Host, Port (2 cột)
- Username / Password (optional, collapse khi không dùng)
- Nút "Test kết nối" (hiện IP public) + "Lưu"

### 4.9. Toast Notifications

Vị trí: **góc dưới phải**, stack dọc, `max-width: 380px`.

**Cấu trúc:**
```
┌──────────────────────────────────────┐
│ ✅  Profile "Marketing FB #1" đã mở   │
│     Chrome • PID 12345        [×]    │
└──────────────────────────────────────┘
```
- Auto-dismiss sau 4s (info), 6s (warning), không tự tắt (error).
- Icon: ✅ success, ⚠️ warning, ❌ error, ℹ️ info.
- Animation: slide-in từ phải + fade.
- Có thanh progress bar mỏng chạy từ trái sang phải cho auto-dismiss.

### 4.10. Status Bar (dưới cùng, `28px`)

- Trái: `🟢 3 profiles đang mở` (click → filter "Đang mở")
- Giữa: `⚠ Cốc Cốc chưa cài đặt` (nếu có browser thiếu, click → tooltip hướng dẫn)
- Phải: version `v1.0.0` + nút nhỏ mở DevTools (dev mode only).

### 4.11. Empty State

Khi chưa có profile:
- Icon lớn `1024px` (mờ, opacity 0.1) — hình browser + puzzle.
- Text lớn: "Chưa có profile nào"
- Text nhỏ: "Bắt đầu bằng cách tạo profile đầu tiên của bạn"
- Button primary: "+ Tạo profile đầu tiên"

---

## 5. DATA MODEL (SQLite)

**Database path:** `app.getPath('userData')/browser-manager.db`

```sql
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

-- Browsers
CREATE TABLE IF NOT EXISTS browsers (
  id TEXT PRIMARY KEY,             -- 'chrome' | 'edge' | 'coccoc'
  display_name TEXT NOT NULL,
  exe_path TEXT,
  installed INTEGER NOT NULL DEFAULT 0,
  version TEXT,
  last_checked_at TEXT
);

-- Proxies
CREATE TABLE IF NOT EXISTS proxies (
  id TEXT PRIMARY KEY,             -- UUID v4
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('http','https','socks4','socks5')),
  host TEXT NOT NULL,
  port INTEGER NOT NULL CHECK (port BETWEEN 1 AND 65535),
  username TEXT,
  password_enc TEXT,               -- base64 của safeStorage.encryptString()
  last_test_at TEXT,
  last_test_ip TEXT,
  last_test_country TEXT,
  last_test_ok INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Profiles
CREATE TABLE IF NOT EXISTS profiles (
  id TEXT PRIMARY KEY,             -- UUID v4
  name TEXT NOT NULL,
  browser_id TEXT NOT NULL,
  proxy_id TEXT,
  notes TEXT NOT NULL DEFAULT '',
  user_data_dir TEXT NOT NULL UNIQUE,
  incognito_default INTEGER NOT NULL DEFAULT 0,
  block_location_default INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  last_launched_at TEXT,
  FOREIGN KEY (browser_id) REFERENCES browsers(id),
  FOREIGN KEY (proxy_id) REFERENCES proxies(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_profiles_browser ON profiles(browser_id);
CREATE INDEX IF NOT EXISTS idx_profiles_proxy ON profiles(proxy_id);

-- Full-text search on name + notes
CREATE VIRTUAL TABLE IF NOT EXISTS profiles_fts USING fts5(
  profile_id UNINDEXED,
  name,
  notes,
  content='profiles',
  content_rowid='rowid'
);

CREATE TRIGGER IF NOT EXISTS profiles_ai AFTER INSERT ON profiles BEGIN
  INSERT INTO profiles_fts(rowid, profile_id, name, notes)
  VALUES (new.rowid, new.id, new.name, new.notes);
END;

CREATE TRIGGER IF NOT EXISTS profiles_ad AFTER DELETE ON profiles BEGIN
  INSERT INTO profiles_fts(profiles_fts, rowid, profile_id, name, notes)
  VALUES('delete', old.rowid, old.id, old.name, old.notes);
END;

CREATE TRIGGER IF NOT EXISTS profiles_au AFTER UPDATE ON profiles BEGIN
  INSERT INTO profiles_fts(profiles_fts, rowid, profile_id, name, notes)
  VALUES('delete', old.rowid, old.id, old.name, old.notes);
  INSERT INTO profiles_fts(rowid, profile_id, name, notes)
  VALUES (new.rowid, new.id, new.name, new.notes);
END;
```

**Seed data** (khi khởi tạo DB lần đầu):
```sql
INSERT OR IGNORE INTO browsers (id, display_name) VALUES
  ('chrome', 'Google Chrome'),
  ('edge',   'Microsoft Edge'),
  ('coccoc', 'Cốc Cốc');
```

---

## 6. FEATURE SPECIFICATIONS

### 6.1. Browser Detector (`src/main/services/browser-detector.ts`)

**Nhiệm vụ:** Phát hiện browser đã cài, cập nhật DB, trả về list.

**Paths cần check (theo thứ tự ưu tiên):**

```typescript
const BROWSER_PATHS = {
  chrome: [
    '%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe',
    '%ProgramFiles(x86)%\\Google\\Chrome\\Application\\chrome.exe',
    '%LOCALAPPDATA%\\Google\\Chrome\\Application\\chrome.exe',
  ],
  edge: [
    '%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe',
    '%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe',
  ],
  coccoc: [
    '%ProgramFiles%\\CocCoc\\Browser\\Application\\browser.exe',
    '%ProgramFiles(x86)%\\CocCoc\\Browser\\Application\\browser.exe',
    '%LOCALAPPDATA%\\CocCoc\\Browser\\Application\\browser.exe',
  ],
};
```

**Registry fallback** (nếu không tìm thấy qua path):
- `HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\chrome.exe` (default value)
- Tương tự cho `msedge.exe`, `browser.exe`.

**Hàm export:**
```typescript
export async function detectBrowsers(): Promise<BrowserInfo[]>
```
- `BrowserInfo = { id, displayName, installed, exePath, version }`
- `version`: chạy `chrome.exe --version` hoặc đọc từ Registry, có thể bỏ qua nếu khó — chỉ cần `installed`.

**Gọi khi:** app khởi động + nút "Kiểm tra lại" trong Settings.

---

### 6.2. Profile Service (`src/main/services/profile-service.ts`)

**CRUD operations:**

```typescript
createProfile(input: CreateProfileInput): Promise<Profile>
updateProfile(id: string, patch: UpdateProfileInput): Promise<Profile>
deleteProfile(id: string): Promise<void>  // Xoá cả thư mục user-data-dir
listProfiles(filter?: ProfileFilter): Promise<Profile[]>
getProfile(id: string): Promise<Profile | null>
```

**CreateProfileInput:**
```typescript
{
  name: string;
  browserId: 'chrome' | 'edge' | 'coccoc';
  proxyId?: string | null;
  notes?: string;
  incognitoDefault?: boolean;
  blockLocationDefault?: boolean;
}
```

**Logic tạo thư mục:**
```
BASE = path.join(app.getPath('userData'), 'profiles')
user_data_dir = path.join(BASE, browserId, uuid)
mkdirSync(user_data_dir, { recursive: true })
```

**Nếu `blockLocationDefault = true`:** ghi file `Default/Preferences`:
```
<user_data_dir>/Default/Preferences
```
với JSON tối thiểu:
```json
{
  "profile": {
    "default_content_setting_values": {
      "geolocation": 2
    }
  }
}
```

**Delete logic:**
1. Check `isProfileRunning(id)` → nếu running, throw error `PROFILE_IS_RUNNING`.
2. `fs.rmSync(user_data_dir, { recursive: true, force: true })`.
3. Xoá record DB.

---

### 6.3. Browser Launcher (`src/main/services/browser-launcher.ts`)

**Hàm chính:**
```typescript
interface LaunchOptions {
  profileId: string;
  incognito: boolean;
  blockLocation: boolean;
}
launchProfile(opts: LaunchOptions): Promise<{ pid: number }>
```

**Logic:**

1. Load profile + browser + proxy từ DB.
2. Nếu `browser.installed === false` → throw `BROWSER_NOT_INSTALLED`.
3. Nếu `isProfileRunning(profileId)` → throw `PROFILE_ALREADY_RUNNING`.
4. **Chuẩn bị Preferences** (nếu cần thay đổi blockLocation):
   - Đọc `<user_data_dir>/Default/Preferences` (nếu có).
   - Merge `profile.default_content_setting_values.geolocation = blockLocation ? 2 : 0`.
   - Ghi lại file.
5. **Build args:**
   ```typescript
   const args = [
     `--user-data-dir=${profile.user_data_dir}`,
     `--profile-directory=Default`,
     `--no-first-run`,
     `--no-default-browser-check`,
   ];
   
   if (incognito) args.push('--incognito');
   
   if (proxy) {
     args.push(`--proxy-server=${formatProxy(proxy)}`);
     args.push('--proxy-bypass-list=<-loopback>');
   }
   
   // Nếu proxy có auth → load extension
   if (proxy && proxy.username) {
     const extPath = path.join(__dirname, 'resources', 'proxy-extension');
     args.push(`--load-extension=${extPath}`);
     // Ghi config proxy vào userData của extension (xem 6.4)
   }
   ```
6. **Spawn:**
   ```typescript
   const child = spawn(browser.exe_path, args, {
     detached: true,
     stdio: 'ignore',
   });
   child.unref();
   ```
7. **Lưu trạng thái:**
   - Map `pid → profileId` trong bộ nhớ.
   - Cập nhật `last_launched_at` trong DB.
   - Lắng nghe `child.on('exit')` để đánh dấu closed.
8. Emit IPC event `profile:launched` với `{ profileId, pid }`.

**`formatProxy`:**
```typescript
function formatProxy(p: Proxy): string {
  const map = { http: 'http', https: 'https', socks4: 'socks4', socks5: 'socks5' };
  return `${map[p.type]}://${p.host}:${p.port}`;
}
```

**Close profile:** (tính năng phụ, khuyến khích)
```typescript
async function closeProfile(profileId: string): Promise<void>
```
- Tìm PID trong map.
- `process.kill(pid, 'SIGTERM')` → fallback `taskkill /PID <pid> /T /F` sau 3s.

---

### 6.4. Proxy Extension (MV3) cho authenticated proxy

**Đường dẫn:** `resources/proxy-extension/`

**Cấu trúc:**
```
proxy-extension/
├── manifest.json
├── background.js
└── config.json        ← generated per profile (không commit)
```

**`manifest.json`:**
```json
{
  "manifest_version": 3,
  "name": "Proxy Config",
  "version": "1.0.0",
  "permissions": ["proxy", "storage", "webRequest", "webRequestAuthProvider"],
  "host_permissions": ["<all_urls>"],
  "background": { "service_worker": "background.js" }
}
```

**`background.js`:**
```javascript
// Đọc config từ storage (được ghi khi launch)
const config = await chrome.storage.local.get(['proxy']);

if (config.proxy) {
  const { host, port, username, password, type } = config.proxy;
  
  chrome.proxy.settings.set({
    value: {
      mode: 'fixed_servers',
      rules: {
        singleProxy: { scheme: type, host, port },
        bypassList: ['<-loopback>']
      }
    },
    scope: 'regular'
  });
  
  if (username) {
    chrome.webRequest.onAuthRequired.addListener(
      (details, callback) => {
        callback({ authCredentials: { username, password } });
      },
      { urls: ['<all_urls>'] },
      ['asyncBlocking']
    );
  }
}
```

**Cách truyền config cho extension:** 
- Trước khi launch, ghi file `resources/proxy-extension/config.json` với credentials (đã decrypt).
- Extension đọc file qua `fetch(chrome.runtime.getURL('config.json'))` trong `background.js` (đơn giản hơn `chrome.storage`).
- ⚠️ **Bảo mật:** xoá `config.json` ngay sau khi browser khởi động? Hoặc chấp nhận vì file nằm trong app dir, user không thấy. Ghi chú trong code.

---

### 6.5. Process Monitor (`src/main/services/process-monitor.ts`)

**Nhiệm vụ:** Duy trì map `profileId → { pid, running, lastSeen }`.

**Chiến lược hybrid:**

**A. Event-based** (từ `browser-launcher`):
- Khi launch → `map.set(profileId, { pid, running: true })`.
- Khi `child.on('exit')` → `map.set(profileId, { running: false })`.
- Emit IPC `profile:status-changed`.

**B. Polling** (mỗi **3 giây**, dùng PowerShell 1 lần cho cả 3 browser):
```powershell
Get-CimInstance Win32_Process -Filter "Name='chrome.exe' OR Name='msedge.exe' OR Name='browser.exe'" |
  Select-Object ProcessId, Name, CommandLine | ConvertTo-Json
```

Node parse JSON, regex `--user-data-dir="?([^"\s]+)"?` trong `CommandLine`, map về profileId.

**So sánh với map:**
- Process có trong hệ thống nhưng không có trong map → profile "mồ côi" (app vừa restart) → đánh dấu running.
- PID trong map nhưng process đã chết → đánh dấu closed, emit IPC, toast.

**Performance:** Chạy PowerShell mỗi 3s có thể nặng. **Tối ưu:** dùng `child_process.spawn` với `powershell -NoProfile -Command ...` và kill sau 2s nếu chưa xong.

**IPC events emit:**
- `profile:status-changed` — `{ profileId, running: boolean }`

---

### 6.6. Proxy Service (`src/main/services/proxy-service.ts`)

**CRUD:**
```typescript
createProxy(input): Promise<Proxy>
updateProxy(id, patch): Promise<Proxy>
deleteProxy(id): Promise<void>  // SET NULL cho profiles đang dùng
listProxies(): Promise<Proxy[]>
```

**Encryption:**
```typescript
import { safeStorage } from 'electron';

function encryptPassword(plain: string): string {
  return safeStorage.encryptString(plain).toString('base64');
}
function decryptPassword(enc: string): string {
  return safeStorage.decryptString(Buffer.from(enc, 'base64'));
}
```

**Test proxy:**
```typescript
async function testProxy(p: Proxy): Promise<{
  ok: boolean;
  ip?: string;
  country?: string;
  latencyMs?: number;
  error?: string;
}>
```
- Dùng `fetch('http://api.ipify.org?format=json', { proxy: ... })`.
- Node 20+ **không hỗ trợ `proxy` option trong `fetch`** → dùng `undici` hoặc `https-proxy-agent`.
- **Khuyến nghị:** dùng `https-proxy-agent` + `node-fetch` hoặc `axios`.
- Timeout: 8s.
- Nếu proxy có auth → gắn Basic auth.

---

### 6.7. IPC API Contract

**Preload expose** (`window.api`):

```typescript
interface Api {
  // Browsers
  browsers: {
    detect(): Promise<BrowserInfo[]>;
    list(): Promise<BrowserInfo[]>;
  };
  
  // Profiles
  profiles: {
    list(filter?: { browserId?: string; status?: 'running'|'closed'; search?: string }): Promise<Profile[]>;
    get(id: string): Promise<Profile | null>;
    create(input: CreateProfileInput): Promise<Profile>;
    update(id: string, patch: UpdateProfileInput): Promise<Profile>;
    delete(id: string): Promise<void>;
    launch(opts: LaunchOptions): Promise<{ pid: number }>;
    close(id: string): Promise<void>;
    statuses(): Promise<Record<string, boolean>>; // profileId → running
  };
  
  // Proxies
  proxies: {
    list(): Promise<Proxy[]>;
    create(input): Promise<Proxy>;
    update(id, patch): Promise<Proxy>;
    delete(id): Promise<void>;
    test(id: string): Promise<ProxyTestResult>;
  };
  
  // App
  app: {
    openDataFolder(): Promise<void>;
    getVersion(): Promise<string>;
    setTheme(theme: 'dark'|'light'): Promise<void>;
  };
  
  // Events (subscriptions)
  on(channel: string, handler: (...args: any[]) => void): () => void;
  // Channels:
  //   'profile:status-changed' → { profileId, running }
  //   'profile:launched'       → { profileId, pid }
  //   'profile:closed'         → { profileId }
  //   'browsers:updated'       → BrowserInfo[]
}
```

**Tất cả channels cho `ipcMain.handle` phải tuân theo prefix:** `browsers:*`, `profiles:*`, `proxies:*`, `app:*`.

---

## 7. FILE STRUCTURE

```
browser-profile-manager/
├── package.json
├── tsconfig.json
├── electron.vite.config.ts        ← electron-vite (đơn giản hơn electron-forge)
├── tailwind.config.js
├── postcss.config.js
├── electron-builder.yml
├── SPEC.md                        ← file này
├── resources/
│   └── proxy-extension/
│       ├── manifest.json
│       └── background.js
├── src/
│   ├── main/
│   │   ├── index.ts               ← entry main
│   │   ├── db.ts                  ← khởi tạo SQLite + schema
│   │   ├── ipc-handlers.ts        ← register tất cả ipcMain.handle
│   │   ├── services/
│   │   │   ├── browser-detector.ts
│   │   │   ├── browser-launcher.ts
│   │   │   ├── profile-service.ts
│   │   │   ├── proxy-service.ts
│   │   │   ├── process-monitor.ts
│   │   │   └── prefs-manager.ts
│   │   └── utils/
│   │       ├── paths.ts
│   │       └── crypto.ts
│   ├── preload/
│   │   └── index.ts               ← contextBridge expose window.api
│   ├── renderer/
│   │   ├── index.html
│   │   ├── main.tsx
│   │   ├── App.tsx
│   │   ├── styles/
│   │   │   ├── tokens.css
│   │   │   └── globals.css
│   │   ├── stores/
│   │   │   ├── useProfileStore.ts
│   │   │   ├── useProxyStore.ts
│   │   │   ├── useBrowserStore.ts
│   │   │   └── useUIStore.ts
│   │   ├── components/
│   │   │   ├── layout/
│   │   │   │   ├── TitleBar.tsx
│   │   │   │   ├── Sidebar.tsx
│   │   │   │   └── StatusBar.tsx
│   │   │   ├── profile/
│   │   │   │   ├── ProfileGrid.tsx
│   │   │   │   ├── ProfileCard.tsx
│   │   │   │   ├── ProfileModal.tsx
│   │   │   │   └── LaunchModal.tsx
│   │   │   ├── proxy/
│   │   │   │   ├── ProxyManagerModal.tsx
│   │   │   │   └── ProxyForm.tsx
│   │   │   ├── ui/
│   │   │   │   ├── Button.tsx
│   │   │   │   ├── Input.tsx
│   │   │   │   ├── Select.tsx
│   │   │   │   ├── Modal.tsx
│   │   │   │   ├── Toast.tsx
│   │   │   │   ├── Badge.tsx
│   │   │   │   └── Switch.tsx
│   │   │   └── BrowserIcon.tsx
│   │   └── lib/
│   │       ├── format.ts
│   │       └── cn.ts              ← clsx + tailwind-merge
│   └── shared/
│       └── types.ts               ← types dùng chung main/renderer
```

---

## 8. IMPLEMENTATION ORDER (cho Codex)

Thực hiện **tuần tự** theo thứ tự dưới. Mỗi bước phải chạy được (build + mở app) trước khi sang bước sau.

### Step 1 — Setup project
1. `npm create @quick-start/electron@latest` (chọn React + TypeScript).
2. Cài deps: `tailwindcss postcss autoprefixer`, `zustand`, `lucide-react`, `framer-motion`, `@radix-ui/react-dialog @radix-ui/react-select @radix-ui/react-switch`, `better-sqlite3`, `ps-list`, `https-proxy-agent`, `node-fetch`, `clsx tailwind-merge`, `uuid`.
3. Config Tailwind với tokens ở Section 3.
4. Tạo `tokens.css` + import vào `globals.css`.

### Step 2 — Main process skeleton
1. Tạo `db.ts` với schema từ Section 5. Seed browsers.
2. `browser-detector.ts` + IPC `browsers:detect`, `browsers:list`.
3. Verify bằng cách log ra console khi app start.

### Step 3 — Preload + API surface
1. Viết `preload/index.ts` với full `window.api` theo Section 6.7 (stub trước).
2. Type declarations cho `window.api` trong `src/renderer/env.d.ts`.

### Step 4 — Layout & design system
1. `TitleBar.tsx` (frameless, kéo được).
2. `Sidebar.tsx` với browser list (gọi `window.api.browsers.list()`).
3. `StatusBar.tsx`.
4. Empty state + Profile grid placeholder.
5. **Verify:** app mở, thấy sidebar với 3 browser + status dot đúng.

### Step 5 — Profile CRUD
1. `profile-service.ts` + IPC `profiles:*`.
2. `ProfileCard.tsx`, `ProfileGrid.tsx`, `ProfileModal.tsx`.
3. Tạo/xoá/sửa profile hoạt động.
4. Search + filter chips.

### Step 6 — Proxy CRUD + test
1. `proxy-service.ts` + IPC.
2. `ProxyManagerModal.tsx` + form.
3. Test connection.

### Step 7 — Launch flow
1. `browser-launcher.ts` (chưa cần extension auth).
2. `LaunchModal.tsx`.
3. `prefs-manager.ts` cho block location.
4. Test: launch 1 profile → browser mở đúng user-data-dir.

### Step 8 — Proxy extension cho auth
1. Tạo `resources/proxy-extension/`.
2. Logic ghi config trước launch.
3. Test với proxy có user/pass.

### Step 9 — Process monitor
1. `process-monitor.ts` hybrid.
2. IPC events + subscription ở renderer.
3. Status dot realtime, toast khi đóng.

### Step 10 — Polish
1. Toast system hoàn chỉnh.
2. Animations (framer-motion).
3. Light theme toggle.
4. Empty states, loading skeletons.
5. Error handling + user-friendly messages (tiếng Việt).

### Step 11 — Package
1. `electron-builder.yml` target NSIS x64.
2. Icon app (tạo `build/icon.ico` 256px).
3. `npm run build && npm run dist`.
4. Test installer trên máy sạch (hoặc VM).

---

## 9. ERROR HANDLING — MESSAGES (TIẾNG VIỆT)

Map các error code thành message hiển thị cho user:

| Code | Message |
|---|---|
| `BROWSER_NOT_INSTALLED` | "Trình duyệt {name} chưa được cài đặt trên máy tính." |
| `PROFILE_ALREADY_RUNNING` | "Profile này đang được mở. Vui lòng đóng trước khi mở lại." |
| `PROFILE_IS_RUNNING` | "Không thể xoá profile đang mở. Hãy đóng trình duyệt trước." |
| `PROXY_TEST_FAILED` | "Không thể kết nối proxy: {reason}" |
| `DIR_PERMISSION_DENIED` | "Không có quyền truy cập thư mục. Hãy chạy ứng dụng với quyền Administrator." |
| `DB_CORRUPTED` | "Cơ sở dữ liệu bị lỗi. Ứng dụng sẽ tạo lại dữ liệu mới." |
| `SPAWN_FAILED` | "Không thể khởi chạy trình duyệt: {err}" |

---

## 10. ACCEPTANCE CRITERIA (Definition of Done)

Mỗi mục dưới phải pass trước khi coi là hoàn thành dự án:

- [ ] **Phát hiện browser:** App mở → thấy Chrome/Edge/Cốc Cốc với badge ✅/⚠ đúng thực tế.
- [ ] **Cảnh báo thiếu browser:** Nếu gỡ Cốc Cốc, app hiển thị cảnh báo ở sidebar + status bar.
- [ ] **Tạo profile:** Tạo mới → xuất hiện card trong grid, thư mục `user-data-dir` được tạo.
- [ ] **Xoá profile:** Xoá → card biến mất, thư mục bị xoá. Đang mở → chặn xoá + báo lỗi.
- [ ] **Ghi chú:** Sửa ghi chú → lưu ngay, hiển thị trong card preview.
- [ ] **Proxy CRUD:** Tạo proxy HTTP + SOCKS5, test thành công, hiển thị IP.
- [ ] **Gán proxy:** Gán proxy cho profile → launch → kiểm tra IP ra đúng proxy.
- [ ] **Proxy auth:** Proxy user/pass hoạt động qua extension.
- [ ] **Launch incognito:** Checkbox ẩn danh → cửa sổ incognito thật sự (Ctrl+Shift+N style).
- [ ] **Block location:** Checkbox chặn vị trí → `https://www.google.com/maps` không đọc được GPS.
- [ ] **Trạng thái realtime:** Mở profile → dot xanh trong < 1s. Đóng browser thủ công → dot xám trong < 5s.
- [ ] **Toast:** Có toast khi mở/đóng/lỗi.
- [ ] **Dark/Light mode:** Toggle hoạt động, không vỡ màu.
- [ ] **Installer:** `.exe` cài được trên Windows 10/11 sạch, không cần cài runtime ngoài.
- [ ] **Không crash:** Restart app 5 lần liên tiếp không lỗi.
- [ ] **Đa profile cùng lúc:** Mở 3 profile Chrome song song, mỗi cái dùng user-data-dir riêng, proxy riêng.

---

## 11. GHI CHÚ KỸ THUẬT QUAN TRỌNG

1. **`--load-extension` trên Chromium mới:** Chỉ hoạt động với `--disable-extensions-except` đi kèm hoặc `--enable-features`. Test kỹ. Nếu gặp vấn đề → chuyển sang giải pháp local proxy forwarder.

2. **Cốc Cốc CLI:** Cốc Cốc là fork Chromium nên nhận hầu hết flags của Chrome, nhưng có thể khác biệt nhỏ ở `--user-data-dir`. **Test sớm ở Step 7** — đây là điểm rủi ro cao nhất.

3. **Preferences schema:** Chromium thay đổi schema theo version. Khi ghi `Preferences`, cần **merge** với file hiện có (nếu tồn tại) thay vì ghi đè toàn bộ.

4. **Lock file profile:** Khi launch, Chromium tự tạo `lockfile` trong `user-data-dir`. Nếu process bị kill đột ngột, lockfile còn sót → lần launch sau bị "profile đang được sử dụng". Xử lý: khi `isProfileRunning()` trả về false (không có process), xoá `lockfile` trước khi launch.

5. **Security:** Password proxy phải được mã hoá bằng `safeStorage`. Không lưu plaintext. Khi xuất JSON backup → không xuất password.

6. **Windows-only:** Dự án này **chỉ target Windows**. Không cần code cho macOS/Linux (nhưng vẫn để platform check để tránh crash nếu user cố chạy).

7. **Performance:** `better-sqlite3` synchronous nhưng rất nhanh. Với < 1000 profiles không cần worker thread.

8. **Bundle size:** Với `electron-builder`, dùng NSIS để giảm size. Loại trừ `node_modules` không cần thiết qua `files` config.

---

## 12. VÍ DỤ CODE QUAN TRỌNG

### 12.1. `src/main/services/browser-launcher.ts` (core)

```typescript
import { spawn } from 'node:child_process';
import * as path from 'node:path';
import * as fs from 'node:fs';
import { app } from 'electron';
import { getProfile, getBrowser, getProxy } from './profile-service';
import { decryptPassword } from '../utils/crypto';
import { processMonitor } from './process-monitor';
import { mergePreferences } from './prefs-manager';

export interface LaunchOptions {
  profileId: string;
  incognito: boolean;
  blockLocation: boolean;
}

export async function launchProfile(opts: LaunchOptions): Promise<{ pid: number }> {
  const profile = await getProfile(opts.profileId);
  if (!profile) throw new AppError('PROFILE_NOT_FOUND');
  
  const browser = await getBrowser(profile.browserId);
  if (!browser?.installed || !browser.exePath) {
    throw new AppError('BROWSER_NOT_INSTALLED', { name: browser?.displayName ?? profile.browserId });
  }
  
  if (processMonitor.isRunning(profile.id)) {
    throw new AppError('PROFILE_ALREADY_RUNNING');
  }
  
  const proxy = profile.proxyId ? await getProxy(profile.proxyId) : null;
  
  // 1. Chuẩn bị Preferences
  await mergePreferences(profile.userDataDir, {
    profile: {
      default_content_setting_values: {
        geolocation: opts.blockLocation ? 2 : 0,
      },
    },
  });
  
  // 2. Xoá lockfile nếu còn sót
  const lockPath = path.join(profile.userDataDir, 'lockfile');
  if (fs.existsSync(lockPath)) {
    try { fs.unlinkSync(lockPath); } catch {}
  }
  
  // 3. Build args
  const args: string[] = [
    `--user-data-dir=${profile.userDataDir}`,
    `--profile-directory=Default`,
    `--no-first-run`,
    `--no-default-browser-check`,
  ];
  
  if (opts.incognito) args.push('--incognito');
  
  if (proxy) {
    args.push(`--proxy-server=${proxy.type}://${proxy.host}:${proxy.port}`);
    args.push('--proxy-bypass-list=<-loopback>');
    
    if (proxy.username && proxy.passwordEnc) {
      const extPath = path.join(app.getAppPath(), 'resources', 'proxy-extension');
      const cfgPath = path.join(extPath, 'config.json');
      
      fs.writeFileSync(cfgPath, JSON.stringify({
        proxy: {
          type: proxy.type,
          host: proxy.host,
          port: proxy.port,
          username: proxy.username,
          password: decryptPassword(proxy.passwordEnc),
        },
      }));
      
      args.push(`--load-extension=${extPath}`);
    }
  }
  
  // 4. Spawn
  const child = spawn(browser.exePath, args, {
    detached: true,
    stdio: 'ignore',
  });
  child.unref();
  
  if (!child.pid) throw new AppError('SPAWN_FAILED');
  
  processMonitor.attach(profile.id, child.pid);
  
  return { pid: child.pid };
}
```

### 12.2. `src/renderer/components/profile/ProfileCard.tsx`

```tsx
import { motion } from 'framer-motion';
import { Play, Settings, Trash2, Globe, FileText } from 'lucide-react';
import { BrowserIcon } from '../BrowserIcon';
import { cn } from '../../lib/cn';
import type { Profile } from '../../../shared/types';

interface Props {
  profile: Profile;
  running: boolean;
  onLaunch: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

export function ProfileCard({ profile, running, onLaunch, onEdit, onDelete }: Props) {
  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      className={cn(
        'group relative rounded-[14px] border bg-[--bg-elevated] p-4',
        'transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[--shadow-md]',
        running
          ? 'border-[--success]/40 before:absolute before:left-0 before:top-3 before:bottom-3 before:w-[3px] before:rounded-r before:bg-[--success]'
          : 'border-[--border-subtle] hover:border-[--border-strong]'
      )}
    >
      {/* Header */}
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[--bg-surface]">
          <BrowserIcon browserId={profile.browserId} size={22} />
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-[15px] font-semibold text-[--text-primary]">
            {profile.name}
          </h3>
          <p className="text-[12px] text-[--text-muted]">
            {profile.browserId === 'chrome' ? 'Chrome'
              : profile.browserId === 'edge' ? 'Edge' : 'Cốc Cốc'}
          </p>
        </div>
        <StatusDot running={running} />
      </div>

      {/* Proxy */}
      {profile.proxy && (
        <div className="mt-3 flex items-center gap-2 font-mono text-[12px] text-[--text-secondary]">
          <Globe className="h-3.5 w-3.5" />
          <span className="truncate">
            {profile.proxy.host}:{profile.proxy.port}
          </span>
          <span className="rounded bg-[--bg-surface] px-1.5 py-0.5 text-[10px] uppercase text-[--text-muted]">
            {profile.proxy.type}
          </span>
        </div>
      )}

      {/* Note */}
      {profile.notes && (
        <div className="mt-2 flex items-start gap-2 text-[12px] text-[--text-secondary]">
          <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <p className="line-clamp-2">{profile.notes}</p>
        </div>
      )}

      {/* Actions */}
      <div className="mt-4 flex items-center gap-2">
        <button
          onClick={onLaunch}
          className={cn(
            'flex flex-1 items-center justify-center gap-2 rounded-[10px] px-3 py-2',
            'text-[13px] font-medium transition-all',
            running
              ? 'bg-[--danger-soft] text-[--danger] hover:bg-[--danger]/25'
              : 'bg-gradient-to-r from-[--accent-from] to-[--accent-to] text-white hover:opacity-90'
          )}
        >
          <Play className="h-3.5 w-3.5" />
          {running ? 'Đang mở' : 'Mở'}
        </button>
        <IconButton onClick={onEdit} title="Sửa"><Settings className="h-4 w-4" /></IconButton>
        <IconButton onClick={onDelete} title="Xoá" danger><Trash2 className="h-4 w-4" /></IconButton>
      </div>
    </motion.div>
  );
}

function StatusDot({ running }: { running: boolean }) {
  return (
    <div className="relative flex h-3 w-3">
      {running && (
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[--success] opacity-60" />
      )}
      <span
        className={cn(
          'relative inline-flex h-3 w-3 rounded-full',
          running ? 'bg-[--success]' : 'bg-[--text-muted]'
        )}
      />
    </div>
  );
}

function IconButton({ children, onClick, title, danger }: any) {
  return (
    <button
      onClick={onClick}
      title={title}
      className={cn(
        'flex h-8 w-8 items-center justify-center rounded-[8px] transition-colors',
        danger
          ? 'text-[--text-secondary] hover:bg-[--danger-soft] hover:text-[--danger]'
          : 'text-[--text-secondary] hover:bg-[--bg-hover] hover:text-[--text-primary]'
      )}
    >
      {children}
    </button>
  );
}
```

### 12.3. `tailwind.config.js`

```js
export default {
  content: ['./src/renderer/**/*.{ts,tsx,html}'],
  darkMode: ['class', '[data-theme="dark"]'],
  theme: {
    extend: {
      colors: {
        bg: {
          base: 'var(--bg-base)',
          elevated: 'var(--bg-elevated)',
          surface: 'var(--bg-surface)',
          hover: 'var(--bg-hover)',
          active: 'var(--bg-active)',
        },
        border: {
          subtle: 'var(--border-subtle)',
          DEFAULT: 'var(--border-default)',
          strong: 'var(--border-strong)',
        },
        text: {
          primary: 'var(--text-primary)',
          secondary: 'var(--text-secondary)',
          muted: 'var(--text-muted)',
        },
        accent: {
          from: 'var(--accent-from)',
          to: 'var(--accent-to)',
          solid: 'var(--accent-solid)',
        },
      },
      fontFamily: {
        sans: ['Inter', 'Segoe UI', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'Cascadia Code', 'monospace'],
      },
    },
  },
  plugins: [],
};
```

---

**HẾT SPEC**

> Khi implement, hãy làm đúng theo thứ tự Section 8. Nếu gặp blocker ở bất kỳ bước nào (đặc biệt là Cốc Cốc CLI hoặc proxy auth), hãy dừng lại, ghi log rõ ràng và đề xuất phương án thay thế trước khi tiếp tục.