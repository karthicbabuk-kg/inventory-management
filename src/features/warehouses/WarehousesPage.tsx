import * as React from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Archive, Building2, Edit3, Eye, Plus, RotateCcw } from 'lucide-react'
import { toast } from 'sonner'
import { db } from '@/database/db'
import type { Warehouse } from '@/types'
import { computeAvailableStock, formatCurrency, formatDate, generateId } from '@/utils/format'
import { PageHeader } from '@/components/ui/PageHeader'
import { Button } from '@/components/ui/Button'
import { FormField, Input, Textarea } from '@/components/ui/Input'
import { SideDrawer } from '@/components/ui/SideDrawer'
import { StatusBadge } from '@/components/ui/StatusBadge'

export function WarehousesPage() {
  const data = useLiveQuery(async () => {
    const [warehouses, balances, items, movements] = await Promise.all([
      db.warehouses.toArray(),
      db.inventoryBalances.toArray(),
      db.items.toArray(),
      db.stockMovements.toArray(),
    ])
    return { warehouses, balances, items, movements }
  }, [])

  const [formOpen, setFormOpen] = React.useState(false)
  const [editing, setEditing] = React.useState<Warehouse | null>(null)
  const [viewing, setViewing] = React.useState<Warehouse | null>(null)

  const [name, setName] = React.useState('')
  const [code, setCode] = React.useState('')
  const [address, setAddress] = React.useState('')
  const [city, setCity] = React.useState('')
  const [state, setState] = React.useState('Tamil Nadu')
  const [contactPerson, setContactPerson] = React.useState('')
  const [phone, setPhone] = React.useState('')
  const [email, setEmail] = React.useState('')

  const itemMap = new Map((data?.items ?? []).map((i) => [i.id, i]))

  const getWarehouseMetrics = (whId: string) => {
    const whBalances = (data?.balances ?? []).filter((b) => b.warehouseId === whId)
    let totalUnits = 0
    let reservedUnits = 0
    let totalValue = 0
    let skuCount = 0

    for (const b of whBalances) {
      if (b.physicalQty > 0) skuCount++
      totalUnits += b.physicalQty
      reservedUnits += b.reservedQty
      const item = itemMap.get(b.itemId)
      if (item) {
        totalValue += b.physicalQty * item.purchasePrice
      }
    }

    return { totalUnits, reservedUnits, totalValue, skuCount, whBalances }
  }

  const openForm = (wh?: Warehouse) => {
    setEditing(wh ?? null)
    setName(wh?.name ?? '')
    setCode(wh?.code ?? '')
    setAddress(wh?.address ?? '')
    setCity(wh?.city ?? '')
    setState(wh?.state ?? 'Tamil Nadu')
    setContactPerson(wh?.contactPerson ?? '')
    setPhone(wh?.phone ?? '')
    setEmail(wh?.email ?? '')
    setFormOpen(true)
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim() || !code.trim()) {
      toast.error('Warehouse name and code are required.')
      return
    }
    const record: Warehouse = {
      id: editing?.id ?? generateId('wh'),
      name: name.trim(),
      code: code.trim().toUpperCase(),
      address: address.trim(),
      city: city.trim(),
      state: state.trim(),
      contactPerson: contactPerson.trim(),
      phone: phone.trim(),
      email: email.trim(),
      status: editing?.status ?? 'active',
      isPrimary: editing?.isPrimary,
      createdAt: editing?.createdAt ?? new Date().toISOString(),
    }
    await db.warehouses.put(record)
    toast.success(editing ? `Updated ${record.name}` : `Added ${record.name}`)
    setFormOpen(false)
  }

  const toggleArchive = async (wh: Warehouse) => {
    const nextStatus = wh.status === 'active' ? 'archived' : 'active'
    await db.warehouses.put({ ...wh, status: nextStatus })
    toast.success(`${wh.name} ${nextStatus === 'archived' ? 'archived' : 'restored'}`)
  }

  const viewingMetrics = viewing ? getWarehouseMetrics(viewing.id) : null
  const viewingMovements = viewing
    ? (data?.movements ?? [])
        .filter((m) => m.warehouseId === viewing.id)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, 25)
    : []

  return (
    <div className="flex flex-col">
      <PageHeader
        title="Warehouses"
        description="Maintain independent stock balances, valuations, and movements across locations."
        breadcrumbs={[{ label: 'Inventory', to: '/inventory' }, { label: 'Warehouses' }]}
        actions={
          <Button size="sm" onClick={() => openForm()}>
            <Plus className="h-4 w-4" /> Add Warehouse
          </Button>
        }
      />

      <div className="p-4 sm:p-6">
        <div className="overflow-hidden rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)]">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[var(--border-default)] bg-[var(--bg-surface-subtle)] text-[11px] font-semibold uppercase text-[var(--text-secondary)]">
              <tr>
                <th className="px-4 py-2.5">Warehouse</th>
                <th className="px-4 py-2.5">Location</th>
                <th className="px-4 py-2.5">Contact</th>
                <th className="px-4 py-2.5 text-right">Active SKUs</th>
                <th className="px-4 py-2.5 text-right">Physical Units</th>
                <th className="px-4 py-2.5 text-right">Stock Valuation</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-default)]">
              {(data?.warehouses ?? []).map((wh) => {
                const m = getWarehouseMetrics(wh.id)
                return (
                  <tr
                    key={wh.id}
                    onClick={() => setViewing(wh)}
                    className="hover:bg-[var(--bg-surface-hover)]/60 cursor-pointer"
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-8 w-8 items-center justify-center rounded-[6px] bg-[var(--brand-orange-soft)] text-[var(--brand-orange)]">
                          <Building2 className="h-4 w-4" />
                        </div>
                        <div>
                          <div className="font-semibold text-[var(--text-primary)]">{wh.name}</div>
                          <div className="font-mono text-[11px] text-[var(--text-muted)]">{wh.code}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-[var(--text-secondary)]">
                      <div>{wh.city}, {wh.state}</div>
                      <div className="truncate max-w-[200px] text-[11px] text-[var(--text-muted)]">{wh.address}</div>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <div className="font-medium">{wh.contactPerson}</div>
                      <div className="text-[11px] text-[var(--text-muted)]">{wh.phone}</div>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">{m.skuCount}</td>
                    <td className="px-4 py-3 text-right tabular-nums font-medium">{m.totalUnits}</td>
                    <td className="px-4 py-3 text-right tabular-nums font-semibold">
                      {formatCurrency(m.totalValue)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={wh.status} />
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        title="View warehouse stock"
                        onClick={() => setViewing(wh)}
                        className="rounded p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Edit warehouse"
                        onClick={() => openForm(wh)}
                        className="rounded p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--brand-orange)] cursor-pointer"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        title={wh.status === 'active' ? 'Archive warehouse' : 'Restore warehouse'}
                        onClick={() => toggleArchive(wh)}
                        className="rounded p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                      >
                        {wh.status === 'active' ? (
                          <Archive className="h-3.5 w-3.5" />
                        ) : (
                          <RotateCcw className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create / Edit Warehouse Drawer */}
      <SideDrawer
        open={formOpen}
        onOpenChange={setFormOpen}
        title={editing ? `Edit ${editing.name}` : 'Add Warehouse'}
        footer={
          <>
            <Button variant="outline" onClick={() => setFormOpen(false)}>Cancel</Button>
            <Button type="submit" form="wh-form">Save Warehouse</Button>
          </>
        }
      >
        <form id="wh-form" onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <FormField label="Warehouse Name" required>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Madurai Warehouse" />
            </FormField>
            <FormField label="Warehouse Code" required>
              <Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="WH-MDU" className="font-mono uppercase" />
            </FormField>
          </div>
          <FormField label="Address">
            <Textarea value={address} onChange={(e) => setAddress(e.target.value)} />
          </FormField>
          <div className="grid grid-cols-2 gap-4">
            <FormField label="City">
              <Input value={city} onChange={(e) => setCity(e.target.value)} />
            </FormField>
            <FormField label="State">
              <Input value={state} onChange={(e) => setState(e.target.value)} />
            </FormField>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <FormField label="Contact Person">
              <Input value={contactPerson} onChange={(e) => setContactPerson(e.target.value)} />
            </FormField>
            <FormField label="Phone">
              <Input value={phone} onChange={(e) => setPhone(e.target.value)} />
            </FormField>
            <FormField label="Email">
              <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </FormField>
          </div>
        </form>
      </SideDrawer>

      {/* Warehouse Detail Drawer */}
      <SideDrawer
        open={!!viewing}
        onOpenChange={(o) => !o && setViewing(null)}
        title={viewing?.name ?? ''}
        description={viewing ? `${viewing.code} · ${viewing.address}, ${viewing.city}` : ''}
        widthClass="max-w-2xl"
      >
        {viewing && viewingMetrics && (
          <div className="space-y-5 text-sm">
            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-[6px] border border-[var(--border-default)] bg-[var(--bg-surface-subtle)] p-3">
                <div className="text-[11px] text-[var(--text-muted)]">Physical Units</div>
                <div className="mt-1 text-lg font-bold tabular-nums">{viewingMetrics.totalUnits}</div>
              </div>
              <div className="rounded-[6px] border border-[var(--border-default)] bg-[var(--bg-surface-subtle)] p-3">
                <div className="text-[11px] text-[var(--text-muted)]">Reserved Units</div>
                <div className="mt-1 text-lg font-bold tabular-nums">{viewingMetrics.reservedUnits}</div>
              </div>
              <div className="rounded-[6px] border border-[var(--border-default)] bg-[var(--bg-surface-subtle)] p-3">
                <div className="text-[11px] text-[var(--text-muted)]">Stock Valuation</div>
                <div className="mt-1 text-lg font-bold tabular-nums text-[var(--brand-orange)]">
                  {formatCurrency(viewingMetrics.totalValue)}
                </div>
              </div>
            </div>

            <div>
              <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Warehouse Stock Summary
              </h3>
              <div className="max-h-64 overflow-y-auto rounded-[6px] border border-[var(--border-default)]">
                <table className="w-full text-xs">
                  <thead className="sticky top-0 bg-[var(--bg-surface-subtle)] text-[var(--text-secondary)]">
                    <tr>
                      <th className="px-3 py-2 text-left">Item</th>
                      <th className="px-3 py-2 text-right">Physical</th>
                      <th className="px-3 py-2 text-right">Reserved</th>
                      <th className="px-3 py-2 text-right">Available</th>
                      <th className="px-3 py-2 text-right">Value</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-default)]">
                    {viewingMetrics.whBalances
                      .filter((b) => b.physicalQty > 0 || b.reservedQty > 0 || b.inTransitQty > 0)
                      .map((b) => {
                        const itm = itemMap.get(b.itemId)
                        if (!itm) return null
                        return (
                          <tr key={b.id}>
                            <td className="px-3 py-2">
                              <div className="font-medium">{itm.name}</div>
                              <div className="font-mono text-[10px] text-[var(--text-muted)]">{itm.sku}</div>
                            </td>
                            <td className="px-3 py-2 text-right tabular-nums">{b.physicalQty}</td>
                            <td className="px-3 py-2 text-right tabular-nums">{b.reservedQty}</td>
                            <td className="px-3 py-2 text-right font-semibold tabular-nums">
                              {computeAvailableStock(b.physicalQty, b.reservedQty)}
                            </td>
                            <td className="px-3 py-2 text-right tabular-nums">
                              {formatCurrency(b.physicalQty * itm.purchasePrice)}
                            </td>
                          </tr>
                        )
                      })}
                  </tbody>
                </table>
              </div>
            </div>

            <div>
              <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Warehouse Stock Movements
              </h3>
              <div className="max-h-56 overflow-y-auto rounded-[6px] border border-[var(--border-default)]">
                <table className="w-full text-xs">
                  <thead className="sticky top-0 bg-[var(--bg-surface-subtle)] text-[var(--text-secondary)]">
                    <tr>
                      <th className="px-3 py-2 text-left">Date</th>
                      <th className="px-3 py-2 text-left">Item</th>
                      <th className="px-3 py-2 text-left">Type</th>
                      <th className="px-3 py-2 text-left">Ref</th>
                      <th className="px-3 py-2 text-right">Delta</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-default)]">
                    {viewingMovements.map((m) => (
                      <tr key={m.id}>
                        <td className="px-3 py-2 whitespace-nowrap">{formatDate(m.date)}</td>
                        <td className="px-3 py-2 truncate max-w-[160px]">{itemMap.get(m.itemId)?.name ?? m.itemId}</td>
                        <td className="px-3 py-2 capitalize">{m.movementType.replace('_', ' ')}</td>
                        <td className="px-3 py-2 font-mono">{m.referenceNumber}</td>
                        <td
                          className={`px-3 py-2 text-right font-semibold tabular-nums ${
                            m.quantityChange >= 0 ? 'text-[var(--status-success)]' : 'text-[var(--status-danger)]'
                          }`}
                        >
                          {m.quantityChange >= 0 ? `+${m.quantityChange}` : m.quantityChange}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </SideDrawer>
    </div>
  )
}
