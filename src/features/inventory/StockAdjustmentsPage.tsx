import * as React from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useSearchParams } from 'react-router-dom'
import { Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { db } from '@/database/db'
import type { AdjustmentReason } from '@/types'
import { createStockAdjustment } from '@/services/inventoryService'
import { formatDate, todayISO } from '@/utils/format'
import { PageHeader } from '@/components/ui/PageHeader'
import { Button } from '@/components/ui/Button'
import { FormField, Input, SelectInput, Textarea } from '@/components/ui/Input'
import { SideDrawer } from '@/components/ui/SideDrawer'
import { StatusBadge } from '@/components/ui/StatusBadge'

export function StockAdjustmentsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const data = useLiveQuery(async () => {
    const [adjustments, warehouses, items, balances] = await Promise.all([
      db.stockAdjustments.toArray(),
      db.warehouses.toArray(),
      db.items.toArray(),
      db.inventoryBalances.toArray(),
    ])
    return {
      adjustments: adjustments.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      warehouses,
      items: items.filter((i) => i.trackInventory),
      balances,
    }
  }, [])

  const [drawerOpen, setDrawerOpen] = React.useState(false)
  const [warehouseId, setWarehouseId] = React.useState('wh_main')
  const [reason, setReason] = React.useState<AdjustmentReason>('cycle_count')
  const [date, setDate] = React.useState(todayISO())
  const [notes, setNotes] = React.useState('')
  const [lines, setLines] = React.useState<Array<{ itemId: string; adjustedQty: number }>>([])
  const [submitting, setSubmitting] = React.useState(false)

  React.useEffect(() => {
    if (searchParams.get('new') === '1') {
      openNew()
      searchParams.delete('new')
      setSearchParams(searchParams, { replace: true })
    }
  }, [searchParams])

  const whMap = new Map((data?.warehouses ?? []).map((w) => [w.id, w.name]))
  const itemMap = new Map((data?.items ?? []).map((i) => [i.id, i]))
  const getCurrentQty = (itemId: string, whId: string) =>
    data?.balances.find((b) => b.itemId === itemId && b.warehouseId === whId)?.physicalQty ?? 0

  const openNew = () => {
    const firstWh = data?.warehouses.find((w) => w.status === 'active')?.id ?? 'wh_main'
    const firstItem = data?.items[0]?.id ?? ''
    setWarehouseId(firstWh)
    setReason('cycle_count')
    setDate(todayISO())
    setNotes('')
    setLines(firstItem ? [{ itemId: firstItem, adjustedQty: getCurrentQty(firstItem, firstWh) }] : [])
    setDrawerOpen(true)
  }

  const addLine = () => {
    const firstItem = data?.items[0]?.id
    if (!firstItem) return
    setLines((prev) => [
      ...prev,
      { itemId: firstItem, adjustedQty: getCurrentQty(firstItem, warehouseId) },
    ])
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      setSubmitting(true)
      const adj = await createStockAdjustment({
        warehouseId,
        date,
        reason,
        notes,
        lines,
      })
      toast.success(`Recorded ${adj.adjustmentNumber} and updated stock ledger`)
      setDrawerOpen(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to record adjustment')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex flex-col">
      <PageHeader
        title="Stock Adjustments"
        description="Record increases, decreases, damaged write-offs, expired stock, and cycle counts."
        breadcrumbs={[{ label: 'Inventory', to: '/inventory' }, { label: 'Stock Adjustments' }]}
        actions={
          <Button size="sm" onClick={openNew}>
            <Plus className="h-4 w-4" /> New Adjustment
          </Button>
        }
      />

      <div className="p-4 sm:p-6">
        <div className="overflow-hidden rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)]">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[var(--border-default)] bg-[var(--bg-surface-subtle)] text-[11px] font-semibold uppercase text-[var(--text-secondary)]">
              <tr>
                <th className="px-4 py-2.5">Adjustment #</th>
                <th className="px-4 py-2.5">Date</th>
                <th className="px-4 py-2.5">Warehouse</th>
                <th className="px-4 py-2.5">Reason</th>
                <th className="px-4 py-2.5">Items Adjusted</th>
                <th className="px-4 py-2.5">Notes</th>
                <th className="px-4 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-default)]">
              {(data?.adjustments ?? []).map((adj) => (
                <tr key={adj.id} className="hover:bg-[var(--bg-surface-hover)]/60">
                  <td className="px-4 py-3 font-mono text-xs font-semibold">{adj.adjustmentNumber}</td>
                  <td className="px-4 py-3 text-xs">{formatDate(adj.date)}</td>
                  <td className="px-4 py-3 text-xs">{whMap.get(adj.warehouseId) ?? adj.warehouseId}</td>
                  <td className="px-4 py-3 capitalize text-xs">{adj.reason.replace('_', ' ')}</td>
                  <td className="px-4 py-3 text-xs">
                    {adj.items.map((l, idx) => (
                      <div key={idx}>
                        <span className="font-medium">{itemMap.get(l.itemId)?.sku ?? l.itemId}</span>:{' '}
                        <span
                          className={
                            l.delta >= 0
                              ? 'font-semibold text-[var(--status-success)]'
                              : 'font-semibold text-[var(--status-danger)]'
                          }
                        >
                          {l.delta >= 0 ? `+${l.delta}` : l.delta}
                        </span>{' '}
                        (→ {l.adjustedQty})
                      </div>
                    ))}
                  </td>
                  <td className="px-4 py-3 text-xs text-[var(--text-secondary)] max-w-[220px] truncate">
                    {adj.notes}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={adj.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <SideDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        title="New Stock Adjustment"
        description="Every confirmed adjustment records an immutable movement entry."
        widthClass="max-w-2xl"
        footer={
          <>
            <Button variant="outline" onClick={() => setDrawerOpen(false)}>Cancel</Button>
            <Button type="submit" form="adj-form" disabled={submitting}>
              {submitting ? 'Confirming...' : 'Confirm Adjustment'}
            </Button>
          </>
        }
      >
        <form id="adj-form" onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <FormField label="Warehouse" required>
              <SelectInput value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)}>
                {(data?.warehouses ?? [])
                  .filter((w) => w.status === 'active')
                  .map((w) => (
                    <option key={w.id} value={w.id}>{w.name}</option>
                  ))}
              </SelectInput>
            </FormField>
            <FormField label="Adjustment Reason" required>
              <SelectInput
                value={reason}
                onChange={(e) => setReason(e.target.value as AdjustmentReason)}
              >
                <option value="increase">Stock Increase</option>
                <option value="decrease">Stock Decrease</option>
                <option value="damage">Damaged Stock</option>
                <option value="expired">Expired Stock</option>
                <option value="opening">Opening Stock</option>
                <option value="cycle_count">Cycle Count Reconciliation</option>
              </SelectInput>
            </FormField>
            <FormField label="Date" required>
              <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </FormField>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Items to Adjust
              </span>
              <Button type="button" size="sm" variant="outline" onClick={addLine}>
                <Plus className="h-3.5 w-3.5" /> Add Item
              </Button>
            </div>
            <div className="rounded-[6px] border border-[var(--border-default)] overflow-hidden">
              <table className="w-full text-xs">
                <thead className="bg-[var(--bg-surface-subtle)] text-[var(--text-secondary)]">
                  <tr>
                    <th className="px-3 py-2 text-left">Item</th>
                    <th className="px-3 py-2 text-right">Current</th>
                    <th className="px-3 py-2 text-right">New Physical Qty</th>
                    <th className="px-3 py-2 text-right">Delta</th>
                    <th className="px-2 py-2" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-default)]">
                  {lines.map((line, idx) => {
                    const curr = getCurrentQty(line.itemId, warehouseId)
                    const delta = line.adjustedQty - curr
                    return (
                      <tr key={idx}>
                        <td className="px-2 py-2">
                          <SelectInput
                            value={line.itemId}
                            onChange={(e) => {
                              const nextId = e.target.value
                              setLines((prev) =>
                                prev.map((r, i) =>
                                  i === idx
                                    ? { itemId: nextId, adjustedQty: getCurrentQty(nextId, warehouseId) }
                                    : r
                                )
                              )
                            }}
                            className="h-8 text-xs"
                          >
                            {(data?.items ?? []).map((i) => (
                              <option key={i.id} value={i.id}>
                                {i.sku} — {i.name}
                              </option>
                            ))}
                          </SelectInput>
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">{curr}</td>
                        <td className="px-2 py-2">
                          <Input
                            type="number"
                            min={0}
                            value={line.adjustedQty}
                            onChange={(e) =>
                              setLines((prev) =>
                                prev.map((r, i) =>
                                  i === idx ? { ...r, adjustedQty: Number(e.target.value) || 0 } : r
                                )
                              )
                            }
                            className="h-8 w-24 ml-auto text-right text-xs tabular-nums"
                          />
                        </td>
                        <td
                          className={`px-3 py-2 text-right font-bold tabular-nums ${
                            delta >= 0 ? 'text-[var(--status-success)]' : 'text-[var(--status-danger)]'
                          }`}
                        >
                          {delta >= 0 ? `+${delta}` : delta}
                        </td>
                        <td className="px-2 py-2 text-center">
                          <button
                            type="button"
                            onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
                            className="rounded p-1 text-[var(--text-muted)] hover:text-[var(--status-danger)] cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <FormField label="Notes / Audit Reason">
            <Textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Explain the reason for this stock adjustment..."
            />
          </FormField>
        </form>
      </SideDrawer>
    </div>
  )
}
