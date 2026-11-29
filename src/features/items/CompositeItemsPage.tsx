import * as React from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Layers, Play, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { db } from '@/database/db'
import type { Item } from '@/types'
import { assembleCompositeItem } from '@/services/inventoryService'
import { formatCurrency } from '@/utils/format'
import { PageHeader } from '@/components/ui/PageHeader'
import { Button } from '@/components/ui/Button'
import { FormField, Input, SelectInput } from '@/components/ui/Input'
import { SideDrawer } from '@/components/ui/SideDrawer'
import { ItemFormDrawer } from './ItemFormDrawer'

export function CompositeItemsPage() {
  const data = useLiveQuery(async () => {
    const [items, categories, units, groups, vendors, warehouses, balances, settings] =
      await Promise.all([
        db.items.toArray(),
        db.categories.toArray(),
        db.units.toArray(),
        db.itemGroups.toArray(),
        db.vendors.toArray(),
        db.warehouses.toArray(),
        db.inventoryBalances.toArray(),
        db.settings.get('default'),
      ])
    return { items, categories, units, groups, vendors, warehouses, balances, settings }
  }, [])

  const [formOpen, setFormOpen] = React.useState(false)
  const [editing, setEditing] = React.useState<Item | null>(null)
  const [assembleItem, setAssembleItem] = React.useState<Item | null>(null)
  const [assembleWh, setAssembleWh] = React.useState('wh_main')
  const [assembleQty, setAssembleQty] = React.useState(1)

  const composites = (data?.items ?? []).filter((i) => i.itemType === 'composite')
  const itemMap = new Map((data?.items ?? []).map((i) => [i.id, i]))
  const activeWarehouses = (data?.warehouses ?? []).filter((w) => w.status === 'active')

  const getBundleStock = (itemId: string) =>
    (data?.balances ?? [])
      .filter((b) => b.itemId === itemId)
      .reduce((s, b) => s + b.physicalQty, 0)

  const handleAssemble = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!assembleItem) return
    try {
      await assembleCompositeItem(assembleItem.id, assembleWh, assembleQty)
      toast.success(`Assembled ${assembleQty} × ${assembleItem.sku} from BOM components`)
      setAssembleItem(null)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Assembly failed')
    }
  }

  return (
    <div className="flex flex-col">
      <PageHeader
        title="Composite Items & Bills of Materials"
        description="Configure multi-component kits and assemble bundles by consuming component stock."
        breadcrumbs={[{ label: 'Items', to: '/items' }, { label: 'Composite Items' }]}
        actions={
          <Button
            size="sm"
            onClick={() => {
              setEditing(null)
              setFormOpen(true)
            }}
          >
            <Plus className="h-4 w-4" /> New Composite Item
          </Button>
        }
      />

      <div className="p-4 sm:p-6 space-y-4">
        <div className="overflow-hidden rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)]">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[var(--border-default)] bg-[var(--bg-surface-subtle)] text-[11px] font-semibold uppercase text-[var(--text-secondary)]">
              <tr>
                <th className="px-4 py-2.5">Bundle / SKU</th>
                <th className="px-4 py-2.5">BOM Components</th>
                <th className="px-4 py-2.5 text-right">BOM Cost</th>
                <th className="px-4 py-2.5 text-right">Selling Price</th>
                <th className="px-4 py-2.5 text-right">Assembled Stock</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-default)]">
              {composites.map((comp) => {
                const bomCost = (comp.bomComponents ?? []).reduce((sum, c) => {
                  const child = itemMap.get(c.itemId)
                  return sum + (child?.purchasePrice ?? 0) * c.quantity
                }, 0)
                return (
                  <tr key={comp.id} className="hover:bg-[var(--bg-surface-hover)]/60">
                    <td className="px-4 py-3 align-top">
                      <div className="font-semibold text-[var(--text-primary)]">{comp.name}</div>
                      <div className="font-mono text-xs text-[var(--text-muted)]">{comp.sku}</div>
                    </td>
                    <td className="px-4 py-3">
                      <ul className="space-y-1 text-xs">
                        {(comp.bomComponents ?? []).map((c, idx) => {
                          const child = itemMap.get(c.itemId)
                          return (
                            <li key={idx} className="flex items-center gap-1.5 text-[var(--text-secondary)]">
                              <Layers className="h-3 w-3 text-[var(--brand-aubergine)]" />
                              <span className="font-semibold text-[var(--text-primary)] tabular-nums">
                                {c.quantity}×
                              </span>
                              <span>{child?.name ?? c.itemId}</span>
                            </li>
                          )
                        })}
                      </ul>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-xs">
                      {formatCurrency(bomCost)}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums font-semibold text-xs">
                      {formatCurrency(comp.sellingPrice)}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums font-bold">
                      {getBundleStock(comp.id)}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setAssembleItem(comp)
                          setAssembleWh(activeWarehouses[0]?.id ?? 'wh_main')
                          setAssembleQty(1)
                        }}
                      >
                        <Play className="h-3.5 w-3.5 text-[var(--brand-orange)]" />
                        Assemble
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="ml-1"
                        onClick={() => {
                          setEditing(comp)
                          setFormOpen(true)
                        }}
                      >
                        Edit
                      </Button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      {data && (
        <ItemFormDrawer
          open={formOpen}
          onOpenChange={setFormOpen}
          editingItem={editing}
          defaultType="composite"
          categories={data.categories}
          units={data.units}
          groups={data.groups}
          vendors={data.vendors}
          warehouses={data.warehouses}
          taxRates={data.settings?.taxRates ?? []}
          allItems={data.items}
        />
      )}

      <SideDrawer
        open={!!assembleItem}
        onOpenChange={(o) => !o && setAssembleItem(null)}
        title={`Assemble ${assembleItem?.sku ?? ''}`}
        description="Consumes component stock in the selected warehouse and increases assembled bundle inventory."
        footer={
          <>
            <Button variant="outline" onClick={() => setAssembleItem(null)}>Cancel</Button>
            <Button type="submit" form="assemble-form">Confirm Assembly</Button>
          </>
        }
      >
        {assembleItem && (
          <form id="assemble-form" onSubmit={handleAssemble} className="space-y-4">
            <FormField label="Warehouse" required>
              <SelectInput value={assembleWh} onChange={(e) => setAssembleWh(e.target.value)}>
                {activeWarehouses.map((w) => (
                  <option key={w.id} value={w.id}>{w.name} ({w.code})</option>
                ))}
              </SelectInput>
            </FormField>
            <FormField label="Quantity to Assemble" required>
              <Input
                type="number"
                min={1}
                value={assembleQty}
                onChange={(e) => setAssembleQty(Math.max(1, Number(e.target.value) || 1))}
              />
            </FormField>
            <div className="rounded-[6px] border border-[var(--border-default)] bg-[var(--bg-surface-subtle)] p-3 text-xs space-y-2">
              <div className="font-bold text-[var(--text-primary)]">Component Consumption Preview</div>
              {(assembleItem.bomComponents ?? []).map((c, idx) => {
                const child = itemMap.get(c.itemId)
                const bal = (data?.balances ?? []).find(
                  (b) => b.itemId === c.itemId && b.warehouseId === assembleWh
                )
                const avail = (bal?.physicalQty ?? 0) - (bal?.reservedQty ?? 0)
                const need = c.quantity * assembleQty
                return (
                  <div key={idx} className="flex items-center justify-between">
                    <span className="truncate pr-2">{child?.name ?? c.itemId}</span>
                    <span
                      className={
                        avail >= need
                          ? 'font-semibold text-[var(--status-success)] tabular-nums'
                          : 'font-semibold text-[var(--status-danger)] tabular-nums'
                      }
                    >
                      Need {need} (Avail {avail})
                    </span>
                  </div>
                )
              })}
            </div>
          </form>
        )}
      </SideDrawer>
    </div>
  )
}
