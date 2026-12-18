# UI_SPEC.md — Browser Profile Manager

> **Single source of truth cho UI.** Mọi component phải tuân theo spec này.
> File này gồm: Design System + Component Recipes + Reference Implementation.
> Nếu cần mở rộng → cập nhật spec trước, code sau.

**Phiên bản:** 1.0.0
**Cập nhật lần cuối:** 2024
**Ngôn ngữ UI:** Tiếng Việt
**Theme mặc định:** Dark

---

## MỤC LỤC

1. [Triết lý thiết kế](#1-triết-lý-thiết-kế)
2. [Design Tokens](#2-design-tokens)
3. [Icon System](#3-icon-system)
4. [Layout](#4-layout)
5. [Component Recipes](#5-component-recipes)
6. [Patterns](#6-patterns)
7. [Motion Recipes](#7-motion-recipes)
8. [Accessibility](#8-accessibility)
9. [Do & Don't](#9-do--dont)
10. [Checklist Review](#10-checklist-review)
11. [Reference Implementation (Mockup Code)](#11-reference-implementation-mockup-code)

---

## 1. TRIẾT LÝ THIẾT KẾ

### 1.1. Tuyên ngôn

> **Modern, dark-first, tối giản nhưng giàu thông tin.**
> Mỗi pixel phải có lý do tồn tại. Ưu tiên **density vừa phải** — đủ thoáng để scan nhanh, đủ dày để thấy nhiều profile cùng lúc.

### 1.2. Nguyên tắc

| # | Nguyên tắc | Áp dụng |
|---|---|---|
| 1 | **Content-first** | Không trang trí thừa. Mỗi element phải có chức năng. |
| 2 | **Accent có chủ đích** | Gradient indigo→violet **chỉ** cho primary CTA và trạng thái active. |
| 3 | **Semantic colors trung thành** | Xanh luôn = success, đỏ = danger, vàng = warning. |
| 4 | **Elevation có hierarchy** | 4 tầng: `base` → `elevated` → `surface` → `hover`. |
| 5 | **Motion nhanh, tự nhiên** | Hover 120ms, modal 200ms. Easing `ease-out` mặc định. |
| 6 | **Feedback tức thì** | Mọi action < 200ms phải có visual feedback. |
| 7 | **Dark mode là mặc định** | Light mode là override qua CSS variables. |
| 8 | **Vietnamese-first** | Text tiếng Việt, không hardcode English. |

### 1.3. Cảm hứng

- **Linear** — typography, sidebar, command palette
- **Raycast** — dark theme, gradient accent, motion
- **Arc Browser** — card elevation, soft borders
- **Vercel Dashboard** — data density, subtle borders

---

## 2. DESIGN TOKENS

> **File:** `src/renderer/styles/tokens.css`
> **Nguyên tắc:** Token là CSS variables. Tailwind đọc qua `var(--*)`. Không hardcode hex trong component.

### 2.1. Color — Dark Theme (mặc định)

```css
:root {
  /* ── Surface hierarchy ──────────────────────────────── */
  --bg-base:        #0B0D12;   /* Nền toàn app */
  --bg-elevated:    #131722;   /* Card, panel, sidebar */
  --bg-surface:     #1A1F2E;   /* Input, badge nền, chip */
  --bg-hover:       #232A3D;   /* Hover state cho item */
  --bg-active:      #2A3149;   /* Selected state */

  /* ── Borders ────────────────────────────────────────── */
  --border-subtle:  #1E2434;   /* Divider mặc định */
  --border-default: #2A3149;   /* Border input, card thường */
  --border-strong:  #3B4563;   /* Border khi hover, focus ring nhẹ */

  /* ── Text ───────────────────────────────────────────── */
  --text-primary:   #F1F5F9;   /* Heading, body chính */
  --text-secondary: #A0AEC0;   /* Body phụ, label */
  --text-muted:     #64748B;   /* Metadata, placeholder */
  --text-disabled:  #475569;   /* Disabled */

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
```

### 2.2. Color — Light Theme (override)

```css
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
```

**Quy tắc chuyển theme:** Set `data-theme="light"` trên `<html>`. Không sửa component.

### 2.3. Typography

```css
--font-sans: 'Inter', 'Segoe UI', system-ui, -apple-system, sans-serif;
--font-mono: 'JetBrains Mono', 'Cascadia Code', 'Consolas', monospace;
```

| Token | Size | Weight | Line-height | Dùng cho |
|---|---|---|---|---|
| `text-xs` | 11px | 600 | 1.4 | Section label, badge uppercase |
| `text-sm` | 12px | 400 | 1.5 | Metadata, helper text |
| `text-base` | 13px | 400/500 | 1.5 | Body chính, button, input |
| `text-md` | 14px | 400 | 1.6 | Body dài (textarea) |
| `text-lg` | 15px | 600 | 1.4 | Card title, modal title |
| `text-xl` | 20px | 600 | 1.3 | Section heading |
| `text-2xl` | 24px | 600 | 1.2 | Page title |

**Quy tắc:**
- Không font-weight < 400 hoặc > 700.
- Heading: `letter-spacing: -0.01em`.
- Uppercase label: `letter-spacing: 0.05em` + `text-xs`.
- Mono cho: URL proxy, đường dẫn, PID, IP, host:port, version.

### 2.4. Spacing Scale

Tailwind mặc định (`1 = 4px`):

| Tên | px | Dùng cho |
|---|---|---|
| `1` | 4 | Gap icon + text nhỏ |
| `2` | 8 | Gap list item nhỏ |
| `3` | 12 | Padding button nhỏ, gap action |
| `4` | 16 | Padding card, gap grid |
| `5` | 20 | Padding modal header |
| `6` | 24 | Padding modal body |
| `8` | 32 | Padding page container |

### 2.5. Border Radius

```css
--r-sm:   6px;    /* Badge, chip */
--r-md:   10px;   /* Button, input, sidebar item */
--r-lg:   14px;   /* Card, panel */
--r-xl:   20px;   /* Modal */
--r-full: 9999px; /* Avatar, dot, pill */
```

**Quy tắc:** Radius con ≤ radius cha. Card `14px` → button `10px` → badge `6px`.

### 2.6. Motion

```css
--ease-out:    cubic-bezier(0.16, 1, 0.3, 1);
--ease-spring: cubic-bezier(0.34, 1.56, 0.64, 1);
--ease-in:     cubic-bezier(0.4, 0, 1, 1);

--dur-fast:  120ms;
--dur-base:  200ms;
--dur-slow:  320ms;
```

**Quy tắc:**
- Hover/focus → `dur-fast ease-out`.
- Modal enter/exit → `dur-base ease-out`.
- Toast slide → `dur-slow ease-out`.
- Không dùng `linear` trừ progress bar.
- Không dùng `ease-in` cho enter.

### 2.7. Z-index Scale

```
z-0   → Base content
z-10  → Sticky headers
z-20  → Sidebar overlay
z-30  → Dropdown, tooltip
z-40  → Toast
z-50  → Modal backdrop + modal
z-60  → Critical overlay
```

---

## 3. ICON SYSTEM

### 3.1. Nguồn

- **Lucide React** (`lucide-react`) — toàn bộ icon UI.
- **SVG inline** — browser logos (Chrome, Edge, Cốc Cốc).

### 3.2. Kích thước chuẩn

| Context | Size | Class |
|---|---|---|
| Trong button | 16px | `h-4 w-4` |
| Sidebar item | 16px | `h-4 w-4` |
| Badge/nhỏ | 14px | `h-3.5 w-3.5` |
| Empty state hero | 40px | `h-10 w-10` |
| Browser logo card | 22px | `size={22}` |
| Browser logo sidebar | 18px | `size={18}` |
| Browser logo selector | 26px | `size={26}` |

### 3.3. Stroke width

- Lucide mặc định: `2`.
- Check dấu trong checkbox: `strokeWidth={3}`.

### 3.4. Browser Logos

SVG inline, không dùng thư viện ngoài.

```tsx
<BrowserIcon id="chrome" size={22} />
<BrowserIcon id="edge" size={22} />
<BrowserIcon id="coccoc" size={22} />
```

Chỉ render SVG. Background badge bọc ngoài do component cha quyết định.

---

## 4. LAYOUT

### 4.1. App Shell

```
┌─────────────────────────────────────────────────────────────┐
│  TitleBar (40px, shrink-0)                                  │
├──────────────┬──────────────────────────────────────────────┤
│              │  Header (shrink-0, px-8 pt-6 pb-4)           │
│  Sidebar     ├──────────────────────────────────────────────┤
│  (240px,     │                                              │
│   shrink-0,  │  Main Content (flex-1, overflow-y-auto)      │
│   border-r)  │                                              │
│              │                                              │
├──────────────┴──────────────────────────────────────────────┤
│  StatusBar (28px, shrink-0, border-t)                       │
└─────────────────────────────────────────────────────────────┘
```

**Root container:**
```tsx
<div className="flex h-screen flex-col overflow-hidden bg-[var(--bg-base)] text-[var(--text-primary)]">
```

### 4.2. Title Bar

- Height: `40px` (`h-10`).
- Background: `--bg-base`.
- Border-bottom: `1px --border-subtle`.
- Draggable: `style={{ WebkitAppRegion: 'drag' }}`.
- Buttons: `style={{ WebkitAppRegion: 'no-drag' }}`.
- Left: App icon 20x20 gradient + "Browser Manager".
- Right: 3 WinBtn 44x40.

**WinBtn:**
- Size: `w-11 h-10`.
- Icon: `h-3.5 w-3.5`.
- Hover: `bg-[var(--bg-hover)]`.
- Close: `hover:bg-[var(--danger)] hover:text-white`.

### 4.3. Sidebar

- Width: `240px` (`w-60`).
- Background: `--bg-elevated`.
- Border-right: `1px --border-subtle`.
- Structure: `flex flex-col`, body `flex-1 overflow-y-auto p-3`, footer `border-t p-3`.

**Chứa:**
1. Section "Trình duyệt" (SectionLabel + list SidebarItem).
2. Divider `h-px bg-[var(--border-subtle)] my-4`.
3. Section "Proxy".
4. Footer: nút "Cài đặt".

### 4.4. Main Content

**Header:**
- Padding: `px-8 pt-6 pb-4`.
- Row 1: `flex items-end justify-between` — title + CTA.
- Row 2: search + segmented filter.

**Body:**
- Padding: `px-8 pb-6`.
- Grid: `grid grid-cols-[repeat(auto-fill,minmax(320px,1fr))] gap-4`.

### 4.5. Status Bar

- Height: `28px` (`h-7`).
- Background: `--bg-base`.
- Border-top: `1px --border-subtle`.
- Layout: `flex items-center justify-between text-xs text-[var(--text-muted)] px-4`.

---

## 5. COMPONENT RECIPES

### 5.1. Button

#### Primary

**Dùng cho:** CTA chính (Tạo profile, Mở, Lưu).

```tsx
<button className="
  flex items-center gap-2 rounded-lg px-4 py-2
  text-base font-medium text-white
  bg-gradient-to-r from-[var(--accent-from)] to-[var(--accent-to)]
  shadow-[var(--shadow-glow)]
  transition-all duration-150
  hover:opacity-90
  disabled:opacity-40 disabled:cursor-not-allowed disabled:shadow-none
">
  <Plus className="h-4 w-4" />
  Tạo profile
</button>
```

| State | Thay đổi |
|---|---|
| Hover | `opacity-90` |
| Active | `scale-95` (optional) |
| Focus | `ring-2 ring-[var(--accent-solid)] ring-offset-2 ring-offset-[var(--bg-base)]` |
| Disabled | `opacity-40 cursor-not-allowed shadow-none` |

#### Ghost

**Dùng cho:** Action phụ (Huỷ, Đóng).

```tsx
<button className="
  rounded-lg px-4 py-2
  text-base font-medium text-[var(--text-primary)]
  bg-[var(--bg-surface)] border border-[var(--border-default)]
  transition-colors duration-150
  hover:bg-[var(--bg-hover)] hover:border-[var(--border-strong)]
">
  Huỷ
</button>
```

#### Danger

**Dùng cho:** Action phá huỷ (Đóng profile đang mở).

```tsx
<button className="
  flex items-center gap-2 rounded-lg px-4 py-2
  text-base font-medium
  bg-[var(--danger-soft)] text-[var(--danger)]
  transition-colors duration-150
  hover:bg-[var(--danger)]/25
">
  <Play className="h-3.5 w-3.5" />
  Đóng
</button>
```

#### Icon Button

**Dùng cho:** Action nhỏ không label (Sửa, Xoá card).

```tsx
<button className="
  flex items-center justify-center h-8 w-8 rounded-lg
  text-[var(--text-secondary)]
  transition-colors duration-150
  hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]
">
  <Settings className="h-4 w-4" />
</button>
```

Danger variant: `hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]`.

#### Link

```tsx
<button className="text-sm text-[var(--text-muted)] hover:text-[var(--text-secondary)] transition-colors">
  Đóng
</button>
```

---

### 5.2. Input (text)

```tsx
<input className="
  w-full rounded-lg
  border border-[var(--border-subtle)] bg-[var(--bg-surface)]
  px-3 py-2
  text-base text-[var(--text-primary)]
  placeholder:text-[var(--text-muted)]
  outline-none
  transition-all duration-150
  focus:border-[var(--accent-solid)] focus:shadow-[var(--shadow-glow)]
" />
```

**Mono variant:** thêm `font-mono` (host, port).

**Search variant:** bọc `<div className="relative">` + icon `absolute left-3 top-1/2 -translate-y-1/2` + input `pl-9`.

---

### 5.3. Textarea

```tsx
<textarea className="
  w-full resize-none rounded-lg
  border border-[var(--border-subtle)] bg-[var(--bg-surface)]
  px-3 py-2 text-base text-[var(--text-primary)]
  placeholder:text-[var(--text-muted)] outline-none
  focus:border-[var(--accent-solid)]
" rows={3} />
```

Luôn `resize-none`. Character counter bên dưới `text-xs text-[var(--text-muted)] text-right mt-1`.

---

### 5.4. Select

```tsx
<select className="
  w-full rounded-lg
  border border-[var(--border-subtle)] bg-[var(--bg-surface)]
  px-3 py-2 text-base text-[var(--text-primary)]
  outline-none focus:border-[var(--accent-solid)]
">
  <option value="">Không dùng proxy</option>
</select>
```

---

### 5.5. Checkbox / Checkcard

#### A. Checkbox inline

```tsx
<button onClick={toggle} className="flex items-center gap-2">
  <div className={cn(
    'flex h-4 w-4 items-center justify-center rounded border transition-colors',
    checked
      ? 'border-[var(--accent-solid)] bg-[var(--accent-solid)]'
      : 'border-[var(--border-strong)]'
  )}>
    {checked && <Check className="h-3 w-3 text-white" strokeWidth={3} />}
  </div>
  <span className="text-base">{label}</span>
</button>
```

#### B. Checkcard (modal options)

```tsx
<button
  onClick={() => onChange(!checked)}
  className={cn(
    'flex w-full items-start gap-3 rounded-lg border p-3 text-left transition-colors',
    checked
      ? 'border-[var(--accent-solid)] bg-[var(--accent-soft)]'
      : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[var(--border-strong)]'
  )}
>
  <CheckboxVisual checked={checked} />
  <span className="shrink-0 text-[var(--text-secondary)]">{icon}</span>
  <div className="min-w-0 flex-1">
    <div className="text-base font-medium">{title}</div>
    <div className="text-xs text-[var(--text-muted)]">{desc}</div>
  </div>
</button>
```

**Ứng dụng:** "Ẩn danh (Incognito)", "Chặn truy cập vị trí".

---

### 5.6. Radio Card (browser selector)

```tsx
<div className="grid grid-cols-3 gap-2">
  {BROWSERS.map(b => (
    <button
      key={b.id}
      onClick={() => setBrowser(b.id)}
      className={cn(
        'relative flex flex-col items-center gap-1.5 rounded-lg border p-3 transition-all',
        browser === b.id
          ? 'border-[var(--accent-solid)] bg-[var(--accent-soft)]'
          : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]'
      )}
    >
      <BrowserIcon id={b.id} size={26} />
      <span className="text-sm font-medium">{b.name}</span>
      {!b.installed && (
        <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-[var(--warning)] text-[10px] font-semibold text-black">
          ⚠
        </span>
      )}
    </button>
  ))}
</div>
```

---

### 5.7. Switch (toggle)

```tsx
<button
  role="switch"
  aria-checked={checked}
  onClick={() => onChange(!checked)}
  className={cn(
    'relative inline-flex h-5 w-9 shrink-0 rounded-full transition-colors',
    checked ? 'bg-[var(--accent-solid)]' : 'bg-[var(--border-strong)]'
  )}
>
  <span className={cn(
    'absolute top-0.5 h-4 w-4 rounded-full bg-white transition-transform',
    checked ? 'translate-x-[18px]' : 'translate-x-0.5'
  )} />
</button>
```

---

### 5.8. Modal (base)

**Backdrop:**
```tsx
<motion.div
  initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
  transition={{ duration: 0.15 }}
  className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
  onClick={onClose}
>
```

**Dialog:**
```tsx
<motion.div
  initial={{ scale: 0.96, opacity: 0 }}
  animate={{ scale: 1, opacity: 1 }}
  exit={{ scale: 0.96, opacity: 0 }}
  transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
  onClick={e => e.stopPropagation()}
  style={{ width, maxWidth: '100%' }}
  className="max-h-[90vh] overflow-y-auto rounded-2xl border border-[var(--border-default)] bg-[var(--bg-elevated)] p-5 shadow-[var(--shadow-lg)]"
>
```

**Kích thước chuẩn:**

| Modal | Width |
|---|---|
| Launch | `440px` |
| Profile create/edit | `560px` |
| Proxy manager (2 cột) | `720px` |

**Header pattern:**
```tsx
<div className="flex items-start justify-between">
  <div>
    <h2 className="text-lg font-semibold">{title}</h2>
    {subtitle && <p className="mt-0.5 text-base text-[var(--text-muted)]">{subtitle}</p>}
  </div>
  <ModalClose onClick={onClose} />
</div>
```

**ModalClose:**
```tsx
<button onClick={onClick}
  className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]">
  <X className="h-4 w-4" />
</button>
```

**Footer:**
```tsx
<div className="mt-6 flex justify-end gap-2">
  <GhostBtn onClick={onClose}>Huỷ</GhostBtn>
  <PrimaryBtn onClick={onSave}>Lưu</PrimaryBtn>
</div>
```

---

### 5.9. Profile Card

**Anatomy:**
```
Card (rounded-14px, border, bg-elevated, p-4)
  ├── [Left accent bar 3px nếu running]
  ├── Header (avatar 40px + name + browser label + status dot)
  ├── Proxy row (Globe icon + host:port mono + badge type)
  ├── Note row (FileText icon + text 2 dòng max)
  └── Action row (Primary/Danger button + 2 icon buttons)
```

**Base:**
```tsx
<div className={cn(
  'group relative overflow-hidden rounded-[14px] border p-4',
  'transition-all duration-200',
  'hover:-translate-y-0.5 hover:shadow-[var(--shadow-md)]',
  running
    ? 'border-[var(--success)]/40 bg-[var(--bg-elevated)]'
    : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[var(--border-strong)]'
)}>
```

**Left accent bar:**
```tsx
{running && (
  <div className="absolute left-0 top-3 bottom-3 w-[3px] rounded-r bg-[var(--success)]" />
)}
```

**Header:**
```tsx
<div className="flex items-center gap-3">
  <div className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[var(--bg-surface)]">
    <BrowserIcon id={profile.browserId} size={22} />
  </div>
  <div className="min-w-0 flex-1">
    <h3 className="truncate text-lg font-semibold">{profile.name}</h3>
    <p className="text-sm text-[var(--text-muted)]">{browserLabel(profile.browserId)}</p>
  </div>
  <StatusDot running={running} />
</div>
```

**Proxy row:**
```tsx
<div className="mt-3 flex items-center gap-2 font-mono text-sm text-[var(--text-secondary)]">
  <Globe className="h-3.5 w-3.5 shrink-0" />
  <span className="truncate">{proxy.host}:{proxy.port}</span>
  <span className="rounded bg-[var(--bg-surface)] px-1.5 py-0.5 text-[10px] uppercase text-[var(--text-muted)]">
    {proxy.type}
  </span>
</div>
```

**Note row:**
```tsx
<div className="mt-2 flex items-start gap-2 text-sm text-[var(--text-secondary)]">
  <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0" />
  <p className="line-clamp-2">{profile.notes}</p>
</div>
```

**Action row:**
```tsx
<div className="mt-4 flex items-center gap-2">
  <button className={cn(
    'flex flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2',
    'text-base font-medium transition-all',
    running
      ? 'bg-[var(--danger-soft)] text-[var(--danger)] hover:bg-[var(--danger)]/25'
      : 'bg-gradient-to-r from-[var(--accent-from)] to-[var(--accent-to)] text-white hover:opacity-90'
  )}>
    <Play className="h-3.5 w-3.5" />
    {running ? 'Đóng' : 'Mở'}
  </button>
  <IconBtn><Settings className="h-4 w-4" /></IconBtn>
  <IconBtn danger><Trash2 className="h-4 w-4" /></IconBtn>
</div>
```

---

### 5.10. Status Dot

```tsx
function StatusDot({ running }: { running: boolean }) {
  return (
    <div className="relative flex h-3 w-3">
      {running && (
        <span
          className="absolute inline-flex h-full w-full rounded-full bg-[var(--success)] opacity-60"
          style={{ animation: 'ping-slow 1.5s cubic-bezier(0,0,0.2,1) infinite' }}
        />
      )}
      <span className={cn(
        'relative inline-flex h-3 w-3 rounded-full',
        running ? 'bg-[var(--success)]' : 'bg-[var(--text-muted)]'
      )} />
    </div>
  );
}
```

**Keyframe:**
```css
@keyframes ping-slow {
  75%, 100% { transform: scale(2.2); opacity: 0; }
}
```

Kích thước cố định `12px`. Không đổi size theo context.

---

### 5.11. Proxy Badge

```tsx
const PROXY_BADGE_COLORS = {
  http:   'text-blue-400 bg-blue-400/15',
  https:  'text-purple-400 bg-purple-400/15',
  socks4: 'text-amber-400 bg-amber-400/15',
  socks5: 'text-emerald-400 bg-emerald-400/15',
} as const;

<span className={cn(
  'rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase',
  PROXY_BADGE_COLORS[type]
)}>
  {type}
</span>
```

---

### 5.12. Toast

**Container:** `fixed bottom-12 right-4 z-40 w-[380px] max-w-[calc(100vw-2rem)] flex flex-col gap-2`.

**Item:**
```tsx
<motion.div
  initial={{ opacity: 0, x: 40, scale: 0.96 }}
  animate={{ opacity: 1, x: 0, scale: 1 }}
  exit={{ opacity: 0, x: 40, scale: 0.96 }}
  transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
  className="pointer-events-auto flex items-start gap-3 overflow-hidden rounded-xl border border-[var(--border-default)] bg-[var(--bg-elevated)] p-3 shadow-[var(--shadow-lg)]"
>
```

**Icon badge:**
```tsx
<div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
  style={{ background: semanticSoft, color: semanticColor }}>
  {icon}
</div>
```

**Auto-dismiss:**

| Type | Duration |
|---|---|
| success | 4000ms |
| info | 4000ms |
| warning | 6000ms |
| error | Không tự tắt |

---

### 5.13. Sidebar Item

```tsx
<button className={cn(
  'group flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-base',
  'transition-colors duration-150',
  active
    ? 'bg-[var(--accent-soft)] text-[var(--accent-solid)]'
    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
)}>
  <span className="shrink-0">{icon}</span>
  <span className="flex-1 truncate text-left font-medium">{label}</span>
  {warning && <AlertTriangle className="h-3.5 w-3.5 text-[var(--warning)]" />}
  {count !== undefined && (
    <span className={cn(
      'rounded-md px-1.5 py-0.5 text-[11px] font-medium',
      active
        ? 'bg-[var(--accent-solid)]/20'
        : 'bg-[var(--bg-surface)] text-[var(--text-muted)]'
    )}>
      {count}
    </span>
  )}
</button>
```

---

### 5.14. Segmented Filter

```tsx
<div className="flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1">
  {options.map(([val, label]) => (
    <button
      key={val}
      onClick={() => onChange(val)}
      className={cn(
        'rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
        value === val
          ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
      )}
    >
      {label}
    </button>
  ))}
</div>
```

---

### 5.15. Field

```tsx
function Field({ label, required, children }: FieldProps) {
  return (
    <div>
      <label className="mb-2 block text-sm font-medium text-[var(--text-secondary)]">
        {label}
        {required && <span className="ml-1 text-[var(--danger)]">*</span>}
      </label>
      {children}
    </div>
  );
}
```

---

### 5.16. Section Label

```tsx
<div className="px-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
  {children}
</div>
```

---

### 5.17. Empty State

```tsx
<div className="flex h-full flex-col items-center justify-center py-20 text-center">
  <div className="mb-6 flex h-20 w-20 items-center justify-center rounded-2xl bg-[var(--bg-elevated)] opacity-60">
    <Layers className="h-10 w-10 text-[var(--text-muted)]" />
  </div>
  <h3 className="text-xl font-semibold">{title}</h3>
  <p className="mt-2 text-base text-[var(--text-muted)]">{description}</p>
  <button className="...primary... mt-6">
    <Plus className="h-4 w-4" /> {cta}
  </button>
</div>
```

---

### 5.18. Info Row

```tsx
<div className="flex items-center gap-3 text-base">
  <span className="text-[var(--text-muted)]">{icon}</span>
  <span className="w-24 text-[var(--text-muted)]">{label}</span>
  <span className="flex-1 truncate font-medium">{value}</span>
</div>
```

Wrapper: `space-y-3 rounded-xl bg-[var(--bg-surface)] p-3`.

---

### 5.19. Alert Banner

```tsx
<div className="flex items-start gap-2 rounded-lg bg-[var(--danger-soft)] p-3 text-sm text-[var(--danger)]">
  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
  <div>
    <div className="font-medium">{title}</div>
    <div className="mt-0.5 opacity-80">{description}</div>
  </div>
</div>
```

Warning variant: đổi `--danger` → `--warning`, `--danger-soft` → `--warning-soft`.

---

## 6. PATTERNS

### 6.1. Grid Layout (Profile List)

```tsx
<div className="grid grid-cols-[repeat(auto-fill,minmax(320px,1fr))] gap-4">
```

- Min card width: 320px.
- Gap: 16px.
- **Auto-fill** (không phải auto-fit) — giữ cột trống khi ít item.

### 6.2. Form Layout

```tsx
<div className="mt-5 space-y-4">
  <Field label="...">...</Field>
  <Field label="...">...</Field>
</div>
```

- Space-y: 16px.
- Không dùng grid trừ khi 2 field ngắn cạnh nhau.
- 2-col: `grid grid-cols-[1fr_120px] gap-3` (host + port).
- 2-col equal: `grid grid-cols-2 gap-3` (user + pass).

### 6.3. Two-Column Modal

```tsx
<div className="mt-5 grid grid-cols-[240px_1fr] gap-4" style={{ height: 380 }}>
  <div className="overflow-y-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5">
    {/* List */}
  </div>
  <div className="overflow-y-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4">
    {/* Form */}
  </div>
</div>
```

- Height cố định 380px.
- List: `bg-surface` để phân biệt với form.

### 6.4. Main Content Order

1. `<Header>` — shrink-0, `px-8 pt-6 pb-4`.
2. `<Grid>` — flex-1 overflow-y-auto, `px-8 pb-6`.

---

## 7. MOTION RECIPES

### 7.1. Card enter/exit

```tsx
<motion.div
  layout
  initial={{ opacity: 0, y: 8 }}
  animate={{ opacity: 1, y: 0 }}
  exit={{ opacity: 0, scale: 0.96 }}
  transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
>
```

Bọc grid bằng `<AnimatePresence mode="popLayout">`.

### 7.2. Modal enter/exit

- Backdrop: `duration 0.15`, opacity only.
- Dialog: `duration 0.2`, scale `0.96→1` + opacity.
- Easing: `[0.16, 1, 0.3, 1]`.

### 7.3. Toast enter/exit

- Enter: `x: 40 → 0`, scale `0.96→1`, duration `0.25`.
- Exit: reverse.
- Easing: `[0.16, 1, 0.3, 1]`.

### 7.4. Hover lift

- `transition-all duration-200` (Tailwind).
- `hover:-translate-y-0.5 hover:shadow-[var(--shadow-md)]`.
- **Không** dùng framer-motion cho hover.

### 7.5. Status dot pulse

- CSS keyframe `ping-slow`, `1.5s`, infinite.
- **Chỉ** chạy khi `running === true`.

### 7.6. Không dùng animation

- Trên text màu (mỏi mắt).
- Trên số đếm (rối).
- Trên element disabled.

---

## 8. ACCESSIBILITY

### 8.1. Contrast (WCAG AA)

| Cặp màu | Tỉ lệ | Đạt |
|---|---|---|
| `--text-primary` trên `--bg-base` | 14.5:1 | ✅ AAA |
| `--text-secondary` trên `--bg-elevated` | 5.8:1 | ✅ AA |
| `--text-muted` trên `--bg-elevated` | 3.2:1 | ⚠️ AA large-only |
| White trên `--accent-solid` | 4.6:1 | ✅ AA |

`--text-muted` chỉ dùng cho metadata, không dùng body text quan trọng.

### 8.2. Focus visible

```css
focus-visible:ring-2 focus-visible:ring-[var(--accent-solid)]
focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-base)]
```

Ngoại lệ: input đã có `focus:border` + `shadow-glow`.

### 8.3. Semantic HTML

- Button là `<button>`, không `<div onClick>`.
- Modal: `role="dialog" aria-modal="true" aria-labelledby="modal-title"`.
- Switch: `role="switch" aria-checked`.
- Icon-only button: `title` hoặc `aria-label`.

### 8.4. Keyboard

| Phím | Hành vi |
|---|---|
| `Esc` | Đóng modal |
| `Enter` | Submit form |
| `Tab` | Di chuyển focus |
| `Ctrl/Cmd + N` | Tạo profile (khi impl) |

---

## 9. DO & DON'T

### ✅ DO

- Dùng CSS variables qua `var(--*)` cho mọi màu.
- Dùng Tailwind cho layout, spacing, typography.
- Dùng `cn()` helper để merge classes có điều kiện.
- Dùng `framer-motion` cho enter/exit của list, modal, toast.
- Dùng CSS transition cho hover/focus.
- Luôn có `title` cho icon-only button.
- Luôn dùng `AnimatePresence` bọc list item có exit.
- Test cả dark và light theme trước khi merge.

### ❌ DON'T

- **Không** hardcode hex color trong component — trừ `text-white`/`bg-white`/`bg-black/N`.
- **Không** dùng `text-white` trên accent-soft.
- **Không** dùng `framer-motion` cho hover.
- **Không** lồng button trong button.
- **Không** dùng `!important`.
- **Không** dùng `absolute` positioning cho layout chính — chỉ badge, accent bar, close.
- **Không** dùng > 1 primary gradient button cùng viewport section.
- **Không** dùng font-weight < 400 hoặc > 700.
- **Không** dùng `--success` cho decoration.

---

## 10. CHECKLIST REVIEW

Trước khi merge component mới:

- [ ] Mọi màu dùng `var(--*)`, không hardcode hex.
- [ ] Spacing dùng Tailwind scale (4, 8, 12, 16, 20, 24...).
- [ ] Border radius thuộc 1 trong 5 token (`sm/md/lg/xl/full`).
- [ ] Hover state có transition.
- [ ] Focus visible khi keyboard-focus.
- [ ] Disabled state có opacity + cursor-not-allowed.
- [ ] Icon-only button có `title` hoặc `aria-label`.
- [ ] Hoạt động ở cả dark và light theme.
- [ ] Test với text dài (truncate hoặc wrap hợp lý).
- [ ] Test với 0 item, 1 item, 100 item.
- [ ] Không có animation trên text màu.
- [ ] Enter/exit animation dùng framer-motion + AnimatePresence.
- [ ] Không có `console.log` sót.
- [ ] Không có TODO chưa xử lý.

---

## 11. REFERENCE IMPLEMENTATION (Mockup Code)

### 11.1. Cách chạy nhanh

```bash
npm create vite@latest ui-mockup -- --template react-ts
cd ui-mockup
npm i framer-motion lucide-react
npm i -D tailwindcss postcss autoprefixer
npx tailwindcss init -p
```

**`tailwind.config.js`:**
```js
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: { extend: {} },
  plugins: [],
};
```

**Copy toàn bộ code Section 11.2 vào `src/App.tsx`**, rồi `npm run dev`.

### 11.2. `src/App.tsx` — Full Mockup

```tsx
// ============================================================================
// Browser Profile Manager — UI Mockup (Reference Implementation)
// Dependencies: framer-motion, lucide-react, tailwindcss
// ============================================================================

import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Plus, Search, Play, Settings, Trash2, Globe, FileText, X,
  Check, AlertTriangle, MapPin, Ghost, Minus, Square,
  Zap, RotateCw, Layers,
} from 'lucide-react';

// ============================================================================
// 1. DESIGN TOKENS
// ============================================================================

const TOKENS = `
  :root {
    --bg-base: #0B0D12;
    --bg-elevated: #131722;
    --bg-surface: #1A1F2E;
    --bg-hover: #232A3D;
    --bg-active: #2A3149;

    --border-subtle: #1E2434;
    --border-default: #2A3149;
    --border-strong: #3B4563;

    --text-primary: #F1F5F9;
    --text-secondary: #A0AEC0;
    --text-muted: #64748B;

    --accent-from: #6366F1;
    --accent-to: #8B5CF6;
    --accent-solid: #7C6BF5;
    --accent-soft: rgba(124, 107, 245, 0.15);

    --success: #10B981;
    --success-soft: rgba(16, 185, 129, 0.15);
    --warning: #F59E0B;
    --warning-soft: rgba(245, 158, 11, 0.15);
    --danger: #EF4444;
    --danger-soft: rgba(239, 68, 68, 0.15);

    --chrome: #4285F4;
    --edge: #00A4EF;
    --coccoc: #E9532B;

    --shadow-md: 0 4px 12px rgba(0,0,0,0.5);
    --shadow-lg: 0 12px 32px rgba(0,0,0,0.6);
    --shadow-glow: 0 0 0 3px rgba(124,107,245,0.25);
  }

  * { font-family: 'Inter', 'Segoe UI', system-ui, sans-serif; }
  body { margin: 0; background: var(--bg-base); }
  ::-webkit-scrollbar { width: 8px; }
  ::-webkit-scrollbar-track { background: transparent; }
  ::-webkit-scrollbar-thumb { background: var(--border-default); border-radius: 4px; }
  ::-webkit-scrollbar-thumb:hover { background: var(--border-strong); }

  @keyframes ping-slow {
    75%, 100% { transform: scale(2.2); opacity: 0; }
  }
`;

// ============================================================================
// 2. TYPES + SAMPLE DATA
// ============================================================================

type BrowserId = 'chrome' | 'edge' | 'coccoc';
type ProxyType = 'http' | 'https' | 'socks4' | 'socks5';

interface Proxy { id: string; name: string; type: ProxyType; host: string; port: number; }
interface Profile {
  id: string; name: string; browserId: BrowserId;
  proxy?: Proxy; notes: string;
  incognitoDefault: boolean; blockLocationDefault: boolean;
}

const PROXIES: Proxy[] = [
  { id: 'px1', name: 'US East', type: 'socks5', host: '103.45.12.88', port: 8080 },
  { id: 'px2', name: 'VN Local', type: 'http', host: '113.171.5.22', port: 3128 },
  { id: 'px3', name: 'SG Premium', type: 'socks5', host: '45.117.99.10', port: 1080 },
  { id: 'px4', name: 'DE Datacenter', type: 'https', host: '185.220.101.5', port: 8443 },
];

const PROFILES: Profile[] = [
  { id: 'p1', name: 'Marketing FB #1', browserId: 'chrome', proxy: PROXIES[0],
    notes: 'Tài khoản chạy ads chính. Đăng nhập FB Business.',
    incognitoDefault: true, blockLocationDefault: true },
  { id: 'p2', name: 'Shopee Seller VN', browserId: 'edge', proxy: PROXIES[1],
    notes: 'Quản lý gian hàng Shopee. Cần IP Việt Nam.',
    incognitoDefault: false, blockLocationDefault: true },
  { id: 'p3', name: 'TikTok Ads US', browserId: 'chrome', proxy: PROXIES[2],
    notes: 'Chạy camp TikTok US.', incognitoDefault: true, blockLocationDefault: true },
  { id: 'p4', name: 'Amazon Seller DE', browserId: 'coccoc', proxy: PROXIES[3],
    notes: 'Seller Central DE.', incognitoDefault: false, blockLocationDefault: false },
  { id: 'p5', name: 'Gmail Backup', browserId: 'edge', proxy: PROXIES[0],
    notes: 'Email dự phòng.', incognitoDefault: false, blockLocationDefault: false },
  { id: 'p6', name: 'Dev Testing', browserId: 'chrome',
    notes: 'Không proxy. Test local.', incognitoDefault: false, blockLocationDefault: false },
];

const BROWSERS = [
  { id: 'chrome' as BrowserId, name: 'Chrome', installed: true, count: 3 },
  { id: 'edge' as BrowserId, name: 'Edge', installed: true, count: 2 },
  { id: 'coccoc' as BrowserId, name: 'Cốc Cốc', installed: false, count: 1 },
];

// ============================================================================
// 3. BROWSER ICONS
// ============================================================================

function BrowserIcon({ id, size = 24 }: { id: BrowserId; size?: number }) {
  if (id === 'chrome') return (
    <svg width={size} height={size} viewBox="0 0 48 48">
      <path fill="#fff" d="M24 5a19 19 0 1 0 0 38 19 19 0 0 0 0-38z" />
      <path fill="#EA4335" d="M24 5a19 19 0 0 1 16.46 9.5H24c-2.5 0-4.9 1.3-6.4 3.4L9.13 5.5A19 19 0 0 1 24 5z" />
      <path fill="#FBBC05" d="M9.13 5.5L17.6 18a7.6 7.6 0 0 0-1.1 6L10.4 43.5A19 19 0 0 1 5 24c0-7 1.6-13.2 4.13-18.5z" />
      <path fill="#34A853" d="M10.4 43.5l6.1-10.7c1.4.8 3 1.2 5.5 1.2h16.46A19 19 0 0 1 24 43c-5 0-9.6-2-13.6-5.5z" />
      <circle cx="24" cy="24" r="8" fill="#4285F4" />
      <circle cx="24" cy="24" r="4" fill="#1A73E8" />
    </svg>
  );
  if (id === 'edge') return (
    <svg width={size} height={size} viewBox="0 0 48 48">
      <defs>
        <linearGradient id="edg1" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#0078D4" />
          <stop offset="1" stopColor="#00BCF2" />
        </linearGradient>
      </defs>
      <circle cx="24" cy="24" r="19" fill="url(#edg1)" />
      <path d="M24 13c-6 0-11 5-11 11a11 11 0 0 0 11 11 11 11 0 0 0 11-11c0-2-1.5-3.5-3.5-3.5S28 22 28 24a4 4 0 1 1-8 0c0-3.5 2-6.5 4.5-7.5C27 15.5 32 19 33.5 24 32 17.5 28.5 13 24 13z" fill="#fff" opacity=".9" />
    </svg>
  );
  return (
    <svg width={size} height={size} viewBox="0 0 48 48">
      <circle cx="24" cy="24" r="19" fill="#E9532B" />
      <path d="M32 18a9 9 0 1 0 0 12" stroke="#fff" strokeWidth="4" fill="none" strokeLinecap="round" />
    </svg>
  );
}

const browserLabel = (id: BrowserId) =>
  id === 'chrome' ? 'Chrome' : id === 'edge' ? 'Edge' : 'Cốc Cốc';

// ============================================================================
// 4. MAIN APP
// ============================================================================

interface Toast { id: string; type: 'success' | 'warning' | 'error' | 'info'; title: string; message?: string; }

export default function App() {
  useEffect(() => {
    const s = document.createElement('style');
    s.textContent = TOKENS;
    document.head.appendChild(s);
    return () => { document.head.removeChild(s); };
  }, []);

  const [activeBrowser, setActiveBrowser] = useState<BrowserId | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'running' | 'closed'>('all');
  const [launchTarget, setLaunchTarget] = useState<Profile | null>(null);
  const [editTarget, setEditTarget] = useState<Profile | 'new' | null>(null);
  const [showProxy, setShowProxy] = useState(false);
  const [runningIds, setRunningIds] = useState<Set<string>>(new Set(['p1', 'p3']));
  const [toasts, setToasts] = useState<Toast[]>([]);

  const pushToast = (t: Omit<Toast, 'id'>) => {
    const id = Math.random().toString(36).slice(2);
    setToasts(prev => [...prev, { ...t, id }]);
    if (t.type !== 'error') {
      setTimeout(() => setToasts(prev => prev.filter(x => x.id !== id)), t.type === 'warning' ? 6000 : 4000);
    }
  };

  const launch = (p: Profile, opts: { incognito: boolean; blockLocation: boolean }) => {
    setRunningIds(prev => new Set([...prev, p.id]));
    setLaunchTarget(null);
    pushToast({ type: 'success', title: `Profile "${p.name}" đã mở`,
      message: `${browserLabel(p.browserId)} • PID ${10000 + Math.floor(Math.random() * 9000)}${opts.incognito ? ' • Ẩn danh' : ''}` });
  };

  const close = (p: Profile) => {
    setRunningIds(prev => { const n = new Set(prev); n.delete(p.id); return n; });
    pushToast({ type: 'info', title: `Profile "${p.name}" đã đóng` });
  };

  const filtered = PROFILES.filter(p => {
    if (activeBrowser && p.browserId !== activeBrowser) return false;
    if (statusFilter === 'running' && !runningIds.has(p.id)) return false;
    if (statusFilter === 'closed' && runningIds.has(p.id)) return false;
    if (search) {
      const q = search.toLowerCase();
      if (!p.name.toLowerCase().includes(q) && !p.notes.toLowerCase().includes(q)) return false;
    }
    return true;
  });

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[var(--bg-base)] text-[var(--text-primary)]">
      <TitleBar />

      <div className="flex flex-1 overflow-hidden">
        <Sidebar
          activeBrowser={activeBrowser}
          onSelectBrowser={setActiveBrowser}
          onOpenProxy={() => setShowProxy(true)}
        />

        <main className="flex flex-1 flex-col overflow-hidden">
          <Header
            search={search} onSearch={setSearch}
            statusFilter={statusFilter} onStatusFilter={setStatusFilter}
            onNew={() => setEditTarget('new')}
            activeBrowser={activeBrowser}
            totalCount={filtered.length}
          />

          <div className="flex-1 overflow-y-auto px-8 pb-6">
            {filtered.length === 0 ? (
              <EmptyState onNew={() => setEditTarget('new')} />
            ) : (
              <motion.div layout className="grid grid-cols-[repeat(auto-fill,minmax(320px,1fr))] gap-4">
                <AnimatePresence mode="popLayout">
                  {filtered.map(p => (
                    <ProfileCard
                      key={p.id}
                      profile={p}
                      running={runningIds.has(p.id)}
                      onLaunch={() => setLaunchTarget(p)}
                      onClose={() => close(p)}
                      onEdit={() => setEditTarget(p)}
                    />
                  ))}
                </AnimatePresence>
              </motion.div>
            )}
          </div>
        </main>
      </div>

      <StatusBar runningCount={runningIds.size} />

      <AnimatePresence>
        {launchTarget && (
          <LaunchModal
            profile={launchTarget}
            onClose={() => setLaunchTarget(null)}
            onLaunch={opts => launch(launchTarget, opts)}
          />
        )}
        {editTarget && (
          <ProfileModal
            profile={editTarget === 'new' ? null : editTarget}
            onClose={() => setEditTarget(null)}
            onSave={name => {
              setEditTarget(null);
              pushToast({ type: 'success', title: `Đã lưu profile "${name}"` });
            }}
          />
        )}
        {showProxy && <ProxyModal onClose={() => setShowProxy(false)} />}
      </AnimatePresence>

      <ToastStack toasts={toasts} onDismiss={id => setToasts(t => t.filter(x => x.id !== id))} />
    </div>
  );
}

// ============================================================================
// 5. TitleBar
// ============================================================================

function TitleBar() {
  return (
    <div className="flex h-10 shrink-0 items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 select-none"
      style={{ WebkitAppRegion: 'drag' } as React.CSSProperties}>
      <div className="flex items-center gap-2">
        <div className="flex h-5 w-5 items-center justify-center rounded bg-gradient-to-br from-[var(--accent-from)] to-[var(--accent-to)]">
          <Layers className="h-3 w-3 text-white" />
        </div>
        <span className="text-[13px] font-semibold">Browser Manager</span>
      </div>
      <div className="flex items-center" style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}>
        <WinBtn><Minus className="h-3.5 w-3.5" /></WinBtn>
        <WinBtn><Square className="h-3 w-3" /></WinBtn>
        <WinBtn close><X className="h-3.5 w-3.5" /></WinBtn>
      </div>
    </div>
  );
}

function WinBtn({ children, close }: { children: React.ReactNode; close?: boolean }) {
  return (
    <button className={`flex h-10 w-11 items-center justify-center text-[var(--text-secondary)] transition-colors ${
      close ? 'hover:bg-[var(--danger)] hover:text-white' : 'hover:bg-[var(--bg-hover)]'
    }`}>
      {children}
    </button>
  );
}

// ============================================================================
// 6. Sidebar
// ============================================================================

function Sidebar({
  activeBrowser, onSelectBrowser, onOpenProxy,
}: { activeBrowser: BrowserId | null; onSelectBrowser: (b: BrowserId | null) => void; onOpenProxy: () => void }) {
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
            count={PROFILES.length}
          />
          {BROWSERS.map(b => (
            <SidebarItem
              key={b.id}
              active={activeBrowser === b.id}
              onClick={() => onSelectBrowser(b.id)}
              icon={<BrowserIcon id={b.id} size={18} />}
              label={b.name}
              count={b.count}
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
            count={PROXIES.length}
          />
        </div>
      </div>

      <div className="border-t border-[var(--border-subtle)] p-3">
        <button className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-[13px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]">
          <Settings className="h-4 w-4" />
          <span>Cài đặt</span>
        </button>
      </div>
    </aside>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="px-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
      {children}
    </div>
  );
}

function SidebarItem({
  active, onClick, icon, label, count, warning,
}: {
  active: boolean; onClick: () => void; icon: React.ReactNode;
  label: string; count?: number; warning?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      className={`group flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-[13px] transition-colors ${
        active
          ? 'bg-[var(--accent-soft)] text-[var(--accent-solid)]'
          : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
      }`}
    >
      <span className="shrink-0">{icon}</span>
      <span className="flex-1 truncate text-left font-medium">{label}</span>
      {warning && <AlertTriangle className="h-3.5 w-3.5 text-[var(--warning)]" />}
      {count !== undefined && (
        <span className={`rounded-md px-1.5 py-0.5 text-[11px] font-medium ${
          active ? 'bg-[var(--accent-solid)]/20' : 'bg-[var(--bg-surface)] text-[var(--text-muted)]'
        }`}>{count}</span>
      )}
    </button>
  );
}

// ============================================================================
// 7. Header
// ============================================================================

function Header({
  search, onSearch, statusFilter, onStatusFilter, onNew, activeBrowser, totalCount,
}: {
  search: string; onSearch: (s: string) => void;
  statusFilter: 'all' | 'running' | 'closed'; onStatusFilter: (s: any) => void;
  onNew: () => void; activeBrowser: BrowserId | null; totalCount: number;
}) {
  return (
    <div className="shrink-0 px-8 pb-4 pt-6">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            {activeBrowser ? browserLabel(activeBrowser) : 'Tất cả profile'}
          </h1>
          <p className="mt-1 text-[13px] text-[var(--text-muted)]">
            {totalCount} profile{totalCount !== 1 ? 's' : ''} được tìm thấy
          </p>
        </div>
        <button
          onClick={onNew}
          className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-[var(--accent-from)] to-[var(--accent-to)] px-4 py-2.5 text-[13px] font-medium text-white shadow-[var(--shadow-glow)] transition-all hover:opacity-90"
        >
          <Plus className="h-4 w-4" />
          Tạo profile
        </button>
      </div>

      <div className="mt-4 flex items-center gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            value={search}
            onChange={e => onSearch(e.target.value)}
            placeholder="Tìm theo tên, ghi chú..."
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-2 pl-9 pr-3 text-[13px] text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] focus:border-[var(--accent-solid)] focus:shadow-[var(--shadow-glow)]"
          />
        </div>
        <div className="flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1">
          {([
            ['all', 'Tất cả'], ['running', 'Đang mở'], ['closed', 'Đã đóng'],
          ] as const).map(([val, label]) => (
            <button
              key={val}
              onClick={() => onStatusFilter(val)}
              className={`rounded-lg px-3 py-1.5 text-[12px] font-medium transition-colors ${
                statusFilter === val
                  ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >{label}</button>
          ))}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 8. ProfileCard
// ============================================================================

function ProfileCard({
  profile, running, onLaunch, onClose, onEdit,
}: {
  profile: Profile; running: boolean;
  onLaunch: () => void; onClose: () => void; onEdit: () => void;
}) {
  return (
    <motion.div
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
        <div className="absolute left-0 top-3 bottom-3 w-[3px] rounded-r bg-[var(--success)]" />
      )}

      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[var(--bg-surface)]">
          <BrowserIcon id={profile.browserId} size={22} />
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-[15px] font-semibold">{profile.name}</h3>
          <p className="text-[12px] text-[var(--text-muted)]">{browserLabel(profile.browserId)}</p>
        </div>
        <StatusDot running={running} />
      </div>

      {profile.proxy && (
        <div className="mt-3 flex items-center gap-2 font-mono text-[12px] text-[var(--text-secondary)]">
          <Globe className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">{profile.proxy.host}:{profile.proxy.port}</span>
          <span className="rounded bg-[var(--bg-surface)] px-1.5 py-0.5 text-[10px] uppercase text-[var(--text-muted)]">
            {profile.proxy.type}
          </span>
        </div>
      )}

      {profile.notes && (
        <div className="mt-2 flex items-start gap-2 text-[12px] text-[var(--text-secondary)]">
          <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <p className="line-clamp-2">{profile.notes}</p>
        </div>
      )}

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
        <IconBtn title="Sửa" onClick={onEdit}><Settings className="h-4 w-4" /></IconBtn>
        <IconBtn title="Xoá" danger><Trash2 className="h-4 w-4" /></IconBtn>
      </div>
    </motion.div>
  );
}

function StatusDot({ running }: { running: boolean }) {
  return (
    <div className="relative flex h-3 w-3">
      {running && (
        <span className="absolute inline-flex h-full w-full rounded-full bg-[var(--success)] opacity-60"
          style={{ animation: 'ping-slow 1.5s cubic-bezier(0,0,0.2,1) infinite' }} />
      )}
      <span className={`relative inline-flex h-3 w-3 rounded-full ${
        running ? 'bg-[var(--success)]' : 'bg-[var(--text-muted)]'
      }`} />
    </div>
  );
}

function IconBtn({ children, title, danger, onClick }: {
  children: React.ReactNode; title?: string; danger?: boolean; onClick?: () => void;
}) {
  return (
    <button
      title={title}
      onClick={onClick}
      className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
        danger
          ? 'text-[var(--text-secondary)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]'
          : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
      }`}
    >{children}</button>
  );
}

// ============================================================================
// 9. EmptyState
// ============================================================================

function EmptyState({ onNew }: { onNew: () => void }) {
  return (
    <div className="flex h-full flex-col items-center justify-center py-20 text-center">
      <div className="mb-6 flex h-20 w-20 items-center justify-center rounded-2xl bg-[var(--bg-elevated)] opacity-60">
        <Layers className="h-10 w-10 text-[var(--text-muted)]" />
      </div>
      <h3 className="text-xl font-semibold">Chưa có profile nào</h3>
      <p className="mt-2 text-[13px] text-[var(--text-muted)]">Bắt đầu bằng cách tạo profile đầu tiên</p>
      <button
        onClick={onNew}
        className="mt-6 flex items-center gap-2 rounded-xl bg-gradient-to-r from-[var(--accent-from)] to-[var(--accent-to)] px-5 py-2.5 text-[13px] font-medium text-white shadow-[var(--shadow-glow)]"
      >
        <Plus className="h-4 w-4" /> Tạo profile đầu tiên
      </button>
    </div>
  );
}

// ============================================================================
// 10. StatusBar
// ============================================================================

function StatusBar({ runningCount }: { runningCount: number }) {
  return (
    <div className="flex h-7 shrink-0 items-center justify-between border-t border-[var(--border-subtle)] bg-[var(--bg-base)] px-4 text-[11px] text-[var(--text-muted)]">
      <div className="flex items-center gap-3">
        <span className="flex items-center gap-1.5">
          <span className="h-1.5 w-1.5 rounded-full bg-[var(--success)]" />
          {runningCount} profile{runningCount !== 1 ? 's' : ''} đang mở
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
// 11. LaunchModal
// ============================================================================

function LaunchModal({ profile, onClose, onLaunch }: {
  profile: Profile; onClose: () => void;
  onLaunch: (opts: { incognito: boolean; blockLocation: boolean }) => void;
}) {
  const [incognito, setIncognito] = useState(profile.incognitoDefault);
  const [blockLoc, setBlockLoc] = useState(profile.blockLocationDefault);
  const installed = BROWSERS.find(b => b.id === profile.browserId)?.installed ?? true;

  return (
    <Modal onClose={onClose} width={440}>
      <div className="flex items-start justify-between">
        <div>
          <h2 className="text-lg font-semibold">Mở profile</h2>
          <p className="mt-0.5 text-[13px] text-[var(--text-muted)]">"{profile.name}"</p>
        </div>
        <ModalClose onClick={onClose} />
      </div>

      <div className="mt-5 space-y-3 rounded-xl bg-[var(--bg-surface)] p-3">
        <InfoRow icon={<BrowserIcon id={profile.browserId} size={16} />} label="Trình duyệt"
          value={browserLabel(profile.browserId)} />
        <InfoRow icon={<Globe className="h-4 w-4" />} label="Proxy"
          value={profile.proxy ? `${profile.proxy.host}:${profile.proxy.port} (${profile.proxy.type.toUpperCase()})` : 'Không dùng proxy'} />
      </div>

      {!installed && (
        <div className="mt-4 flex items-start gap-2 rounded-lg bg-[var(--danger-soft)] p-3 text-[12px] text-[var(--danger)]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <div className="font-medium">Trình duyệt chưa được cài đặt</div>
            <div className="mt-0.5 opacity-80">Cài {browserLabel(profile.browserId)} trước khi mở profile này.</div>
          </div>
        </div>
      )}

      <div className="mt-5">
        <div className="mb-2 text-[12px] font-medium text-[var(--text-secondary)]">
          Tuỳ chọn lần mở này
        </div>
        <div className="space-y-2">
          <Checkbox checked={incognito} onChange={setIncognito}
            icon={<Ghost className="h-4 w-4" />}
            title="Ẩn danh (Incognito)"
            desc="Mở trong cửa sổ ẩn danh" />
          <Checkbox checked={blockLoc} onChange={setBlockLoc}
            icon={<MapPin className="h-4 w-4" />}
            title="Chặn truy cập vị trí"
            desc="Website không thể đọc GPS" />
        </div>
      </div>

      <div className="mt-6 flex justify-end gap-2">
        <GhostBtn onClick={onClose}>Huỷ</GhostBtn>
        <PrimaryBtn disabled={!installed} onClick={() => onLaunch({ incognito, blockLocation: blockLoc })}>
          <Play className="h-4 w-4" /> Mở ngay
        </PrimaryBtn>
      </div>
    </Modal>
  );
}

function InfoRow({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-center gap-3 text-[13px]">
      <span className="text-[var(--text-muted)]">{icon}</span>
      <span className="w-24 text-[var(--text-muted)]">{label}</span>
      <span className="flex-1 truncate font-medium">{value}</span>
    </div>
  );
}

function Checkbox({ checked, onChange, icon, title, desc }: {
  checked: boolean; onChange: (v: boolean) => void;
  icon: React.ReactNode; title: string; desc: string;
}) {
  return (
    <button
      onClick={() => onChange(!checked)}
      className={`flex w-full items-start gap-3 rounded-lg border p-3 text-left transition-colors ${
        checked
          ? 'border-[var(--accent-solid)] bg-[var(--accent-soft)]'
          : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[var(--border-strong)]'
      }`}
    >
      <div className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
        checked
          ? 'border-[var(--accent-solid)] bg-[var(--accent-solid)]'
          : 'border-[var(--border-strong)]'
      }`}>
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
// 12. ProfileModal
// ============================================================================

function ProfileModal({ profile, onClose, onSave }: {
  profile: Profile | null; onClose: () => void; onSave: (name: string) => void;
}) {
  const [name, setName] = useState(profile?.name ?? '');
  const [browser, setBrowser] = useState<BrowserId>(profile?.browserId ?? 'chrome');
  const [proxyId, setProxyId] = useState(profile?.proxy?.id ?? '');
  const [notes, setNotes] = useState(profile?.notes ?? '');
  const [incognito, setIncognito] = useState(profile?.incognitoDefault ?? false);
  const [blockLoc, setBlockLoc] = useState(profile?.blockLocationDefault ?? false);
  const isNew = !profile;

  return (
    <Modal onClose={onClose} width={560}>
      <div className="flex items-start justify-between">
        <h2 className="text-lg font-semibold">{isNew ? 'Tạo profile mới' : 'Sửa profile'}</h2>
        <ModalClose onClick={onClose} />
      </div>

      <div className="mt-5 space-y-4">
        <Field label="Tên profile" required>
          <input value={name} onChange={e => setName(e.target.value)}
            placeholder="VD: Marketing FB #1"
            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-[13px] outline-none focus:border-[var(--accent-solid)] focus:shadow-[var(--shadow-glow)]" />
        </Field>

        <Field label="Trình duyệt" required>
          <div className="grid grid-cols-3 gap-2">
            {BROWSERS.map(b => (
              <button key={b.id} onClick={() => setBrowser(b.id)}
                className={`relative flex flex-col items-center gap-1.5 rounded-lg border p-3 transition-all ${
                  browser === b.id
                    ? 'border-[var(--accent-solid)] bg-[var(--accent-soft)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]'
                }`}>
                <BrowserIcon id={b.id} size={26} />
                <span className="text-[12px] font-medium">{b.name}</span>
                {!b.installed && (
                  <span className="absolute -right-1 -top-1 flex items-center gap-0.5 rounded-full bg-[var(--warning)] px-1.5 py-0.5 text-[9px] font-semibold text-black">
                    ⚠
                  </span>
                )}
              </button>
            ))}
          </div>
          {!BROWSERS.find(b => b.id === browser)?.installed && (
            <p className="mt-2 flex items-center gap-1.5 text-[11px] text-[var(--warning)]">
              <AlertTriangle className="h-3 w-3" />
              {browserLabel(browser)} chưa được cài đặt trên máy tính
            </p>
          )}
        </Field>

        <Field label="Proxy">
          <select value={proxyId} onChange={e => setProxyId(e.target.value)}
            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-[13px] outline-none focus:border-[var(--accent-solid)]">
            <option value="">Không dùng proxy</option>
            {PROXIES.map(p => (
              <option key={p.id} value={p.id}>
                {p.name} — {p.host}:{p.port} ({p.type.toUpperCase()})
              </option>
            ))}
          </select>
        </Field>

        <Field label="Ghi chú">
          <textarea value={notes} onChange={e => setNotes(e.target.value.slice(0, 500))}
            rows={3} placeholder="Thông tin thêm về profile này..."
            className="w-full resize-none rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-[13px] outline-none focus:border-[var(--accent-solid)]" />
          <div className="mt-1 text-right text-[11px] text-[var(--text-muted)]">{notes.length}/500</div>
        </Field>

        <Field label="Tuỳ chọn mặc định">
          <div className="space-y-2">
            <Checkbox checked={incognito} onChange={setIncognito}
              icon={<Ghost className="h-4 w-4" />}
              title="Mở ở chế độ ẩn danh"
              desc="Mặc định khi mở profile này" />
            <Checkbox checked={blockLoc} onChange={setBlockLoc}
              icon={<MapPin className="h-4 w-4" />}
              title="Chặn truy cập vị trí"
              desc="Chặn website đọc GPS" />
          </div>
        </Field>
      </div>

      <div className="mt-6 flex justify-end gap-2">
        <GhostBtn onClick={onClose}>Huỷ</GhostBtn>
        <PrimaryBtn disabled={!name.trim()} onClick={() => onSave(name)}>
          {isNew ? 'Tạo profile' : 'Lưu thay đổi'}
        </PrimaryBtn>
      </div>
    </Modal>
  );
}

function Field({ label, required, children }: {
  label: string; required?: boolean; children: React.ReactNode;
}) {
  return (
    <div>
      <label className="mb-2 block text-[12px] font-medium text-[var(--text-secondary)]">
        {label}{required && <span className="ml-1 text-[var(--danger)]">*</span>}
      </label>
      {children}
    </div>
  );
}

// ============================================================================
// 13. ProxyModal
// ============================================================================

function ProxyModal({ onClose }: { onClose: () => void }) {
  const [selected, setSelected] = useState(PROXIES[0]);
  return (
    <Modal onClose={onClose} width={720}>
      <div className="flex items-start justify-between">
        <div>
          <h2 className="text-lg font-semibold">Quản lý proxy</h2>
          <p className="mt-0.5 text-[13px] text-[var(--text-muted)]">{PROXIES.length} proxy đã lưu</p>
        </div>
        <ModalClose onClick={onClose} />
      </div>

      <div className="mt-5 grid grid-cols-[240px_1fr] gap-4" style={{ height: 380 }}>
        <div className="overflow-y-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5">
          {PROXIES.map(p => (
            <button key={p.id} onClick={() => setSelected(p)}
              className={`flex w-full flex-col items-start gap-0.5 rounded-lg px-2.5 py-2 text-left transition-colors ${
                selected.id === p.id ? 'bg-[var(--bg-active)]' : 'hover:bg-[var(--bg-hover)]'
              }`}>
              <div className="flex w-full items-center justify-between">
                <span className="text-[13px] font-medium">{p.name}</span>
                <ProxyBadge type={p.type} />
              </div>
              <span className="font-mono text-[11px] text-[var(--text-muted)]">
                {p.host}:{p.port}
              </span>
            </button>
          ))}
        </div>

        <div className="overflow-y-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-[14px] font-semibold">Sửa proxy</h3>
            <button className="flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[12px] text-[var(--text-secondary)] hover:border-[var(--border-strong)]">
              <RotateCw className="h-3 w-3" /> Test kết nối
            </button>
          </div>

          <div className="space-y-3">
            <Field label="Tên">
              <input defaultValue={selected.name}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-[13px] outline-none focus:border-[var(--accent-solid)]" />
            </Field>

            <Field label="Loại">
              <div className="flex gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1">
                {(['http', 'https', 'socks4', 'socks5'] as ProxyType[]).map(t => (
                  <button key={t}
                    className={`flex-1 rounded-md px-2 py-1.5 text-[11px] font-medium uppercase transition-colors ${
                      selected.type === t
                        ? 'bg-[var(--accent-solid)] text-white'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                    }`}>{t}</button>
                ))}
              </div>
            </Field>

            <div className="grid grid-cols-[1fr_120px] gap-3">
              <Field label="Host">
                <input defaultValue={selected.host}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 font-mono text-[13px] outline-none focus:border-[var(--accent-solid)]" />
              </Field>
              <Field label="Port">
                <input defaultValue={selected.port} type="number"
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 font-mono text-[13px] outline-none focus:border-[var(--accent-solid)]" />
              </Field>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Field label="Username (tuỳ chọn)">
                <input placeholder=""
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-[13px] outline-none focus:border-[var(--accent-solid)]" />
              </Field>
              <Field label="Password (tuỳ chọn)">
                <input type="password" placeholder=""
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-[13px] outline-none focus:border-[var(--accent-solid)]" />
              </Field>
            </div>

            <div className="flex items-center gap-2 rounded-lg bg-[var(--success-soft)] p-2.5 text-[12px] text-[var(--success)]">
              <Check className="h-4 w-4" />
              <span>Kết nối thành công • IP: <span className="font-mono">103.45.12.88</span> • US • 124ms</span>
            </div>
          </div>

          <div className="mt-4 flex justify-end gap-2">
            <GhostBtn>Huỷ</GhostBtn>
            <PrimaryBtn>Lưu</PrimaryBtn>
          </div>
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between border-t border-[var(--border-subtle)] pt-4">
        <button className="flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] px-3 py-2 text-[12px] text-[var(--text-secondary)] hover:border-[var(--border-strong)]">
          <Plus className="h-3.5 w-3.5" /> Thêm proxy mới
        </button>
        <button className="text-[12px] text-[var(--text-muted)] hover:text-[var(--text-secondary)]">
          Đóng
        </button>
      </div>
    </Modal>
  );
}

function ProxyBadge({ type }: { type: ProxyType }) {
  const colors: Record<ProxyType, string> = {
    http: 'text-blue-400 bg-blue-400/15',
    https: 'text-purple-400 bg-purple-400/15',
    socks4: 'text-amber-400 bg-amber-400/15',
    socks5: 'text-emerald-400 bg-emerald-400/15',
  };
  return (
    <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${colors[type]}`}>
      {type}
    </span>
  );
}

// ============================================================================
// 14. Modal + Buttons
// ============================================================================

function Modal({ children, onClose, width = 480 }: {
  children: React.ReactNode; onClose: () => void; width?: number;
}) {
  return (
    <motion.div
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      transition={{ duration: 0.15 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.96, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.96, opacity: 0 }}
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        onClick={e => e.stopPropagation()}
        style={{ width, maxWidth: '100%' }}
        className="max-h-[90vh] overflow-y-auto rounded-2xl border border-[var(--border-default)] bg-[var(--bg-elevated)] p-5 shadow-[var(--shadow-lg)]"
      >
        {children}
      </motion.div>
    </motion.div>
  );
}

function ModalClose({ onClick }: { onClick: () => void }) {
  return (
    <button onClick={onClick}
      className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]">
      <X className="h-4 w-4" />
    </button>
  );
}

function PrimaryBtn({ children, onClick, disabled }: {
  children: React.ReactNode; onClick?: () => void; disabled?: boolean;
}) {
  return (
    <button onClick={onClick} disabled={disabled}
      className="flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[var(--accent-from)] to-[var(--accent-to)] px-4 py-2 text-[13px] font-medium text-white shadow-[var(--shadow-glow)] transition-all hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40">
      {children}
    </button>
  );
}

function GhostBtn({ children, onClick }: { children: React.ReactNode; onClick?: () => void }) {
  return (
    <button onClick={onClick}
      className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-4 py-2 text-[13px] font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)]">
      {children}
    </button>
  );
}

// ============================================================================
// 15. ToastStack
// ============================================================================

function ToastStack({ toasts, onDismiss }: {
  toasts: Toast[]; onDismiss: (id: string) => void;
}) {
  return (
    <div className="pointer-events-none fixed bottom-12 right-4 z-50 flex w-[380px] max-w-[calc(100vw-2rem)] flex-col gap-2">
      <AnimatePresence>
        {toasts.map(t => (
          <motion.div key={t.id}
            initial={{ opacity: 0, x: 40, scale: 0.96 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: 40, scale: 0.96 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            className="pointer-events-auto flex items-start gap-3 overflow-hidden rounded-xl border border-[var(--border-default)] bg-[var(--bg-elevated)] p-3 shadow-[var(--shadow-lg)]">
            <ToastIcon type={t.type} />
            <div className="min-w-0 flex-1">
              <div className="text-[13px] font-medium">{t.title}</div>
              {t.message && <div className="mt-0.5 text-[12px] text-[var(--text-muted)]">{t.message}</div>}
            </div>
            <button onClick={() => onDismiss(t.id)}
              className="text-[var(--text-muted)] hover:text-[var(--text-primary)]">
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

function ToastIcon({ type }: { type: Toast['type'] }) {
  const map = {
    success: { bg: 'var(--success-soft)', fg: 'var(--success)', icon: <Check className="h-4 w-4" /> },
    warning: { bg: 'var(--warning-soft)', fg: 'var(--warning)', icon: <AlertTriangle className="h-4 w-4" /> },
    error: { bg: 'var(--danger-soft)', fg: 'var(--danger)', icon: <X className="h-4 w-4" /> },
    info: { bg: 'var(--accent-soft)', fg: 'var(--accent-solid)', icon: <Zap className="h-4 w-4" /> },
  }[type];
  return (
    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
      style={{ background: map.bg, color: map.fg }}>
      {map.icon}
    </div>
  );
}
```

---

**HẾT UI_SPEC.md**

> Mọi thay đổi về design system hoặc component recipe phải cập nhật file này trước.
> Component code phải tuân theo spec — không tự phát minh token mới, không override inline style trừ khi có lý do đặc biệt.