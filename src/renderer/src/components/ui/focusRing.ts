// Focus ring theo UI_SPEC 8.2. Dùng ring-* của Tailwind (không dựa vào
// box-shadow toàn cục trong globals.css) để phần tử có shadow riêng
// (vd Button primary shadow-glow) không bị mất shadow khi focus:
// box-shadow của ring Tailwind cộng với var(--tw-shadow).
export const FOCUS_RING =
  'outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-solid)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-base)]'
