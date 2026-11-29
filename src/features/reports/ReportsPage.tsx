import * as React from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { BarChart3, Download, Info, Printer } from 'lucide-react'
import { db } from '@/database/db'
import {
  computeAvailableStock,
  formatCurrency,
  formatDate,
  getStockHealthStatus,
} from '@/utils/format'
import { exportToCsv, generateTableReportPdf } from '@/utils/export'
import { PageHeader } from '@/components/ui/PageHeader'
import { Button } from '@/components/ui/Button'
import { Input, SelectInput } from '@/components/ui/Input'

type ReportId =
  | 'inventory_summary'
  | 'inventory_valuation'
  | 'stock_movement'
  | 'low_stock'
  | 'out_of_stock'
  | 'sales_summary'
  | 'purchase_summary'
  | 'sales_by_product'
  | 'purchase_by_vendor'
  | 'warehouse_stock'
  | 'customer_outstanding'
  | 'vendor_outstanding'
  | 'tax_summary'
  | 'profitability_estimate'

const REPORT_DEFS: Array<{ id: ReportId; label: string; group: string }> = [
  { id: 'inventory_summary', label: 'Inventory Summary', group: 'Inventory' },
  { id: 'inventory_valuation', label: 'Inventory Valuation', group: 'Inventory' },
  { id: 'stock_movement', label: 'Stock Movement', group: 'Inventory' },
  { id: 'low_stock', label: 'Low Stock', group: 'Inventory' },
  { id: 'out_of_stock', label: 'Out of Stock', group: 'Inventory' },
  { id: 'warehouse_stock', label: 'Warehouse Stock', group: 'Inventory' },
  { id: 'sales_summary', label: 'Sales Summary', group: 'Sales & Purchases' },
  { id: 'purchase_summary', label: 'Purchase Summary', group: 'Sales & Purchases' },
  { id: 'sales_by_product', label: 'Sales by Product', group: 'Sales & Purchases' },
  { id: 'purchase_by_vendor', label: 'Purchase by Vendor', group: 'Sales & Purchases' },
  { id: 'customer_outstanding', label: 'Customer Outstanding', group: 'Financials' },
  { id: 'vendor_outstanding', label: 'Vendor Outstanding', group: 'Financials' },
  { id: 'tax_summary', label: 'Tax Summary (GST)', group: 'Financials' },
  { id: 'profitability_estimate', label: 'Profitability Estimate', group: 'Financials' },
]

