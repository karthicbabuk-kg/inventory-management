import * as React from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Plus, ScanBarcode } from 'lucide-react'
import { toast } from 'sonner'
import { db } from '@/database/db'
import type { SerialNumberRecord, SerialStatus } from '@/types'
import { generateId } from '@/utils/format'
import { PageHeader } from '@/components/ui/PageHeader'
import { Button } from '@/components/ui/Button'
import { DataTable } from '@/components/ui/DataTable'
import { FormField, Input, SelectInput } from '@/components/ui/Input'
import { SideDrawer } from '@/components/ui/SideDrawer'
import { StatusBadge } from '@/components/ui/StatusBadge'

export function SerialNumbersPage() {
  const data = useLiveQuery(async () => {
    const [serials, items, warehouses] = await Promise.all([
      db.serialNumbers.toArray(),
      db.items.toArray(),
      db.warehouses.toArray(),
    ])
    return { serials, items, warehouses }
  }, [])

  const [statusFilter, setStatusFilter] = React.useState('all')
  const [drawerOpen, setDrawerOpen] = React.useState(false)
  const [serialNumber, setSerialNumber] = React.useState('')
  const [itemId, setItemId] = React.useState('itm_01')
  const [warehouseId, setWarehouseId] = React.useState('wh_main')
  const [status, setStatus] = React.useState<SerialStatus>('In Stock')
  const [purchaseReference, setPurchaseReference] = React.useState('')
  const [salesReference, setSalesReference] = React.useState('')

  const itemMap = new Map((data?.items ?? []).map((i) => [i.id, i]))
  const whMap = new Map((data?.warehouses ?? []).map((w) => [w.id, w.name]))

  const filtered = (data?.serials ?? []).filter(
    (s) => statusFilter === 'all' || s.status === statusFilter
  )

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!serialNumber.trim()) {
      toast.error('Serial number is required.')
      return
    }
    const rec: SerialNumberRecord = {
      id: generateId('ser'),
      serialNumber: serialNumber.trim().toUpperCase(),
      itemId,
      warehouseId,
      status,
      purchaseReference: purchaseReference.trim() || undefined,
      salesReference: salesReference.trim() || undefined,
      createdAt: new Date().toISOString(),
    }
    await db.serialNumbers.put(rec)
    toast.success(`Registered serial ${rec.serialNumber}`)
    setDrawerOpen(false)
    setSerialNumber('')
  }

  return (
    <div className="flex flex-col">
      <PageHeader
        title="Serial Number Tracking"
        description="Track individual unit serial numbers across warehouses, purchases, and sales."
        breadcrumbs={[{ label: 'Inventory', to: '/inventory' }, { label: 'Serial Numbers' }]}
        actions={
          <Button size="sm" onClick={() => setDrawerOpen(true)}>
            <Plus className="h-4 w-4" /> Register Serial
          </Button>
        }
      />

      <div className="p-4 sm:p-6">
        <DataTable
          data={filtered}
          getRowId={(r) => r.id}
          searchPlaceholder="Search serial number, purchase ref, sales ref..."
          toolbarExtras={
            <SelectInput
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-9 w-40 text-xs"
            >
              <option value="all">All Statuses</option>
              <option value="In Stock">In Stock</option>
              <option value="Reserved">Reserved</option>
              <option value="Sold">Sold</option>
              <option value="Returned">Returned</option>
              <option value="Damaged">Damaged</option>
            </SelectInput>
          }
          columns={[
            {
              accessorKey: 'serialNumber',
              header: 'Serial Number',
              cell: ({ row }) => (
                <span className="inline-flex items-center gap-2 font-mono text-xs font-semibold">
                  <ScanBarcode className="h-3.5 w-3.5 text-[var(--brand-orange)]" />
                  {row.original.serialNumber}
                </span>
              ),
            },
            {
              accessorKey: 'itemId',
              header: 'Product',
              cell: ({ row }) => {
                const itm = itemMap.get(row.original.itemId)
                return (
                  <div>
                    <div className="text-xs font-medium">{itm?.name ?? row.original.itemId}</div>
                    <div className="font-mono text-[10px] text-[var(--text-muted)]">{itm?.sku}</div>
                  </div>
                )
              },
            },
            {
              accessorKey: 'warehouseId',
              header: 'Warehouse',
              cell: ({ row }) => (
                <span className="text-xs">{whMap.get(row.original.warehouseId) ?? '—'}</span>
              ),
            },
            {
              accessorKey: 'status',
              header: 'Status',
              cell: ({ row }) => <StatusBadge status={row.original.status} />,
            },
            {
              accessorKey: 'purchaseReference',
              header: 'Purchase Ref',
              cell: ({ row }) => (
                <span className="font-mono text-xs text-[var(--text-secondary)]">
                  {row.original.purchaseReference || '—'}
                </span>
              ),
            },
            {
              accessorKey: 'salesReference',
              header: 'Sales Ref',
              cell: ({ row }) => (
                <span className="font-mono text-xs text-[var(--text-secondary)]">
                  {row.original.salesReference || '—'}
                </span>
              ),
            },
          ]}
        />
      </div>

      <SideDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        title="Register Serial Number"
        footer={
          <>
            <Button variant="outline" onClick={() => setDrawerOpen(false)}>Cancel</Button>
            <Button type="submit" form="ser-form">Save Serial</Button>
          </>
        }
      >
        <form id="ser-form" onSubmit={handleSave} className="space-y-4">
          <FormField label="Unique Serial Number" required>
            <Input
              value={serialNumber}
              onChange={(e) => setSerialNumber(e.target.value)}
              placeholder="e.g. SN-UBN-24P-9012"
              className="font-mono uppercase"
            />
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
            <FormField label="Status">
              <SelectInput value={status} onChange={(e) => setStatus(e.target.value as SerialStatus)}>
                <option value="In Stock">In Stock</option>
                <option value="Reserved">Reserved</option>
                <option value="Sold">Sold</option>
                <option value="Returned">Returned</option>
                <option value="Damaged">Damaged</option>
              </SelectInput>
            </FormField>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <FormField label="Purchase Ref (PO/PR)">
              <Input value={purchaseReference} onChange={(e) => setPurchaseReference(e.target.value)} placeholder="PO-2026-0001" />
            </FormField>
            <FormField label="Sales Ref (SO/INV)">
              <Input value={salesReference} onChange={(e) => setSalesReference(e.target.value)} placeholder="SO-2026-0001" />
            </FormField>
          </div>
        </form>
      </SideDrawer>
    </div>
  )
}
