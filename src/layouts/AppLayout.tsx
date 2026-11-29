import * as React from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import * as Popover from '@radix-ui/react-popover'
import * as Dialog from '@radix-ui/react-dialog'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  AlertTriangle,
  Bell,
  Building2,
  CheckCheck,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Database,
  HelpCircle,
  Menu,
  Moon,
  Plus,
  Search,
  Sun,
  User,
  X,
} from 'lucide-react'
import { db } from '@/database/db'
import { cn } from '@/lib/utils'
import { useUIStore } from '@/stores/uiStore'
import { NAV_GROUPS } from './navConfig'
import { BrandLogo } from '@/components/ui/BrandLogo'
import { GlobalSearchModal } from '@/components/shared/GlobalSearchModal'
import { computeAvailableStock } from '@/utils/format'

export function AppLayout() {
  const location = useLocation()
  const navigate = useNavigate()
  const {
    theme,
    toggleTheme,
    sidebarCollapsed,
    toggleSidebar,
    mobileDrawerOpen,
    setMobileDrawerOpen,
    activeWorkspaceId,
    setActiveWorkspaceId,
    setGlobalSearchOpen,
    readNotificationIds,
    markNotificationsRead,
  } = useUIStore()

  const [expandedGroups, setExpandedGroups] = React.useState<Record<string, boolean>>({
    items: true,
    inventory: true,
    purchases: true,
    sales: true,
  })
  const [helpOpen, setHelpOpen] = React.useState(false)

  const settings = useLiveQuery(() => db.settings.get('default'), [])

  // Live alerts for Notification Center
  const alerts = useLiveQuery(async () => {
    const [items, balances, invoices, batches] = await Promise.all([
      db.items.toArray(),
      db.inventoryBalances.toArray(),
      db.invoices.toArray(),
      db.batches.toArray(),
    ])

    const list: Array<{ id: string; title: string; detail: string; severity: 'danger' | 'warning' | 'info'; to: string }> = []

    const balByItem = new Map<string, { phys: number; res: number }>()
    for (const b of balances) {
      const prev = balByItem.get(b.itemId) ?? { phys: 0, res: 0 }
      prev.phys += b.physicalQty
      prev.res += b.reservedQty
      balByItem.set(b.itemId, prev)
    }

    for (const item of items) {
      if (!item.trackInventory || item.status !== 'active') continue
      const sum = balByItem.get(item.id) ?? { phys: 0, res: 0 }
      const avail = computeAvailableStock(sum.phys, sum.res)
      if (avail <= 0) {
        list.push({
          id: `oos_${item.id}`,
          title: `Out of stock: ${item.sku}`,
          detail: `${item.name} has 0 available units across warehouses.`,
          severity: 'danger',
          to: '/inventory',
        })
      } else if (avail <= item.reorderLevel) {
        list.push({
          id: `low_${item.id}`,
          title: `Low stock: ${item.sku}`,
          detail: `${item.name} is at ${avail} (reorder level ${item.reorderLevel}).`,
          severity: 'warning',
          to: '/inventory',
        })
      }
    }

    for (const inv of invoices) {
      if (inv.status === 'Overdue') {
        list.push({
          id: `ovd_${inv.id}`,
          title: `Overdue invoice ${inv.invoiceNumber}`,
          detail: `Due date ${inv.dueDate} — pending settlement.`,
          severity: 'danger',
          to: `/sales/invoices/${inv.id}`,
        })
      }
    }

    for (const batch of batches) {
      if (batch.status === 'Expired' || batch.status === 'Expiring Soon') {
        list.push({
          id: `bat_${batch.id}`,
          title: `Batch ${batch.batchNumber} (${batch.status})`,
          detail: `Expiry ${batch.expiryDate} — ${batch.quantity} units affected.`,
          severity: batch.status === 'Expired' ? 'danger' : 'warning',
          to: '/inventory/batches',
        })
      }
    }

    return list.slice(0, 12)
  }, [])

  const unreadCount = React.useMemo(() => {
    if (!alerts) return 0
    return alerts.filter((a) => !readNotificationIds.includes(a.id)).length
  }, [alerts, readNotificationIds])

  const workspaces = [
    {
      id: 'ws_main',
      name: settings?.organization.workspaceName || 'Kaveri Home — India Ops',
      subtitle: 'Primary INR / GST Workspace',
    },
    {
      id: 'ws_demo',
      name: 'South Hub Sandbox',
      subtitle: 'Regional Demo View',
    },
  ]
  const currentWorkspace = workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0]

  const toggleGroup = (id: string) => {
    setExpandedGroups((prev) => ({ ...prev, [id]: !prev[id] }))
  }

  const isRouteActive = (to: string) => {
    if (to === '/') return location.pathname === '/'
    return location.pathname === to || location.pathname.startsWith(`${to}/`)
  }

  const renderSidebarNav = (isMobile = false) => (
    <nav aria-label="Primary navigation" className="flex-1 overflow-y-auto px-2.5 py-3 space-y-1">
      {NAV_GROUPS.map((group) => {
        const Icon = group.icon
        if (group.to) {
          const active = group.to === '/' ? location.pathname === '/' : isRouteActive(group.to)
          return (
            <NavLink
              key={group.id}
              to={group.to}
              onClick={() => isMobile && setMobileDrawerOpen(false)}
              title={sidebarCollapsed && !isMobile ? group.label : undefined}
              className={cn(
                'flex items-center gap-3 rounded-[6px] px-3 py-2 text-sm font-medium transition-colors',
                active
                  ? 'bg-[var(--bg-sidebar-active)] text-white border-l-2 border-[var(--brand-orange)]'
                  : 'text-white/75 hover:bg-[var(--bg-sidebar-hover)] hover:text-white'
              )}
            >
              <Icon className={cn('h-4 w-4 shrink-0', active && 'text-[#FF8C66]')} />
              {(!sidebarCollapsed || isMobile) && <span className="truncate">{group.label}</span>}
            </NavLink>
          )
        }

        const isGroupExpanded = expandedGroups[group.id] ?? false
        const hasActiveChild = group.children?.some((c) => isRouteActive(c.to)) ?? false

        return (
          <div key={group.id} className="space-y-0.5">
            <button
              type="button"
              onClick={() => {
                if (sidebarCollapsed && !isMobile) {
                  toggleSidebar()
                  setExpandedGroups((prev) => ({ ...prev, [group.id]: true }))
                } else {
                  toggleGroup(group.id)
                }
              }}
              title={sidebarCollapsed && !isMobile ? group.label : undefined}
              className={cn(
                'flex w-full items-center justify-between rounded-[6px] px-3 py-2 text-sm font-medium transition-colors cursor-pointer',
                hasActiveChild
                  ? 'text-white bg-white/[0.06]'
                  : 'text-white/75 hover:bg-[var(--bg-sidebar-hover)] hover:text-white'
              )}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon className={cn('h-4 w-4 shrink-0', hasActiveChild && 'text-[#FF8C66]')} />
                {(!sidebarCollapsed || isMobile) && <span className="truncate">{group.label}</span>}
              </span>
              {(!sidebarCollapsed || isMobile) &&
                (isGroupExpanded ? (
                  <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-60" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-60" />
                ))}
            </button>

            {(!sidebarCollapsed || isMobile) && isGroupExpanded && group.children && (
              <div className="ml-3.5 space-y-0.5 border-l border-white/10 pl-2.5">
                {group.children.map((child) => {
                  const ChildIcon = child.icon
                  // Match exact for root group paths like /items or /inventory so /items/groups doesn't double-highlight /items
                  const exactOnly = child.to === '/items' || child.to === '/inventory'
                  const active = exactOnly
                    ? location.pathname === child.to
                    : isRouteActive(child.to)
                  return (
                    <NavLink
                      key={child.to}
                      to={child.to}
                      onClick={() => isMobile && setMobileDrawerOpen(false)}
                      className={cn(
                        'flex items-center gap-2.5 rounded-[5px] px-2.5 py-1.5 text-[13px] transition-colors',
                        active
                          ? 'bg-[var(--brand-orange)] text-white font-medium shadow-xs'
                          : 'text-white/70 hover:bg-[var(--bg-sidebar-hover)] hover:text-white'
                      )}
                    >
                      <ChildIcon className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{child.label}</span>
                    </NavLink>
                  )
                })}
              </div>
            )}
          </div>
        )
      })}
    </nav>
  )

  return (
    <div className="flex h-screen w-full overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <GlobalSearchModal />

      {/* Desktop Left Sidebar */}
      <aside
        className={cn(
          'hidden md:flex flex-col shrink-0 bg-[var(--bg-sidebar)] border-r border-[var(--border-sidebar)] transition-all duration-200 no-print',
          sidebarCollapsed ? 'w-[68px]' : 'w-[248px]'
        )}
      >
        <div className="flex h-14 items-center justify-between border-b border-[var(--border-sidebar)] px-3.5">
          <BrandLogo collapsed={sidebarCollapsed} />
          <button
            type="button"
            onClick={toggleSidebar}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="rounded-[5px] p-1 text-white/65 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
          >
            {sidebarCollapsed ? (
              <ChevronRight className="h-4 w-4" />
            ) : (
              <ChevronLeft className="h-4 w-4" />
            )}
          </button>
        </div>

        {renderSidebarNav(false)}

        <div className="border-t border-[var(--border-sidebar)] p-3 text-[11px] text-white/55">
          {!sidebarCollapsed ? (
            <div className="flex items-center gap-2">
              <Database className="h-3.5 w-3.5 shrink-0 text-[#FF8C66]" />
              <span className="truncate">Local Browser IndexedDB</span>
            </div>
          ) : (
            <div className="flex justify-center" title="Local Browser IndexedDB">
              <Database className="h-4 w-4 text-[#FF8C66]" />
            </div>
          )}
        </div>
      </aside>

      {/* Mobile Drawer */}
      <Dialog.Root open={mobileDrawerOpen} onOpenChange={setMobileDrawerOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-black/50 md:hidden" />
          <Dialog.Content className="fixed inset-y-0 left-0 z-50 flex w-72 flex-col bg-[var(--bg-sidebar)] text-white shadow-xl md:hidden focus:outline-none">
            <Dialog.Title className="sr-only">Navigation Menu</Dialog.Title>
            <div className="flex h-14 items-center justify-between border-b border-[var(--border-sidebar)] px-4">
              <BrandLogo />
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                aria-label="Close navigation"
                className="rounded p-1.5 text-white/75 hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {renderSidebarNav(true)}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Top Application Toolbar */}
        <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-[var(--border-default)] bg-[var(--bg-surface)] px-3 sm:px-5 no-print">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-[6px] p-2 text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] md:hidden cursor-pointer"
            >
              <Menu className="h-5 w-5" />
            </button>

            {/* Organization / Workspace Selector */}
            <DropdownMenu.Root>
              <DropdownMenu.Trigger asChild>
                <button
                  type="button"
                  className="hidden sm:flex items-center gap-2 rounded-[6px] border border-[var(--border-default)] bg-[var(--bg-surface-subtle)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer"
                >
                  <Building2 className="h-3.5 w-3.5 text-[var(--brand-aubergine)]" />
                  <span className="max-w-[190px] truncate">{currentWorkspace.name}</span>
                  <ChevronDown className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                </button>
              </DropdownMenu.Trigger>
              <DropdownMenu.Portal>
                <DropdownMenu.Content
                  align="start"
                  sideOffset={6}
                  className="z-50 w-64 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] p-1.5 shadow-[var(--shadow-md)]"
                >
                  <div className="px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Active Organization Workspace
                  </div>
                  {workspaces.map((ws) => (
                    <DropdownMenu.Item
                      key={ws.id}
                      onSelect={() => setActiveWorkspaceId(ws.id)}
                      className={cn(
                        'flex flex-col rounded-[6px] px-2.5 py-2 text-left outline-none cursor-pointer',
                        ws.id === activeWorkspaceId
                          ? 'bg-[var(--brand-orange-soft)] text-[var(--brand-orange)]'
                          : 'hover:bg-[var(--bg-surface-hover)]'
                      )}
                    >
                      <span className="text-xs font-semibold">{ws.name}</span>
                      <span className="text-[11px] text-[var(--text-secondary)]">{ws.subtitle}</span>
                    </DropdownMenu.Item>
                  ))}
                  <DropdownMenu.Separator className="my-1 h-px bg-[var(--border-default)]" />
                  <DropdownMenu.Item
                    onSelect={() => navigate('/settings')}
                    className="rounded-[6px] px-2.5 py-1.5 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)] outline-none cursor-pointer"
                  >
                    Organization Profile &amp; Tax Settings...
                  </DropdownMenu.Item>
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu.Root>

            {/* Global Search Trigger */}
            <button
              type="button"
              onClick={() => setGlobalSearchOpen(true)}
              className="flex items-center gap-2 rounded-[6px] border border-[var(--border-default)] bg-[var(--bg-surface-subtle)] px-3 py-1.5 text-xs text-[var(--text-muted)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] transition-colors sm:w-64 lg:w-80 cursor-pointer"
            >
              <Search className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate flex-1 text-left">Search items, orders, parties...</span>
              <kbd className="hidden md:inline rounded border border-[var(--border-default)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[10px] font-mono">
                Ctrl+K
              </kbd>
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            {/* Quick Create Menu */}
            <DropdownMenu.Root>
              <DropdownMenu.Trigger asChild>
                <button
                  type="button"
                  className="inline-flex items-center gap-1.5 rounded-[6px] bg-[var(--brand-orange)] px-3 py-1.5 text-xs font-medium text-white hover:bg-[var(--brand-orange-hover)] transition-colors cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Quick Create</span>
                </button>
              </DropdownMenu.Trigger>
              <DropdownMenu.Portal>
                <DropdownMenu.Content
                  align="end"
                  sideOffset={6}
                  className="z-50 w-52 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] p-1.5 shadow-[var(--shadow-md)]"
                >
                  {[
                    { label: 'New Item', to: '/items?new=1' },
                    { label: 'New Purchase Order', to: '/purchases/orders?new=1' },
                    { label: 'New Sales Order', to: '/sales/orders?new=1' },
                    { label: 'New Stock Adjustment', to: '/inventory/adjustments?new=1' },
                    { label: 'New Warehouse Transfer', to: '/inventory/transfers?new=1' },
                    { label: 'New Invoice', to: '/sales/invoices?new=1' },
                  ].map((action) => (
                    <DropdownMenu.Item
                      key={action.to}
                      onSelect={() => navigate(action.to)}
                      className="flex items-center gap-2 rounded-[6px] px-2.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--brand-orange-soft)] hover:text-[var(--brand-orange)] outline-none cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      {action.label}
                    </DropdownMenu.Item>
                  ))}
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu.Root>

            {/* Theme Switcher */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              title={theme === 'dark' ? 'Light theme' : 'Dark theme'}
              className="rounded-[6px] p-2 text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4 text-[var(--status-warning)]" /> : <Moon className="h-4 w-4" />}
            </button>

            {/* Notification Center */}
            <Popover.Root>
              <Popover.Trigger asChild>
                <button
                  type="button"
                  aria-label="Notifications"
                  className="relative rounded-[6px] p-2 text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                >
                  <Bell className="h-4 w-4" />
                  {unreadCount > 0 && (
                    <span className="absolute right-1 top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--brand-orange)] px-1 text-[10px] font-bold text-white">
                      {unreadCount}
                    </span>
                  )}
                </button>
              </Popover.Trigger>
              <Popover.Portal>
                <Popover.Content
                  align="end"
                  sideOffset={6}
                  className="z-50 w-80 sm:w-96 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] shadow-[var(--shadow-lg)] overflow-hidden"
                >
                  <div className="flex items-center justify-between border-b border-[var(--border-default)] bg-[var(--bg-surface-subtle)] px-4 py-2.5">
                    <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-primary)]">
                      Inventory Alerts ({alerts?.length ?? 0})
                    </span>
                    {alerts && alerts.length > 0 && (
                      <button
                        type="button"
                        onClick={() => markNotificationsRead(alerts.map((a) => a.id))}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--brand-orange)] hover:underline cursor-pointer"
                      >
                        <CheckCheck className="h-3.5 w-3.5" />
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-[var(--border-default)]">
                    {!alerts || alerts.length === 0 ? (
                      <div className="px-4 py-8 text-center text-xs text-[var(--text-secondary)]">
                        All stock levels, invoices, and batches look healthy.
                      </div>
                    ) : (
                      alerts.map((alert) => {
                        const isRead = readNotificationIds.includes(alert.id)
                        return (
                          <button
                            key={alert.id}
                            type="button"
                            onClick={() => {
                              markNotificationsRead([alert.id])
                              navigate(alert.to)
                            }}
                            className={cn(
                              'flex w-full items-start gap-2.5 px-4 py-3 text-left hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer',
                              !isRead && 'bg-[var(--brand-orange-soft)]/35'
                            )}
                          >
                            <AlertTriangle
                              className={cn(
                                'mt-0.5 h-4 w-4 shrink-0',
                                alert.severity === 'danger'
                                  ? 'text-[var(--status-danger)]'
                                  : 'text-[var(--status-warning)]'
                              )}
                            />
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-semibold text-[var(--text-primary)]">
                                {alert.title}
                              </p>
                              <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                                {alert.detail}
                              </p>
                            </div>
                          </button>
                        )
                      })
                    )}
                  </div>
                </Popover.Content>
              </Popover.Portal>
            </Popover.Root>

            {/* Help Menu */}
            <button
              type="button"
              onClick={() => setHelpOpen(true)}
              aria-label="Help and storage info"
              title="Help & Storage Info"
              className="rounded-[6px] p-2 text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              <HelpCircle className="h-4 w-4" />
            </button>

            {/* User Profile Menu */}
            <DropdownMenu.Root>
              <DropdownMenu.Trigger asChild>
                <button
                  type="button"
                  className="flex items-center gap-2 rounded-[6px] border border-[var(--border-default)] bg-[var(--bg-surface-subtle)] py-1 pl-1.5 pr-2.5 hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer"
                >
                  <div className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--brand-aubergine)] text-[11px] font-bold text-white">
                    SN
                  </div>
                  <span className="hidden lg:inline text-xs font-medium">Senthil Nathan</span>
                </button>
              </DropdownMenu.Trigger>
              <DropdownMenu.Portal>
                <DropdownMenu.Content
                  align="end"
                  sideOffset={6}
                  className="z-50 w-56 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] p-1.5 shadow-[var(--shadow-md)]"
                >
                  <div className="px-2.5 py-2">
                    <p className="text-xs font-bold text-[var(--text-primary)]">Senthil Nathan</p>
                    <p className="text-[11px] text-[var(--text-secondary)]">Inventory Operations Lead</p>
                  </div>
                  <DropdownMenu.Separator className="my-1 h-px bg-[var(--border-default)]" />
                  <DropdownMenu.Item
                    onSelect={() => navigate('/settings')}
                    className="flex items-center gap-2 rounded-[6px] px-2.5 py-1.5 text-xs hover:bg-[var(--bg-surface-hover)] outline-none cursor-pointer"
                  >
                    <User className="h-3.5 w-3.5" />
                    Workspace &amp; Backup Settings
                  </DropdownMenu.Item>
                  <DropdownMenu.Item
                    onSelect={() => navigate('/reports')}
                    className="flex items-center gap-2 rounded-[6px] px-2.5 py-1.5 text-xs hover:bg-[var(--bg-surface-hover)] outline-none cursor-pointer"
                  >
                    <Database className="h-3.5 w-3.5" />
                    View Inventory Reports
                  </DropdownMenu.Item>
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu.Root>
          </div>
        </header>

        {/* Main Workspace Scroll Area */}
        <main className="flex-1 overflow-y-auto">
          <Outlet />
        </main>
      </div>

      {/* Help & Local Storage Dialog */}
      <Dialog.Root open={helpOpen} onOpenChange={setHelpOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[1px]" />
          <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] p-6 shadow-[var(--shadow-lg)] focus:outline-none">
            <div className="flex items-center justify-between">
              <Dialog.Title className="text-base font-bold text-[var(--text-primary)]">
                StockPilot — Help &amp; Architecture Guide
              </Dialog.Title>
              <Dialog.Close className="rounded p-1 hover:bg-[var(--bg-surface-hover)] cursor-pointer">
                <X className="h-4 w-4" />
              </Dialog.Close>
            </div>
            <div className="mt-4 space-y-3 text-xs leading-relaxed text-[var(--text-secondary)]">
              <div className="rounded-[6px] border border-[var(--brand-orange)]/30 bg-[var(--brand-orange-soft)] p-3 text-[var(--text-primary)]">
                <strong>Browser-Local Persistence:</strong> All inventory items, orders, stock movements, and invoices are stored locally in <strong>this browser&apos;s IndexedDB</strong> on your current device. No external backend or cloud database is used, and data is not shared across browsers or devices unless you export/import a JSON backup from Settings.
              </div>
              <p>
                <strong>Core Business Rules Enforced:</strong>
              </p>
              <ul className="list-disc pl-4 space-y-1">
                <li>Creating a Purchase Order does <strong>not</strong> increase stock — confirm a Purchase Receive to update physical inventory.</li>
                <li>Confirming a Sales Order reserves stock (`Available = Physical - Reserved`). Completing a Shipment deducts physical stock and releases the reservation.</li>
                <li>Invoices and Payments track receivables/payables without mutating inventory quantities.</li>
                <li>Use <kbd className="rounded border px-1 font-mono">Ctrl+K</kbd> anytime to search across items, SKUs, orders, invoices, and parties.</li>
              </ul>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  )
}
