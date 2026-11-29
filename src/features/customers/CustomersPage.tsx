import * as React from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Edit3, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { db } from '@/database/db'
import type { Customer, EntityStatus } from '@/types'
import { formatCurrency, generateId } from '@/utils/format'
import { PageHeader } from '@/components/ui/PageHeader'
import { Button } from '@/components/ui/Button'
import { DataTable } from '@/components/ui/DataTable'
import { FormField, Input, SelectInput, Textarea } from '@/components/ui/Input'
import { SideDrawer } from '@/components/ui/SideDrawer'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'

export function CustomersPage() {
  const customers = useLiveQuery(() => db.customers.toArray(), []) ?? []
  const invoices = useLiveQuery(() => db.invoices.toArray(), []) ?? []

  const [statusFilter, setStatusFilter] = React.useState('all')
  const [drawerOpen, setDrawerOpen] = React.useState(false)
  const [editing, setEditing] = React.useState<Customer | null>(null)
  const [deleteTarget, setDeleteTarget] = React.useState<Customer | null>(null)

  const [form, setForm] = React.useState({
    name: '',
    company: '',
    email: '',
    phone: '',
    billingAddress: '',
    shippingAddress: '',
    city: '',
    state: 'Tamil Nadu',
    gstNumber: '',
    paymentTerms: 'Net 30',
    openingBalance: 0,
    status: 'active' as EntityStatus,
  })

  const openForm = (c?: Customer) => {
    setEditing(c ?? null)
    setForm({
      name: c?.name ?? '',
      company: c?.company ?? '',
      email: c?.email ?? '',
      phone: c?.phone ?? '',
      billingAddress: c?.billingAddress ?? '',
      shippingAddress: c?.shippingAddress ?? '',
      city: c?.city ?? '',
      state: c?.state ?? 'Tamil Nadu',
      gstNumber: c?.gstNumber ?? '',
      paymentTerms: c?.paymentTerms ?? 'Net 30',
      openingBalance: c?.openingBalance ?? 0,
      status: c?.status ?? 'active',
    })
    setDrawerOpen(true)
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.name.trim() || !form.company.trim()) {
      toast.error('Customer name and company are required.')
      return
    }
    const rec: Customer = {
      id: editing?.id ?? generateId('cus'),
      ...form,
      name: form.name.trim(),
      company: form.company.trim(),
      gstNumber: form.gstNumber.trim().toUpperCase(),
      openingBalance: Number(form.openingBalance) || 0,
      createdAt: editing?.createdAt ?? new Date().toISOString(),
    }
    await db.customers.put(rec)
    toast.success(editing ? `Updated ${rec.company}` : `Added customer ${rec.company}`)
    setDrawerOpen(false)
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    await db.customers.delete(deleteTarget.id)
    toast.success(`Deleted ${deleteTarget.company}`)
    setDeleteTarget(null)
  }

  const getReceivable = (customerId: string, opening: number) => {
    const unpaid = invoices
      .filter((inv) => inv.customerId === customerId)
      .reduce((s, inv) => s + Math.max(0, inv.total - inv.paidAmount), 0)
    return opening + unpaid
  }

  const filtered = customers.filter((c) => statusFilter === 'all' || c.status === statusFilter)

  return (
    <div className="flex flex-col">
      <PageHeader
        title="Customers"
        description="Manage B2B buyers, billing/shipping addresses, GSTINs, and receivables."
        breadcrumbs={[{ label: 'Sales' }, { label: 'Customers' }]}
        actions={
          <Button size="sm" onClick={() => openForm()}>
            <Plus className="h-4 w-4" /> New Customer
          </Button>
        }
      />

      <div className="p-4 sm:p-6">
        <DataTable
          data={filtered}
          getRowId={(r) => r.id}
          searchPlaceholder="Search customer name, company, GSTIN, city..."
          toolbarExtras={
            <SelectInput
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-9 w-36 text-xs"
            >
              <option value="all">All Status</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </SelectInput>
          }
          columns={[
            {
              accessorKey: 'company',
              header: 'Company / Contact',
              cell: ({ row }) => (
                <div>
                  <div className="font-semibold text-[var(--text-primary)]">{row.original.company}</div>
                  <div className="text-xs text-[var(--text-secondary)]">
                    {row.original.name} · {row.original.city}
                  </div>
                </div>
              ),
            },
            {
              accessorKey: 'email',
              header: 'Contact Info',
              cell: ({ row }) => (
                <div className="text-xs">
                  <div>{row.original.email}</div>
                  <div className="text-[var(--text-muted)]">{row.original.phone}</div>
                </div>
              ),
            },
            {
              accessorKey: 'gstNumber',
              header: 'GSTIN',
              cell: ({ row }) => (
                <span className="font-mono text-xs">{row.original.gstNumber || '—'}</span>
              ),
            },
            {
              accessorKey: 'paymentTerms',
              header: 'Terms',
              cell: ({ row }) => <span className="text-xs">{row.original.paymentTerms}</span>,
            },
            {
              id: 'receivable',
              header: 'Receivable',
              cell: ({ row }) => (
                <span className="font-semibold tabular-nums text-xs">
                  {formatCurrency(getReceivable(row.original.id, row.original.openingBalance))}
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
                <div className="flex justify-end gap-1">
                  <button
                    type="button"
                    onClick={() => openForm(row.original)}
                    className="rounded p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--brand-orange)] cursor-pointer"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(row.original)}
                    className="rounded p-1.5 text-[var(--text-secondary)] hover:bg-[var(--status-danger-bg)] hover:text-[var(--status-danger)] cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ),
            },
          ]}
        />
      </div>

      <SideDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        title={editing ? `Edit ${editing.company}` : 'New Customer'}
        widthClass="max-w-xl"
        footer={
          <>
            <Button variant="outline" onClick={() => setDrawerOpen(false)}>Cancel</Button>
            <Button type="submit" form="cus-form">Save Customer</Button>
          </>
        }
      >
        <form id="cus-form" onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <FormField label="Company Name" required>
              <Input value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} />
            </FormField>
            <FormField label="Contact Person" required>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </FormField>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <FormField label="Email">
              <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </FormField>
            <FormField label="Phone">
              <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </FormField>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <FormField label="Billing Address">
              <Textarea value={form.billingAddress} onChange={(e) => setForm({ ...form, billingAddress: e.target.value })} />
            </FormField>
            <FormField label="Shipping Address">
              <Textarea value={form.shippingAddress} onChange={(e) => setForm({ ...form, shippingAddress: e.target.value })} />
            </FormField>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <FormField label="City">
              <Input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
            </FormField>
            <FormField label="State">
              <Input value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} />
            </FormField>
            <FormField label="GST Number">
              <Input value={form.gstNumber} onChange={(e) => setForm({ ...form, gstNumber: e.target.value })} className="font-mono uppercase" />
            </FormField>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <FormField label="Payment Terms">
              <SelectInput value={form.paymentTerms} onChange={(e) => setForm({ ...form, paymentTerms: e.target.value })}>
                <option value="Due on Receipt">Due on Receipt</option>
                <option value="Net 15">Net 15</option>
                <option value="Net 30">Net 30</option>
                <option value="Net 45">Net 45</option>
              </SelectInput>
            </FormField>
            <FormField label="Opening Balance (₹)">
              <Input type="number" step="0.01" value={form.openingBalance} onChange={(e) => setForm({ ...form, openingBalance: Number(e.target.value) })} />
            </FormField>
            <FormField label="Status">
              <SelectInput value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as EntityStatus })}>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </SelectInput>
            </FormField>
          </div>
        </form>
      </SideDrawer>

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title={`Delete Customer "${deleteTarget?.company}"?`}
        description="Removes the customer record. Historical sales orders and invoices remain preserved."
        confirmLabel="Delete"
        onConfirm={handleDelete}
      />
    </div>
  )
}
