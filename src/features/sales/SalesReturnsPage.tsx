import * as React from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { db } from '@/database/db'
import type { SalesReturnLine } from '@/types'
import { createAndConfirmSalesReturn } from '@/services/returnsService'
import { formatDate, todayISO } from '@/utils/format'
import { PageHeader } from '@/components/ui/PageHeader'
import { Button } from '@/components/ui/Button'
import { FormField, Input, SelectInput, Textarea } from '@/components/ui/Input'
import { SideDrawer } from '@/components/ui/SideDrawer'
import { StatusBadge } from '@/components/ui/StatusBadge'

export function SalesReturnsPage() {
  const data = useLiveQuery(async () => {
    const [returns, customers, invoices, sos, warehouses, items] = await Promise.all([
      db.salesReturns.toArray(),
      db.customers.toArray(),
      db.invoices.toArray(),
      db.salesOrders.toArray(),
      db.warehouses.toArray(),
      db.items.toArray(),
    ])
    return {
      returns: returns.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      customers,
      invoices,
      sos,
      warehouses,
      items: items.filter((i) => i.trackInventory),
    }
  }, [])

  const [drawerOpen, setDrawerOpen] = React.useState(false)
  const [customerId, setCustomerId] = React.useState('')
  const [refNumber, setRefNumber] = React.useState('')
  const [warehouseId, setWarehouseId] = React.useState('wh_main')
  const [returnDate, setReturnDate] = React.useState(todayISO())
  const [reason, setReason] = React.useState('Customer over-ordered / RMA')
  const [notes, setNotes] = React.useState('')
  const [lines, setLines] = React.useState<SalesReturnLine[]>([])

  const cusMap = new Map((data?.customers ?? []).map((c) => [c.id, c.company]))
  const whMap = new Map((data?.warehouses ?? []).map((w) => [w.id, w.name]))

  const openNew = () => {
    setCustomerId(data?.customers[0]?.id ?? '')
    setRefNumber('')
    setWarehouseId(data?.warehouses.find((w) => w.status === 'active')?.id ?? 'wh_main')
    setReturnDate(todayISO())
    setReason('Customer over-ordered / RMA')
    setNotes('')
    const first = data?.items[0]
    setLines(
      first
        ? [
            {
              itemId: first.id,
              itemName: first.name,
              sku: first.sku,
              quantity: 1,
              condition: 'restockable',
              unitPrice: first.sellingPrice,
              approved: true,
            },
          ]
        : []
    )
    setDrawerOpen(true)
  }

  const pickInvoice = (invId: string) => {
    const inv = data?.invoices.find((i) => i.id === invId)
    if (!inv) return
    setCustomerId(inv.customerId)
    setRefNumber(inv.invoiceNumber)
    setLines(
      inv.items.map((l) => ({
        itemId: l.itemId,
        itemName: l.itemName,
        sku: l.sku,
        quantity: 1,
        condition: 'restockable',
        unitPrice: l.rate,
        approved: true,
      }))
    )
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      const sr = await createAndConfirmSalesReturn({
        customerId,
        referenceNumber: refNumber || 'DIRECT-SR',
        warehouseId,
        returnDate,
        reason,
        notes,
        items: lines,
      })
      toast.success(
        `Confirmed Sales Return ${sr.returnNumber} — approved restockable items added to inventory`
      )
      setDrawerOpen(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Sales return failed')
    }
  }

  return (
    <div className="flex flex-col">
      <PageHeader
        title="Sales Returns"
        description="Inspect returned customer goods. Only approved restockable items increase physical warehouse stock."
        breadcrumbs={[{ label: 'Sales' }, { label: 'Sales Returns' }]}
        actions={
          <Button size="sm" onClick={openNew}>
            <Plus className="h-4 w-4" /> New Sales Return
          </Button>
        }
      />

      <div className="p-4 sm:p-6">
        <div className="overflow-hidden rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)]">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[var(--border-default)] bg-[var(--bg-surface-subtle)] text-[11px] font-semibold uppercase text-[var(--text-secondary)]">
              <tr>
                <th className="px-4 py-2.5">Return #</th>
                <th className="px-4 py-2.5">Date</th>
                <th className="px-4 py-2.5">Customer</th>
                <th className="px-4 py-2.5">Ref Document</th>
                <th className="px-4 py-2.5">Warehouse</th>
                <th className="px-4 py-2.5">Inspection Result</th>
                <th className="px-4 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-default)]">
              {(data?.returns ?? []).map((ret) => (
                <tr key={ret.id} className="hover:bg-[var(--bg-surface-hover)]/60">
                  <td className="px-4 py-3 font-mono text-xs font-bold text-[var(--brand-orange)]">
                    {ret.returnNumber}
                  </td>
                  <td className="px-4 py-3 text-xs">{formatDate(ret.returnDate)}</td>
                  <td className="px-4 py-3 text-xs font-medium">{cusMap.get(ret.customerId) ?? ret.customerId}</td>
                  <td className="px-4 py-3 font-mono text-xs">{ret.referenceNumber}</td>
                  <td className="px-4 py-3 text-xs">{whMap.get(ret.warehouseId) ?? ret.warehouseId}</td>
                  <td className="px-4 py-3 text-xs">
                    {ret.items.map((l, i) => (
                      <div key={i}>
                        <span className="font-mono">{l.sku}</span> × <strong>{l.quantity}</strong>{' '}
                        <span
                          className={
                            l.condition === 'restockable'
                              ? 'text-[var(--status-success)]'
                              : 'text-[var(--status-danger)]'
                          }
                        >
                          ({l.condition})
                        </span>
                      </div>
                    ))}
                  </td>
                  <td className="px-4 py-3"><StatusBadge status={ret.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <SideDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        title="Record & Inspect Sales Return"
        description="Damaged returns are logged for audit without polluting sellable warehouse inventory."
        widthClass="max-w-2xl"
        footer={
          <>
            <Button variant="outline" onClick={() => setDrawerOpen(false)}>Cancel</Button>
            <Button type="submit" form="sr-form">Confirm Return</Button>
          </>
        }
      >
        <form id="sr-form" onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <FormField label="Prefill from Invoice (Optional)">
              <SelectInput onChange={(e) => pickInvoice(e.target.value)}>
                <option value="">— Select Invoice —</option>
                {(data?.invoices ?? []).map((inv) => (
                  <option key={inv.id} value={inv.id}>{inv.invoiceNumber}</option>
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
          <div className="grid grid-cols-3 gap-3">
            <FormField label="Restock Warehouse" required>
              <SelectInput value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)}>
                {(data?.warehouses ?? []).map((w) => (
                  <option key={w.id} value={w.id}>{w.name}</option>
                ))}
              </SelectInput>
            </FormField>
            <FormField label="Reference #">
              <Input value={refNumber} onChange={(e) => setRefNumber(e.target.value)} placeholder="INV / SO #" />
            </FormField>
            <FormField label="Return Date" required>
              <Input type="date" value={returnDate} onChange={(e) => setReturnDate(e.target.value)} />
            </FormField>
          </div>
          <FormField label="Return Reason" required>
            <Input value={reason} onChange={(e) => setReason(e.target.value)} />
          </FormField>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase text-[var(--text-secondary)]">Returned Lines</span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  const first = data?.items[0]
                  if (first) {
                    setLines((p) => [
                      ...p,
                      {
                        itemId: first.id,
                        itemName: first.name,
                        sku: first.sku,
                        quantity: 1,
                        condition: 'restockable',
                        unitPrice: first.sellingPrice,
                        approved: true,
                      },
                    ])
                  }
                }}
              >
                <Plus className="h-3.5 w-3.5" /> Add Item
              </Button>
            </div>
            <div className="rounded-[6px] border border-[var(--border-default)] overflow-hidden">
              <table className="w-full text-xs">
                <thead className="bg-[var(--bg-surface-subtle)]">
                  <tr>
                    <th className="px-3 py-2 text-left">Item</th>
                    <th className="px-2 py-2 text-right">Qty</th>
                    <th className="px-2 py-2 text-left">Condition</th>
                    <th className="px-2 py-2 text-center">Approve</th>
                    <th className="px-2 py-2" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-default)]">
                  {lines.map((line, idx) => (
                    <tr key={idx}>
                      <td className="px-2 py-2">
                        <SelectInput
                          value={line.itemId}
                          onChange={(e) => {
                            const picked = data?.items.find((i) => i.id === e.target.value)
                            if (!picked) return
                            setLines((p) =>
                              p.map((r, i) =>
                                i === idx
                                  ? { ...r, itemId: picked.id, itemName: picked.name, sku: picked.sku, unitPrice: picked.sellingPrice }
                                  : r
                              )
                            )
                          }}
                          className="h-8 text-xs"
                        >
                          {(data?.items ?? []).map((i) => (
                            <option key={i.id} value={i.id}>{i.sku} — {i.name}</option>
                          ))}
                        </SelectInput>
                      </td>
                      <td className="px-2 py-2">
                        <Input
                          type="number"
                          min={1}
                          value={line.quantity}
                          onChange={(e) =>
                            setLines((p) =>
                              p.map((r, i) => (i === idx ? { ...r, quantity: Math.max(1, Number(e.target.value) || 1) } : r))
                            )
                          }
                          className="h-8 w-16 ml-auto text-right text-xs"
                        />
                      </td>
                      <td className="px-2 py-2">
                        <SelectInput
                          value={line.condition}
                          onChange={(e) =>
                            setLines((p) =>
                              p.map((r, i) =>
                                i === idx ? { ...r, condition: e.target.value as 'restockable' | 'damaged' } : r
                              )
                            )
                          }
                          className="h-8 text-xs"
                        >
                          <option value="restockable">Restockable</option>
                          <option value="damaged">Damaged</option>
                        </SelectInput>
                      </td>
                      <td className="px-2 py-2 text-center">
                        <input
                          type="checkbox"
                          checked={line.approved}
                          onChange={(e) =>
                            setLines((p) => p.map((r, i) => (i === idx ? { ...r, approved: e.target.checked } : r)))
                          }
                          className="accent-[var(--brand-orange)]"
                        />
                      </td>
                      <td className="px-2 py-2">
                        <button
                          type="button"
                          onClick={() => setLines((p) => p.filter((_, i) => i !== idx))}
                          className="text-[var(--text-muted)] hover:text-[var(--status-danger)] cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <FormField label="Inspection Notes">
            <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} />
          </FormField>
        </form>
      </SideDrawer>
    </div>
  )
}
