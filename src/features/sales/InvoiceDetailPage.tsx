import * as React from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, CreditCard, Download, Printer } from 'lucide-react'
import { toast } from 'sonner'
import { db } from '@/database/db'
import { recordCustomerPayment } from '@/services/salesService'
import { formatCurrency, formatDate, todayISO } from '@/utils/format'
import { generateDocumentPdf } from '@/utils/export'
import { PageHeader } from '@/components/ui/PageHeader'
import { Button } from '@/components/ui/Button'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { SideDrawer } from '@/components/ui/SideDrawer'
import { FormField, Input, SelectInput, Textarea } from '@/components/ui/Input'

export function InvoiceDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [payOpen, setPayOpen] = React.useState(false)
  const [payAmount, setPayAmount] = React.useState(0)
  const [payDate, setPayDate] = React.useState(todayISO())
  const [payMethod, setPayMethod] = React.useState('NEFT / RTGS')
  const [payRef, setPayRef] = React.useState('')
  const [payNotes, setPayNotes] = React.useState('')

  const data = useLiveQuery(async () => {
    if (!id) return null
    const invoice = await db.invoices.get(id)
    if (!invoice) return null
    const [customer, payments, settings] = await Promise.all([
      db.customers.get(invoice.customerId),
      db.customerPayments.where('invoiceId').equals(invoice.id).toArray(),
      db.settings.get('default'),
    ])
    return { invoice, customer, payments, settings }
  }, [id])

  if (data === undefined) {
    return <div className="p-6 text-sm text-[var(--text-secondary)]">Loading invoice...</div>
  }
  if (!data) {
    return (
      <div className="p-6 space-y-3">
        <p className="text-sm font-semibold">Invoice not found.</p>
        <Button variant="outline" size="sm" onClick={() => navigate('/sales/invoices')}>
          Back to Invoices
        </Button>
      </div>
    )
  }

  const { invoice, customer, payments, settings } = data
  const outstanding = Math.max(0, Number((invoice.total - invoice.paidAmount).toFixed(2)))

  const openPay = () => {
    setPayAmount(outstanding)
    setPayDate(todayISO())
    setPayMethod(settings?.paymentMethods[0] ?? 'NEFT / RTGS')
    setPayRef(`IMPS${Math.floor(100000 + Math.random() * 899999)}`)
    setPayNotes('')
    setPayOpen(true)
  }

  const handlePay = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      const p = await recordCustomerPayment({
        invoiceId: invoice.id,
        amount: payAmount,
        paymentDate: payDate,
        method: payMethod,
        reference: payRef,
        notes: payNotes,
      })
      toast.success(`Payment ${p.paymentNumber} recorded`)
      setPayOpen(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Payment failed')
    }
  }

  const handleDownloadPdf = () => {
    generateDocumentPdf({
      title: 'Tax Invoice',
      docNumber: invoice.invoiceNumber,
      status: invoice.status,
      dateLabel: 'Invoice Date',
      dateValue: invoice.invoiceDate,
      secondaryDateLabel: 'Due Date',
      secondaryDateValue: invoice.dueDate,
      orgName: settings?.organization.companyName ?? 'StockPilot',
      orgSubtitle: settings?.organization.tagline,
      orgGst: settings?.organization.gstNumber,
      partyTitle: 'Billed To',
      partyName: customer?.company ?? invoice.customerId,
      partyDetails: [
        customer?.billingAddress ?? '',
        `${customer?.city ?? ''}, ${customer?.state ?? ''}`,
        customer?.gstNumber ? `GSTIN: ${customer.gstNumber}` : '',
        customer?.email ?? '',
      ],
      columns: ['SKU', 'Item', 'Qty', 'Rate (INR)', 'Disc %', 'Tax %', 'Total'],
      rows: invoice.items.map((l) => [
        l.sku,
        l.itemName,
        l.quantity,
        formatCurrency(l.rate),
        `${l.discountPercent}%`,
        `${l.taxRatePercent}%`,
        formatCurrency(l.lineTotal),
      ]),
      totals: [
        { label: 'Subtotal', value: formatCurrency(invoice.subtotal) },
        { label: 'Discount', value: `-${formatCurrency(invoice.discountTotal)}` },
        { label: 'GST Tax', value: formatCurrency(invoice.taxTotal) },
        { label: 'Invoice Total', value: formatCurrency(invoice.total), bold: true },
        { label: 'Amount Paid', value: formatCurrency(invoice.paidAmount) },
        { label: 'Balance Due', value: formatCurrency(outstanding), bold: true },
      ],
      notes: invoice.notes,
      filename: `${invoice.invoiceNumber}.pdf`,
    })
  }

  return (
    <div className="flex flex-col">
      <PageHeader
        title={invoice.invoiceNumber}
        description={`Customer: ${customer?.company ?? invoice.customerId}${invoice.soNumber ? ` · Ref: ${invoice.soNumber}` : ''}`}
        breadcrumbs={[
          { label: 'Sales' },
          { label: 'Invoices', to: '/sales/invoices' },
          { label: invoice.invoiceNumber },
        ]}
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => navigate('/sales/invoices')}>
              <ArrowLeft className="h-3.5 w-3.5" /> Back
            </Button>
            <Button variant="outline" size="sm" onClick={() => window.print()}>
              <Printer className="h-3.5 w-3.5" /> Print
            </Button>
            <Button variant="outline" size="sm" onClick={handleDownloadPdf}>
              <Download className="h-3.5 w-3.5" /> Download PDF
            </Button>
            {outstanding > 0 && (
              <Button size="sm" onClick={openPay}>
                <CreditCard className="h-3.5 w-3.5" /> Record Payment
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
                Billed To
              </div>
              <div className="mt-1 text-base font-bold">{customer?.company}</div>
              <div className="text-xs text-[var(--text-secondary)]">
                {customer?.name} · {customer?.billingAddress}, {customer?.city}
              </div>
              {customer?.gstNumber && (
                <div className="mt-0.5 font-mono text-xs text-[var(--text-muted)]">
                  GSTIN: {customer.gstNumber}
                </div>
              )}
            </div>
            <div className="text-right space-y-1">
              <StatusBadge status={invoice.status} />
              <div className="text-xs text-[var(--text-secondary)]">
                Invoice Date: <strong>{formatDate(invoice.invoiceDate)}</strong>
              </div>
              <div className="text-xs text-[var(--text-secondary)]">
                Due Date: <strong>{formatDate(invoice.dueDate)}</strong>
              </div>
            </div>
          </div>

          <div className="overflow-x-auto rounded-[6px] border border-[var(--border-default)]">
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--bg-surface-subtle)] text-[11px] font-semibold uppercase text-[var(--text-secondary)]">
                <tr>
                  <th className="px-4 py-2.5">Item &amp; SKU</th>
                  <th className="px-4 py-2.5 text-right">Qty</th>
                  <th className="px-4 py-2.5 text-right">Rate</th>
                  <th className="px-4 py-2.5 text-right">Disc %</th>
                  <th className="px-4 py-2.5 text-right">GST %</th>
                  <th className="px-4 py-2.5 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-default)]">
                {invoice.items.map((l) => (
                  <tr key={l.id}>
                    <td className="px-4 py-2.5">
                      <div className="font-medium">{l.itemName}</div>
                      <div className="font-mono text-[10px] text-[var(--text-muted)]">{l.sku}</div>
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{l.quantity}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{formatCurrency(l.rate)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{l.discountPercent}%</td>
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
              <div className="font-bold text-[var(--text-primary)] mb-1">Terms &amp; Notes</div>
              {invoice.notes || '—'}
            </div>
            <div className="w-full sm:w-64 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-[var(--text-secondary)]">Subtotal</span>
                <span className="tabular-nums">{formatCurrency(invoice.subtotal)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--text-secondary)]">GST Tax</span>
                <span className="tabular-nums">{formatCurrency(invoice.taxTotal)}</span>
              </div>
              <div className="flex justify-between font-bold border-t border-[var(--border-default)] pt-1.5 text-sm">
                <span>Total</span>
                <span className="tabular-nums">{formatCurrency(invoice.total)}</span>
              </div>
              <div className="flex justify-between text-[var(--status-success)]">
                <span>Paid</span>
                <span className="tabular-nums">−{formatCurrency(invoice.paidAmount)}</span>
              </div>
              <div className="flex justify-between border-t border-[var(--border-default)] pt-1.5 text-base font-bold">
                <span>Balance Due</span>
                <span className="tabular-nums text-[var(--brand-orange)]">
                  {formatCurrency(outstanding)}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Payment History */}
        <div className="rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 no-print">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-3">
            Payment History ({payments.length})
          </h3>
          {payments.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">No payments recorded for this invoice yet.</p>
          ) : (
            <table className="w-full text-xs">
              <thead className="border-b border-[var(--border-default)] text-[var(--text-secondary)]">
                <tr>
                  <th className="py-2 text-left">Payment #</th>
                  <th className="py-2 text-left">Date</th>
                  <th className="py-2 text-left">Method</th>
                  <th className="py-2 text-left">Reference</th>
                  <th className="py-2 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-default)]">
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2 font-mono font-semibold">{p.paymentNumber}</td>
                    <td className="py-2">{formatDate(p.paymentDate)}</td>
                    <td className="py-2">{p.method}</td>
                    <td className="py-2 font-mono">{p.reference}</td>
                    <td className="py-2 text-right font-semibold text-[var(--status-success)] tabular-nums">
                      {formatCurrency(p.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      <SideDrawer
        open={payOpen}
        onOpenChange={setPayOpen}
        title={`Record Payment — ${invoice.invoiceNumber}`}
        description={`Outstanding Balance: ${formatCurrency(outstanding)}`}
        footer={
          <>
            <Button variant="outline" onClick={() => setPayOpen(false)}>Cancel</Button>
            <Button type="submit" form="inv-pay-form">Record Payment</Button>
          </>
        }
      >
        <form id="inv-pay-form" onSubmit={handlePay} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <FormField label="Amount (₹)" required>
              <Input
                type="number"
                step="0.01"
                min={0.01}
                max={outstanding}
                value={payAmount}
                onChange={(e) => setPayAmount(Number(e.target.value))}
              />
            </FormField>
            <FormField label="Payment Date" required>
              <Input type="date" value={payDate} onChange={(e) => setPayDate(e.target.value)} />
            </FormField>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <FormField label="Method">
              <SelectInput value={payMethod} onChange={(e) => setPayMethod(e.target.value)}>
                {(settings?.paymentMethods ?? ['NEFT / RTGS', 'UPI']).map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </SelectInput>
            </FormField>
            <FormField label="Reference #">
              <Input value={payRef} onChange={(e) => setPayRef(e.target.value)} />
            </FormField>
          </div>
          <FormField label="Notes">
            <Textarea value={payNotes} onChange={(e) => setPayNotes(e.target.value)} />
          </FormField>
        </form>
      </SideDrawer>
    </div>
  )
}
