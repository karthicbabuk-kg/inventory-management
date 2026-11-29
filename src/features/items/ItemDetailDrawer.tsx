import { useLiveQuery } from 'dexie-react-hooks'
import { Package } from 'lucide-react'
import { db } from '@/database/db'
import type { Category, Item, Unit, Warehouse } from '@/types'
import { computeAvailableStock, formatCurrency, formatDate } from '@/utils/format'
import { SideDrawer } from '@/components/ui/SideDrawer'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { Button } from '@/components/ui/Button'

export function ItemDetailDrawer({
  item,
  open,
  onOpenChange,
  onEdit,
  categories,
  units,
  warehouses,
}: {
  item: Item | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onEdit: (item: Item) => void
  categories: Category[]
  units: Unit[]
  warehouses: Warehouse[]
}) {
  const balances = useLiveQuery(
    () => (item ? db.inventoryBalances.where('itemId').equals(item.id).toArray() : []),
    [item?.id]
  )
  const movements = useLiveQuery(
    async () => {
      if (!item) return []
      const list = await db.stockMovements.where('itemId').equals(item.id).toArray()
      return list.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 20)
    },
    [item?.id]
  )
  const allItems = useLiveQuery(() => db.items.toArray(), [])

  if (!item) return null

  const category = categories.find((c) => c.id === item.categoryId)
  const unit = units.find((u) => u.id === item.unitId)
  const whMap = new Map(warehouses.map((w) => [w.id, w]))
  const itemMap = new Map((allItems ?? []).map((i) => [i.id, i]))

  const totalPhysical = (balances ?? []).reduce((s, b) => s + b.physicalQty, 0)
  const totalReserved = (balances ?? []).reduce((s, b) => s + b.reservedQty, 0)
  const totalAvail = computeAvailableStock(totalPhysical, totalReserved)

  return (
    <SideDrawer
      open={open}
      onOpenChange={onOpenChange}
      title={item.name}
      description={`SKU: ${item.sku} · Barcode: ${item.barcode || '—'}`}
      widthClass="max-w-2xl"
      footer={
        <>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          <Button
            onClick={() => {
              onOpenChange(false)
              onEdit(item)
            }}
          >
            Edit Item
          </Button>
        </>
      }
    >
      <div className="space-y-6 text-sm">
        {/* Top overview */}
        <div className="flex items-start gap-4 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface-subtle)] p-4">
          {item.imageUrl ? (
            <img
              src={item.imageUrl}
              alt={item.name}
              className="h-20 w-20 rounded-[6px] border border-[var(--border-default)] object-cover bg-white"
            />
          ) : (
            <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-[6px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--brand-orange)]">
              <Package className="h-8 w-8" />
            </div>
          )}
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={item.status} />
              <StatusBadge status={item.itemType} tone="aubergine" />
              {category && <span className="text-xs text-[var(--text-secondary)]">{category.name}</span>}
            </div>
            <p className="text-xs text-[var(--text-secondary)]">{item.description || 'No description.'}</p>
            <div className="grid grid-cols-2 gap-2 pt-1 text-xs sm:grid-cols-4">
              <div>
                <span className="text-[var(--text-muted)] block">Purchase</span>
                <span className="font-semibold tabular-nums">{formatCurrency(item.purchasePrice)}</span>
              </div>
              <div>
                <span className="text-[var(--text-muted)] block">Selling</span>
                <span className="font-semibold tabular-nums">{formatCurrency(item.sellingPrice)}</span>
              </div>
              <div>
                <span className="text-[var(--text-muted)] block">GST Rate</span>
                <span className="font-semibold tabular-nums">{item.taxRatePercent}%</span>
              </div>
              <div>
                <span className="text-[var(--text-muted)] block">Unit</span>
                <span className="font-semibold">{unit?.symbol ?? 'pcs'}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Warehouse stock breakdown */}
        {item.trackInventory && (
          <div>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Warehouse Stock Balances
              </h3>
              <span className="text-xs font-medium text-[var(--text-primary)] tabular-nums">
                Physical: {totalPhysical} · Reserved: {totalReserved} · Available: {totalAvail}
              </span>
            </div>
            <div className="overflow-hidden rounded-[6px] border border-[var(--border-default)]">
              <table className="w-full text-xs">
                <thead className="bg-[var(--bg-surface-subtle)] text-[var(--text-secondary)]">
                  <tr>
                    <th className="px-3 py-2 text-left">Warehouse</th>
                    <th className="px-3 py-2 text-right">Physical</th>
                    <th className="px-3 py-2 text-right">Reserved</th>
                    <th className="px-3 py-2 text-right">Available</th>
                    <th className="px-3 py-2 text-right">In Transit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-default)]">
                  {warehouses.map((wh) => {
                    const b = (balances ?? []).find((bal) => bal.warehouseId === wh.id)
                    const phys = b?.physicalQty ?? 0
                    const res = b?.reservedQty ?? 0
                    const avail = computeAvailableStock(phys, res)
                    return (
                      <tr key={wh.id}>
                        <td className="px-3 py-2 font-medium">{wh.name}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{phys}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{res}</td>
                        <td className="px-3 py-2 text-right font-semibold tabular-nums">{avail}</td>
                        <td className="px-3 py-2 text-right tabular-nums text-[var(--text-muted)]">
                          {b?.inTransitQty ?? 0}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* BOM Components if composite */}
        {item.itemType === 'composite' && item.bomComponents && (
          <div>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
              Bill of Materials
            </h3>
            <div className="rounded-[6px] border border-[var(--border-default)] divide-y divide-[var(--border-default)] text-xs">
              {item.bomComponents.map((c, idx) => {
                const comp = itemMap.get(c.itemId)
                return (
                  <div key={idx} className="flex items-center justify-between px-3 py-2">
                    <span>
                      <span className="font-mono text-[var(--text-muted)] mr-2">{comp?.sku}</span>
                      <span className="font-medium">{comp?.name ?? c.itemId}</span>
                    </span>
                    <span className="font-semibold tabular-nums">× {c.quantity}</span>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* Stock Movement History */}
        <div>
          <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
            Recent Stock History
          </h3>
          <div className="overflow-hidden rounded-[6px] border border-[var(--border-default)]">
            <table className="w-full text-xs">
              <thead className="bg-[var(--bg-surface-subtle)] text-[var(--text-secondary)]">
                <tr>
                  <th className="px-3 py-2 text-left">Date</th>
                  <th className="px-3 py-2 text-left">Type</th>
                  <th className="px-3 py-2 text-left">Warehouse</th>
                  <th className="px-3 py-2 text-left">Reference</th>
                  <th className="px-3 py-2 text-right">Change</th>
                  <th className="px-3 py-2 text-right">Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-default)]">
                {!movements || movements.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-3 py-6 text-center text-[var(--text-muted)]">
                      No stock movements recorded yet.
                    </td>
                  </tr>
                ) : (
                  movements.map((mov) => (
                    <tr key={mov.id}>
                      <td className="px-3 py-2 whitespace-nowrap">{formatDate(mov.date)}</td>
                      <td className="px-3 py-2 capitalize">{mov.movementType.replace('_', ' ')}</td>
                      <td className="px-3 py-2">{whMap.get(mov.warehouseId)?.name ?? mov.warehouseId}</td>
                      <td className="px-3 py-2 font-mono">{mov.referenceNumber}</td>
                      <td
                        className={`px-3 py-2 text-right font-semibold tabular-nums ${
                          mov.quantityChange >= 0
                            ? 'text-[var(--status-success)]'
                            : 'text-[var(--status-danger)]'
                        }`}
                      >
                        {mov.quantityChange >= 0 ? `+${mov.quantityChange}` : mov.quantityChange}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">{mov.balanceAfter}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </SideDrawer>
  )
}
