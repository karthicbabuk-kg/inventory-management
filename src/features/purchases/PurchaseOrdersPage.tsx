import * as React from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Edit3, Eye, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { db } from '@/database/db'
import type { DocumentLineItem, PurchaseOrder, PurchaseOrderStatus } from '@/types'
import { savePurchaseOrder } from '@/services/purchaseService'
import { calculateLineTotals, formatCurrency, formatDate, summarizeDocumentLines, todayISO } from '@/utils/format'
import { PageHeader } from '@/components/ui/PageHeader'
import { Button } from '@/components/ui/Button'
import { DataTable, type ColumnDef } from '@/components/ui/DataTable'
import { FormField, Input, SelectInput, Textarea } from '@/components/ui/Input'
import { SideDrawer } from '@/components/ui/SideDrawer'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { DocumentLinesEditor } from '@/components/shared/DocumentLinesEditor'

export function PurchaseOrdersPage() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const [statusFilter, setStatusFilter] = React.useState('all')
  const [drawerOpen, setDrawerOpen] = React.useState(false)
  const [editing, setEditing] = React.useState<PurchaseOrder | null>(null)

  const data = useLiveQuery(async () => {
    const [pos, vendors, warehouses, items] = await Promise.all([
      db.purchaseOrders.toArray(),
      db.vendors.toArray(),
      db.warehouses.toArray(),
      db.items.toArray(),
    ])
    return {
      pos: pos.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      vendors,
      warehouses,
      items,
    }
  }, [])

  const [vendorId, setVendorId] = React.useState('')
  const [warehouseId, setWarehouseId] = React.useState('')
  const [orderDate, setOrderDate] = React.useState(todayISO())
  const [expectedDate, setExpectedDate] = React.useState(todayISO())
  const [notes, setNotes] = React.useState('')
  const [lines, setLines] = React.useState<DocumentLineItem[]>([])
  const [submitting, setSubmitting] = React.useState(false)

  const openNew = () => {
    setEditing(null)
    const firstVen = data?.vendors[0]?.id ?? ''
    const firstWh = data?.warehouses.find((w) => w.status === 'active')?.id ?? 'wh_main'
    const firstItem = data?.items.find((i) => i.status === 'active')
    setVendorId(firstVen)
    setWarehouseId(firstWh)
    setOrderDate(todayISO())
    const exp = new Date()
    exp.setDate(exp.getDate() + 7)
    setExpectedDate(exp.toISOString().slice(0, 10))
    setNotes('')
    if (firstItem) {
      const calc = calculateLineTotals(1, firstItem.purchasePrice, 0, firstItem.taxRatePercent)
      setLines([
        {
          id: `line_${Date.now()}`,
          itemId: firstItem.id,
          itemName: firstItem.name,
          sku: firstItem.sku,
          quantity: 1,
          rate: firstItem.purchasePrice,
          discountPercent: 0,
          taxRatePercent: firstItem.taxRatePercent,
          lineTotal: calc.lineTotal,
        },
      ])
    } else {
      setLines([])
    }
    setDrawerOpen(true)
  }

  const openEdit = (po: PurchaseOrder) => {
    setEditing(po)
    setVendorId(po.vendorId)
    setWarehouseId(po.warehouseId)
    setOrderDate(po.orderDate)
    setExpectedDate(po.expectedDeliveryDate)
    setNotes(po.notes)
    setLines(po.items)
    setDrawerOpen(true)
  }

  React.useEffect(() => {
    if (searchParams.get('new') === '1' && data) {
      openNew()
      searchParams.delete('new')
      setSearchParams(searchParams, { replace: true })
    }
  }, [searchParams, data])

  const vendorMap = new Map((data?.vendors ?? []).map((v) => [v.id, v]))
  const whMap = new Map((data?.warehouses ?? []).map((w) => [w.id, w]))

  const filtered = (data?.pos ?? []).filter((po) => statusFilter === 'all' || po.status === statusFilter)
  const summary = summarizeDocumentLines(lines)

  const handleSubmit = async (status: PurchaseOrderStatus) => {
    try {
      setSubmitting(true)
      const saved = await savePurchaseOrder({
        id: editing?.id,
        vendorId,
        warehouseId,
        orderDate,
        expectedDeliveryDate: expectedDate,
        items: lines,
        notes,
        status,
      })
      toast.success(
        status === 'Sent'
          ? `Purchase Order ${saved.poNumber} sent to vendor (stock unchanged until received)`
          : `Saved draft ${saved.poNumber}`
      )
      setDrawerOpen(false)
      navigate(`/purchases/orders/${saved.id}`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save purchase order')
    } finally {
      setSubmitting(false)
    }
  }

  const columns: ColumnDef<PurchaseOrder, unknown>[] = [
    {
      accessorKey: 'poNumber',
      header: 'PO #',
      cell: ({ row }) => (
        <span className="font-mono text-xs font-bold text-[var(--brand-orange)]">
          {row.original.poNumber}
        </span>
      ),
    },
    {
      accessorKey: 'orderDate',
      header: 'Order Date',
      cell: ({ row }) => <span className="text-xs">{formatDate(row.original.orderDate)}</span>,
    },
    {
      accessorKey: 'vendorId',
      header: 'Vendor',
      cell: ({ row }) => (
        <span className="text-xs font-medium">
          {vendorMap.get(row.original.vendorId)?.company ?? row.original.vendorId}
        </span>
      ),
    },
    {
      accessorKey: 'warehouseId',
      header: 'Destination',
      cell: ({ row }) => (
        <span className="text-xs text-[var(--text-secondary)]">
          {whMap.get(row.original.warehouseId)?.name ?? row.original.warehouseId}
        </span>
      ),
    },
    {
      accessorKey: 'status',
      header: 'Status',
      cell: ({ row }) => <StatusBadge status={row.original.status} />,
    },
    {
      accessorKey: 'total',
      header: 'Total',
      cell: ({ row }) => (
        <span className="font-semibold tabular-nums text-xs">{formatCurrency(row.original.total)}</span>
      ),
    },
    {
      id: 'actions',
      header: '',
      enableSorting: false,
      cell: ({ row }) => (
        <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            title="View PO"
            onClick={() => navigate(`/purchases/orders/${row.original.id}`)}
            className="rounded p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] cursor-pointer"
          >
            <Eye className="h-3.5 w-3.5" />
          </button>
          {(row.original.status === 'Draft' || row.original.status === 'Sent') && (
            <button
              type="button"
              title="Edit PO"
              onClick={() => openEdit(row.original)}
              className="rounded p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--brand-orange)] cursor-pointer"
            >
              <Edit3 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      ),
    },
  ]

  return (
    <div className="flex flex-col">
      <PageHeader
        title="Purchase Orders"
        description="Raise vendor purchase orders. Stock increases only when goods are confirmed in Purchase Receives."
        breadcrumbs={[{ label: 'Purchases' }, { label: 'Purchase Orders' }]}
        actions={
          <Button size="sm" onClick={openNew}>
            <Plus className="h-4 w-4" /> New Purchase Order
          </Button>
        }
      />

      <div className="p-4 sm:p-6">
        <DataTable
          data={filtered}
          columns={columns}
          getRowId={(r) => r.id}
          onRowClick={(po) => navigate(`/purchases/orders/${po.id}`)}
          searchPlaceholder="Search PO number, vendor..."
          toolbarExtras={
            <SelectInput
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-9 w-44 text-xs"
            >
              <option value="all">All Statuses</option>
              <option value="Draft">Draft</option>
              <option value="Sent">Sent</option>
              <option value="Partially Received">Partially Received</option>
              <option value="Received">Received</option>
              <option value="Cancelled">Cancelled</option>
            </SelectInput>
          }
        />
      </div>

      <SideDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        title={editing ? `Edit ${editing.poNumber}` : 'New Purchase Order'}
        description="Creating or sending a Purchase Order does not alter warehouse inventory balances."
        widthClass="max-w-3xl"
        footer={
          <>
            <Button variant="outline" onClick={() => setDrawerOpen(false)}>Cancel</Button>
            <Button
              variant="outline"
              disabled={submitting}
              onClick={() => handleSubmit('Draft')}
            >
              Save as Draft
            </Button>
            <Button disabled={submitting} onClick={() => handleSubmit('Sent')}>
              {submitting ? 'Saving...' : 'Save & Mark Sent'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField label="Vendor" required>
              <SelectInput value={vendorId} onChange={(e) => setVendorId(e.target.value)}>
                {(data?.vendors ?? []).map((v) => (
                  <option key={v.id} value={v.id}>{v.company}</option>
                ))}
              </SelectInput>
            </FormField>
            <FormField label="Receiving Warehouse" required>
              <SelectInput value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)}>
                {(data?.warehouses ?? [])
                  .filter((w) => w.status === 'active')
                  .map((w) => (
                    <option key={w.id} value={w.id}>{w.name} ({w.code})</option>
                  ))}
              </SelectInput>
            </FormField>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <FormField label="Order Date" required>
              <Input type="date" value={orderDate} onChange={(e) => setOrderDate(e.target.value)} />
            </FormField>
            <FormField label="Expected Delivery Date" required>
              <Input type="date" value={expectedDate} onChange={(e) => setExpectedDate(e.target.value)} />
            </FormField>
          </div>

          <DocumentLinesEditor
            lines={lines}
            items={data?.items ?? []}
            mode="purchase"
            onChange={setLines}
          />

          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <FormField label="Notes" className="flex-1">
              <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Delivery terms, GST instructions..." />
            </FormField>
            <div className="w-full sm:w-64 rounded-[6px] border border-[var(--border-default)] bg-[var(--bg-surface-subtle)] p-3 text-xs space-y-1.5">
              <div className="flex justify-between">
                <span className="text-[var(--text-secondary)]">Subtotal</span>
                <span className="tabular-nums">{formatCurrency(summary.subtotal)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--text-secondary)]">Discount</span>
                <span className="tabular-nums">−{formatCurrency(summary.discountTotal)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--text-secondary)]">GST Tax</span>
                <span className="tabular-nums">{formatCurrency(summary.taxTotal)}</span>
              </div>
              <div className="flex justify-between border-t border-[var(--border-default)] pt-1.5 text-sm font-bold">
                <span>Total</span>
                <span className="tabular-nums text-[var(--brand-orange)]">{formatCurrency(summary.total)}</span>
              </div>
            </div>
          </div>
        </div>
      </SideDrawer>
    </div>
  )
}
