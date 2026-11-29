import * as React from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useSearchParams } from 'react-router-dom'
import { CheckCircle2, Plus, Truck } from 'lucide-react'
import { toast } from 'sonner'
import { db } from '@/database/db'
import { createAndCompleteShipment, markShipmentDelivered } from '@/services/salesService'
import { formatDate, todayISO } from '@/utils/format'
import { PageHeader } from '@/components/ui/PageHeader'
import { Button } from '@/components/ui/Button'
import { FormField, Input, SelectInput, Textarea } from '@/components/ui/Input'
import { SideDrawer } from '@/components/ui/SideDrawer'
import { StatusBadge } from '@/components/ui/StatusBadge'

export function ShipmentsPage() {
  const [searchParams, setSearchParams] = useSearchParams()

  const data = useLiveQuery(async () => {
    const [shipments, packages, customers, warehouses] = await Promise.all([
      db.shipments.toArray(),
      db.packages.toArray(),
      db.customers.toArray(),
      db.warehouses.toArray(),
    ])
    return {
      shipments: shipments.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      packages,
      customers,
      warehouses,
    }
  }, [])

  const [drawerOpen, setDrawerOpen] = React.useState(false)
  const [packageId, setPackageId] = React.useState('')
  const [carrierName, setCarrierName] = React.useState('BlueDart Surface')
  const [trackingNumber, setTrackingNumber] = React.useState('')
  const [shipmentDate, setShipmentDate] = React.useState(todayISO())
  const [markDelivered, setMarkDelivered] = React.useState(true)
  const [notes, setNotes] = React.useState('')
  const [submitting, setSubmitting] = React.useState(false)

  const shippablePackages = (data?.packages ?? []).filter((p) => p.status === 'Packed')

  const initForPkg = (pkgId: string) => {
    setPackageId(pkgId)
    setCarrierName('BlueDart Surface')
    setTrackingNumber(`BD${Math.floor(90000000 + Math.random() * 9999999)}`)
    setShipmentDate(todayISO())
    setMarkDelivered(true)
    setNotes('')
  }

  React.useEffect(() => {
    const pkgParam = searchParams.get('packageId')
    if (pkgParam && data?.packages.length) {
      initForPkg(pkgParam)
      setDrawerOpen(true)
      searchParams.delete('packageId')
      setSearchParams(searchParams, { replace: true })
    }
  }, [searchParams, data?.packages])

  const openNew = () => {
    if (shippablePackages.length === 0) {
      toast.error('No packed packages ready to ship. Create a package from a confirmed Sales Order first.')
      return
    }
    initForPkg(shippablePackages[0].id)
    setDrawerOpen(true)
  }

  const cusMap = new Map((data?.customers ?? []).map((c) => [c.id, c.company]))
  const whMap = new Map((data?.warehouses ?? []).map((w) => [w.id, w.name]))

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      setSubmitting(true)
      const shp = await createAndCompleteShipment({
        packageId,
        carrierName,
        trackingNumber,
        shipmentDate,
        markDelivered,
        notes,
      })
      toast.success(
        `Shipment ${shp.shipmentNumber} completed — physical stock deducted & reservation released`
      )
      setDrawerOpen(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Shipment failed')
    } finally {
      setSubmitting(false)
    }
  }

  const handleMarkDelivered = async (id: string) => {
    const updated = await markShipmentDelivered(id)
    toast.success(`${updated.shipmentNumber} marked Delivered`)
  }

  return (
    <div className="flex flex-col">
      <PageHeader
        title="Shipments"
        description="Dispatch packed orders via carriers. Completing a shipment deducts physical stock and releases reservations."
        breadcrumbs={[{ label: 'Sales' }, { label: 'Shipments' }]}
        actions={
          <Button size="sm" onClick={openNew}>
            <Plus className="h-4 w-4" /> Complete Shipment
          </Button>
        }
      />

      <div className="p-4 sm:p-6">
        <div className="overflow-hidden rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)]">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[var(--border-default)] bg-[var(--bg-surface-subtle)] text-[11px] font-semibold uppercase text-[var(--text-secondary)]">
              <tr>
                <th className="px-4 py-2.5">Shipment #</th>
                <th className="px-4 py-2.5">Package / SO</th>
                <th className="px-4 py-2.5">Date</th>
                <th className="px-4 py-2.5">Customer</th>
                <th className="px-4 py-2.5">Warehouse</th>
                <th className="px-4 py-2.5">Carrier &amp; Tracking</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-default)]">
              {(data?.shipments ?? []).map((shp) => (
                <tr key={shp.id} className="hover:bg-[var(--bg-surface-hover)]/60">
                  <td className="px-4 py-3 font-mono text-xs font-bold text-[var(--brand-orange)]">
                    {shp.shipmentNumber}
                  </td>
                  <td className="px-4 py-3 text-xs">
                    <div className="font-mono">{shp.packageNumber}</div>
                    <div className="font-mono text-[10px] text-[var(--text-muted)]">{shp.soNumber}</div>
                  </td>
                  <td className="px-4 py-3 text-xs">{formatDate(shp.shipmentDate)}</td>
                  <td className="px-4 py-3 text-xs font-medium">{cusMap.get(shp.customerId) ?? shp.customerId}</td>
                  <td className="px-4 py-3 text-xs">{whMap.get(shp.warehouseId) ?? shp.warehouseId}</td>
                  <td className="px-4 py-3 text-xs">
                    <div className="font-medium">{shp.carrierName}</div>
                    <div className="font-mono text-[11px] text-[var(--text-muted)]">{shp.trackingNumber}</div>
                  </td>
                  <td className="px-4 py-3"><StatusBadge status={shp.status} /></td>
                  <td className="px-4 py-3 text-right">
                    {shp.status === 'In Transit' && (
                      <Button size="sm" variant="outline" onClick={() => handleMarkDelivered(shp.id)}>
                        <CheckCircle2 className="h-3.5 w-3.5 text-[var(--status-success)]" />
                        Mark Delivered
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
        title="Dispatch & Complete Shipment"
        description="Deducts fulfilled quantities from physical inventory and releases SO reservations."
        footer={
          <>
            <Button variant="outline" onClick={() => setDrawerOpen(false)}>Cancel</Button>
            <Button type="submit" form="shp-form" disabled={submitting}>
              <Truck className="h-4 w-4" />
              {submitting ? 'Shipping...' : 'Complete Shipment'}
            </Button>
          </>
        }
      >
        <form id="shp-form" onSubmit={handleSubmit} className="space-y-4">
          <FormField label="Packed Package" required>
            <SelectInput value={packageId} onChange={(e) => setPackageId(e.target.value)}>
              {shippablePackages.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.packageNumber} — {p.soNumber} ({p.items.reduce((s, i) => s + i.quantity, 0)} units)
                </option>
              ))}
            </SelectInput>
          </FormField>
          <div className="grid grid-cols-2 gap-4">
            <FormField label="Carrier Name" required>
              <SelectInput value={carrierName} onChange={(e) => setCarrierName(e.target.value)}>
                <option value="BlueDart Surface">BlueDart Surface</option>
                <option value="Delhivery B2B">Delhivery B2B</option>
                <option value="DTDC Express">DTDC Express</option>
                <option value="Safexpress Logistics">Safexpress Logistics</option>
                <option value="Own Fleet Van">Own Fleet Van</option>
              </SelectInput>
            </FormField>
            <FormField label="Tracking / AWB #" required>
              <Input value={trackingNumber} onChange={(e) => setTrackingNumber(e.target.value)} className="font-mono" />
            </FormField>
          </div>
          <FormField label="Shipment Date" required>
            <Input type="date" value={shipmentDate} onChange={(e) => setShipmentDate(e.target.value)} />
          </FormField>
          <label className="flex items-center gap-2 rounded-[6px] border border-[var(--border-default)] bg-[var(--bg-surface-subtle)] px-3 py-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={markDelivered}
              onChange={(e) => setMarkDelivered(e.target.checked)}
              className="accent-[var(--brand-orange)]"
            />
            <span>Mark delivery status as <strong>Delivered</strong> immediately</span>
          </label>
          <FormField label="Dispatch Notes">
            <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} />
          </FormField>
        </form>
      </SideDrawer>
    </div>
  )
}
