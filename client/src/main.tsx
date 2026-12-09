import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { ErrorBoundary } from './components/ErrorBoundary'
import { LanguageProvider } from './i18n/LanguageContext'
import App from './App'
import { startMetrics } from './metrics'
import './index.css'

// After a deploy the old hashed chunks are gone (the SPA fallback answers with index.html), so a
// lazy route fails to load: reload once to pick up the new build, but never in a loop.
window.addEventListener('vite:preloadError', (event) => {
  const last = Number(sessionStorage.getItem('etna-preload-reload') ?? 0)
  if (Date.now() - last < 10000) return
  sessionStorage.setItem('etna-preload-reload', String(Date.now()))
  event.preventDefault()
  window.location.reload()
})

const basePath = import.meta.env.BASE_URL || '/'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter basename={basePath}>
      <LanguageProvider>
        <ErrorBoundary>
          <App />
        </ErrorBoundary>
      </LanguageProvider>
    </BrowserRouter>
  </React.StrictMode>,
)

startMetrics()
