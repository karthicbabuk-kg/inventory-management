import * as React from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Plus, Truck } from 'lucide-react'
import { toast } from 'sonner'
import { db } from '@/database/db'
import { createPackage } from '@/services/salesService'
import { formatDate, todayISO } from '@/utils/format'
import { PageHeader } from '@/components/ui/PageHeader'
import { Button } from '@/components/ui/Button'
import { FormField, Input, SelectInput, Textarea } from '@/components/ui/Input'
import { SideDrawer } from '@/components/ui/SideDrawer'
import { StatusBadge } from '@/components/ui/StatusBadge'

export function PackagesPage() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()

  const data = useLiveQuery(async () => {
    const [packages, sos, customers, warehouses] = await Promise.all([
      db.packages.toArray(),
      db.salesOrders.toArray(),
      db.customers.toArray(),
      db.warehouses.toArray(),
    ])
    return {
      packages: packages.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      sos,
      customers,
      warehouses,
    }
  }, [])

  const [drawerOpen, setDrawerOpen] = React.useState(false)
  const [selectedSoId, setSelectedSoId] = React.useState('')
  const [packageDate, setPackageDate] = React.useState(todayISO())
  const [weightKg, setWeightKg] = React.useState(5)
  const [dimensions, setDimensions] = React.useState('40 × 30 × 20 cm')
  const [notes, setNotes] = React.useState('')
  const [packQty, setPackQty] = React.useState<Record<string, number>>({})
  const [submitting, setSubmitting] = React.useState(false)

  const packableSos = (data?.sos ?? []).filter(
    (s) => s.status === 'Confirmed' || s.status === 'Partially Fulfilled'
  )

  const initForSo = (soId: string) => {
    const so = data?.sos.find((s) => s.id === soId)
    if (!so) return
    setSelectedSoId(so.id)
    setPackageDate(todayISO())
    const map: Record<string, number> = {}
    so.items.forEach((l) => {
      map[l.id] = Math.max(0, l.quantity - (l.fulfilledQty ?? 0))
    })
    setPackQty(map)
  }

  React.useEffect(() => {
    const soId = searchParams.get('soId')
    if (soId && data?.sos.length) {
      initForSo(soId)
      setDrawerOpen(true)
      searchParams.delete('soId')
      setSearchParams(searchParams, { replace: true })
    }
  }, [searchParams, data?.sos])

  const openNew = () => {
    if (packableSos.length === 0) {
      toast.error('No confirmed Sales Orders ready to pack.')
      return
    }
    initForSo(packableSos[0].id)
    setDrawerOpen(true)
  }

  const activeSo = data?.sos.find((s) => s.id === selectedSoId)
  const cusMap = new Map((data?.customers ?? []).map((c) => [c.id, c.company]))
  const whMap = new Map((data?.warehouses ?? []).map((w) => [w.id, w.name]))

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!activeSo) return
    try {
      setSubmitting(true)
      const pkg = await createPackage({
        soId: activeSo.id,
        packageDate,
        weightKg,
        dimensions,
        notes,
        lines: activeSo.items.map((l) => ({
          lineId: l.id,
          quantity: packQty[l.id] ?? 0,
        })),
      })
      toast.success(`Created Package ${pkg.packageNumber}`)
      setDrawerOpen(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to create package')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex flex-col">
      <PageHeader
        title="Packages"
        description="Pack confirmed sales order lines into parcels ready for carrier shipment."
        breadcrumbs={[{ label: 'Sales' }, { label: 'Packages' }]}
        actions={
          <Button size="sm" onClick={openNew}>
            <Plus className="h-4 w-4" /> Create Package
          </Button>
        }
      />

      <div className="p-4 sm:p-6">
        <div className="overflow-hidden rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)]">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[var(--border-default)] bg-[var(--bg-surface-subtle)] text-[11px] font-semibold uppercase text-[var(--text-secondary)]">
              <tr>
                <th className="px-4 py-2.5">Package #</th>
                <th className="px-4 py-2.5">Sales Order</th>
                <th className="px-4 py-2.5">Date</th>
                <th className="px-4 py-2.5">Customer</th>
                <th className="px-4 py-2.5">Warehouse</th>
                <th className="px-4 py-2.5">Items</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-default)]">
              {(data?.packages ?? []).map((pkg) => (
                <tr key={pkg.id} className="hover:bg-[var(--bg-surface-hover)]/60">
                  <td className="px-4 py-3 font-mono text-xs font-bold text-[var(--brand-orange)]">
                    {pkg.packageNumber}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs">{pkg.soNumber}</td>
                  <td className="px-4 py-3 text-xs">{formatDate(pkg.packageDate)}</td>
                  <td className="px-4 py-3 text-xs font-medium">{cusMap.get(pkg.customerId) ?? pkg.customerId}</td>
                  <td className="px-4 py-3 text-xs">{whMap.get(pkg.warehouseId) ?? pkg.warehouseId}</td>
                  <td className="px-4 py-3 text-xs">
                    {pkg.items.map((l, i) => (
                      <div key={i}>
                        <span className="font-mono">{l.sku}</span> × <strong>{l.quantity}</strong>
                      </div>
                    ))}
                  </td>
                  <td className="px-4 py-3"><StatusBadge status={pkg.status} /></td>
                  <td className="px-4 py-3 text-right">
                    {pkg.status === 'Packed' && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => navigate(`/sales/shipments?packageId=${pkg.id}`)}
                      >
                        <Truck className="h-3.5 w-3.5 text-[var(--brand-orange)]" />
                        Ship Package
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <SideDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        title="Create Fulfillment Package"
        widthClass="max-w-2xl"
        footer={
          <>
            <Button variant="outline" onClick={() => setDrawerOpen(false)}>Cancel</Button>
            <Button type="submit" form="pkg-form" disabled={submitting}>
              {submitting ? 'Creating...' : 'Create Package'}
            </Button>
          </>
        }
      >
        <form id="pkg-form" onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <FormField label="Sales Order" required>
              <SelectInput value={selectedSoId} onChange={(e) => initForSo(e.target.value)}>
                {packableSos.map((so) => (
                  <option key={so.id} value={so.id}>
                    {so.soNumber} ({so.status})
                  </option>
                ))}
              </SelectInput>
            </FormField>
            <FormField label="Package Date" required>
              <Input type="date" value={packageDate} onChange={(e) => setPackageDate(e.target.value)} />
            </FormField>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <FormField label="Total Weight (kg)">
              <Input type="number" step="0.1" value={weightKg} onChange={(e) => setWeightKg(Number(e.target.value))} />
            </FormField>
            <FormField label="Box Dimensions">
              <Input value={dimensions} onChange={(e) => setDimensions(e.target.value)} />
            </FormField>
          </div>

          {activeSo && (
            <div className="rounded-[6px] border border-[var(--border-default)] overflow-hidden">
              <table className="w-full text-xs">
                <thead className="bg-[var(--bg-surface-subtle)]">
                  <tr>
                    <th className="px-3 py-2 text-left">Item</th>
                    <th className="px-3 py-2 text-right">Ordered</th>
                    <th className="px-3 py-2 text-right">Fulfilled</th>
                    <th className="px-3 py-2 text-right">Qty to Pack</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-default)]">
                  {activeSo.items.map((l) => {
                    const rem = Math.max(0, l.quantity - (l.fulfilledQty ?? 0))
                    return (
                      <tr key={l.id}>
                        <td className="px-3 py-2">
                          <div className="font-medium">{l.itemName}</div>
                          <div className="font-mono text-[10px] text-[var(--text-muted)]">{l.sku}</div>
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">{l.quantity}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{l.fulfilledQty ?? 0}</td>
                        <td className="px-2 py-2">
                          <Input
                            type="number"
                            min={0}
                            max={rem}
                            value={packQty[l.id] ?? 0}
                            onChange={(e) =>
                              setPackQty((p) => ({
                                ...p,
                                [l.id]: Math.max(0, Number(e.target.value) || 0),
                              }))
                            }
                            className="h-8 w-20 ml-auto text-right text-xs"
                          />
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}

          <FormField label="Packing Notes">
            <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} />
          </FormField>
        </form>
      </SideDrawer>
    </div>
  )
}
