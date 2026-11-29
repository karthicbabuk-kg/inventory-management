import * as React from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Edit3, Eye, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { db } from '@/database/db'
import type { DocumentLineItem, SalesOrder } from '@/types'
import { confirmSalesOrder, saveSalesOrder } from '@/services/salesService'
import { calculateLineTotals, formatCurrency, formatDate, summarizeDocumentLines, todayISO } from '@/utils/format'
import { PageHeader } from '@/components/ui/PageHeader'
import { Button } from '@/components/ui/Button'
import { DataTable, type ColumnDef } from '@/components/ui/DataTable'
import { FormField, Input, SelectInput, Textarea } from '@/components/ui/Input'
import { SideDrawer } from '@/components/ui/SideDrawer'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { DocumentLinesEditor } from '@/components/shared/DocumentLinesEditor'

export function SalesOrdersPage() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const [statusFilter, setStatusFilter] = React.useState('all')
  const [drawerOpen, setDrawerOpen] = React.useState(false)
  const [editing, setEditing] = React.useState<SalesOrder | null>(null)

  const data = useLiveQuery(async () => {
    const [sos, customers, warehouses, items] = await Promise.all([
      db.salesOrders.toArray(),
      db.customers.toArray(),
      db.warehouses.toArray(),
      db.items.toArray(),
    ])
    return {
      sos: sos.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      customers,
      warehouses,
      items,
    }
  }, [])

  const [customerId, setCustomerId] = React.useState('')
  const [warehouseId, setWarehouseId] = React.useState('')
  const [orderDate, setOrderDate] = React.useState(todayISO())
  const [deliveryDate, setDeliveryDate] = React.useState(todayISO())
  const [notes, setNotes] = React.useState('')
  const [lines, setLines] = React.useState<DocumentLineItem[]>([])
  const [submitting, setSubmitting] = React.useState(false)

  const openNew = () => {
    setEditing(null)
    const firstCus = data?.customers[0]?.id ?? ''
    const firstWh = data?.warehouses.find((w) => w.status === 'active')?.id ?? 'wh_main'
    const firstItem = data?.items.find((i) => i.status === 'active')
    setCustomerId(firstCus)
    setWarehouseId(firstWh)
    setOrderDate(todayISO())
    const del = new Date()
    del.setDate(del.getDate() + 4)
    setDeliveryDate(del.toISOString().slice(0, 10))
    setNotes('')
    if (firstItem) {
      const calc = calculateLineTotals(1, firstItem.sellingPrice, 0, firstItem.taxRatePercent)
      setLines([
        {
          id: `sline_${Date.now()}`,
          itemId: firstItem.id,
          itemName: firstItem.name,
          sku: firstItem.sku,
          quantity: 1,
          rate: firstItem.sellingPrice,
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

  const openEdit = (so: SalesOrder) => {
    setEditing(so)
    setCustomerId(so.customerId)
    setWarehouseId(so.warehouseId)
    setOrderDate(so.orderDate)
    setDeliveryDate(so.deliveryDate)
    setNotes(so.notes)
    setLines(so.items)
    setDrawerOpen(true)
  }

  React.useEffect(() => {
    if (searchParams.get('new') === '1' && data) {
      openNew()
      searchParams.delete('new')
      setSearchParams(searchParams, { replace: true })
    }
  }, [searchParams, data])

  const customerMap = new Map((data?.customers ?? []).map((c) => [c.id, c]))
  const whMap = new Map((data?.warehouses ?? []).map((w) => [w.id, w]))
  const filtered = (data?.sos ?? []).filter((so) => statusFilter === 'all' || so.status === statusFilter)
  const summary = summarizeDocumentLines(lines)

  const handleSave = async (andConfirm: boolean) => {
    try {
      setSubmitting(true)
      const saved = await saveSalesOrder({
        id: editing?.id,
        customerId,
        warehouseId,
        orderDate,
        deliveryDate,
        items: lines,
        notes,
      })
      if (andConfirm) {
        await confirmSalesOrder(saved.id)
        toast.success(`Sales Order ${saved.soNumber} confirmed & stock reserved`)
      } else {
        toast.success(`Saved draft ${saved.soNumber}`)
      }
      setDrawerOpen(false)
      navigate(`/sales/orders/${saved.id}`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save sales order')
    } finally {
      setSubmitting(false)
    }
  }

  const columns: ColumnDef<SalesOrder, unknown>[] = [
    {
      accessorKey: 'soNumber',
      header: 'SO #',
      cell: ({ row }) => (
        <span className="font-mono text-xs font-bold text-[var(--brand-orange)]">
          {row.original.soNumber}
        </span>
      ),
    },
    {
      accessorKey: 'orderDate',
      header: 'Order Date',
      cell: ({ row }) => <span className="text-xs">{formatDate(row.original.orderDate)}</span>,
    },
    {
      accessorKey: 'customerId',
      header: 'Customer',
      cell: ({ row }) => (
        <span className="text-xs font-medium">
          {customerMap.get(row.original.customerId)?.company ?? row.original.customerId}
        </span>
      ),
    },
    {
      accessorKey: 'warehouseId',
      header: 'Fulfillment WH',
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
            title="View SO"
            onClick={() => navigate(`/sales/orders/${row.original.id}`)}
            className="rounded p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] cursor-pointer"
          >
            <Eye className="h-3.5 w-3.5" />
          </button>
          {row.original.status === 'Draft' && (
            <button
              type="button"
              title="Edit Draft"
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
        title="Sales Orders"
        description="Create customer sales orders, reserve available warehouse stock on confirmation, and fulfill via packages."
        breadcrumbs={[{ label: 'Sales' }, { label: 'Sales Orders' }]}
        actions={
          <Button size="sm" onClick={openNew}>
            <Plus className="h-4 w-4" /> New Sales Order
          </Button>
        }
      />

      <div className="p-4 sm:p-6">
        <DataTable
          data={filtered}
          columns={columns}
          getRowId={(r) => r.id}
          onRowClick={(so) => navigate(`/sales/orders/${so.id}`)}
          searchPlaceholder="Search SO number, customer..."
          toolbarExtras={
            <SelectInput
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-9 w-44 text-xs"
            >
              <option value="all">All Statuses</option>
              <option value="Draft">Draft</option>
              <option value="Confirmed">Confirmed</option>
              <option value="Partially Fulfilled">Partially Fulfilled</option>
              <option value="Fulfilled">Fulfilled</option>
              <option value="Cancelled">Cancelled</option>
            </SelectInput>
          }
        />
      </div>

      <SideDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        title={editing ? `Edit ${editing.soNumber}` : 'New Sales Order'}
        description="Confirming an order checks available stock and reserves inventory automatically."
        widthClass="max-w-3xl"
        footer={
          <>
            <Button variant="outline" onClick={() => setDrawerOpen(false)}>Cancel</Button>
            <Button variant="outline" disabled={submitting} onClick={() => handleSave(false)}>
              Save as Draft
            </Button>
            <Button disabled={submitting} onClick={() => handleSave(true)}>
              {submitting ? 'Saving...' : 'Save & Confirm Order'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField label="Customer" required>
              <SelectInput value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
                {(data?.customers ?? []).map((c) => (
                  <option key={c.id} value={c.id}>{c.company}</option>
                ))}
              </SelectInput>
            </FormField>
            <FormField label="Fulfillment Warehouse" required>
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
            <FormField label="Delivery Date" required>
              <Input type="date" value={deliveryDate} onChange={(e) => setDeliveryDate(e.target.value)} />
            </FormField>
          </div>

          <DocumentLinesEditor lines={lines} items={data?.items ?? []} mode="sales" onChange={setLines} />

          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <FormField label="Notes" className="flex-1">
              <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} />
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
