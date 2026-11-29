import * as React from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { AlertTriangle, Plus, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { db } from '@/database/db'
import type { BatchRecord, BatchStatus } from '@/types'
import { formatDate, generateId, todayISO } from '@/utils/format'
import { PageHeader } from '@/components/ui/PageHeader'
import { Button } from '@/components/ui/Button'
import { DataTable } from '@/components/ui/DataTable'
import { FormField, Input, SelectInput } from '@/components/ui/Input'
import { SideDrawer } from '@/components/ui/SideDrawer'
import { StatusBadge } from '@/components/ui/StatusBadge'

function computeBatchStatus(expiryDate: string, qty: number): BatchStatus {
  if (qty <= 0) return 'Depleted'
  const today = todayISO()
  if (expiryDate < today) return 'Expired'
  const diffDays = (new Date(expiryDate).getTime() - new Date(today).getTime()) / (1000 * 60 * 60 * 24)
  if (diffDays <= 30) return 'Expiring Soon'
  return 'Active'
}

export function BatchTrackingPage() {
  const data = useLiveQuery(async () => {
    const [batches, items, warehouses] = await Promise.all([
      db.batches.toArray(),
      db.items.toArray(),
      db.warehouses.toArray(),
    ])
    return { batches, items, warehouses }
  }, [])

  const [drawerOpen, setDrawerOpen] = React.useState(false)
  const [batchNumber, setBatchNumber] = React.useState('')
  const [itemId, setItemId] = React.useState('itm_22')
  const [warehouseId, setWarehouseId] = React.useState('wh_main')
  const [mfgDate, setMfgDate] = React.useState(todayISO())
  const [expiryDate, setExpiryDate] = React.useState('')
  const [quantity, setQuantity] = React.useState(10)

  const itemMap = new Map((data?.items ?? []).map((i) => [i.id, i]))
  const whMap = new Map((data?.warehouses ?? []).map((w) => [w.id, w.name]))

  // FEFO (First Expired, First Out) prioritized list
  const sortedBatches = React.useMemo(() => {
    return [...(data?.batches ?? [])].sort((a, b) => a.expiryDate.localeCompare(b.expiryDate))
  }, [data?.batches])

  const expiringOrExpired = sortedBatches.filter(
    (b) => b.status === 'Expired' || b.status === 'Expiring Soon'
  )

  // FEFO suggestion per item+warehouse: earliest non-expired active batch
  const fefoSuggestionKeys = React.useMemo(() => {
    const picked = new Set<string>()
    const seenGroup = new Set<string>()
    for (const b of sortedBatches) {
      const grp = `${b.itemId}__${b.warehouseId}`
      if (!seenGroup.has(grp) && b.quantity > 0 && b.status !== 'Expired') {
        seenGroup.add(grp)
        picked.add(b.id)
      }
    }
    return picked
  }, [sortedBatches])

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!batchNumber.trim() || !expiryDate) {
      toast.error('Batch number and expiry date are required.')
      return
    }
    const rec: BatchRecord = {
      id: generateId('bat'),
      batchNumber: batchNumber.trim().toUpperCase(),
      itemId,
      warehouseId,
      manufacturingDate: mfgDate,
      expiryDate,
      quantity,
      status: computeBatchStatus(expiryDate, quantity),
      createdAt: new Date().toISOString(),
    }
    await db.batches.put(rec)
    toast.success(`Added batch ${rec.batchNumber}`)
    setDrawerOpen(false)
    setBatchNumber('')
  }

  return (
    <div className="flex flex-col">
      <PageHeader
        title="Batch & Expiry Tracking (FEFO)"
        description="Monitor manufacturing batches, expiry alerts, and First-Expired First-Out (FEFO) pick suggestions."
        breadcrumbs={[{ label: 'Inventory', to: '/inventory' }, { label: 'Batch Tracking' }]}
        actions={
          <Button size="sm" onClick={() => setDrawerOpen(true)}>
            <Plus className="h-4 w-4" /> Add Batch
          </Button>
        }
      />

      <div className="p-4 sm:p-6 space-y-4">
        {expiringOrExpired.length > 0 && (
          <div className="flex items-center gap-2.5 rounded-[8px] border border-[var(--status-danger)]/35 bg-[var(--status-danger-bg)] px-4 py-3 text-xs text-[var(--text-primary)]">
            <AlertTriangle className="h-4 w-4 shrink-0 text-[var(--status-danger)]" />
            <span>
              <strong>Expiry Alert:</strong> {expiringOrExpired.length} batch(es) are expired or expiring within 30 days. Prioritize FEFO dispatch or write off expired units via Stock Adjustments.
            </span>
          </div>
        )}

        <DataTable
          data={sortedBatches}
          getRowId={(r) => r.id}
          searchPlaceholder="Search batch number or item..."
          columns={[
            {
              accessorKey: 'batchNumber',
              header: 'Batch #',
              cell: ({ row }) => (
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-semibold">{row.original.batchNumber}</span>
                  {fefoSuggestionKeys.has(row.original.id) && (
                    <span className="inline-flex items-center gap-1 rounded bg-[var(--brand-orange-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--brand-orange)]">
                      <Sparkles className="h-2.5 w-2.5" /> FEFO Pick Next
                    </span>
                  )}
                </div>
              ),
            },
            {
              accessorKey: 'itemId',
              header: 'Product',
              cell: ({ row }) => (
                <span className="text-xs font-medium">
                  {itemMap.get(row.original.itemId)?.name ?? row.original.itemId}
                </span>
              ),
            },
            {
              accessorKey: 'warehouseId',
              header: 'Warehouse',
              cell: ({ row }) => (
                <span className="text-xs">{whMap.get(row.original.warehouseId) ?? '—'}</span>
              ),
            },
            {
              accessorKey: 'manufacturingDate',
              header: 'Mfg Date',
              cell: ({ row }) => <span className="text-xs">{formatDate(row.original.manufacturingDate)}</span>,
            },
            {
              accessorKey: 'expiryDate',
              header: 'Expiry Date',
              cell: ({ row }) => <span className="text-xs font-medium">{formatDate(row.original.expiryDate)}</span>,
            },
            {
              accessorKey: 'quantity',
              header: 'Qty',
              cell: ({ row }) => <span className="font-bold tabular-nums">{row.original.quantity}</span>,
            },
            {
              accessorKey: 'status',
              header: 'Status',
              cell: ({ row }) => <StatusBadge status={row.original.status} />,
            },
          ]}
        />
      </div>

      <SideDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        title="Register New Batch"
        footer={
          <>
            <Button variant="outline" onClick={() => setDrawerOpen(false)}>Cancel</Button>
            <Button type="submit" form="bat-form">Save Batch</Button>
          </>
        }
      >
        <form id="bat-form" onSubmit={handleSave} className="space-y-4">
          <FormField label="Batch Number" required>
            <Input value={batchNumber} onChange={(e) => setBatchNumber(e.target.value)} placeholder="B-EXD-2026-12" className="font-mono uppercase" />
          </FormField>
          <FormField label="Product" required>
            <SelectInput value={itemId} onChange={(e) => setItemId(e.target.value)}>
              {(data?.items ?? [])
                .filter((i) => i.trackInventory)
                .map((i) => (
                  <option key={i.id} value={i.id}>{i.sku} — {i.name}</option>
                ))}
            </SelectInput>
          </FormField>
          <div className="grid grid-cols-2 gap-4">
            <FormField label="Warehouse">
              <SelectInput value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)}>
                {(data?.warehouses ?? []).map((w) => (
                  <option key={w.id} value={w.id}>{w.name}</option>
                ))}
              </SelectInput>
            </FormField>
            <FormField label="Quantity" required>
              <Input type="number" min={1} value={quantity} onChange={(e) => setQuantity(Number(e.target.value) || 1)} />
            </FormField>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <FormField label="Manufacturing Date">
              <Input type="date" value={mfgDate} onChange={(e) => setMfgDate(e.target.value)} />
            </FormField>
            <FormField label="Expiry Date" required>
              <Input type="date" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} />
            </FormField>
          </div>
        </form>
      </SideDrawer>
    </div>
  )
}
