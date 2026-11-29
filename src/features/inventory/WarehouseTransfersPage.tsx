import * as React from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useSearchParams } from 'react-router-dom'
import { ArrowRight, CheckCircle2, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { db } from '@/database/db'
import { createWarehouseTransfer, receiveWarehouseTransfer } from '@/services/inventoryService'
import { computeAvailableStock, formatDate, todayISO } from '@/utils/format'
import { PageHeader } from '@/components/ui/PageHeader'
import { Button } from '@/components/ui/Button'
import { FormField, Input, SelectInput, Textarea } from '@/components/ui/Input'
import { SideDrawer } from '@/components/ui/SideDrawer'
import { StatusBadge } from '@/components/ui/StatusBadge'

export function WarehouseTransfersPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const data = useLiveQuery(async () => {
    const [transfers, warehouses, items, balances] = await Promise.all([
      db.warehouseTransfers.toArray(),
      db.warehouses.toArray(),
      db.items.toArray(),
      db.inventoryBalances.toArray(),
    ])
    return {
      transfers: transfers.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      warehouses,
      items: items.filter((i) => i.trackInventory),
      balances,
    }
  }, [])

  const [drawerOpen, setDrawerOpen] = React.useState(false)
  const [sourceWh, setSourceWh] = React.useState('wh_main')
  const [destWh, setDestWh] = React.useState('wh_che')
  const [date, setDate] = React.useState(todayISO())
  const [immediateReceive, setImmediateReceive] = React.useState(true)
  const [notes, setNotes] = React.useState('')
  const [lines, setLines] = React.useState<Array<{ itemId: string; quantity: number }>>([])
  const [submitting, setSubmitting] = React.useState(false)

  React.useEffect(() => {
    if (searchParams.get('new') === '1') {
      openNew()
      searchParams.delete('new')
      setSearchParams(searchParams, { replace: true })
    }
  }, [searchParams])

  const activeWarehouses = (data?.warehouses ?? []).filter((w) => w.status === 'active')
  const whMap = new Map((data?.warehouses ?? []).map((w) => [w.id, w.name]))
  const itemMap = new Map((data?.items ?? []).map((i) => [i.id, i]))

  const getAvailableInSource = (itemId: string, whId: string) => {
    const b = data?.balances.find((bal) => bal.itemId === itemId && bal.warehouseId === whId)
    return b ? computeAvailableStock(b.physicalQty, b.reservedQty) : 0
  }

  const openNew = () => {
    const src = activeWarehouses[0]?.id ?? 'wh_main'
    const dst = activeWarehouses[1]?.id ?? activeWarehouses[0]?.id ?? 'wh_che'
    const firstItem = data?.items[0]?.id ?? ''
    setSourceWh(src)
    setDestWh(dst)
    setDate(todayISO())
    setImmediateReceive(true)
    setNotes('')
    setLines(firstItem ? [{ itemId: firstItem, quantity: 1 }] : [])
    setDrawerOpen(true)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      setSubmitting(true)
      const trf = await createWarehouseTransfer({
        sourceWarehouseId: sourceWh,
        destinationWarehouseId: destWh,
        date,
        immediateReceive,
        notes,
        lines,
      })
      toast.success(
        immediateReceive
          ? `Transfer ${trf.transferNumber} completed between warehouses`
          : `Transfer ${trf.transferNumber} dispatched (In Transit)`
      )
      setDrawerOpen(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Transfer failed')
    } finally {
      setSubmitting(false)
    }
  }

  const handleReceive = async (transferId: string) => {
    try {
      const updated = await receiveWarehouseTransfer(transferId)
      toast.success(`Transfer ${updated.transferNumber} received into destination warehouse`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to receive transfer')
    }
  }

  return (
    <div className="flex flex-col">
      <PageHeader
        title="Warehouse Transfers"
        description="Move stock between warehouses with full in-transit tracking and movement audit entries."
        breadcrumbs={[{ label: 'Inventory', to: '/inventory' }, { label: 'Warehouse Transfers' }]}
        actions={
          <Button size="sm" onClick={openNew}>
            <Plus className="h-4 w-4" /> New Transfer
          </Button>
        }
      />

      <div className="p-4 sm:p-6">
        <div className="overflow-hidden rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)]">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[var(--border-default)] bg-[var(--bg-surface-subtle)] text-[11px] font-semibold uppercase text-[var(--text-secondary)]">
              <tr>
                <th className="px-4 py-2.5">Transfer #</th>
                <th className="px-4 py-2.5">Date</th>
                <th className="px-4 py-2.5">Route</th>
                <th className="px-4 py-2.5">Items</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-default)]">
              {(data?.transfers ?? []).map((trf) => (
                <tr key={trf.id} className="hover:bg-[var(--bg-surface-hover)]/60">
                  <td className="px-4 py-3 font-mono text-xs font-semibold">{trf.transferNumber}</td>
                  <td className="px-4 py-3 text-xs">{formatDate(trf.date)}</td>
                  <td className="px-4 py-3 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      {whMap.get(trf.sourceWarehouseId) ?? trf.sourceWarehouseId}
                      <ArrowRight className="h-3.5 w-3.5 text-[var(--brand-orange)]" />
                      {whMap.get(trf.destinationWarehouseId) ?? trf.destinationWarehouseId}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs">
                    {trf.items.map((l, idx) => (
                      <div key={idx}>
                        <span className="font-mono">{itemMap.get(l.itemId)?.sku}</span> ×{' '}
                        <strong>{l.quantity}</strong>
                      </div>
                    ))}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={trf.status} />
                  </td>
                  <td className="px-4 py-3 text-right">
                    {trf.status === 'in_transit' && (
                      <Button size="sm" variant="outline" onClick={() => handleReceive(trf.id)}>
                        <CheckCircle2 className="h-3.5 w-3.5 text-[var(--status-success)]" />
                        Mark Received
                      </Button>
                    )}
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
        title="New Warehouse Transfer"
        description="Deducts available stock from source warehouse and moves it to destination."
        widthClass="max-w-2xl"
        footer={
          <>
            <Button variant="outline" onClick={() => setDrawerOpen(false)}>Cancel</Button>
            <Button type="submit" form="trf-form" disabled={submitting}>
              {submitting ? 'Transferring...' : immediateReceive ? 'Transfer & Receive' : 'Dispatch In-Transit'}
            </Button>
          </>
        }
      >
        <form id="trf-form" onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <FormField label="Source Warehouse" required>
              <SelectInput value={sourceWh} onChange={(e) => setSourceWh(e.target.value)}>
                {activeWarehouses.map((w) => (
                  <option key={w.id} value={w.id}>{w.name}</option>
                ))}
              </SelectInput>
            </FormField>
            <FormField label="Destination Warehouse" required>
              <SelectInput value={destWh} onChange={(e) => setDestWh(e.target.value)}>
                {activeWarehouses.map((w) => (
                  <option key={w.id} value={w.id}>{w.name}</option>
                ))}
              </SelectInput>
            </FormField>
            <FormField label="Transfer Date" required>
              <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </FormField>
          </div>

          <label className="flex items-center gap-2 rounded-[6px] border border-[var(--border-default)] bg-[var(--bg-surface-subtle)] px-3 py-2.5 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={immediateReceive}
              onChange={(e) => setImmediateReceive(e.target.checked)}
              className="accent-[var(--brand-orange)]"
            />
            <span>
              <strong>Complete immediately</strong> (uncheck to leave in <em>In Transit</em> state until received)
            </span>
          </label>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Items to Transfer
              </span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  const first = data?.items[0]?.id
                  if (first) setLines((prev) => [...prev, { itemId: first, quantity: 1 }])
                }}
              >
                <Plus className="h-3.5 w-3.5" /> Add Item
              </Button>
            </div>
            <div className="rounded-[6px] border border-[var(--border-default)] overflow-hidden">
              <table className="w-full text-xs">
                <thead className="bg-[var(--bg-surface-subtle)] text-[var(--text-secondary)]">
                  <tr>
                    <th className="px-3 py-2 text-left">Item</th>
                    <th className="px-3 py-2 text-right">Avail in Source</th>
                    <th className="px-3 py-2 text-right">Transfer Qty</th>
                    <th className="px-2 py-2" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-default)]">
                  {lines.map((line, idx) => {
                    const avail = getAvailableInSource(line.itemId, sourceWh)
                    return (
                      <tr key={idx}>
                        <td className="px-2 py-2">
                          <SelectInput
                            value={line.itemId}
                            onChange={(e) =>
                              setLines((prev) =>
                                prev.map((r, i) => (i === idx ? { ...r, itemId: e.target.value } : r))
                              )
                            }
                            className="h-8 text-xs"
                          >
                            {(data?.items ?? []).map((i) => (
                              <option key={i.id} value={i.id}>
                                {i.sku} — {i.name}
                              </option>
                            ))}
                          </SelectInput>
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">{avail}</td>
                        <td className="px-2 py-2">
                          <Input
                            type="number"
                            min={1}
                            value={line.quantity}
                            onChange={(e) =>
                              setLines((prev) =>
                                prev.map((r, i) =>
                                  i === idx ? { ...r, quantity: Math.max(1, Number(e.target.value) || 1) } : r
                                )
                              )
                            }
                            className="h-8 w-24 ml-auto text-right text-xs tabular-nums"
                          />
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

          <FormField label="Transfer Notes">
            <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Vehicle / courier / bin notes..." />
          </FormField>
        </form>
      </SideDrawer>
    </div>
  )
}
