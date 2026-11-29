import * as React from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useSearchParams } from 'react-router-dom'
import {
  Copy,
  Download,
  Edit3,
  Eye,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react'
import { toast } from 'sonner'
import { db } from '@/database/db'
import type { Item } from '@/types'
import { deleteItems, duplicateItem, saveItem } from '@/services/itemService'
import { computeAvailableStock, formatCurrency, getStockHealthStatus } from '@/utils/format'
import { exportToCsv, parseCsvText } from '@/utils/export'
import { PageHeader } from '@/components/ui/PageHeader'
import { Button } from '@/components/ui/Button'
import { DataTable, type ColumnDef } from '@/components/ui/DataTable'
import { SelectInput } from '@/components/ui/Input'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { ItemFormDrawer } from './ItemFormDrawer'
import { ItemDetailDrawer } from './ItemDetailDrawer'

export function ItemsPage({ fixedType }: { fixedType?: Item['itemType'] }) {
  const [searchParams, setSearchParams] = useSearchParams()
  const [categoryFilter, setCategoryFilter] = React.useState('all')
  const [typeFilter, setTypeFilter] = React.useState<string>(fixedType ?? 'all')
  const [statusFilter, setStatusFilter] = React.useState('all')

  const [formOpen, setFormOpen] = React.useState(false)
  const [editingItem, setEditingItem] = React.useState<Item | null>(null)
  const [viewingItem, setViewingItem] = React.useState<Item | null>(null)
  const [deleteTarget, setDeleteTarget] = React.useState<Item[] | null>(null)
  const [clearSelFn, setClearSelFn] = React.useState<(() => void) | null>(null)

  const fileInputRef = React.useRef<HTMLInputElement | null>(null)

  const data = useLiveQuery(async () => {
    const [items, categories, units, groups, vendors, warehouses, balances, settings] =
      await Promise.all([
        db.items.toArray(),
        db.categories.toArray(),
        db.units.toArray(),
        db.itemGroups.toArray(),
        db.vendors.toArray(),
        db.warehouses.toArray(),
        db.inventoryBalances.toArray(),
        db.settings.get('default'),
      ])
    return { items, categories, units, groups, vendors, warehouses, balances, settings }
  }, [])

  React.useEffect(() => {
    if (searchParams.get('new') === '1') {
      setEditingItem(null)
      setFormOpen(true)
      searchParams.delete('new')
      setSearchParams(searchParams, { replace: true })
    }
    const highlightId = searchParams.get('highlight')
    if (highlightId && data?.items) {
      const found = data.items.find((i) => i.id === highlightId)
      if (found) setViewingItem(found)
    }
  }, [searchParams, data?.items])

  const stockTotals = React.useMemo(() => {
    const map = new Map<string, { phys: number; res: number }>()
    for (const b of data?.balances ?? []) {
      const prev = map.get(b.itemId) ?? { phys: 0, res: 0 }
      prev.phys += b.physicalQty
      prev.res += b.reservedQty
      map.set(b.itemId, prev)
    }
    return map
  }, [data?.balances])

  const categoryMap = React.useMemo(
    () => new Map((data?.categories ?? []).map((c) => [c.id, c.name])),
    [data?.categories]
  )
  const unitMap = React.useMemo(
    () => new Map((data?.units ?? []).map((u) => [u.id, u.symbol])),
    [data?.units]
  )

  const filteredItems = React.useMemo(() => {
    const list = data?.items ?? []
    return list.filter((item) => {
      if (fixedType && item.itemType !== fixedType) return false
      if (!fixedType && typeFilter !== 'all' && item.itemType !== typeFilter) return false
      if (categoryFilter !== 'all' && item.categoryId !== categoryFilter) return false
      if (statusFilter !== 'all' && item.status !== statusFilter) return false
      return true
    })
  }, [data?.items, fixedType, typeFilter, categoryFilter, statusFilter])

  const handleExportCsv = () => {
    const headers = [
      'SKU',
      'Name',
      'Type',
      'Category',
      'Brand',
      'Unit',
      'PurchasePrice',
      'SellingPrice',
      'TaxRatePercent',
      'ReorderLevel',
      'PhysicalStock',
      'AvailableStock',
      'Status',
    ]
    const rows = filteredItems.map((i) => {
      const tot = stockTotals.get(i.id) ?? { phys: 0, res: 0 }
      return [
        i.sku,
        i.name,
        i.itemType,
        categoryMap.get(i.categoryId) ?? '',
        i.brand,
        unitMap.get(i.unitId) ?? 'pcs',
        i.purchasePrice,
        i.sellingPrice,
        i.taxRatePercent,
        i.reorderLevel,
        tot.phys,
        computeAvailableStock(tot.phys, tot.res),
        i.status,
      ]
    })
    exportToCsv('stockpilot-items.csv', headers, rows)
    toast.success(`Exported ${rows.length} items to CSV`)
  }

  const handleCsvImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file || !data) return
    try {
      const text = await file.text()
      const rows = parseCsvText(text)
      if (rows.length === 0) {
        toast.error('No data rows found in CSV.')
        return
      }
      let created = 0
      const defaultCat = data.categories[0]?.id ?? 'cat_net'
      const defaultUnit = data.units[0]?.id ?? 'unit_pcs'
      const defaultWh = data.warehouses[0]?.id ?? 'wh_main'

      for (const row of rows) {
        const sku = (row.SKU || row.sku || '').trim()
        const name = (row.Name || row.name || '').trim()
        if (!sku || !name) continue
        const cat =
          data.categories.find(
            (c) => c.name.toLowerCase() === (row.Category || '').toLowerCase()
          )?.id ?? defaultCat
        const unit =
          data.units.find(
            (u) => u.symbol.toLowerCase() === (row.Unit || '').toLowerCase()
          )?.id ?? defaultUnit
        await saveItem({
          name,
          sku,
          barcode: row.Barcode || '',
          categoryId: cat,
          brand: row.Brand || 'Generic',
          description: row.Description || '',
          unitId: unit,
          purchasePrice: Number(row.PurchasePrice || row.purchasePrice || 0),
          sellingPrice: Number(row.SellingPrice || row.sellingPrice || 0),
          taxRateId: 'tax_18',
          taxRatePercent: Number(row.TaxRatePercent || 18),
          reorderLevel: Number(row.ReorderLevel || 5),
          openingStock: Number(row.OpeningStock || row.PhysicalStock || 0),
          openingWarehouseId: defaultWh,
          status: 'active',
          trackInventory: row.Type !== 'service',
          itemType: (row.Type as Item['itemType']) || 'standard',
        })
        created++
      }
      toast.success(`Imported ${created} item(s) from CSV`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'CSV import failed')
    }
  }

  const handleDuplicate = async (item: Item) => {
    try {
      const dup = await duplicateItem(item.id)
      toast.success(`Duplicated as ${dup.sku}`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to duplicate')
    }
  }

  const confirmDelete = async () => {
    if (!deleteTarget) return
    try {
      await deleteItems(deleteTarget.map((i) => i.id))
      toast.success(`Deleted ${deleteTarget.length} item(s)`)
      clearSelFn?.()
      setDeleteTarget(null)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete items')
    }
  }

  const columns: ColumnDef<Item, unknown>[] = [
    {
      accessorKey: 'name',
      header: 'Item / SKU',
      cell: ({ row }) => {
        const item = row.original
        return (
          <div className="flex items-center gap-3 min-w-[210px]">
            {item.imageUrl ? (
              <img
                src={item.imageUrl}
                alt={item.name}
                className="h-9 w-9 rounded-[5px] border border-[var(--border-default)] object-cover bg-white shrink-0"
              />
            ) : (
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[5px] border border-[var(--border-default)] bg-[var(--bg-surface-subtle)] text-[11px] font-bold text-[var(--brand-orange)]">
                {item.sku.slice(0, 3)}
              </div>
            )}
            <div className="min-w-0">
              <div className="truncate font-medium text-[var(--text-primary)]">{item.name}</div>
              <div className="flex items-center gap-2 text-[11px] text-[var(--text-muted)]">
                <span className="font-mono">{item.sku}</span>
                <span>·</span>
                <span>{item.brand || '—'}</span>
              </div>
            </div>
          </div>
        )
      },
    },
    {
      accessorKey: 'categoryId',
      header: 'Category',
      cell: ({ row }) => (
        <span className="text-xs text-[var(--text-secondary)]">
          {categoryMap.get(row.original.categoryId) ?? '—'}
        </span>
      ),
    },
    {
      accessorKey: 'itemType',
      header: 'Type',
      cell: ({ row }) => <StatusBadge status={row.original.itemType} tone="aubergine" />,
    },
    {
      accessorKey: 'purchasePrice',
      header: 'Purchase',
      cell: ({ row }) => (
        <span className="tabular-nums text-xs">{formatCurrency(row.original.purchasePrice)}</span>
      ),
    },
    {
      accessorKey: 'sellingPrice',
      header: 'Selling',
      cell: ({ row }) => (
        <span className="font-semibold tabular-nums text-xs">
          {formatCurrency(row.original.sellingPrice)}
        </span>
      ),
    },
    {
      id: 'stock',
      header: 'Stock on Hand',
      cell: ({ row }) => {
        const item = row.original
        if (!item.trackInventory) {
          return <span className="text-xs text-[var(--text-muted)]">Service (N/A)</span>
        }
        const tot = stockTotals.get(item.id) ?? { phys: 0, res: 0 }
        const avail = computeAvailableStock(tot.phys, tot.res)
        const health = getStockHealthStatus(tot.phys, tot.res, item.reorderLevel)
        return (
          <div className="flex items-center gap-2">
            <span className="font-semibold tabular-nums text-xs">
              {avail} {unitMap.get(item.unitId) ?? ''}
            </span>
            <StatusBadge status={health} />
          </div>
        )
      },
    },
    {
      accessorKey: 'status',
      header: 'Status',
      cell: ({ row }) => <StatusBadge status={row.original.status} />,
    },
    {
      id: 'actions',
      header: '',
      enableSorting: false,
      cell: ({ row }) => {
        const item = row.original
        return (
          <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              title="View details"
              onClick={() => setViewingItem(item)}
              className="rounded p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <Eye className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              title="Edit item"
              onClick={() => {
                setEditingItem(item)
                setFormOpen(true)
              }}
              className="rounded p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--brand-orange)] cursor-pointer"
            >
              <Edit3 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              title="Duplicate item"
              onClick={() => handleDuplicate(item)}
              className="rounded p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] cursor-pointer"
            >
              <Copy className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              title="Delete item"
              onClick={() => setDeleteTarget([item])}
              className="rounded p-1.5 text-[var(--text-secondary)] hover:bg-[var(--status-danger-bg)] hover:text-[var(--status-danger)] cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        )
      },
    },
  ]

  return (
    <div className="flex flex-col">
      <PageHeader
        title={fixedType === 'composite' ? 'Composite Items & BOMs' : 'Items Catalog'}
        description={
          fixedType === 'composite'
            ? 'Manage bundled kits with bill-of-materials component consumption.'
            : 'Manage products, service items, GST pricing, reorder thresholds, and stock history.'
        }
        breadcrumbs={[{ label: 'Items' }, { label: fixedType === 'composite' ? 'Composite Items' : 'All Items' }]}
        actions={
          <>
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              onChange={handleCsvImport}
              className="hidden"
            />
            <Button variant="outline" size="sm" onClick={() => fileInputRef.current?.click()}>
              <Upload className="h-3.5 w-3.5" />
              Import CSV
            </Button>
            <Button variant="outline" size="sm" onClick={handleExportCsv}>
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </Button>
            <Button
              size="sm"
              onClick={() => {
                setEditingItem(null)
                setFormOpen(true)
              }}
            >
              <Plus className="h-4 w-4" />
              {fixedType === 'composite' ? 'New Composite Item' : 'New Item'}
            </Button>
          </>
        }
      />

      <div className="p-4 sm:p-6 space-y-4">
        <DataTable
          data={filteredItems}
          columns={columns}
          enableRowSelection
          getRowId={(r) => r.id}
          onRowClick={(item) => setViewingItem(item)}
          searchPlaceholder="Search by item name, SKU, brand, barcode..."
          bulkActions={(selected, clear) => (
            <button
              type="button"
              onClick={() => {
                setClearSelFn(() => clear)
                setDeleteTarget(selected)
              }}
              className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-semibold bg-[var(--status-danger)] text-white cursor-pointer"
            >
              <Trash2 className="h-3 w-3" />
              Delete Selected
            </button>
          )}
          toolbarExtras={
            <div className="flex flex-wrap items-center gap-2">
              <SelectInput
                aria-label="Filter by category"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="h-9 w-44 text-xs"
              >
                <option value="all">All Categories</option>
                {(data?.categories ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </SelectInput>
              {!fixedType && (
                <SelectInput
                  aria-label="Filter by type"
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value)}
                  className="h-9 w-36 text-xs"
                >
                  <option value="all">All Types</option>
                  <option value="standard">Standard</option>
                  <option value="service">Service</option>
                  <option value="group">Group</option>
                  <option value="composite">Composite</option>
                </SelectInput>
              )}
              <SelectInput
                aria-label="Filter by status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-9 w-32 text-xs"
              >
                <option value="all">All Status</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </SelectInput>
            </div>
          }
        />
      </div>

      {data && (
        <>
          <ItemFormDrawer
            open={formOpen}
            onOpenChange={setFormOpen}
            editingItem={editingItem}
            defaultType={fixedType ?? 'standard'}
            categories={data.categories}
            units={data.units}
            groups={data.groups}
            vendors={data.vendors}
            warehouses={data.warehouses}
            taxRates={data.settings?.taxRates ?? []}
            allItems={data.items}
          />

          <ItemDetailDrawer
            item={viewingItem}
            open={!!viewingItem}
            onOpenChange={(o) => !o && setViewingItem(null)}
            onEdit={(item) => {
              setEditingItem(item)
              setFormOpen(true)
            }}
            categories={data.categories}
            units={data.units}
            warehouses={data.warehouses}
          />
        </>
      )}

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title={`Delete ${deleteTarget?.length ?? 0} Item(s)?`}
        description="This removes the selected item(s) and their warehouse balance records from this browser's IndexedDB. Historical orders referencing them remain intact."
        confirmLabel="Delete"
        onConfirm={confirmDelete}
      />
    </div>
  )
}
