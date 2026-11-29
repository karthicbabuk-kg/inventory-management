import * as React from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { CreditCard, Eye, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { db } from '@/database/db'
import type { DocumentLineItem, Invoice } from '@/types'
import { createInvoice, recordCustomerPayment } from '@/services/salesService'
import { calculateLineTotals, formatCurrency, formatDate, todayISO } from '@/utils/format'
import { PageHeader } from '@/components/ui/PageHeader'
import { Button } from '@/components/ui/Button'
import { DataTable, type ColumnDef } from '@/components/ui/DataTable'
import { FormField, Input, SelectInput, Textarea } from '@/components/ui/Input'
import { SideDrawer } from '@/components/ui/SideDrawer'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { DocumentLinesEditor } from '@/components/shared/DocumentLinesEditor'

export function InvoicesPage() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const [statusFilter, setStatusFilter] = React.useState('all')
  const [drawerOpen, setDrawerOpen] = React.useState(false)
  const [payInv, setPayInv] = React.useState<Invoice | null>(null)

  const data = useLiveQuery(async () => {
    const [invoices, customers, sos, items, settings] = await Promise.all([
      db.invoices.toArray(),
      db.customers.toArray(),
      db.salesOrders.toArray(),
      db.items.toArray(),
      db.settings.get('default'),
    ])
    return {
      invoices: invoices.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      customers,
      sos,
      items,
      settings,
    }
  }, [])

  const [sourceSoId, setSourceSoId] = React.useState('')
  const [customerId, setCustomerId] = React.useState('')
  const [invoiceDate, setInvoiceDate] = React.useState(todayISO())
  const [dueDate, setDueDate] = React.useState(todayISO())
  const [notes, setNotes] = React.useState('')
  const [lines, setLines] = React.useState<DocumentLineItem[]>([])

  const [payAmount, setPayAmount] = React.useState(0)
  const [payDate, setPayDate] = React.useState(todayISO())
  const [payMethod, setPayMethod] = React.useState('NEFT / RTGS')
  const [payRef, setPayRef] = React.useState('')
  const [payNotes, setPayNotes] = React.useState('')

  const openNew = () => {
    setSourceSoId('')
    setCustomerId(data?.customers[0]?.id ?? '')
    setInvoiceDate(todayISO())
    const d = new Date()
    d.setDate(d.getDate() + 30)
    setDueDate(d.toISOString().slice(0, 10))
    setNotes('')
    const first = data?.items.find((i) => i.status === 'active')
    if (first) {
      const calc = calculateLineTotals(1, first.sellingPrice, 0, first.taxRatePercent)
      setLines([
        {
          id: `iline_${Date.now()}`,
          itemId: first.id,
          itemName: first.name,
          sku: first.sku,
          quantity: 1,
          rate: first.sellingPrice,
          discountPercent: 0,
          taxRatePercent: first.taxRatePercent,
          lineTotal: calc.lineTotal,
        },
      ])
    }
    setDrawerOpen(true)
  }

  React.useEffect(() => {
    if (searchParams.get('new') === '1' && data) {
      openNew()
      searchParams.delete('new')
      setSearchParams(searchParams, { replace: true })
    }
  }, [searchParams, data])

  const handlePickSo = (soId: string) => {
    setSourceSoId(soId)
    const so = data?.sos.find((s) => s.id === soId)
    if (!so) return
    setCustomerId(so.customerId)
    setLines(so.items)
  }

  const handleCreate = async (status: Invoice['status']) => {
    try {
      const so = data?.sos.find((s) => s.id === sourceSoId)
      const inv = await createInvoice({
        soId: so?.id,
        soNumber: so?.soNumber,
        customerId,
        invoiceDate,
        dueDate,
        items: lines,
        notes,
        status,
      })
      toast.success(`Created Invoice ${inv.invoiceNumber}`)
      setDrawerOpen(false)
      navigate(`/sales/invoices/${inv.id}`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to create invoice')
    }
  }

  const openPay = (inv: Invoice) => {
    setPayInv(inv)
    setPayAmount(Number((inv.total - inv.paidAmount).toFixed(2)))
    setPayDate(todayISO())
    setPayMethod(data?.settings?.paymentMethods[0] ?? 'NEFT / RTGS')
    setPayRef(`IMPS${Math.floor(100000 + Math.random() * 899999)}`)
    setPayNotes('')
  }

  const handlePaySubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!payInv) return
    try {
      const payment = await recordCustomerPayment({
        invoiceId: payInv.id,
        amount: payAmount,
        paymentDate: payDate,
        method: payMethod,
        reference: payRef,
        notes: payNotes,
      })
      toast.success(`Recorded payment ${payment.paymentNumber} (stock unchanged)`)
      setPayInv(null)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Payment failed')
    }
  }

  const cusMap = new Map((data?.customers ?? []).map((c) => [c.id, c.company]))
  const filtered = (data?.invoices ?? []).filter(
    (inv) => statusFilter === 'all' || inv.status === statusFilter
  )

  const columns: ColumnDef<Invoice, unknown>[] = [
    {
      accessorKey: 'invoiceNumber',
      header: 'Invoice #',
      cell: ({ row }) => (
        <div>
          <div className="font-mono text-xs font-bold text-[var(--brand-orange)]">
            {row.original.invoiceNumber}
          </div>
          {row.original.soNumber && (
            <div className="font-mono text-[10px] text-[var(--text-muted)]">
              SO: {row.original.soNumber}
            </div>
          )}
        </div>
      ),
    },
    {
      accessorKey: 'customerId',
      header: 'Customer',
      cell: ({ row }) => (
        <span className="text-xs font-medium">
          {cusMap.get(row.original.customerId) ?? row.original.customerId}
        </span>
      ),
    },
    {
      accessorKey: 'invoiceDate',
      header: 'Invoice Date',
      cell: ({ row }) => <span className="text-xs">{formatDate(row.original.invoiceDate)}</span>,
    },
    {
      accessorKey: 'dueDate',
      header: 'Due Date',
      cell: ({ row }) => <span className="text-xs">{formatDate(row.original.dueDate)}</span>,
    },
    {
      accessorKey: 'total',
      header: 'Total',
      cell: ({ row }) => (
        <span className="font-semibold tabular-nums text-xs">{formatCurrency(row.original.total)}</span>
      ),
    },
    {
      id: 'balance',
      header: 'Balance Due',
      cell: ({ row }) => (
        <span className="font-semibold tabular-nums text-xs">
          {formatCurrency(Math.max(0, row.original.total - row.original.paidAmount))}
        </span>
      ),
    },
    {
      accessorKey: 'status',
      header: 'Status',
      cell: ({ row }) => <StatusBadge status={row.original.status} />,
    },
    {
      id: 'actions',
      header: '',
      enableSorting: false,
      cell: ({ row }) => (
        <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            title="View Invoice"
            onClick={() => navigate(`/sales/invoices/${row.original.id}`)}
            className="rounded p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] cursor-pointer"
          >
            <Eye className="h-3.5 w-3.5" />
          </button>
          {row.original.status !== 'Paid' && (
            <Button size="sm" variant="outline" onClick={() => openPay(row.original)}>
              <CreditCard className="h-3.5 w-3.5 text-[var(--brand-orange)]" />
              Pay
            </Button>
          )}
        </div>
      ),
    },
  ]

  return (
    <div className="flex flex-col">
      <PageHeader
        title="Invoices"
        description="Issue GST tax invoices, download PDFs, and record full or partial customer payments."
        breadcrumbs={[{ label: 'Sales' }, { label: 'Invoices' }]}
        actions={
          <Button size="sm" onClick={openNew}>
            <Plus className="h-4 w-4" /> New Invoice
          </Button>
        }
      />

      <div className="p-4 sm:p-6">
        <DataTable
          data={filtered}
          columns={columns}
          getRowId={(r) => r.id}
          onRowClick={(inv) => navigate(`/sales/invoices/${inv.id}`)}
          searchPlaceholder="Search invoice #, SO #, customer..."
          toolbarExtras={
            <SelectInput
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-9 w-40 text-xs"
            >
              <option value="all">All Statuses</option>
              <option value="Draft">Draft</option>
              <option value="Sent">Sent</option>
              <option value="Partially Paid">Partially Paid</option>
              <option value="Paid">Paid</option>
              <option value="Overdue">Overdue</option>
            </SelectInput>
          }
        />
      </div>

      {/* Create Invoice Drawer */}
      <SideDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        title="Create Customer Invoice"
        widthClass="max-w-3xl"
        footer={
          <>
            <Button variant="outline" onClick={() => setDrawerOpen(false)}>Cancel</Button>
            <Button variant="outline" onClick={() => handleCreate('Draft')}>Save Draft</Button>
            <Button onClick={() => handleCreate('Sent')}>Create &amp; Mark Sent</Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField label="From Sales Order (Optional)">
              <SelectInput value={sourceSoId} onChange={(e) => handlePickSo(e.target.value)}>
                <option value="">— Standalone Invoice —</option>
                {(data?.sos ?? []).map((s) => (
                  <option key={s.id} value={s.id}>{s.soNumber} ({formatCurrency(s.total)})</option>
                ))}
              </SelectInput>
            </FormField>
            <FormField label="Customer" required>
              <SelectInput value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
                {(data?.customers ?? []).map((c) => (
                  <option key={c.id} value={c.id}>{c.company}</option>
                ))}
              </SelectInput>
            </FormField>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <FormField label="Invoice Date" required>
              <Input type="date" value={invoiceDate} onChange={(e) => setInvoiceDate(e.target.value)} />
            </FormField>
            <FormField label="Due Date" required>
              <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            </FormField>
          </div>
          <DocumentLinesEditor lines={lines} items={data?.items ?? []} mode="sales" onChange={setLines} />
          <FormField label="Invoice Notes">
            <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} />
          </FormField>
        </div>
      </SideDrawer>

      {/* Quick Payment Drawer */}
      <SideDrawer
        open={!!payInv}
        onOpenChange={(o) => !o && setPayInv(null)}
        title={`Record Payment — ${payInv?.invoiceNumber ?? ''}`}
        description={
          payInv ? `Outstanding balance: ${formatCurrency(payInv.total - payInv.paidAmount)}` : ''
        }
        footer={
          <>
            <Button variant="outline" onClick={() => setPayInv(null)}>Cancel</Button>
            <Button type="submit" form="cpay-form">Save Payment</Button>
          </>
        }
      >
        {payInv && (
          <form id="cpay-form" onSubmit={handlePaySubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <FormField label="Amount Received (₹)" required>
                <Input
                  type="number"
                  step="0.01"
                  min={0.01}
                  max={Number((payInv.total - payInv.paidAmount).toFixed(2))}
                  value={payAmount}
                  onChange={(e) => setPayAmount(Number(e.target.value))}
                />
              </FormField>
              <FormField label="Payment Date" required>
                <Input type="date" value={payDate} onChange={(e) => setPayDate(e.target.value)} />
              </FormField>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <FormField label="Payment Method">
                <SelectInput value={payMethod} onChange={(e) => setPayMethod(e.target.value)}>
                  {(data?.settings?.paymentMethods ?? ['NEFT / RTGS', 'UPI']).map((m) => (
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
        )}
      </SideDrawer>
    </div>
  )
}
