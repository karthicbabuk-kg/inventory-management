import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate } from 'react-router-dom'
import { db } from '@/database/db'
import { formatCurrency, formatDate } from '@/utils/format'
import { PageHeader } from '@/components/ui/PageHeader'
import { DataTable } from '@/components/ui/DataTable'

export function CustomerPaymentsPage() {
  const navigate = useNavigate()
  const data = useLiveQuery(async () => {
    const [payments, customers] = await Promise.all([
      db.customerPayments.toArray(),
      db.customers.toArray(),
    ])
    return {
      payments: payments.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      customers,
    }
  }, [])

  const cusMap = new Map((data?.customers ?? []).map((c) => [c.id, c.company]))

  return (
    <div className="flex flex-col">
      <PageHeader
        title="Customer Payments"
        description="Ledger of customer invoice receipts. Payments update receivables without changing inventory stock."
        breadcrumbs={[{ label: 'Sales' }, { label: 'Customer Payments' }]}
      />
      <div className="p-4 sm:p-6">
        <DataTable
          data={data?.payments ?? []}
          getRowId={(r) => r.id}
          onRowClick={(p) => navigate(`/sales/invoices/${p.invoiceId}`)}
          searchPlaceholder="Search payment #, invoice #, customer, reference..."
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
              accessorKey: 'customerId',
              header: 'Customer',
              cell: ({ row }) => (
                <span className="text-xs font-medium">
                  {cusMap.get(row.original.customerId) ?? row.original.customerId}
                </span>
              ),
            },
            {
              accessorKey: 'invoiceNumber',
              header: 'Invoice #',
              cell: ({ row }) => <span className="font-mono text-xs">{row.original.invoiceNumber}</span>,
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
              header: 'Amount Received',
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
