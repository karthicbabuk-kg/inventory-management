import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type ThemeMode = 'light' | 'dark'

interface UIState {
  theme: ThemeMode
  sidebarCollapsed: boolean
  mobileDrawerOpen: boolean
  activeWorkspaceId: string
  activeWarehouseFilter: string
  globalSearchOpen: boolean
  readNotificationIds: string[]
  setTheme: (theme: ThemeMode) => void
  toggleTheme: () => void
  setSidebarCollapsed: (collapsed: boolean) => void
  toggleSidebar: () => void
  setMobileDrawerOpen: (open: boolean) => void
  setActiveWorkspaceId: (id: string) => void
  setActiveWarehouseFilter: (warehouseId: string) => void
  setGlobalSearchOpen: (open: boolean) => void
  markNotificationsRead: (ids: string[]) => void
}

export function applyThemeClass(theme: ThemeMode): void {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  if (theme === 'dark') {
    root.classList.add('dark')
  } else {
    root.classList.remove('dark')
  }
}

export const useUIStore = create<UIState>()(
  persist(
    (set, get) => ({
      theme: 'light',
      sidebarCollapsed: false,
      mobileDrawerOpen: false,
      activeWorkspaceId: 'ws_main',
      activeWarehouseFilter: 'all',
      globalSearchOpen: false,
      readNotificationIds: [],
      setTheme: (theme) => {
        applyThemeClass(theme)
        set({ theme })
      },
      toggleTheme: () => {
        const next: ThemeMode = get().theme === 'light' ? 'dark' : 'light'
        applyThemeClass(next)
        set({ theme: next })
      },
      setSidebarCollapsed: (sidebarCollapsed) => set({ sidebarCollapsed }),
      toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
      setMobileDrawerOpen: (mobileDrawerOpen) => set({ mobileDrawerOpen }),
      setActiveWorkspaceId: (activeWorkspaceId) => set({ activeWorkspaceId }),
      setActiveWarehouseFilter: (activeWarehouseFilter) => set({ activeWarehouseFilter }),
      setGlobalSearchOpen: (globalSearchOpen) => set({ globalSearchOpen }),
      markNotificationsRead: (ids) =>
        set((s) => ({
          readNotificationIds: Array.from(new Set([...s.readNotificationIds, ...ids])),
        })),
    }),
    {
      name: 'stockpilot-ui-prefs',
      partialize: (state) => ({
        theme: state.theme,
        sidebarCollapsed: state.sidebarCollapsed,
        activeWorkspaceId: state.activeWorkspaceId,
        activeWarehouseFilter: state.activeWarehouseFilter,
        readNotificationIds: state.readNotificationIds,
      }),
      onRehydrateStorage: () => (state) => {
        if (state) {
          applyThemeClass(state.theme)
        }
      },
    }
  )
)
