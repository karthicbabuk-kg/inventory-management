import * as React from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate } from 'react-router-dom'
import { AlertTriangle, ArrowLeftRight, Download, SlidersHorizontal } from 'lucide-react'
import { db } from '@/database/db'
import { computeAvailableStock, formatCurrency, formatDate, getStockHealthStatus } from '@/utils/format'
import { exportToCsv } from '@/utils/export'
import { PageHeader } from '@/components/ui/PageHeader'
import { Button } from '@/components/ui/Button'
import { DataTable, type ColumnDef } from '@/components/ui/DataTable'
import { SelectInput } from '@/components/ui/Input'
import { StatusBadge } from '@/components/ui/StatusBadge'

interface StockRow {
  id: string
  itemId: string
  itemName: string
  sku: string
  warehouseId: string
  warehouseName: string
  physicalQty: number
  reservedQty: number
  availableQty: number
  inTransitQty: number
  reorderLevel: number
  stockStatus: 'In Stock' | 'Low Stock' | 'Out of Stock'
  stockValue: number
}

export function StockOverviewPage() {
  const navigate = useNavigate()
  const [tab, setTab] = React.useState<'balances' | 'movements'>('balances')
  const [whFilter, setWhFilter] = React.useState('all')
  const [statusFilter, setStatusFilter] = React.useState('all')

  const data = useLiveQuery(async () => {
    const [items, warehouses, balances, movements] = await Promise.all([
      db.items.toArray(),
      db.warehouses.toArray(),
      db.inventoryBalances.toArray(),
      db.stockMovements.toArray(),
    ])
    return { items, warehouses, balances, movements }
  }, [])

  const itemMap = new Map((data?.items ?? []).map((i) => [i.id, i]))
  const whMap = new Map((data?.warehouses ?? []).map((w) => [w.id, w]))

  const stockRows: StockRow[] = React.useMemo(() => {
    if (!data) return []
    const rows: StockRow[] = []
    const activeWarehouses = data.warehouses.filter((w) => w.status === 'active')
    const balMap = new Map(data.balances.map((b) => [b.id, b]))

    for (const item of data.items) {
      if (!item.trackInventory) continue
      for (const wh of activeWarehouses) {
        if (whFilter !== 'all' && wh.id !== whFilter) continue
        const bal = balMap.get(`${item.id}__${wh.id}`)
        const phys = bal?.physicalQty ?? 0
        const res = bal?.reservedQty ?? 0
        const avail = computeAvailableStock(phys, res)
        const inTr = bal?.inTransitQty ?? 0
        const status = getStockHealthStatus(phys, res, item.reorderLevel)

        if (statusFilter !== 'all' && status !== statusFilter) continue

        rows.push({
          id: `${item.id}__${wh.id}`,
          itemId: item.id,
          itemName: item.name,
          sku: item.sku,
          warehouseId: wh.id,
          warehouseName: wh.name,
          physicalQty: phys,
          reservedQty: res,
          availableQty: avail,
          inTransitQty: inTr,
          reorderLevel: item.reorderLevel,
          stockStatus: status,
          stockValue: phys * item.purchasePrice,
        })
      }
    }
    return rows
  }, [data, whFilter, statusFilter])

  const movementRows = React.useMemo(() => {
    return (data?.movements ?? [])
      .filter((m) => whFilter === 'all' || m.warehouseId === whFilter)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  }, [data?.movements, whFilter])

  const lowCount = stockRows.filter((r) => r.stockStatus === 'Low Stock').length
  const outCount = stockRows.filter((r) => r.stockStatus === 'Out of Stock').length

  const balanceColumns: ColumnDef<StockRow, unknown>[] = [
    {
      accessorKey: 'itemName',
      header: 'Item & SKU',
      cell: ({ row }) => (
        <div>
          <div className="font-medium text-[var(--text-primary)]">{row.original.itemName}</div>
          <div className="font-mono text-[11px] text-[var(--text-muted)]">{row.original.sku}</div>
        </div>
      ),
    },
    {
      accessorKey: 'warehouseName',
      header: 'Warehouse',
      cell: ({ row }) => <span className="text-xs">{row.original.warehouseName}</span>,
    },
    {
      accessorKey: 'physicalQty',
      header: 'Physical',
      cell: ({ row }) => <span className="tabular-nums">{row.original.physicalQty}</span>,
    },
    {
      accessorKey: 'reservedQty',
      header: 'Reserved',
      cell: ({ row }) => (
        <span className="tabular-nums text-[var(--text-secondary)]">{row.original.reservedQty}</span>
      ),
    },
    {
      accessorKey: 'availableQty',
      header: 'Available',
      cell: ({ row }) => (
        <span className="font-bold tabular-nums">{row.original.availableQty}</span>
      ),
    },
    {
      accessorKey: 'inTransitQty',
      header: 'In-Transit',
      cell: ({ row }) => (
        <span className="tabular-nums text-[var(--text-muted)]">{row.original.inTransitQty}</span>
      ),
    },
    {
      accessorKey: 'reorderLevel',
      header: 'Reorder Lvl',
      cell: ({ row }) => <span className="tabular-nums text-xs">{row.original.reorderLevel}</span>,
    },
    {
      accessorKey: 'stockStatus',
      header: 'Status',
      cell: ({ row }) => <StatusBadge status={row.original.stockStatus} />,
    },
    {
      accessorKey: 'stockValue',
      header: 'Stock Value',
      cell: ({ row }) => (
        <span className="font-semibold tabular-nums text-xs">
          {formatCurrency(row.original.stockValue)}
        </span>
      ),
    },
  ]

  const exportStockCsv = () => {
    exportToCsv(
      'stockpilot-stock-overview.csv',
      ['SKU', 'Item', 'Warehouse', 'Physical', 'Reserved', 'Available', 'InTransit', 'ReorderLevel', 'Status', 'StockValue'],
      stockRows.map((r) => [
        r.sku,
        r.itemName,
        r.warehouseName,
        r.physicalQty,
        r.reservedQty,
        r.availableQty,
        r.inTransitQty,
        r.reorderLevel,
        r.stockStatus,
        r.stockValue.toFixed(2),
      ])
    )
  }

  return (
    <div className="flex flex-col">
      <PageHeader
        title="Inventory Stock Overview"
        description="Real-time warehouse stock levels: Available Stock = Physical Stock − Reserved Stock."
        breadcrumbs={[{ label: 'Inventory' }, { label: 'Stock Overview' }]}
        actions={
          <>
            <Button variant="outline" size="sm" onClick={exportStockCsv}>
              <Download className="h-3.5 w-3.5" /> Export CSV
            </Button>
            <Button variant="outline" size="sm" onClick={() => navigate('/inventory/transfers?new=1')}>
              <ArrowLeftRight className="h-3.5 w-3.5" /> Transfer Stock
            </Button>
            <Button size="sm" onClick={() => navigate('/inventory/adjustments?new=1')}>
              <SlidersHorizontal className="h-3.5 w-3.5" /> Stock Adjustment
            </Button>
          </>
        }
      />

      <div className="p-4 sm:p-6 space-y-4">
        {/* Alert Banner */}
        {(lowCount > 0 || outCount > 0) && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-[var(--status-warning)]/35 bg-[var(--status-warning-bg)] px-4 py-2.5 text-xs">
            <div className="flex items-center gap-2 font-medium text-[var(--text-primary)]">
              <AlertTriangle className="h-4 w-4 text-[var(--status-warning)]" />
              <span>
                Attention: <strong>{outCount}</strong> out-of-stock warehouse SKU entries and{' '}
                <strong>{lowCount}</strong> low-stock entries need replenishment.
              </span>
            </div>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={() => setStatusFilter('Out of Stock')}>
                Show Out of Stock
              </Button>
              <Button size="sm" variant="outline" onClick={() => setStatusFilter('Low Stock')}>
                Show Low Stock
              </Button>
            </div>
          </div>
        )}

        {/* Tabs */}
        <div className="flex items-center gap-1 border-b border-[var(--border-default)]">
          <button
            type="button"
            onClick={() => setTab('balances')}
            className={`px-4 py-2 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
              tab === 'balances'
                ? 'border-[var(--brand-orange)] text-[var(--brand-orange)]'
                : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            Warehouse Stock Balances ({stockRows.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('movements')}
            className={`px-4 py-2 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
              tab === 'movements'
                ? 'border-[var(--brand-orange)] text-[var(--brand-orange)]'
                : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            Stock Movement Ledger ({movementRows.length})
          </button>
        </div>

        {tab === 'balances' ? (
          <DataTable
            data={stockRows}
            columns={balanceColumns}
            getRowId={(r) => r.id}
            searchPlaceholder="Search item, SKU, or warehouse..."
            toolbarExtras={
              <div className="flex flex-wrap gap-2">
                <SelectInput
                  value={whFilter}
                  onChange={(e) => setWhFilter(e.target.value)}
                  className="h-9 w-44 text-xs"
                >
                  <option value="all">All Warehouses</option>
                  {(data?.warehouses ?? []).map((w) => (
                    <option key={w.id} value={w.id}>{w.name}</option>
                  ))}
                </SelectInput>
                <SelectInput
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="h-9 w-36 text-xs"
                >
                  <option value="all">All Stock Status</option>
                  <option value="In Stock">In Stock</option>
                  <option value="Low Stock">Low Stock</option>
                  <option value="Out of Stock">Out of Stock</option>
                </SelectInput>
              </div>
            }
          />
        ) : (
          <div className="overflow-hidden rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)]">
            <div className="flex items-center justify-between border-b border-[var(--border-default)] bg-[var(--bg-surface-subtle)] px-4 py-3">
              <span className="text-xs font-semibold text-[var(--text-secondary)]">
                Immutable Stock Movement Audit Trail
              </span>
              <SelectInput
                value={whFilter}
                onChange={(e) => setWhFilter(e.target.value)}
                className="h-8 w-44 text-xs"
              >
                <option value="all">All Warehouses</option>
                {(data?.warehouses ?? []).map((w) => (
                  <option key={w.id} value={w.id}>{w.name}</option>
                ))}
              </SelectInput>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[var(--border-default)] bg-[var(--bg-surface-subtle)] text-[11px] font-semibold uppercase text-[var(--text-secondary)]">
                  <tr>
                    <th className="px-4 py-2.5">Date</th>
                    <th className="px-4 py-2.5">Item</th>
                    <th className="px-4 py-2.5">Warehouse</th>
                    <th className="px-4 py-2.5">Movement Type</th>
                    <th className="px-4 py-2.5">Reference</th>
                    <th className="px-4 py-2.5 text-right">Qty Change</th>
                    <th className="px-4 py-2.5 text-right">Balance After</th>
                    <th className="px-4 py-2.5">Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-default)]">
                  {movementRows.slice(0, 100).map((mov) => {
                    const itm = itemMap.get(mov.itemId)
                    return (
                      <tr key={mov.id} className="hover:bg-[var(--bg-surface-hover)]/60">
                        <td className="px-4 py-2.5 whitespace-nowrap">{formatDate(mov.date)}</td>
                        <td className="px-4 py-2.5">
                          <div className="font-medium text-[var(--text-primary)]">{itm?.name ?? mov.itemId}</div>
                          <div className="font-mono text-[10px] text-[var(--text-muted)]">{itm?.sku}</div>
                        </td>
                        <td className="px-4 py-2.5">{whMap.get(mov.warehouseId)?.name ?? mov.warehouseId}</td>
                        <td className="px-4 py-2.5 capitalize">{mov.movementType.replace('_', ' ')}</td>
                        <td className="px-4 py-2.5 font-mono">{mov.referenceNumber}</td>
                        <td
                          className={`px-4 py-2.5 text-right font-bold tabular-nums ${
                            mov.quantityChange >= 0
                              ? 'text-[var(--status-success)]'
                              : 'text-[var(--status-danger)]'
                          }`}
                        >
                          {mov.quantityChange >= 0 ? `+${mov.quantityChange}` : mov.quantityChange}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums">{mov.balanceAfter}</td>
                        <td className="px-4 py-2.5 max-w-[240px] truncate text-[var(--text-secondary)]">
                          {mov.notes}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
