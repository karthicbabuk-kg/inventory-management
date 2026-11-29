import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '@/database/db'
import { formatCurrency, formatDate } from '@/utils/format'
import { PageHeader } from '@/components/ui/PageHeader'
import { DataTable } from '@/components/ui/DataTable'

export function VendorPaymentsPage() {
  const data = useLiveQuery(async () => {
    const [payments, vendors] = await Promise.all([
      db.vendorPayments.toArray(),
      db.vendors.toArray(),
    ])
    return {
      payments: payments.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      vendors,
    }
  }, [])

  const vendorMap = new Map((data?.vendors ?? []).map((v) => [v.id, v.company]))

  return (
    <div className="flex flex-col">
      <PageHeader
        title="Vendor Payments"
        description="Complete disbursement ledger for vendor bills and partial settlements."
        breadcrumbs={[{ label: 'Purchases' }, { label: 'Vendor Payments' }]}
      />
      <div className="p-4 sm:p-6">
        <DataTable
          data={data?.payments ?? []}
          getRowId={(r) => r.id}
          searchPlaceholder="Search payment #, bill #, UTR reference..."
          columns={[
            {
              accessorKey: 'paymentNumber',
              header: 'Payment #',
              cell: ({ row }) => (
                <span className="font-mono text-xs font-bold text-[var(--brand-orange)]">
                  {row.original.paymentNumber}
                </span>
              ),
            },
            {
              accessorKey: 'paymentDate',
              header: 'Date',
              cell: ({ row }) => <span className="text-xs">{formatDate(row.original.paymentDate)}</span>,
            },
            {
              accessorKey: 'vendorId',
              header: 'Vendor',
              cell: ({ row }) => (
                <span className="text-xs font-medium">
                  {vendorMap.get(row.original.vendorId) ?? row.original.vendorId}
                </span>
              ),
            },
            {
              accessorKey: 'billNumber',
              header: 'Bill #',
              cell: ({ row }) => <span className="font-mono text-xs">{row.original.billNumber}</span>,
            },
            {
              accessorKey: 'method',
              header: 'Method',
              cell: ({ row }) => <span className="text-xs">{row.original.method}</span>,
            },
            {
              accessorKey: 'reference',
              header: 'Reference',
              cell: ({ row }) => <span className="font-mono text-xs">{row.original.reference}</span>,
            },
            {
              accessorKey: 'amount',
              header: 'Amount Paid',
              cell: ({ row }) => (
                <span className="font-semibold tabular-nums text-xs text-[var(--status-success)]">
                  {formatCurrency(row.original.amount)}
                </span>
              ),
            },
          ]}
        />
      </div>
    </div>
  )
}
