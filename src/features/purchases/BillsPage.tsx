import * as React from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { CreditCard, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { db } from '@/database/db'
import type { Bill, DocumentLineItem } from '@/types'
import { createBill, recordVendorPayment } from '@/services/purchaseService'
import { calculateLineTotals, formatCurrency, formatDate, todayISO } from '@/utils/format'
import { PageHeader } from '@/components/ui/PageHeader'
import { Button } from '@/components/ui/Button'
import { DataTable } from '@/components/ui/DataTable'
import { FormField, Input, SelectInput, Textarea } from '@/components/ui/Input'
import { SideDrawer } from '@/components/ui/SideDrawer'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { DocumentLinesEditor } from '@/components/shared/DocumentLinesEditor'

export function BillsPage() {
  const data = useLiveQuery(async () => {
    const [bills, vendors, pos, receives, items, settings, payments] = await Promise.all([
      db.bills.toArray(),
      db.vendors.toArray(),
      db.purchaseOrders.toArray(),
      db.purchaseReceives.toArray(),
      db.items.toArray(),
      db.settings.get('default'),
      db.vendorPayments.toArray(),
    ])
    return {
      bills: bills.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      vendors,
      pos,
      receives,
      items,
      settings,
      payments,
    }
  }, [])

  const [statusFilter, setStatusFilter] = React.useState('all')
  const [billDrawerOpen, setBillDrawerOpen] = React.useState(false)
  const [payBill, setPayBill] = React.useState<Bill | null>(null)

  const [vendorId, setVendorId] = React.useState('')
  const [sourcePoId, setSourcePoId] = React.useState('')
  const [billDate, setBillDate] = React.useState(todayISO())
  const [dueDate, setDueDate] = React.useState(todayISO())
  const [notes, setNotes] = React.useState('')
  const [lines, setLines] = React.useState<DocumentLineItem[]>([])

  const [payAmount, setPayAmount] = React.useState(0)
  const [payDate, setPayDate] = React.useState(todayISO())
  const [payMethod, setPayMethod] = React.useState('NEFT / RTGS')
  const [payRef, setPayRef] = React.useState('')
  const [payNotes, setPayNotes] = React.useState('')

  const vendorMap = new Map((data?.vendors ?? []).map((v) => [v.id, v]))

  const openNewBill = () => {
    const firstVen = data?.vendors[0]?.id ?? ''
    setVendorId(firstVen)
    setSourcePoId('')
    setBillDate(todayISO())
    const d = new Date()
    d.setDate(d.getDate() + 30)
    setDueDate(d.toISOString().slice(0, 10))
    setNotes('')
    const firstItem = data?.items[0]
    if (firstItem) {
      const calc = calculateLineTotals(1, firstItem.purchasePrice, 0, firstItem.taxRatePercent)
      setLines([
        {
          id: `bline_${Date.now()}`,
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
    }
    setBillDrawerOpen(true)
  }

  const handlePickPo = (poId: string) => {
    setSourcePoId(poId)
    const po = data?.pos.find((p) => p.id === poId)
    if (!po) return
    setVendorId(po.vendorId)
    setLines(po.items)
  }

  const handleSaveBill = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      const po = data?.pos.find((p) => p.id === sourcePoId)
      const created = await createBill({
        vendorId,
        poId: po?.id,
        poNumber: po?.poNumber,
        billDate,
        dueDate,
        items: lines,
        notes,
      })
      toast.success(`Created Vendor Bill ${created.billNumber}`)
      setBillDrawerOpen(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to create bill')
    }
  }

  const openPaymentDrawer = (bill: Bill) => {
    setPayBill(bill)
    setPayAmount(Number((bill.total - bill.paidAmount).toFixed(2)))
    setPayDate(todayISO())
    setPayMethod(data?.settings?.paymentMethods[0] ?? 'NEFT / RTGS')
    setPayRef(`UTR${Math.floor(100000 + Math.random() * 899999)}`)
    setPayNotes('')
  }

  const handlePaySubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!payBill) return
    try {
      const p = await recordVendorPayment({
        billId: payBill.id,
        amount: payAmount,
        paymentDate: payDate,
        method: payMethod,
        reference: payRef,
        notes: payNotes,
      })
      toast.success(`Recorded payment ${p.paymentNumber}`)
      setPayBill(null)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Payment failed')
    }
  }

  const filtered = (data?.bills ?? []).filter((b) => statusFilter === 'all' || b.status === statusFilter)

  return (
    <div className="flex flex-col">
      <PageHeader
        title="Vendor Bills"
        description="Track supplier tax bills, due dates, partial settlements, and payment history."
        breadcrumbs={[{ label: 'Purchases' }, { label: 'Bills' }]}
        actions={
          <Button size="sm" onClick={openNewBill}>
            <Plus className="h-4 w-4" /> Create Bill
          </Button>
        }
      />

      <div className="p-4 sm:p-6">
        <DataTable
          data={filtered}
          getRowId={(r) => r.id}
          searchPlaceholder="Search bill number, PO, vendor..."
          toolbarExtras={
            <SelectInput
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-9 w-40 text-xs"
            >
              <option value="all">All Statuses</option>
              <option value="Unpaid">Unpaid</option>
              <option value="Partially Paid">Partially Paid</option>
              <option value="Paid">Paid</option>
              <option value="Overdue">Overdue</option>
            </SelectInput>
          }
          columns={[
            {
              accessorKey: 'billNumber',
              header: 'Bill #',
              cell: ({ row }) => (
                <div>
                  <div className="font-mono text-xs font-bold text-[var(--brand-orange)]">
                    {row.original.billNumber}
                  </div>
                  {row.original.poNumber && (
                    <div className="font-mono text-[10px] text-[var(--text-muted)]">
                      PO: {row.original.poNumber}
                    </div>
                  )}
                </div>
              ),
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
              accessorKey: 'billDate',
              header: 'Bill Date',
              cell: ({ row }) => <span className="text-xs">{formatDate(row.original.billDate)}</span>,
            },
            {
              accessorKey: 'dueDate',
              header: 'Due Date',
              cell: ({ row }) => <span className="text-xs">{formatDate(row.original.dueDate)}</span>,
            },
            {
              accessorKey: 'total',
              header: 'Amount',
              cell: ({ row }) => (
                <span className="font-semibold tabular-nums text-xs">{formatCurrency(row.original.total)}</span>
              ),
            },
            {
              id: 'balance',
              header: 'Balance Due',
              cell: ({ row }) => {
                const due = Math.max(0, row.original.total - row.original.paidAmount)
                return <span className="font-semibold tabular-nums text-xs">{formatCurrency(due)}</span>
              },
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
              cell: ({ row }) =>
                row.original.status !== 'Paid' ? (
                  <div className="text-right">
                    <Button size="sm" variant="outline" onClick={() => openPaymentDrawer(row.original)}>
                      <CreditCard className="h-3.5 w-3.5 text-[var(--brand-orange)]" />
                      Pay
                    </Button>
                  </div>
                ) : null,
            },
          ]}
        />
      </div>

      {/* Create Bill Drawer */}
      <SideDrawer
        open={billDrawerOpen}
        onOpenChange={setBillDrawerOpen}
        title="Create Vendor Bill"
        widthClass="max-w-3xl"
        footer={
          <>
            <Button variant="outline" onClick={() => setBillDrawerOpen(false)}>Cancel</Button>
            <Button type="submit" form="bill-form">Save Bill</Button>
          </>
        }
      >
        <form id="bill-form" onSubmit={handleSaveBill} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField label="Link Purchase Order (Optional)">
              <SelectInput value={sourcePoId} onChange={(e) => handlePickPo(e.target.value)}>
                <option value="">— Standalone Bill —</option>
                {(data?.pos ?? []).map((po) => (
                  <option key={po.id} value={po.id}>
                    {po.poNumber} ({formatCurrency(po.total)})
                  </option>
                ))}
              </SelectInput>
            </FormField>
            <FormField label="Vendor" required>
              <SelectInput value={vendorId} onChange={(e) => setVendorId(e.target.value)}>
                {(data?.vendors ?? []).map((v) => (
                  <option key={v.id} value={v.id}>{v.company}</option>
                ))}
              </SelectInput>
            </FormField>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <FormField label="Bill Date" required>
              <Input type="date" value={billDate} onChange={(e) => setBillDate(e.target.value)} />
            </FormField>
            <FormField label="Due Date" required>
              <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            </FormField>
          </div>

          <DocumentLinesEditor lines={lines} items={data?.items ?? []} mode="purchase" onChange={setLines} />

          <FormField label="Notes">
            <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} />
          </FormField>
        </form>
      </SideDrawer>

      {/* Record Vendor Payment Drawer */}
      <SideDrawer
        open={!!payBill}
        onOpenChange={(o) => !o && setPayBill(null)}
        title={`Pay ${payBill?.billNumber ?? ''}`}
        description={
          payBill
            ? `Outstanding: ${formatCurrency(payBill.total - payBill.paidAmount)}`
            : ''
        }
        footer={
          <>
            <Button variant="outline" onClick={() => setPayBill(null)}>Cancel</Button>
            <Button type="submit" form="vpay-form">Record Payment</Button>
          </>
        }
      >
        {payBill && (
          <form id="vpay-form" onSubmit={handlePaySubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <FormField label="Payment Amount (₹)" required>
                <Input
                  type="number"
                  step="0.01"
                  min={0.01}
                  max={Number((payBill.total - payBill.paidAmount).toFixed(2))}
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
                  {(data?.settings?.paymentMethods ?? ['NEFT / RTGS', 'UPI', 'Bank Transfer']).map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </SelectInput>
              </FormField>
              <FormField label="Reference / UTR">
                <Input value={payRef} onChange={(e) => setPayRef(e.target.value)} />
              </FormField>
            </div>
            <FormField label="Notes">
              <Textarea value={payNotes} onChange={(e) => setPayNotes(e.target.value)} />
            </FormField>
            <div className="pt-2">
              <div className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-2">
                Previous Payments for {payBill.billNumber}
              </div>
              {(data?.payments ?? []).filter((p) => p.billId === payBill.id).length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">No previous payments recorded.</p>
              ) : (
                <ul className="space-y-1 text-xs">
                  {(data?.payments ?? [])
                    .filter((p) => p.billId === payBill.id)
                    .map((p) => (
                      <li key={p.id} className="flex justify-between border-b border-[var(--border-default)] py-1">
                        <span>{p.paymentNumber} ({formatDate(p.paymentDate)})</span>
                        <span className="font-semibold tabular-nums">{formatCurrency(p.amount)}</span>
                      </li>
                    ))}
                </ul>
              )}
            </div>
          </form>
        )}
      </SideDrawer>
    </div>
  )
}