export function ReportsPage() {
  const [activeReport, setActiveReport] = React.useState<ReportId>('inventory_summary')
  const [dateFrom, setDateFrom] = React.useState('')
  const [dateTo, setDateTo] = React.useState('')
  const [warehouseFilter, setWarehouseFilter] = React.useState('all')
  const [categoryFilter, setCategoryFilter] = React.useState('all')
  const [search, setSearch] = React.useState('')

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
      bills,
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
      db.bills.toArray(),
      db.customers.toArray(),
      db.vendors.toArray(),
    ])
    return {
      items,
      categories,
      warehouses,
      balances,
      movements,
      pos,
      sos,
      invoices,
      bills,
      customers,
      vendors,
    }
  }, [])

  const reportOutput = React.useMemo(() => {
    if (!data) return { headers: [] as string[], rows: [] as (string | number)[][], note: '' }
    const itemMap = new Map(data.items.map((i) => [i.id, i]))
    const catMap = new Map(data.categories.map((c) => [c.id, c.name]))
    const whMap = new Map(data.warehouses.map((w) => [w.id, w.name]))
    const cusMap = new Map(data.customers.map((c) => [c.id, c]))
    const venMap = new Map(data.vendors.map((v) => [v.id, v]))

    const inDateRange = (iso: string) => {
      if (dateFrom && iso < dateFrom) return false
      if (dateTo && iso > dateTo) return false
      return true
    }

    const filterItem = (itemId: string) => {
      if (categoryFilter === 'all') return true
      return itemMap.get(itemId)?.categoryId === categoryFilter
    }

    const filteredBalances = data.balances.filter(
      (b) =>
        (warehouseFilter === 'all' || b.warehouseId === warehouseFilter) &&
        filterItem(b.itemId)
    )

    const aggByItem = () => {
      const map = new Map<string, { phys: number; res: number; inTr: number }>()
      for (const b of filteredBalances) {
        const prev = map.get(b.itemId) ?? { phys: 0, res: 0, inTr: 0 }
        prev.phys += b.physicalQty
        prev.res += b.reservedQty
        prev.inTr += b.inTransitQty
        map.set(b.itemId, prev)
      }
      return map
    }

    let headers: string[] = []
    let rows: (string | number)[][] = []
    let note = ''

    switch (activeReport) {
      case 'inventory_summary': {
        const agg = aggByItem()
        headers = ['SKU', 'Item Name', 'Category', 'Physical', 'Reserved', 'Available', 'In Transit', 'Reorder Level', 'Status']
        rows = data.items
          .filter((i) => i.trackInventory && (categoryFilter === 'all' || i.categoryId === categoryFilter))
          .map((i) => {
            const b = agg.get(i.id) ?? { phys: 0, res: 0, inTr: 0 }
            const avail = computeAvailableStock(b.phys, b.res)
            return [
              i.sku,
              i.name,
              catMap.get(i.categoryId) ?? '—',
              b.phys,
              b.res,
              avail,
              b.inTr,
              i.reorderLevel,
              getStockHealthStatus(b.phys, b.res, i.reorderLevel),
            ]
          })
        break
      }

      case 'inventory_valuation': {
        const agg = aggByItem()
        headers = ['SKU', 'Item Name', 'Category', 'Physical Qty', 'Unit Cost (INR)', 'Cost Valuation (INR)', 'Retail Value (INR)']
        rows = data.items
          .filter((i) => i.trackInventory && (categoryFilter === 'all' || i.categoryId === categoryFilter))
          .map((i) => {
            const qty = agg.get(i.id)?.phys ?? 0
            return [
              i.sku,
              i.name,
              catMap.get(i.categoryId) ?? '—',
              qty,
              formatCurrency(i.purchasePrice),
              formatCurrency(qty * i.purchasePrice),
              formatCurrency(qty * i.sellingPrice),
            ]
          })
        break
      }

      case 'stock_movement': {
        headers = ['Date', 'SKU', 'Item', 'Warehouse', 'Type', 'Reference', 'Change', 'Balance After']
        rows = data.movements
          .filter(
            (m) =>
              inDateRange(m.date) &&
              (warehouseFilter === 'all' || m.warehouseId === warehouseFilter) &&
              filterItem(m.itemId)
          )
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          .map((m) => {
            const itm = itemMap.get(m.itemId)
            return [
              formatDate(m.date),
              itm?.sku ?? m.itemId,
              itm?.name ?? m.itemId,
              whMap.get(m.warehouseId) ?? m.warehouseId,
              m.movementType.replace('_', ' '),
              m.referenceNumber,
              m.quantityChange >= 0 ? `+${m.quantityChange}` : m.quantityChange,
              m.balanceAfter,
            ]
          })
        break
      }

      case 'low_stock':
      case 'out_of_stock': {
        const agg = aggByItem()
        const target = activeReport === 'low_stock' ? 'Low Stock' : 'Out of Stock'
        headers = ['SKU', 'Item Name', 'Category', 'Physical', 'Reserved', 'Available', 'Reorder Level', 'Status']
        rows = data.items
          .filter((i) => i.trackInventory && (categoryFilter === 'all' || i.categoryId === categoryFilter))
          .map((i) => {
            const b = agg.get(i.id) ?? { phys: 0, res: 0, inTr: 0 }
            const avail = computeAvailableStock(b.phys, b.res)
            const status = getStockHealthStatus(b.phys, b.res, i.reorderLevel)
            return { i, b, avail, status }
          })
          .filter((x) => x.status === target)
          .map((x) => [
            x.i.sku,
            x.i.name,
            catMap.get(x.i.categoryId) ?? '—',
            x.b.phys,
            x.b.res,
            x.avail,
            x.i.reorderLevel,
            x.status,
          ])
        break
      }

      case 'warehouse_stock': {
        headers = ['Warehouse', 'Code', 'SKU', 'Item Name', 'Physical', 'Reserved', 'Available', 'Valuation (INR)']
        rows = filteredBalances
          .filter((b) => b.physicalQty > 0 || b.reservedQty > 0)
          .map((b) => {
            const itm = itemMap.get(b.itemId)
            const wh = data.warehouses.find((w) => w.id === b.warehouseId)
            return [
              wh?.name ?? b.warehouseId,
              wh?.code ?? '',
              itm?.sku ?? b.itemId,
              itm?.name ?? b.itemId,
              b.physicalQty,
              b.reservedQty,
              computeAvailableStock(b.physicalQty, b.reservedQty),
              formatCurrency(b.physicalQty * (itm?.purchasePrice ?? 0)),
            ]
          })
        break
      }

      case 'sales_summary': {
        headers = ['SO #', 'Date', 'Customer', 'Warehouse', 'Status', 'Subtotal', 'Tax', 'Total']
        rows = data.sos
          .filter(
            (s) =>
              inDateRange(s.orderDate) &&
              (warehouseFilter === 'all' || s.warehouseId === warehouseFilter)
          )
          .map((s) => [
            s.soNumber,
            formatDate(s.orderDate),
            cusMap.get(s.customerId)?.company ?? s.customerId,
            whMap.get(s.warehouseId) ?? s.warehouseId,
            s.status,
            formatCurrency(s.subtotal - s.discountTotal),
            formatCurrency(s.taxTotal),
            formatCurrency(s.total),
          ])
        break
      }

      case 'purchase_summary': {
        headers = ['PO #', 'Date', 'Vendor', 'Warehouse', 'Status', 'Subtotal', 'Tax', 'Total']
        rows = data.pos
          .filter(
            (p) =>
              inDateRange(p.orderDate) &&
              (warehouseFilter === 'all' || p.warehouseId === warehouseFilter)
          )
          .map((p) => [
            p.poNumber,
            formatDate(p.orderDate),
            venMap.get(p.vendorId)?.company ?? p.vendorId,
            whMap.get(p.warehouseId) ?? p.warehouseId,
            p.status,
            formatCurrency(p.subtotal - p.discountTotal),
            formatCurrency(p.taxTotal),
            formatCurrency(p.total),
          ])
        break
      }

      case 'sales_by_product': {
        const map = new Map<string, { sku: string; name: string; qty: number; rev: number }>()
        for (const so of data.sos) {
          if (so.status === 'Cancelled' || !inDateRange(so.orderDate)) continue
          if (warehouseFilter !== 'all' && so.warehouseId !== warehouseFilter) continue
          for (const l of so.items) {
            if (!filterItem(l.itemId)) continue
            const prev = map.get(l.itemId) ?? { sku: l.sku, name: l.itemName, qty: 0, rev: 0 }
            prev.qty += l.quantity
            prev.rev += l.lineTotal
            map.set(l.itemId, prev)
          }
        }
        headers = ['SKU', 'Product', 'Units Ordered', 'Gross Sales Value (INR)']
        rows = Array.from(map.values())
          .sort((a, b) => b.rev - a.rev)
          .map((r) => [r.sku, r.name, r.qty, formatCurrency(r.rev)])
        break
      }

      case 'purchase_by_vendor': {
        const map = new Map<string, { company: string; orders: number; total: number }>()
        for (const po of data.pos) {
          if (po.status === 'Cancelled' || !inDateRange(po.orderDate)) continue
          if (warehouseFilter !== 'all' && po.warehouseId !== warehouseFilter) continue
          const prev = map.get(po.vendorId) ?? {
            company: venMap.get(po.vendorId)?.company ?? po.vendorId,
            orders: 0,
            total: 0,
          }
          prev.orders += 1
          prev.total += po.total
          map.set(po.vendorId, prev)
        }
        headers = ['Vendor Company', 'Purchase Orders', 'Total Spend (INR)']
        rows = Array.from(map.values())
          .sort((a, b) => b.total - a.total)
          .map((r) => [r.company, r.orders, formatCurrency(r.total)])
        break
      }

      case 'customer_outstanding': {
        headers = ['Customer', 'GSTIN', 'Opening Bal', 'Invoiced', 'Paid', 'Total Outstanding']
        rows = data.customers.map((c) => {
          const cusInvs = data.invoices.filter((inv) => inv.customerId === c.id && inDateRange(inv.invoiceDate))
          const invoiced = cusInvs.reduce((s, i) => s + i.total, 0)
          const paid = cusInvs.reduce((s, i) => s + i.paidAmount, 0)
          const out = c.openingBalance + Math.max(0, invoiced - paid)
          return [
            c.company,
            c.gstNumber || '—',
            formatCurrency(c.openingBalance),
            formatCurrency(invoiced),
            formatCurrency(paid),
            formatCurrency(out),
          ]
        })
        break
      }

      case 'vendor_outstanding': {
        headers = ['Vendor', 'GSTIN', 'Opening Bal', 'Billed', 'Paid', 'Total Payable']
        rows = data.vendors.map((v) => {
          const venBills = data.bills.filter((b) => b.vendorId === v.id && inDateRange(b.billDate))
          const billed = venBills.reduce((s, b) => s + b.total, 0)
          const paid = venBills.reduce((s, b) => s + b.paidAmount, 0)
          const out = v.openingBalance + Math.max(0, billed - paid)
          return [
            v.company,
            v.gstNumber || '—',
            formatCurrency(v.openingBalance),
            formatCurrency(billed),
            formatCurrency(paid),
            formatCurrency(out),
          ]
        })
        break
      }

      case 'tax_summary': {
        const outputGst = data.invoices
          .filter((i) => i.status !== 'Draft' && inDateRange(i.invoiceDate))
          .reduce((s, i) => s + i.taxTotal, 0)
        const inputGst = data.bills
          .filter((b) => inDateRange(b.billDate))
          .reduce((s, b) => s + b.taxTotal, 0)
        headers = ['Tax Component', 'Document Count', 'Taxable Base (INR)', 'GST Amount (INR)']
        const invBase = data.invoices.filter((i) => i.status !== 'Draft' && inDateRange(i.invoiceDate)).reduce((s, i) => s + (i.subtotal - i.discountTotal), 0)
        const billBase = data.bills.filter((b) => inDateRange(b.billDate)).reduce((s, b) => s + b.subtotal, 0)
        rows = [
          ['Output GST (Customer Invoices)', data.invoices.filter((i) => i.status !== 'Draft' && inDateRange(i.invoiceDate)).length, formatCurrency(invBase), formatCurrency(outputGst)],
          ['Input GST Credit (Vendor Bills)', data.bills.filter((b) => inDateRange(b.billDate)).length, formatCurrency(billBase), formatCurrency(inputGst)],
          ['Net Estimated GST Liability', '—', '—', formatCurrency(outputGst - inputGst)],
        ]
        break
      }

      case 'profitability_estimate': {
        note =
          'Estimate Only: Calculated from Sales Order / Invoice line revenue minus item catalog purchase cost. Indirect overheads, freight, and accounting adjustments are excluded.'
        const map = new Map<string, { sku: string; name: string; qty: number; revenue: number; estCost: number }>()
        for (const so of data.sos) {
          if (so.status === 'Cancelled' || !inDateRange(so.orderDate)) continue
          if (warehouseFilter !== 'all' && so.warehouseId !== warehouseFilter) continue
          for (const l of so.items) {
            if (!filterItem(l.itemId)) continue
            const itm = itemMap.get(l.itemId)
            const unitCost = itm?.purchasePrice ?? 0
            const netRev = l.quantity * l.rate * (1 - l.discountPercent / 100)
            const prev = map.get(l.itemId) ?? { sku: l.sku, name: l.itemName, qty: 0, revenue: 0, estCost: 0 }
            prev.qty += l.quantity
            prev.revenue += netRev
            prev.estCost += l.quantity * unitCost
            map.set(l.itemId, prev)
          }
        }
        headers = ['SKU', 'Item', 'Units', 'Ex-Tax Revenue', 'Est. COGS', 'Est. Gross Profit', 'Margin %']
        rows = Array.from(map.values())
          .sort((a, b) => b.revenue - a.revenue)
          .map((r) => {
            const profit = r.revenue - r.estCost
            const margin = r.revenue > 0 ? ((profit / r.revenue) * 100).toFixed(1) : '0.0'
            return [
              r.sku,
              r.name,
              r.qty,
              formatCurrency(r.revenue),
              formatCurrency(r.estCost),
              formatCurrency(profit),
              `${margin}%`,
            ]
          })
        break
      }
    }

    const q = search.trim().toLowerCase()
    const filteredRows = q
      ? rows.filter((row) => row.some((cell) => String(cell).toLowerCase().includes(q)))
      : rows

    return { headers, rows: filteredRows, note }
  }, [data, activeReport, dateFrom, dateTo, warehouseFilter, categoryFilter, search])

  const activeDef = REPORT_DEFS.find((r) => r.id === activeReport)!

  return (
    <div className="flex flex-col">
      <PageHeader
        title="Inventory & Business Reports"
        description="Live operational, valuation, GST, and profitability reports derived from stored IndexedDB records."
        breadcrumbs={[{ label: 'Reports' }]}
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => window.print()}>
              <Printer className="h-3.5 w-3.5" /> Print
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                generateTableReportPdf(
                  activeDef.label,
                  `Filters: WH=${warehouseFilter}, Range=${dateFrom || 'Start'} to ${dateTo || 'Today'}`,
                  reportOutput.headers,
                  reportOutput.rows,
                  `report-${activeReport}.pdf`
                )
              }
            >
              <Download className="h-3.5 w-3.5" /> Download PDF
            </Button>
            <Button
              size="sm"
              onClick={() =>
                exportToCsv(`report-${activeReport}.csv`, reportOutput.headers, reportOutput.rows)
              }
            >
              <Download className="h-3.5 w-3.5" /> Export CSV
            </Button>
          </>
        }
      />

      <div className="p-4 sm:p-6 grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Report Selector Sidebar */}
        <aside className="lg:col-span-3 space-y-2 no-print">
          <div className="rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] p-2">
            {['Inventory', 'Sales & Purchases', 'Financials'].map((grp) => (
              <div key={grp} className="mb-2 last:mb-0">
                <div className="px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  {grp}
                </div>
                <div className="space-y-0.5">
                  {REPORT_DEFS.filter((r) => r.group === grp).map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setActiveReport(r.id)}
                      className={`flex w-full items-center gap-2 rounded-[6px] px-2.5 py-2 text-left text-xs font-medium transition-colors cursor-pointer ${
                        activeReport === r.id
                          ? 'bg-[var(--brand-orange)] text-white'
                          : 'text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]'
                      }`}
                    >
                      <BarChart3 className="h-3.5 w-3.5 shrink-0" />
                      <span>{r.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </aside>

        {/* Report Workspace */}
        <div className="lg:col-span-9 space-y-4">
          {/* Filters */}
          <div className="grid grid-cols-1 gap-2 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] p-3 sm:grid-cols-5 no-print">
            <Input
              type="search"
              placeholder="Search report rows..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="text-xs"
            />
            <Input
              type="date"
              aria-label="Date from"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="text-xs"
            />
            <Input
              type="date"
              aria-label="Date to"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="text-xs"
            />
            <SelectInput
              aria-label="Warehouse filter"
              value={warehouseFilter}
              onChange={(e) => setWarehouseFilter(e.target.value)}
              className="text-xs"
            >
              <option value="all">All Warehouses</option>
              {(data?.warehouses ?? []).map((w) => (
                <option key={w.id} value={w.id}>{w.name}</option>
              ))}
            </SelectInput>
            <SelectInput
              aria-label="Category filter"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="text-xs"
            >
              <option value="all">All Categories</option>
              {(data?.categories ?? []).map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </SelectInput>
          </div>

          {reportOutput.note && (
            <div className="flex items-start gap-2 rounded-[8px] border border-[var(--status-info)]/35 bg-[var(--status-info-bg)] px-4 py-3 text-xs text-[var(--text-primary)]">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--status-info)]" />
              <span>{reportOutput.note}</span>
            </div>
          )}

          {/* Table */}
          <div className="print-container overflow-hidden rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)]">
            <div className="flex items-center justify-between border-b border-[var(--border-default)] bg-[var(--bg-surface-subtle)] px-4 py-3">
              <h2 className="text-sm font-bold text-[var(--text-primary)]">{activeDef.label}</h2>
              <span className="text-xs text-[var(--text-secondary)] tabular-nums">
                {reportOutput.rows.length} row(s)
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[var(--border-default)] bg-[var(--bg-surface-subtle)] text-[11px] font-semibold uppercase text-[var(--text-secondary)]">
                  <tr>
                    {reportOutput.headers.map((h) => (
                      <th key={h} className="px-4 py-2.5 whitespace-nowrap">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-default)]">
                  {reportOutput.rows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={Math.max(1, reportOutput.headers.length)}
                        className="px-4 py-8 text-center text-[var(--text-muted)]"
                      >
                        No matching rows for the selected filters.
                      </td>
                    </tr>
                  ) : (
                    reportOutput.rows.map((row, rIdx) => (
                      <tr key={rIdx} className="hover:bg-[var(--bg-surface-hover)]/50">
                        {row.map((cell, cIdx) => (
                          <td key={cIdx} className="px-4 py-2.5 tabular-nums whitespace-nowrap">
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
