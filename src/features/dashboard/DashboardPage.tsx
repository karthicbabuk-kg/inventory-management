import * as React from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowLeftRight,
  Building2,
  IndianRupee,
  Package,
  PackageX,
  Plus,
  ShoppingBag,
  ShoppingCart,
  SlidersHorizontal,
} from 'lucide-react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { db } from '@/database/db'
import {
  computeAvailableStock,
  formatCompactCurrency,
  formatCurrency,
  formatDate,
  getStockHealthStatus,
} from '@/utils/format'
import { PageHeader } from '@/components/ui/PageHeader'
import { Button } from '@/components/ui/Button'
import { SelectInput } from '@/components/ui/Input'
import { StatusBadge } from '@/components/ui/StatusBadge'

const CHART_PALETTE = ['#E95420', '#77216F', '#3584E4', '#2E8B57', '#E5A000', '#9E3A94', '#2C001E', '#666666']

export function DashboardPage() {
  const navigate = useNavigate()
  const [dateRange, setDateRange] = React.useState<'7' | '30' | '90' | 'all'>('90')
  const [warehouseFilter, setWarehouseFilter] = React.useState('all')

  const data = useLiveQuery(async () => {
    const [
      items,
      categories,
      warehouses,
      balances,
      movements,
      pos,
      sos,
      invoices,
      customers,
      vendors,
    ] = await Promise.all([
      db.items.toArray(),
      db.categories.toArray(),
      db.warehouses.toArray(),
      db.inventoryBalances.toArray(),
      db.stockMovements.toArray(),
      db.purchaseOrders.toArray(),
      db.salesOrders.toArray(),
      db.invoices.toArray(),
      db.customers.toArray(),
      db.vendors.toArray(),
    ])
    return { items, categories, warehouses, balances, movements, pos, sos, invoices, customers, vendors }
  }, [])

  const cutoffISO = React.useMemo(() => {
    if (dateRange === 'all') return '0000-00-00'
    const d = new Date()
    d.setDate(d.getDate() - Number(dateRange))
    return d.toISOString().slice(0, 10)
  }, [dateRange])

  const metrics = React.useMemo(() => {
    if (!data) return null
    const activeWhs = data.warehouses.filter((w) => w.status === 'active')
    const itemMap = new Map(data.items.map((i) => [i.id, i]))
    const catMap = new Map(data.categories.map((c) => [c.id, c]))
    const cusMap = new Map(data.customers.map((c) => [c.id, c.company]))
    const venMap = new Map(data.vendors.map((v) => [v.id, v.company]))
    const whMap = new Map(data.warehouses.map((w) => [w.id, w.name]))

    const filteredBalances = data.balances.filter(
      (b) => warehouseFilter === 'all' || b.warehouseId === warehouseFilter
    )

    // Aggregate per item for filtered warehouse scope
    const itemTotals = new Map<string, { phys: number; res: number }>()
    let totalStockValue = 0

    for (const b of filteredBalances) {
      const item = itemMap.get(b.itemId)
      if (!item || !item.trackInventory) continue
      const prev = itemTotals.get(b.itemId) ?? { phys: 0, res: 0 }
      prev.phys += b.physicalQty
      prev.res += b.reservedQty
      itemTotals.set(b.itemId, prev)
      totalStockValue += b.physicalQty * item.purchasePrice
    }

    let lowStockCount = 0
    let outOfStockCount = 0
    const lowStockList: Array<{
      id: string
      name: string
      sku: string
      available: number
      reorderLevel: number
      status: 'Low Stock' | 'Out of Stock'
    }> = []

    for (const item of data.items) {
      if (!item.trackInventory || item.status !== 'active') continue
      const tot = itemTotals.get(item.id) ?? { phys: 0, res: 0 }
      const avail = computeAvailableStock(tot.phys, tot.res)
      const health = getStockHealthStatus(tot.phys, tot.res, item.reorderLevel)
      if (health === 'Low Stock') {
        lowStockCount++
        lowStockList.push({
          id: item.id,
          name: item.name,
          sku: item.sku,
          available: avail,
          reorderLevel: item.reorderLevel,
          status: 'Low Stock',
        })
      } else if (health === 'Out of Stock') {
        outOfStockCount++
        lowStockList.push({
          id: item.id,
          name: item.name,
          sku: item.sku,
          available: avail,
          reorderLevel: item.reorderLevel,
          status: 'Out of Stock',
        })
      }
    }

    const filteredPos = data.pos.filter(
      (p) =>
        p.orderDate >= cutoffISO &&
        (warehouseFilter === 'all' || p.warehouseId === warehouseFilter)
    )
    const filteredSos = data.sos.filter(
      (s) =>
        s.orderDate >= cutoffISO &&
        (warehouseFilter === 'all' || s.warehouseId === warehouseFilter)
    )

    const pendingPoCount = data.pos.filter(
      (p) =>
        (p.status === 'Draft' || p.status === 'Sent' || p.status === 'Partially Received') &&
        (warehouseFilter === 'all' || p.warehouseId === warehouseFilter)
    ).length

    const pendingSoCount = data.sos.filter(
      (s) =>
        (s.status === 'Draft' || s.status === 'Confirmed' || s.status === 'Partially Fulfilled') &&
        (warehouseFilter === 'all' || s.warehouseId === warehouseFilter)
    ).length

    const outstandingReceivables = data.invoices.reduce(
      (sum, inv) => sum + Math.max(0, inv.total - inv.paidAmount),
      0
    )

    // Chart 1: Inventory Value by Category
    const catValMap = new Map<string, number>()
    for (const b of filteredBalances) {
      const item = itemMap.get(b.itemId)
      if (!item || !item.trackInventory) continue
      const catName = catMap.get(item.categoryId)?.name ?? 'Other'
      catValMap.set(catName, (catValMap.get(catName) ?? 0) + b.physicalQty * item.purchasePrice)
    }
    const categoryChart = Array.from(catValMap.entries())
      .map(([name, value]) => ({ name: name.split(' ')[0], fullName: name, value: Math.round(value) }))
      .sort((a, b) => b.value - a.value)

    // Chart 2: Sales vs Purchases by Month
    const monthBuckets = new Map<string, { month: string; sales: number; purchases: number }>()
    const getMonthKey = (iso: string) => iso.slice(0, 7)
    for (const so of filteredSos) {
      if (so.status === 'Cancelled') continue
      const k = getMonthKey(so.orderDate)
      const entry = monthBuckets.get(k) ?? { month: k, sales: 0, purchases: 0 }
      entry.sales += so.total
      monthBuckets.set(k, entry)
    }
    for (const po of filteredPos) {
      if (po.status === 'Cancelled') continue
      const k = getMonthKey(po.orderDate)
      const entry = monthBuckets.get(k) ?? { month: k, sales: 0, purchases: 0 }
      entry.purchases += po.total
      monthBuckets.set(k, entry)
    }
    const salesVsPurchasesChart = Array.from(monthBuckets.values())
      .sort((a, b) => a.month.localeCompare(b.month))
      .map((m) => ({
        month: m.month,
        sales: Math.round(m.sales),
        purchases: Math.round(m.purchases),
      }))

    // Chart 3: Stock Movement Trends (Inbound vs Outbound by week/date bucket)
    const filteredMovements = data.movements.filter(
      (m) =>
        m.date >= cutoffISO &&
        (warehouseFilter === 'all' || m.warehouseId === warehouseFilter)
    )
    const movBuckets = new Map<string, { period: string; inbound: number; outbound: number }>()
    for (const mov of filteredMovements) {
      const k = mov.date.slice(0, 7)
      const entry = movBuckets.get(k) ?? { period: k, inbound: 0, outbound: 0 }
      if (mov.quantityChange >= 0) entry.inbound += mov.quantityChange
      else entry.outbound += Math.abs(mov.quantityChange)
      movBuckets.set(k, entry)
    }
    const movementTrendChart = Array.from(movBuckets.values()).sort((a, b) =>
      a.period.localeCompare(b.period)
    )

    // Chart 4: Top-Selling Products (by revenue from non-cancelled SOs)
    const productSales = new Map<string, { sku: string; name: string; revenue: number; qty: number }>()
    for (const so of filteredSos) {
      if (so.status === 'Cancelled') continue
      for (const l of so.items) {
        const prev = productSales.get(l.itemId) ?? {
          sku: l.sku,
          name: l.itemName,
          revenue: 0,
          qty: 0,
        }
        prev.revenue += l.lineTotal
        prev.qty += l.quantity
        productSales.set(l.itemId, prev)
      }
    }
    const topProductsChart = Array.from(productSales.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 6)
      .map((p) => ({ ...p, revenue: Math.round(p.revenue) }))

    // Chart 5: Warehouse Stock Distribution
    const whDistChart = activeWhs.map((wh) => {
      const whBals = data.balances.filter((b) => b.warehouseId === wh.id)
      const val = whBals.reduce((s, b) => {
        const itm = itemMap.get(b.itemId)
        return s + (itm ? b.physicalQty * itm.purchasePrice : 0)
      }, 0)
      const units = whBals.reduce((s, b) => s + b.physicalQty, 0)
      return {
        name: wh.name.replace(' Warehouse', ''),
        value: Math.round(val),
        units,
      }
    })

    const recentMovements = [...filteredMovements]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 6)
      .map((m) => ({
        ...m,
        itemName: itemMap.get(m.itemId)?.name ?? m.itemId,
        sku: itemMap.get(m.itemId)?.sku ?? '',
        warehouseName: whMap.get(m.warehouseId) ?? m.warehouseId,
      }))

    const recentPos = [...filteredPos]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 5)
      .map((p) => ({ ...p, vendorName: venMap.get(p.vendorId) ?? p.vendorId }))

    const recentSos = [...filteredSos]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 5)
      .map((s) => ({ ...s, customerName: cusMap.get(s.customerId) ?? s.customerId }))

    return {
      totalItems: data.items.length,
      totalStockValue,
      totalWarehouses: activeWhs.length,
      lowStockCount,
      outOfStockCount,
      pendingPoCount,
      pendingSoCount,
      outstandingReceivables,
      lowStockList: lowStockList.slice(0, 7),
      categoryChart,
      salesVsPurchasesChart,
      movementTrendChart,
      topProductsChart,
      whDistChart,
      recentMovements,
      recentPos,
      recentSos,
    }
  }, [data, cutoffISO, warehouseFilter])

  if (!metrics) {
    return <div className="p-6 text-sm text-[var(--text-secondary)]">Loading dashboard metrics...</div>
  }

  const kpis = [
    { label: 'Total Items', value: String(metrics.totalItems), icon: Package, tone: 'text-[var(--brand-orange)]', to: '/items' },
    { label: 'Total Stock Value', value: formatCompactCurrency(metrics.totalStockValue), icon: IndianRupee, tone: 'text-[var(--status-success)]', to: '/inventory' },
    { label: 'Active Warehouses', value: String(metrics.totalWarehouses), icon: Building2, tone: 'text-[var(--brand-aubergine)]', to: '/inventory/warehouses' },
    { label: 'Low Stock Items', value: String(metrics.lowStockCount), icon: AlertTriangle, tone: 'text-[var(--status-warning)]', to: '/inventory' },
    { label: 'Out of Stock Items', value: String(metrics.outOfStockCount), icon: PackageX, tone: 'text-[var(--status-danger)]', to: '/inventory' },
    { label: 'Pending Purchase Orders', value: String(metrics.pendingPoCount), icon: ShoppingBag, tone: 'text-[var(--status-info)]', to: '/purchases/orders' },
    { label: 'Pending Sales Orders', value: String(metrics.pendingSoCount), icon: ShoppingCart, tone: 'text-[var(--brand-orange)]', to: '/sales/orders' },
    { label: 'Outstanding Receivables', value: formatCompactCurrency(metrics.outstandingReceivables), icon: IndianRupee, tone: 'text-[var(--brand-aubergine)]', to: '/sales/invoices' },
  ]

  return (
    <div className="flex flex-col">
      <PageHeader
        title="Operations Dashboard"
        description="Live inventory, procurement, fulfillment, and financial metrics computed from IndexedDB records."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <SelectInput
              aria-label="Date range"
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value as '7' | '30' | '90' | 'all')}
              className="h-8 w-36 text-xs"
            >
              <option value="7">Last 7 Days</option>
              <option value="30">Last 30 Days</option>
              <option value="90">Last 90 Days</option>
              <option value="all">All Time</option>
            </SelectInput>
            <SelectInput
              aria-label="Filter dashboard by warehouse"
              value={warehouseFilter}
              onChange={(e) => setWarehouseFilter(e.target.value)}
              className="h-8 w-44 text-xs"
            >
              <option value="all">All Warehouses</option>
              {(data?.warehouses ?? []).map((w) => (
                <option key={w.id} value={w.id}>{w.name}</option>
              ))}
            </SelectInput>
            <Button size="sm" variant="outline" onClick={() => navigate('/inventory/transfers?new=1')}>
              <ArrowLeftRight className="h-3.5 w-3.5" /> Transfer
            </Button>
            <Button size="sm" variant="outline" onClick={() => navigate('/inventory/adjustments?new=1')}>
              <SlidersHorizontal className="h-3.5 w-3.5" /> Adjust
            </Button>
            <Button size="sm" onClick={() => navigate('/sales/orders?new=1')}>
              <Plus className="h-3.5 w-3.5" /> New Sales Order
            </Button>
          </div>
        }
      />

      <div className="p-4 sm:p-6 space-y-6">
        {/* KPI Strip */}
        <section aria-label="Key Performance Indicators" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {kpis.map((k) => {
            const Icon = k.icon
            return (
              <button
                key={k.label}
                type="button"
                onClick={() => navigate(k.to)}
                className="flex items-start justify-between rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 text-left shadow-[var(--shadow-sm)] hover:border-[var(--brand-orange)]/60 transition-colors cursor-pointer"
              >
                <div>
                  <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-secondary)]">
                    {k.label}
                  </div>
                  <div className="mt-1.5 text-xl font-bold tabular-nums text-[var(--text-primary)]">
                    {k.value}
                  </div>
                </div>
                <Icon className={`h-5 w-5 shrink-0 ${k.tone}`} />
              </button>
            )
          })}
        </section>

        {/* Charts Row 1 */}
        <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 lg:col-span-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-3">
              Sales vs Purchases (INR)
            </h2>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <BarChart data={metrics.salesVsPurchasesChart}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-default)" />
                  <XAxis dataKey="month" tick={{ fontSize: 11, fill: 'var(--text-secondary)' }} />
                  <YAxis tick={{ fontSize: 11, fill: 'var(--text-secondary)' }} />
                  <Tooltip formatter={(v) => formatCurrency(Number(v))} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="sales" name="Sales Orders" fill="#E95420" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="purchases" name="Purchase Orders" fill="#77216F" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] p-4">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-3">
              Warehouse Stock Distribution
            </h2>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <PieChart>
                  <Pie
                    data={metrics.whDistChart}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={45}
                    outerRadius={80}
                    paddingAngle={2}
                  >
                    {metrics.whDistChart.map((_, idx) => (
                      <Cell key={idx} fill={CHART_PALETTE[idx % CHART_PALETTE.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v) => formatCurrency(Number(v))} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>
        </section>

        {/* Charts Row 2 */}
        <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] p-4">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-3">
              Inventory Value by Category
            </h2>
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <BarChart data={metrics.categoryChart} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-default)" />
                  <XAxis type="number" tick={{ fontSize: 10, fill: 'var(--text-secondary)' }} />
                  <YAxis dataKey="name" type="category" width={82} tick={{ fontSize: 11, fill: 'var(--text-secondary)' }} />
                  <Tooltip formatter={(v) => formatCurrency(Number(v))} />
                  <Bar dataKey="value" name="Stock Value" fill="#E95420" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] p-4">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-3">
              Stock Movement Trends (Units)
            </h2>
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <AreaChart data={metrics.movementTrendChart}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-default)" />
                  <XAxis dataKey="period" tick={{ fontSize: 11, fill: 'var(--text-secondary)' }} />
                  <YAxis tick={{ fontSize: 11, fill: 'var(--text-secondary)' }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Area type="monotone" dataKey="inbound" name="Inbound" stroke="#2E8B57" fill="#2E8B57" fillOpacity={0.2} />
                  <Area type="monotone" dataKey="outbound" name="Outbound" stroke="#C01C28" fill="#C01C28" fillOpacity={0.2} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] p-4">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-3">
              Top-Selling Products
            </h2>
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <BarChart data={metrics.topProductsChart} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-default)" />
                  <XAxis type="number" tick={{ fontSize: 10, fill: 'var(--text-secondary)' }} />
                  <YAxis dataKey="sku" type="category" width={92} tick={{ fontSize: 10, fill: 'var(--text-secondary)' }} />
                  <Tooltip formatter={(v) => formatCurrency(Number(v))} />
                  <Bar dataKey="revenue" name="Sales Revenue" fill="#3584E4" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </section>

        {/* Operational Tables & Recent Activity */}
        <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* Low Stock Products */}
          <div className="rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] overflow-hidden">
            <div className="flex items-center justify-between border-b border-[var(--border-default)] bg-[var(--bg-surface-subtle)] px-4 py-3">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Low &amp; Out-of-Stock Products
              </h2>
              <button
                type="button"
                onClick={() => navigate('/inventory')}
                className="text-xs font-medium text-[var(--brand-orange)] hover:underline cursor-pointer"
              >
                View Stock Overview
              </button>
            </div>
            <table className="w-full text-xs">
              <thead className="border-b border-[var(--border-default)] text-[var(--text-secondary)]">
                <tr>
                  <th className="px-4 py-2 text-left">Item</th>
                  <th className="px-4 py-2 text-right">Available</th>
                  <th className="px-4 py-2 text-right">Reorder</th>
                  <th className="px-4 py-2 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-default)]">
                {metrics.lowStockList.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-6 text-center text-[var(--text-muted)]">
                      No low-stock alerts in this view.
                    </td>
                  </tr>
                ) : (
                  metrics.lowStockList.map((row) => (
                    <tr key={row.id} className="hover:bg-[var(--bg-surface-hover)]/50">
                      <td className="px-4 py-2">
                        <div className="font-medium truncate max-w-[200px]">{row.name}</div>
                        <div className="font-mono text-[10px] text-[var(--text-muted)]">{row.sku}</div>
                      </td>
                      <td className="px-4 py-2 text-right font-bold tabular-nums">{row.available}</td>
                      <td className="px-4 py-2 text-right tabular-nums">{row.reorderLevel}</td>
                      <td className="px-4 py-2 text-right">
                        <StatusBadge status={row.status} />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Recent Activity / Stock Movements */}
          <div className="rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] overflow-hidden">
            <div className="flex items-center justify-between border-b border-[var(--border-default)] bg-[var(--bg-surface-subtle)] px-4 py-3">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Recent Transactions &amp; Activity
              </h2>
              <button
                type="button"
                onClick={() => navigate('/inventory')}
                className="text-xs font-medium text-[var(--brand-orange)] hover:underline cursor-pointer"
              >
                Full Ledger
              </button>
            </div>
            <div className="divide-y divide-[var(--border-default)]">
              {metrics.recentMovements.map((m) => (
                <div key={m.id} className="flex items-center justify-between px-4 py-2.5 text-xs">
                  <div className="min-w-0 pr-3">
                    <div className="font-medium truncate">
                      {m.itemName}{' '}
                      <span className="font-mono text-[10px] text-[var(--text-muted)]">({m.referenceNumber})</span>
                    </div>
                    <div className="text-[11px] text-[var(--text-secondary)] capitalize">
                      {m.movementType.replace('_', ' ')} · {m.warehouseName} · {formatDate(m.date)}
                    </div>
                  </div>
                  <span
                    className={`font-bold tabular-nums shrink-0 ${
                      m.quantityChange >= 0 ? 'text-[var(--status-success)]' : 'text-[var(--status-danger)]'
                    }`}
                  >
                    {m.quantityChange >= 0 ? `+${m.quantityChange}` : m.quantityChange}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Recent Purchase Orders */}
          <div className="rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] overflow-hidden">
            <div className="flex items-center justify-between border-b border-[var(--border-default)] bg-[var(--bg-surface-subtle)] px-4 py-3">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Recent Purchase Orders
              </h2>
              <button
                type="button"
                onClick={() => navigate('/purchases/orders')}
                className="text-xs font-medium text-[var(--brand-orange)] hover:underline cursor-pointer"
              >
                All POs
              </button>
            </div>
            <table className="w-full text-xs">
              <thead className="border-b border-[var(--border-default)] text-[var(--text-secondary)]">
                <tr>
                  <th className="px-4 py-2 text-left">PO #</th>
                  <th className="px-4 py-2 text-left">Vendor</th>
                  <th className="px-4 py-2 text-right">Total</th>
                  <th className="px-4 py-2 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-default)]">
                {metrics.recentPos.map((p) => (
                  <tr
                    key={p.id}
                    onClick={() => navigate(`/purchases/orders/${p.id}`)}
                    className="hover:bg-[var(--bg-surface-hover)]/60 cursor-pointer"
                  >
                    <td className="px-4 py-2 font-mono font-semibold text-[var(--brand-orange)]">{p.poNumber}</td>
                    <td className="px-4 py-2 truncate max-w-[160px]">{p.vendorName}</td>
                    <td className="px-4 py-2 text-right tabular-nums font-medium">{formatCurrency(p.total)}</td>
                    <td className="px-4 py-2 text-right"><StatusBadge status={p.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Recent Sales Orders */}
          <div className="rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] overflow-hidden">
            <div className="flex items-center justify-between border-b border-[var(--border-default)] bg-[var(--bg-surface-subtle)] px-4 py-3">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Recent Sales Orders
              </h2>
              <button
                type="button"
                onClick={() => navigate('/sales/orders')}
                className="text-xs font-medium text-[var(--brand-orange)] hover:underline cursor-pointer"
              >
                All SOs
              </button>
            </div>
            <table className="w-full text-xs">
              <thead className="border-b border-[var(--border-default)] text-[var(--text-secondary)]">
                <tr>
                  <th className="px-4 py-2 text-left">SO #</th>
                  <th className="px-4 py-2 text-left">Customer</th>
                  <th className="px-4 py-2 text-right">Total</th>
                  <th className="px-4 py-2 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-default)]">
                {metrics.recentSos.map((s) => (
                  <tr
                    key={s.id}
                    onClick={() => navigate(`/sales/orders/${s.id}`)}
                    className="hover:bg-[var(--bg-surface-hover)]/60 cursor-pointer"
                  >
                    <td className="px-4 py-2 font-mono font-semibold text-[var(--brand-orange)]">{s.soNumber}</td>
                    <td className="px-4 py-2 truncate max-w-[160px]">{s.customerName}</td>
                    <td className="px-4 py-2 text-right tabular-nums font-medium">{formatCurrency(s.total)}</td>
                    <td className="px-4 py-2 text-right"><StatusBadge status={s.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  )
}
