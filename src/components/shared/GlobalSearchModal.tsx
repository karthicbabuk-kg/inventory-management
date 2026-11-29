import * as React from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate } from 'react-router-dom'
import {
  FileText,
  Package,
  Search,
  ShoppingBag,
  ShoppingCart,
  Users,
  Warehouse,
} from 'lucide-react'
import { db } from '@/database/db'
import { useUIStore } from '@/stores/uiStore'

export function GlobalSearchModal() {
  const open = useUIStore((s) => s.globalSearchOpen)
  const setOpen = useUIStore((s) => s.setGlobalSearchOpen)
  const [query, setQuery] = React.useState('')
  const navigate = useNavigate()

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setOpen(!open)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, setOpen])

  const results = useLiveQuery(async () => {
    const q = query.trim().toLowerCase()
    if (!q) return { items: [], customers: [], vendors: [], pos: [], sos: [], invoices: [], warehouses: [] }
    const [items, customers, vendors, pos, sos, invoices, warehouses] = await Promise.all([
      db.items.filter((i) => i.name.toLowerCase().includes(q) || i.sku.toLowerCase().includes(q)).limit(5).toArray(),
      db.customers.filter((c) => c.name.toLowerCase().includes(q) || c.company.toLowerCase().includes(q)).limit(4).toArray(),
      db.vendors.filter((v) => v.name.toLowerCase().includes(q) || v.company.toLowerCase().includes(q)).limit(4).toArray(),
      db.purchaseOrders.filter((p) => p.poNumber.toLowerCase().includes(q)).limit(4).toArray(),
      db.salesOrders.filter((s) => s.soNumber.toLowerCase().includes(q)).limit(4).toArray(),
      db.invoices.filter((inv) => inv.invoiceNumber.toLowerCase().includes(q)).limit(4).toArray(),
      db.warehouses.filter((w) => w.name.toLowerCase().includes(q) || w.code.toLowerCase().includes(q)).limit(3).toArray(),
    ])
    return { items, customers, vendors, pos, sos, invoices, warehouses }
  }, [query])

  const go = (path: string) => {
    setOpen(false)
    setQuery('')
    navigate(path)
  }

  const hasAny =
    results &&
    (results.items.length ||
      results.customers.length ||
      results.vendors.length ||
      results.pos.length ||
      results.sos.length ||
      results.invoices.length ||
      results.warehouses.length)

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[1px]" />
        <Dialog.Content className="fixed left-1/2 top-[12%] z-50 w-[calc(100%-2rem)] max-w-xl -translate-x-1/2 overflow-hidden rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] shadow-[var(--shadow-lg)] focus:outline-none">
          <Dialog.Title className="sr-only">Global Search</Dialog.Title>
          <div className="flex items-center gap-2.5 border-b border-[var(--border-default)] px-4 py-3">
            <Search className="h-4 w-4 text-[var(--brand-orange)]" />
            <input
              autoFocus
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search items, SKUs, customers, vendors, POs, SOs, invoices..."
              className="flex-1 bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
            />
            <kbd className="rounded border border-[var(--border-default)] bg-[var(--bg-surface-subtle)] px-1.5 py-0.5 text-[10px] font-mono text-[var(--text-muted)]">
              ESC
            </kbd>
          </div>
          <div className="max-h-[380px] overflow-y-auto p-2">
            {!query.trim() ? (
              <div className="px-3 py-8 text-center text-xs text-[var(--text-secondary)]">
                Type a SKU, item name, order number (e.g. <span className="font-mono">SO-2026</span>), vendor, or customer.
              </div>
            ) : !hasAny ? (
              <div className="px-3 py-8 text-center text-xs text-[var(--text-secondary)]">
                No records found matching &ldquo;{query}&rdquo;.
              </div>
            ) : (
              <div className="space-y-2 text-sm">
                {results.items.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => go(`/items?highlight=${item.id}`)}
                    className="flex w-full items-center justify-between rounded-[6px] px-3 py-2 text-left hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5">
                      <Package className="h-4 w-4 text-[var(--brand-orange)]" />
                      <span className="font-medium">{item.name}</span>
                    </span>
                    <span className="font-mono text-xs text-[var(--text-muted)]">{item.sku}</span>
                  </button>
                ))}
                {results.warehouses.map((wh) => (
                  <button
                    key={wh.id}
                    type="button"
                    onClick={() => go('/inventory/warehouses')}
                    className="flex w-full items-center justify-between rounded-[6px] px-3 py-2 text-left hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5">
                      <Warehouse className="h-4 w-4 text-[var(--brand-aubergine)]" />
                      <span className="font-medium">{wh.name}</span>
                    </span>
                    <span className="font-mono text-xs text-[var(--text-muted)]">{wh.code}</span>
                  </button>
                ))}
                {results.pos.map((po) => (
                  <button
                    key={po.id}
                    type="button"
                    onClick={() => go(`/purchases/orders/${po.id}`)}
                    className="flex w-full items-center justify-between rounded-[6px] px-3 py-2 text-left hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5">
                      <ShoppingBag className="h-4 w-4 text-[var(--status-info)]" />
                      <span className="font-medium">{po.poNumber}</span>
                    </span>
                    <span className="text-xs text-[var(--text-muted)]">{po.status}</span>
                  </button>
                ))}
                {results.sos.map((so) => (
                  <button
                    key={so.id}
                    type="button"
                    onClick={() => go(`/sales/orders/${so.id}`)}
                    className="flex w-full items-center justify-between rounded-[6px] px-3 py-2 text-left hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5">
                      <ShoppingCart className="h-4 w-4 text-[var(--status-success)]" />
                      <span className="font-medium">{so.soNumber}</span>
                    </span>
                    <span className="text-xs text-[var(--text-muted)]">{so.status}</span>
                  </button>
                ))}
                {results.invoices.map((inv) => (
                  <button
                    key={inv.id}
                    type="button"
                    onClick={() => go(`/sales/invoices/${inv.id}`)}
                    className="flex w-full items-center justify-between rounded-[6px] px-3 py-2 text-left hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5">
                      <FileText className="h-4 w-4 text-[var(--brand-orange)]" />
                      <span className="font-medium">{inv.invoiceNumber}</span>
                    </span>
                    <span className="text-xs text-[var(--text-muted)]">{inv.status}</span>
                  </button>
                ))}
                {results.vendors.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => go('/purchases/vendors')}
                    className="flex w-full items-center justify-between rounded-[6px] px-3 py-2 text-left hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5">
                      <Users className="h-4 w-4 text-[var(--brand-aubergine)]" />
                      <span className="font-medium">{v.company}</span>
                    </span>
                    <span className="text-xs text-[var(--text-muted)]">Vendor</span>
                  </button>
                ))}
                {results.customers.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => go('/sales/customers')}
                    className="flex w-full items-center justify-between rounded-[6px] px-3 py-2 text-left hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5">
                      <Users className="h-4 w-4 text-[var(--status-info)]" />
                      <span className="font-medium">{c.company}</span>
                    </span>
                    <span className="text-xs text-[var(--text-muted)]">Customer</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
