import { useId } from 'react'
import type { BrowserId } from '@shared/types'

export interface BrowserIconProps {
  id: BrowserId
  size?: number
}

/** Logo trình duyệt SVG inline (UI_SPEC 3.4, hình theo mockup).
 *  Chỉ render SVG — nền badge bọc ngoài do component cha quyết định. */
export function BrowserIcon({ id, size = 24 }: BrowserIconProps): React.JSX.Element {
  // useId tránh trùng id gradient Edge khi render nhiều icon cùng lúc;
  // bỏ dấu ':' để url(#...) hợp lệ trong mọi trình duyệt.
  const gradientId = `edge-${useId().replace(/:/g, '')}`

  if (id === 'chrome') {
    return (
      <svg width={size} height={size} viewBox="0 0 48 48" role="img" aria-label="Chrome">
        <path fill="#fff" d="M24 5a19 19 0 1 0 0 38 19 19 0 0 0 0-38z" />
        <path
          fill="#EA4335"
          d="M24 5a19 19 0 0 1 16.46 9.5H24c-2.5 0-4.9 1.3-6.4 3.4L9.13 5.5A19 19 0 0 1 24 5z"
        />
        <path
          fill="#FBBC05"
          d="M9.13 5.5L17.6 18a7.6 7.6 0 0 0-1.1 6L10.4 43.5A19 19 0 0 1 5 24c0-7 1.6-13.2 4.13-18.5z"
        />
        <path
          fill="#34A853"
          d="M10.4 43.5l6.1-10.7c1.4.8 3 1.2 5.5 1.2h16.46A19 19 0 0 1 24 43c-5 0-9.6-2-13.6-5.5z"
        />
        <circle cx="24" cy="24" r="8" fill="#4285F4" />
        <circle cx="24" cy="24" r="4" fill="#1A73E8" />
      </svg>
    )
  }

  if (id === 'edge') {
    return (
      <svg width={size} height={size} viewBox="0 0 48 48" role="img" aria-label="Edge">
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#0078D4" />
            <stop offset="1" stopColor="#00BCF2" />
          </linearGradient>
        </defs>
        <circle cx="24" cy="24" r="19" fill={`url(#${gradientId})`} />
        <path
          d="M24 13c-6 0-11 5-11 11a11 11 0 0 0 11 11 11 11 0 0 0 11-11c0-2-1.5-3.5-3.5-3.5S28 22 28 24a4 4 0 1 1-8 0c0-3.5 2-6.5 4.5-7.5C27 15.5 32 19 33.5 24 32 17.5 28.5 13 24 13z"
          fill="#fff"
          opacity=".9"
        />
      </svg>
    )
  }

  return (
    <svg width={size} height={size} viewBox="0 0 48 48" role="img" aria-label="Cốc Cốc">
      <circle cx="24" cy="24" r="19" fill="#E9532B" />
      <path
        d="M32 18a9 9 0 1 0 0 12"
        stroke="#fff"
        strokeWidth="4"
        fill="none"
        strokeLinecap="round"
      />
    </svg>
  )
}
