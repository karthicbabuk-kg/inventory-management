import * as React from 'react'
import { Toaster } from 'sonner'
import { seedDatabaseIfEmpty } from '@/database/seed'
import { applyThemeClass, useUIStore } from '@/stores/uiStore'
import { AppRouter } from '@/routes/AppRouter'
import { BrandLogo } from '@/components/ui/BrandLogo'

export function App() {
  const [ready, setReady] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const theme = useUIStore((s) => s.theme)

  React.useEffect(() => {
    applyThemeClass(theme)
  }, [theme])

  React.useEffect(() => {
    let mounted = true
    seedDatabaseIfEmpty(false)
      .then(() => {
        if (mounted) setReady(true)
      })
      .catch((err) => {
        if (mounted) {
          setError(err instanceof Error ? err.message : 'Failed to initialize IndexedDB')
        }
      })
    return () => {
      mounted = false
    }
  }, [])

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg-canvas)] p-6">
        <div className="max-w-md rounded-[8px] border border-[var(--status-danger)]/40 bg-[var(--bg-surface)] p-6 text-center space-y-3">
          <h1 className="text-base font-bold text-[var(--status-danger)]">
            Local Storage Initialization Error
          </h1>
          <p className="text-xs text-[var(--text-secondary)]">{error}</p>
        </div>
      </div>
    )
  }

  if (!ready) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#2C001E] text-white">
        <BrandLogo />
        <p className="text-xs text-white/75 animate-pulse">
          Initializing local IndexedDB inventory workspace...
        </p>
      </div>
    )
  }

  return (
    <>
      <AppRouter />
      <Toaster
        position="bottom-right"
        richColors
        theme={theme}
        toastOptions={{
          style: {
            fontFamily: 'var(--font-sans)',
          },
        }}
      />
    </>
  )
}

export default App
