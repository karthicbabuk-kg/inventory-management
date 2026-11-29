import * as React from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useSearchParams } from 'react-router-dom'
import { Download, Eye, PackageCheck, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { db } from '@/database/db'
import type { PurchaseReceive } from '@/types'
import { confirmPurchaseReceive } from '@/services/purchaseService'
import { formatCurrency, formatDate, todayISO } from '@/utils/format'
import { generateDocumentPdf } from '@/utils/export'
import { PageHeader } from '@/components/ui/PageHeader'
import { Button } from '@/components/ui/Button'
import { FormField, Input, SelectInput, Textarea } from '@/components/ui/Input'
import { SideDrawer } from '@/components/ui/SideDrawer'
import { StatusBadge } from '@/components/ui/StatusBadge'

export function PurchaseReceivesPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const data = useLiveQuery(async () => {
    const [receives, pos, vendors, warehouses, settings] = await Promise.all([
      db.purchaseReceives.toArray(),
      db.purchaseOrders.toArray(),
      db.vendors.toArray(),
      db.warehouses.toArray(),
      db.settings.get('default'),
    ])
    return {
      receives: receives.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      pos,
      vendors,
      warehouses,
      settings,
    }
  }, [])

  const [drawerOpen, setDrawerOpen] = React.useState(false)
  const [viewing, setViewing] = React.useState<PurchaseReceive | null>(null)
  const [selectedPoId, setSelectedPoId] = React.useState('')
  const [warehouseId, setWarehouseId] = React.useState('')
  const [receiveDate, setReceiveDate] = React.useState(todayISO())
  const [notes, setNotes] = React.useState('')
  const [lineInputs, setLineInputs] = React.useState<
    Record<string, { acceptedQty: number; damagedQty: number }>
  >({})
  const [submitting, setSubmitting] = React.useState(false)

  const receivablePos = (data?.pos ?? []).filter(
    (p) => p.status === 'Sent' || p.status === 'Partially Received' || p.status === 'Draft'
  )

  const initForPo = (poId: string) => {
    const po = data?.pos.find((p) => p.id === poId)
    if (!po) return
    setSelectedPoId(po.id)
    setWarehouseId(po.warehouseId)
    setReceiveDate(todayISO())
    setNotes('')
    const map: Record<string, { acceptedQty: number; damagedQty: number }> = {}
    po.items.forEach((l) => {
      const rem = Math.max(0, l.quantity - (l.receivedQty ?? 0))
      map[l.id] = { acceptedQty: rem, damagedQty: 0 }
    })
    setLineInputs(map)
  }

  React.useEffect(() => {
    const poIdParam = searchParams.get('poId')
    if (poIdParam && data?.pos.length) {
      initForPo(poIdParam)
      setDrawerOpen(true)
      searchParams.delete('poId')
      setSearchParams(searchParams, { replace: true })
    }
  }, [searchParams, data?.pos])

  const openNew = () => {
    if (receivablePos.length === 0) {
      toast.error('No open Purchase Orders available to receive.')
      return
    }
    initForPo(receivablePos[0].id)
    setDrawerOpen(true)
  }

  const activePo = data?.pos.find((p) => p.id === selectedPoId)
  const vendorMap = new Map((data?.vendors ?? []).map((v) => [v.id, v]))
  const whMap = new Map((data?.warehouses ?? []).map((w) => [w.id, w.name]))

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!activePo) return
    try {
      setSubmitting(true)
      const rec = await confirmPurchaseReceive({
        poId: activePo.id,
        warehouseId,
        receiveDate,
        notes,
        lines: activePo.items.map((l) => ({
          lineId: l.id,
          acceptedQty: lineInputs[l.id]?.acceptedQty ?? 0,
          damagedQty: lineInputs[l.id]?.damagedQty ?? 0,
        })),
      })
      toast.success(`Confirmed ${rec.receiveNumber} — accepted stock added to warehouse`)
      setDrawerOpen(false)
      setViewing(rec)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Receiving failed')
    } finally {
      setSubmitting(false)
    }
  }

  const downloadReceiptPdf = (rec: PurchaseReceive) => {
    const ven = vendorMap.get(rec.vendorId)
    generateDocumentPdf({
      title: 'Purchase Receive Note',
      docNumber: rec.receiveNumber,
      status: rec.status,
      dateLabel: 'Receive Date',
      dateValue: rec.receiveDate,
      secondaryDateLabel: 'PO Reference',
      secondaryDateValue: rec.poNumber,
      orgName: data?.settings?.organization.companyName ?? 'StockPilot',
      orgGst: data?.settings?.organization.gstNumber,
      partyTitle: 'Vendor',
      partyName: ven?.company ?? rec.vendorId,
      partyDetails: [ven?.address ?? '', ven?.email ?? ''],
      warehouseName: whMap.get(rec.warehouseId),
      columns: ['SKU', 'Item', 'Ordered', 'Accepted', 'Damaged', 'Rate'],
      rows: rec.items.map((l) => [
        l.sku,
        l.itemName,
        l.orderedQty,
        l.acceptedQty,
        l.damagedQty,
        formatCurrency(l.unitRate),
      ]),
      notes: rec.notes,
      filename: `${rec.receiveNumber}.pdf`,
    })
  }

  return (
    <div className="flex flex-col">
      <PageHeader
        title="Purchase Receives"
        description="Inspect incoming PO shipments, record damaged quantities, and update warehouse physical stock."
        breadcrumbs={[{ label: 'Purchases' }, { label: 'Purchase Receives' }]}
        actions={
          <Button size="sm" onClick={openNew}>
            <Plus className="h-4 w-4" /> Receive Purchase Order
          </Button>
        }
      />

      <div className="p-4 sm:p-6">
        <div className="overflow-hidden rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)]">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[var(--border-default)] bg-[var(--bg-surface-subtle)] text-[11px] font-semibold uppercase text-[var(--text-secondary)]">
              <tr>
                <th className="px-4 py-2.5">Receive #</th>
                <th className="px-4 py-2.5">PO #</th>
                <th className="px-4 py-2.5">Date</th>
                <th className="px-4 py-2.5">Vendor</th>
                <th className="px-4 py-2.5">Warehouse</th>
                <th className="px-4 py-2.5 text-right">Accepted</th>
                <th className="px-4 py-2.5 text-right">Damaged</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5 text-right">Document</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-default)]">
              {(data?.receives ?? []).map((rec) => {
                const accepted = rec.items.reduce((s, i) => s + i.acceptedQty, 0)
                const damaged = rec.items.reduce((s, i) => s + i.damagedQty, 0)
                return (
                  <tr key={rec.id} className="hover:bg-[var(--bg-surface-hover)]/60">
                    <td className="px-4 py-3 font-mono text-xs font-bold text-[var(--brand-orange)]">
                      {rec.receiveNumber}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">{rec.poNumber}</td>
                    <td className="px-4 py-3 text-xs">{formatDate(rec.receiveDate)}</td>
                    <td className="px-4 py-3 text-xs font-medium">
                      {vendorMap.get(rec.vendorId)?.company ?? rec.vendorId}
                    </td>
                    <td className="px-4 py-3 text-xs">{whMap.get(rec.warehouseId) ?? rec.warehouseId}</td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums text-[var(--status-success)]">
                      {accepted}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-[var(--status-danger)]">
                      {damaged}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={rec.status} />
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setViewing(rec)}
                        className="rounded p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                        title="View document"
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => downloadReceiptPdf(rec)}
                        className="rounded p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                        title="Download PDF"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Receive Drawer */}
      <SideDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        title="Confirm Purchase Receive"
        description="Only accepted quantities increase physical warehouse inventory. Damaged items are excluded."
        widthClass="max-w-3xl"
        footer={
          <>
            <Button variant="outline" onClick={() => setDrawerOpen(false)}>Cancel</Button>
            <Button type="submit" form="pr-form" disabled={submitting}>
              <PackageCheck className="h-4 w-4" />
              {submitting ? 'Confirming...' : 'Confirm Receipt & Update Stock'}
            </Button>
          </>
        }
      >
        <form id="pr-form" onSubmit={handleConfirm} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <FormField label="Purchase Order" required>
              <SelectInput value={selectedPoId} onChange={(e) => initForPo(e.target.value)}>
                {receivablePos.map((po) => (
                  <option key={po.id} value={po.id}>
                    {po.poNumber} ({po.status})
                  </option>
                ))}
              </SelectInput>
            </FormField>
            <FormField label="Receiving Warehouse" required>
              <SelectInput value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)}>
                {(data?.warehouses ?? [])
                  .filter((w) => w.status === 'active')
                  .map((w) => (
                    <option key={w.id} value={w.id}>{w.name}</option>
                  ))}
              </SelectInput>
            </FormField>
            <FormField label="Receive Date" required>
              <Input type="date" value={receiveDate} onChange={(e) => setReceiveDate(e.target.value)} />
            </FormField>
          </div>

          {activePo && (
            <div className="overflow-x-auto rounded-[6px] border border-[var(--border-default)]">
              <table className="w-full text-xs">
                <thead className="bg-[var(--bg-surface-subtle)] text-[11px] font-semibold uppercase text-[var(--text-secondary)]">
                  <tr>
                    <th className="px-3 py-2 text-left">Item</th>
                    <th className="px-3 py-2 text-right">Ordered</th>
                    <th className="px-3 py-2 text-right">Prev Recv</th>
                    <th className="px-3 py-2 text-right">Accepted Qty</th>
                    <th className="px-3 py-2 text-right">Damaged Qty</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-default)]">
                  {activePo.items.map((l) => {
                    const prev = l.receivedQty ?? 0
                    const rem = Math.max(0, l.quantity - prev)
                    const vals = lineInputs[l.id] ?? { acceptedQty: rem, damagedQty: 0 }
                    return (
                      <tr key={l.id}>
                        <td className="px-3 py-2">
                          <div className="font-medium">{l.itemName}</div>
                          <div className="font-mono text-[10px] text-[var(--text-muted)]">{l.sku}</div>
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">{l.quantity}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{prev}</td>
                        <td className="px-2 py-2">
                          <Input
                            type="number"
                            min={0}
                            max={rem}
                            value={vals.acceptedQty}
                            onChange={(e) =>
                              setLineInputs((p) => ({
                                ...p,
                                [l.id]: { ...vals, acceptedQty: Math.max(0, Number(e.target.value) || 0) },
                              }))
                            }
                            className="h-8 w-24 ml-auto text-right text-xs tabular-nums"
                          />
                        </td>
                        <td className="px-2 py-2">
                          <Input
                            type="number"
                            min={0}
                            max={rem}
                            value={vals.damagedQty}
                            onChange={(e) =>
                              setLineInputs((p) => ({
                                ...p,
                                [l.id]: { ...vals, damagedQty: Math.max(0, Number(e.target.value) || 0) },
                              }))
                            }
                            className="h-8 w-24 ml-auto text-right text-xs tabular-nums"
                          />
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}

          <FormField label="Receiving Inspection Notes">
            <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Dock inspection remarks, LR/waybill number..." />
          </FormField>
        </form>
      </SideDrawer>

      {/* Receiving Document Preview Drawer */}
      <SideDrawer
        open={!!viewing}
        onOpenChange={(o) => !o && setViewing(null)}
        title={viewing?.receiveNumber ?? ''}
        description={viewing ? `Linked PO: ${viewing.poNumber} · Warehouse: ${whMap.get(viewing.warehouseId)}` : ''}
        widthClass="max-w-xl"
        footer={
          viewing && (
            <>
              <Button variant="outline" onClick={() => setViewing(null)}>Close</Button>
              <Button onClick={() => downloadReceiptPdf(viewing)}>
                <Download className="h-4 w-4" /> Download PDF
              </Button>
            </>
          )
        }
      >
        {viewing && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3 rounded-[6px] border border-[var(--border-default)] bg-[var(--bg-surface-subtle)] p-3">
              <div>
                <span className="text-[var(--text-muted)] block">Vendor</span>
                <strong>{vendorMap.get(viewing.vendorId)?.company}</strong>
              </div>
              <div>
                <span className="text-[var(--text-muted)] block">Receive Date</span>
                <strong>{formatDate(viewing.receiveDate)}</strong>
              </div>
            </div>
            <table className="w-full rounded-[6px] border border-[var(--border-default)]">
              <thead className="bg-[var(--bg-surface-subtle)]">
                <tr>
                  <th className="px-3 py-2 text-left">Item</th>
                  <th className="px-3 py-2 text-right">Accepted</th>
                  <th className="px-3 py-2 text-right">Damaged</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-default)]">
                {viewing.items.map((l, idx) => (
                  <tr key={idx}>
                    <td className="px-3 py-2">
                      <div className="font-medium">{l.itemName}</div>
                      <div className="font-mono text-[10px] text-[var(--text-muted)]">{l.sku}</div>
                    </td>
                    <td className="px-3 py-2 text-right font-semibold text-[var(--status-success)] tabular-nums">
                      {l.acceptedQty}
                    </td>
                    <td className="px-3 py-2 text-right text-[var(--status-danger)] tabular-nums">
                      {l.damagedQty}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {viewing.notes && (
              <div className="text-[var(--text-secondary)]">
                <strong>Notes:</strong> {viewing.notes}
              </div>
            )}
          </div>
        )}
      </SideDrawer>
    </div>
  )
}
