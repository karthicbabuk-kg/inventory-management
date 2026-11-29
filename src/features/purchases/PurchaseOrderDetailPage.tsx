import * as React from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Download, PackageCheck, Printer, Receipt, Send, XCircle } from 'lucide-react'
import { toast } from 'sonner'
import { db } from '@/database/db'
import { createBill, updatePurchaseOrderStatus } from '@/services/purchaseService'
import { formatCurrency, formatDate, todayISO } from '@/utils/format'
import { generateDocumentPdf } from '@/utils/export'
import { PageHeader } from '@/components/ui/PageHeader'
import { Button } from '@/components/ui/Button'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'

export function PurchaseOrderDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [cancelConfirm, setCancelConfirm] = React.useState(false)

  const data = useLiveQuery(async () => {
    if (!id) return null
    const po = await db.purchaseOrders.get(id)
    if (!po) return null
    const [vendor, warehouse, receives, bills, settings] = await Promise.all([
      db.vendors.get(po.vendorId),
      db.warehouses.get(po.warehouseId),
      db.purchaseReceives.where('poId').equals(po.id).toArray(),
      db.bills.where('poId').equals(po.id).toArray(),
      db.settings.get('default'),
    ])
    return { po, vendor, warehouse, receives, bills, settings }
  }, [id])

  if (data === undefined) {
    return <div className="p-6 text-sm text-[var(--text-secondary)]">Loading purchase order...</div>
  }
  if (!data) {
    return (
      <div className="p-6 space-y-3">
        <p className="text-sm font-semibold">Purchase Order not found.</p>
        <Button variant="outline" size="sm" onClick={() => navigate('/purchases/orders')}>
          Back to Purchase Orders
        </Button>
      </div>
    )
  }

  const { po, vendor, warehouse, receives, bills, settings } = data

  const handleMarkSent = async () => {
    await updatePurchaseOrderStatus(po.id, 'Sent')
    toast.success(`${po.poNumber} marked as Sent`)
  }

  const handleCancel = async () => {
    try {
      await updatePurchaseOrderStatus(po.id, 'Cancelled')
      toast.success(`${po.poNumber} cancelled`)
      setCancelConfirm(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Cannot cancel PO')
    }
  }

  const handleCreateBill = async () => {
    try {
      const due = new Date()
      due.setDate(due.getDate() + 30)
      const bill = await createBill({
        vendorId: po.vendorId,
        poId: po.id,
        poNumber: po.poNumber,
        billDate: todayISO(),
        dueDate: due.toISOString().slice(0, 10),
        items: po.items,
        notes: `Bill generated from ${po.poNumber}`,
      })
      toast.success(`Created Bill ${bill.billNumber}`)
      navigate('/purchases/bills')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to create bill')
    }
  }

  const handleDownloadPdf = () => {
    generateDocumentPdf({
      title: 'Purchase Order',
      docNumber: po.poNumber,
      status: po.status,
      dateLabel: 'Order Date',
      dateValue: po.orderDate,
      secondaryDateLabel: 'Expected Delivery',
      secondaryDateValue: po.expectedDeliveryDate,
      orgName: settings?.organization.companyName ?? 'StockPilot',
      orgSubtitle: settings?.organization.tagline,
      orgGst: settings?.organization.gstNumber,
      partyTitle: 'Vendor',
      partyName: vendor?.company ?? po.vendorId,
      partyDetails: [
        vendor?.address ?? '',
        `${vendor?.city ?? ''}, ${vendor?.state ?? ''}`,
        vendor?.gstNumber ? `GSTIN: ${vendor.gstNumber}` : '',
        vendor?.email ?? '',
      ],
      warehouseName: warehouse?.name,
      columns: ['SKU', 'Item', 'Ordered', 'Received', 'Rate (INR)', 'Tax %', 'Line Total'],
      rows: po.items.map((l) => [
        l.sku,
        l.itemName,
        l.quantity,
        l.receivedQty ?? 0,
        formatCurrency(l.rate),
        `${l.taxRatePercent}%`,
        formatCurrency(l.lineTotal),
      ]),
      totals: [
        { label: 'Subtotal', value: formatCurrency(po.subtotal) },
        { label: 'Discount', value: `-${formatCurrency(po.discountTotal)}` },
        { label: 'GST Tax', value: formatCurrency(po.taxTotal) },
        { label: 'Grand Total', value: formatCurrency(po.total), bold: true },
      ],
      notes: po.notes,
      filename: `${po.poNumber}.pdf`,
    })
  }

  return (
    <div className="flex flex-col">
      <PageHeader
        title={po.poNumber}
        description={`Vendor: ${vendor?.company ?? po.vendorId} · Destination: ${warehouse?.name ?? po.warehouseId}`}
        breadcrumbs={[
          { label: 'Purchases' },
          { label: 'Purchase Orders', to: '/purchases/orders' },
          { label: po.poNumber },
        ]}
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => navigate('/purchases/orders')}>
              <ArrowLeft className="h-3.5 w-3.5" /> Back
            </Button>
            <Button variant="outline" size="sm" onClick={() => window.print()}>
              <Printer className="h-3.5 w-3.5" /> Print
            </Button>
            <Button variant="outline" size="sm" onClick={handleDownloadPdf}>
              <Download className="h-3.5 w-3.5" /> PDF
            </Button>
            {po.status === 'Draft' && (
              <Button size="sm" variant="secondary" onClick={handleMarkSent}>
                <Send className="h-3.5 w-3.5" /> Mark Sent
              </Button>
            )}
            {(po.status === 'Sent' || po.status === 'Partially Received') && (
              <Button size="sm" onClick={() => navigate(`/purchases/receives?poId=${po.id}`)}>
                <PackageCheck className="h-3.5 w-3.5" /> Receive Goods
              </Button>
            )}
            {po.status !== 'Cancelled' && (
              <Button size="sm" variant="outline" onClick={handleCreateBill}>
                <Receipt className="h-3.5 w-3.5" /> Create Bill
              </Button>
            )}
            {(po.status === 'Draft' || po.status === 'Sent') && (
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
                Vendor Details
              </div>
              <div className="mt-1 text-base font-bold">{vendor?.company}</div>
              <div className="text-xs text-[var(--text-secondary)]">
                {vendor?.name} · {vendor?.address}, {vendor?.city}
              </div>
              {vendor?.gstNumber && (
                <div className="mt-0.5 font-mono text-xs text-[var(--text-muted)]">
                  GSTIN: {vendor.gstNumber}
                </div>
              )}
            </div>
            <div className="text-right space-y-1">
              <StatusBadge status={po.status} />
              <div className="text-xs text-[var(--text-secondary)]">
                Order Date: <strong>{formatDate(po.orderDate)}</strong>
              </div>
              <div className="text-xs text-[var(--text-secondary)]">
                Expected: <strong>{formatDate(po.expectedDeliveryDate)}</strong>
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
                  <th className="px-4 py-2.5 text-right">Received</th>
                  <th className="px-4 py-2.5 text-right">Rate</th>
                  <th className="px-4 py-2.5 text-right">Tax %</th>
                  <th className="px-4 py-2.5 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-default)]">
                {po.items.map((l) => (
                  <tr key={l.id}>
                    <td className="px-4 py-2.5">
                      <div className="font-medium text-[var(--text-primary)]">{l.itemName}</div>
                      <div className="font-mono text-[10px] text-[var(--text-muted)]">{l.sku}</div>
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{l.quantity}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums font-semibold">
                      {l.receivedQty ?? 0}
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
              {po.notes || '—'}
            </div>
            <div className="w-full sm:w-64 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-[var(--text-secondary)]">Subtotal</span>
                <span className="tabular-nums">{formatCurrency(po.subtotal)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--text-secondary)]">Discount</span>
                <span className="tabular-nums">−{formatCurrency(po.discountTotal)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--text-secondary)]">GST Tax</span>
                <span className="tabular-nums">{formatCurrency(po.taxTotal)}</span>
              </div>
              <div className="flex justify-between border-t border-[var(--border-default)] pt-2 text-base font-bold">
                <span>Grand Total</span>
                <span className="tabular-nums text-[var(--brand-orange)]">{formatCurrency(po.total)}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Linked Receives & Bills */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 no-print">
          <div className="rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] p-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-3">
              Linked Purchase Receives ({receives.length})
            </h3>
            {receives.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">No goods received yet against this PO.</p>
            ) : (
              <ul className="space-y-2 text-xs">
                {receives.map((r) => (
                  <li key={r.id} className="flex items-center justify-between border-b border-[var(--border-default)] pb-2">
                    <span className="font-mono font-semibold">{r.receiveNumber}</span>
                    <span>{formatDate(r.receiveDate)}</span>
                    <StatusBadge status={r.status} />
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] p-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-3">
              Linked Vendor Bills ({bills.length})
            </h3>
            {bills.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">No vendor bills created for this PO yet.</p>
            ) : (
              <ul className="space-y-2 text-xs">
                {bills.map((b) => (
                  <li key={b.id} className="flex items-center justify-between border-b border-[var(--border-default)] pb-2">
                    <span className="font-mono font-semibold">{b.billNumber}</span>
                    <span className="tabular-nums">{formatCurrency(b.total)}</span>
                    <StatusBadge status={b.status} />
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
        title={`Cancel ${po.poNumber}?`}
        description="Cancelling prevents future receiving against this purchase order."
        confirmLabel="Cancel PO"
        onConfirm={handleCancel}
      />
    </div>
  )
}
