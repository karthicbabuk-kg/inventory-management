import * as React from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  FileText,
  Package,
  Printer,
  XCircle,
} from 'lucide-react'
import { toast } from 'sonner'
import { db } from '@/database/db'
import { cancelSalesOrder, confirmSalesOrder, createInvoice } from '@/services/salesService'
import { formatCurrency, formatDate, todayISO } from '@/utils/format'
import { generateDocumentPdf } from '@/utils/export'
import { PageHeader } from '@/components/ui/PageHeader'
import { Button } from '@/components/ui/Button'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'

export function SalesOrderDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [cancelConfirm, setCancelConfirm] = React.useState(false)

  const data = useLiveQuery(async () => {
    if (!id) return null
    const so = await db.salesOrders.get(id)
    if (!so) return null
    const [customer, warehouse, packages, shipments, invoices, settings] = await Promise.all([
      db.customers.get(so.customerId),
      db.warehouses.get(so.warehouseId),
      db.packages.where('soId').equals(so.id).toArray(),
      db.shipments.where('soId').equals(so.id).toArray(),
      db.invoices.where('soId').equals(so.id).toArray(),
      db.settings.get('default'),
    ])
    return { so, customer, warehouse, packages, shipments, invoices, settings }
  }, [id])

  if (data === undefined) {
    return <div className="p-6 text-sm text-[var(--text-secondary)]">Loading sales order...</div>
  }
  if (!data) {
    return (
      <div className="p-6 space-y-3">
        <p className="text-sm font-semibold">Sales Order not found.</p>
        <Button variant="outline" size="sm" onClick={() => navigate('/sales/orders')}>
          Back to Sales Orders
        </Button>
      </div>
    )
  }

  const { so, customer, warehouse, packages, shipments, invoices, settings } = data

  const handleConfirm = async () => {
    try {
      await confirmSalesOrder(so.id)
      toast.success(`${so.soNumber} confirmed and warehouse stock reserved`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Confirmation failed')
    }
  }

  const handleCancel = async () => {
    try {
      await cancelSalesOrder(so.id)
      toast.success(`${so.soNumber} cancelled and reserved stock released`)
      setCancelConfirm(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Cannot cancel order')
    }
  }

  const handleCreateInvoice = async () => {
    try {
      const due = new Date()
      due.setDate(due.getDate() + 30)
      const inv = await createInvoice({
        soId: so.id,
        soNumber: so.soNumber,
        customerId: so.customerId,
        invoiceDate: todayISO(),
        dueDate: due.toISOString().slice(0, 10),
        items: so.items,
        notes: `Invoice against ${so.soNumber}`,
        status: 'Sent',
      })
      toast.success(`Created Invoice ${inv.invoiceNumber}`)
      navigate(`/sales/invoices/${inv.id}`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Invoice creation failed')
    }
  }

  const handleDownloadPdf = () => {
    generateDocumentPdf({
      title: 'Sales Order',
      docNumber: so.soNumber,
      status: so.status,
      dateLabel: 'Order Date',
      dateValue: so.orderDate,
      secondaryDateLabel: 'Delivery Date',
      secondaryDateValue: so.deliveryDate,
      orgName: settings?.organization.companyName ?? 'StockPilot',
      orgSubtitle: settings?.organization.tagline,
      orgGst: settings?.organization.gstNumber,
      partyTitle: 'Customer',
      partyName: customer?.company ?? so.customerId,
      partyDetails: [
        customer?.shippingAddress ?? '',
        `${customer?.city ?? ''}, ${customer?.state ?? ''}`,
        customer?.gstNumber ? `GSTIN: ${customer.gstNumber}` : '',
        customer?.email ?? '',
      ],
      warehouseName: warehouse?.name,
      columns: ['SKU', 'Item', 'Ordered', 'Fulfilled', 'Rate (INR)', 'Tax %', 'Line Total'],
      rows: so.items.map((l) => [
        l.sku,
        l.itemName,
        l.quantity,
        l.fulfilledQty ?? 0,
        formatCurrency(l.rate),
        `${l.taxRatePercent}%`,
        formatCurrency(l.lineTotal),
      ]),
      totals: [
        { label: 'Subtotal', value: formatCurrency(so.subtotal) },
        { label: 'Discount', value: `-${formatCurrency(so.discountTotal)}` },
        { label: 'GST Tax', value: formatCurrency(so.taxTotal) },
        { label: 'Grand Total', value: formatCurrency(so.total), bold: true },
      ],
      notes: so.notes,
      filename: `${so.soNumber}.pdf`,
    })
  }

  return (
    <div className="flex flex-col">
      <PageHeader
        title={so.soNumber}
        description={`Customer: ${customer?.company ?? so.customerId} · Warehouse: ${warehouse?.name ?? so.warehouseId}`}
        breadcrumbs={[
          { label: 'Sales' },
          { label: 'Sales Orders', to: '/sales/orders' },
          { label: so.soNumber },
        ]}
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => navigate('/sales/orders')}>
              <ArrowLeft className="h-3.5 w-3.5" /> Back
            </Button>
            <Button variant="outline" size="sm" onClick={() => window.print()}>
              <Printer className="h-3.5 w-3.5" /> Print
            </Button>
            <Button variant="outline" size="sm" onClick={handleDownloadPdf}>
              <Download className="h-3.5 w-3.5" /> PDF
            </Button>
            {so.status === 'Draft' && (
              <Button size="sm" onClick={handleConfirm}>
                <CheckCircle2 className="h-3.5 w-3.5" /> Confirm Order
              </Button>
            )}
            {(so.status === 'Confirmed' || so.status === 'Partially Fulfilled') && (
              <Button size="sm" onClick={() => navigate(`/sales/packages?soId=${so.id}`)}>
                <Package className="h-3.5 w-3.5" /> Create Package
              </Button>
            )}
            {so.status !== 'Cancelled' && (
              <Button size="sm" variant="secondary" onClick={handleCreateInvoice}>
                <FileText className="h-3.5 w-3.5" /> Create Invoice
              </Button>
            )}
            {(so.status === 'Draft' || so.status === 'Confirmed' || so.status === 'Partially Fulfilled') && (
              <Button size="sm" variant="danger" onClick={() => setCancelConfirm(true)}>
                <XCircle className="h-3.5 w-3.5" /> Cancel
              </Button>
            )}
          </>
        }
      />

      <div className="p-4 sm:p-6 space-y-6">
        <div className="print-container rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] p-6 space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--border-default)] pb-4">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Customer Details
              </div>
              <div className="mt-1 text-base font-bold">{customer?.company}</div>
              <div className="text-xs text-[var(--text-secondary)]">
                {customer?.name} · {customer?.shippingAddress}, {customer?.city}
              </div>
              {customer?.gstNumber && (
                <div className="mt-0.5 font-mono text-xs text-[var(--text-muted)]">
                  GSTIN: {customer.gstNumber}
                </div>
              )}
            </div>
            <div className="text-right space-y-1">
              <StatusBadge status={so.status} />
              <div className="text-xs text-[var(--text-secondary)]">
                Order Date: <strong>{formatDate(so.orderDate)}</strong>
              </div>
              <div className="text-xs text-[var(--text-secondary)]">
                Delivery Date: <strong>{formatDate(so.deliveryDate)}</strong>
              </div>
              <div className="text-xs text-[var(--text-secondary)]">
                Warehouse: <strong>{warehouse?.name}</strong>
              </div>
            </div>
          </div>

          <div className="overflow-x-auto rounded-[6px] border border-[var(--border-default)]">
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--bg-surface-subtle)] text-[11px] font-semibold uppercase text-[var(--text-secondary)]">
                <tr>
                  <th className="px-4 py-2.5">Item &amp; SKU</th>
                  <th className="px-4 py-2.5 text-right">Ordered</th>
                  <th className="px-4 py-2.5 text-right">Fulfilled</th>
                  <th className="px-4 py-2.5 text-right">Unit Price</th>
                  <th className="px-4 py-2.5 text-right">Tax %</th>
                  <th className="px-4 py-2.5 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-default)]">
                {so.items.map((l) => (
                  <tr key={l.id}>
                    <td className="px-4 py-2.5">
                      <div className="font-medium">{l.itemName}</div>
                      <div className="font-mono text-[10px] text-[var(--text-muted)]">{l.sku}</div>
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{l.quantity}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums font-semibold">
                      {l.fulfilledQty ?? 0}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{formatCurrency(l.rate)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{l.taxRatePercent}%</td>
                    <td className="px-4 py-2.5 text-right font-semibold tabular-nums">
                      {formatCurrency(l.lineTotal)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col gap-4 sm:flex-row sm:justify-between">
            <div className="text-xs text-[var(--text-secondary)] max-w-md">
              <div className="font-bold text-[var(--text-primary)] mb-1">Notes</div>
              {so.notes || '—'}
            </div>
            <div className="w-full sm:w-64 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-[var(--text-secondary)]">Subtotal</span>
                <span className="tabular-nums">{formatCurrency(so.subtotal)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--text-secondary)]">Discount</span>
                <span className="tabular-nums">−{formatCurrency(so.discountTotal)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--text-secondary)]">GST Tax</span>
                <span className="tabular-nums">{formatCurrency(so.taxTotal)}</span>
              </div>
              <div className="flex justify-between border-t border-[var(--border-default)] pt-2 text-base font-bold">
                <span>Grand Total</span>
                <span className="tabular-nums text-[var(--brand-orange)]">{formatCurrency(so.total)}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3 no-print">
          <div className="rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] p-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-3">
              Packages ({packages.length})
            </h3>
            {packages.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">No packages created yet.</p>
            ) : (
              <ul className="space-y-2 text-xs">
                {packages.map((p) => (
                  <li key={p.id} className="flex items-center justify-between border-b border-[var(--border-default)] pb-2">
                    <span className="font-mono font-semibold">{p.packageNumber}</span>
                    <StatusBadge status={p.status} />
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] p-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-3">
              Shipments ({shipments.length})
            </h3>
            {shipments.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">No shipments dispatched yet.</p>
            ) : (
              <ul className="space-y-2 text-xs">
                {shipments.map((s) => (
                  <li key={s.id} className="flex items-center justify-between border-b border-[var(--border-default)] pb-2">
                    <span className="font-mono font-semibold">{s.shipmentNumber}</span>
                    <span>{s.carrierName}</span>
                    <StatusBadge status={s.status} />
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] p-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-3">
              Invoices ({invoices.length})
            </h3>
            {invoices.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">No invoices generated yet.</p>
            ) : (
              <ul className="space-y-2 text-xs">
                {invoices.map((inv) => (
                  <li
                    key={inv.id}
                    onClick={() => navigate(`/sales/invoices/${inv.id}`)}
                    className="flex items-center justify-between border-b border-[var(--border-default)] pb-2 cursor-pointer hover:text-[var(--brand-orange)]"
                  >
                    <span className="font-mono font-semibold">{inv.invoiceNumber}</span>
                    <span className="tabular-nums">{formatCurrency(inv.total)}</span>
                    <StatusBadge status={inv.status} />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={cancelConfirm}
        onOpenChange={setCancelConfirm}
        title={`Cancel ${so.soNumber}?`}
        description="Cancelling this Sales Order will release any unfulfilled reserved stock back to available inventory."
        confirmLabel="Cancel Order"
        onConfirm={handleCancel}
      />
    </div>
  )
}
