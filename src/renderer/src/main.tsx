import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { ErrorBoundary } from './components/ErrorBoundary'
import { applyTheme } from './stores/useUIStore'
import './styles/globals.css'

// Áp theme TRƯỚC lần render đầu để không nháy màu (REVIEW D10):
// main đọc theme từ DB → preload expose initialTheme đồng bộ.
applyTheme(window.api.initialTheme)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>
)
