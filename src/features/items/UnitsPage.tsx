import * as React from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Edit3, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { db } from '@/database/db'
import type { Unit } from '@/types'
import { generateId } from '@/utils/format'
import { PageHeader } from '@/components/ui/PageHeader'
import { Button } from '@/components/ui/Button'
import { FormField, Input } from '@/components/ui/Input'
import { SideDrawer } from '@/components/ui/SideDrawer'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'

export function UnitsPage() {
  const units = useLiveQuery(() => db.units.toArray(), []) ?? []
  const items = useLiveQuery(() => db.items.toArray(), []) ?? []

  const [drawerOpen, setDrawerOpen] = React.useState(false)
  const [editing, setEditing] = React.useState<Unit | null>(null)
  const [name, setName] = React.useState('')
  const [symbol, setSymbol] = React.useState('')
  const [precision, setPrecision] = React.useState(0)
  const [deleteTarget, setDeleteTarget] = React.useState<Unit | null>(null)

  const openForm = (u?: Unit) => {
    setEditing(u ?? null)
    setName(u?.name ?? '')
    setSymbol(u?.symbol ?? '')
    setPrecision(u?.precision ?? 0)
    setDrawerOpen(true)
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim() || !symbol.trim()) {
      toast.error('Unit name and symbol are required.')
      return
    }
    await db.units.put({
      id: editing?.id ?? generateId('unit'),
      name: name.trim(),
      symbol: symbol.trim().toLowerCase(),
      precision: Math.max(0, Math.min(4, Number(precision) || 0)),
      createdAt: editing?.createdAt ?? new Date().toISOString(),
    })
    toast.success(editing ? 'Unit updated' : 'Unit created')
    setDrawerOpen(false)
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    if (items.some((i) => i.unitId === deleteTarget.id)) {
      toast.error('Cannot delete a unit referenced by existing items.')
      setDeleteTarget(null)
      return
    }
    await db.units.delete(deleteTarget.id)
    toast.success('Unit deleted')
    setDeleteTarget(null)
  }

  return (
    <div className="flex flex-col">
      <PageHeader
        title="Units of Measure"
        description="Define measurement units and decimal precision for inventory quantities."
        breadcrumbs={[{ label: 'Items', to: '/items' }, { label: 'Units' }]}
        actions={
          <Button size="sm" onClick={() => openForm()}>
            <Plus className="h-4 w-4" /> New Unit
          </Button>
        }
      />

      <div className="p-4 sm:p-6">
        <div className="overflow-hidden rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)]">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[var(--border-default)] bg-[var(--bg-surface-subtle)] text-[11px] font-semibold uppercase text-[var(--text-secondary)]">
              <tr>
                <th className="px-4 py-2.5">Unit Name</th>
                <th className="px-4 py-2.5">Symbol</th>
                <th className="px-4 py-2.5 text-right">Decimal Precision</th>
                <th className="px-4 py-2.5 text-right">Items</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-default)]">
              {units.map((u) => (
                <tr key={u.id} className="hover:bg-[var(--bg-surface-hover)]/60">
                  <td className="px-4 py-3 font-medium">{u.name}</td>
                  <td className="px-4 py-3 font-mono text-xs">{u.symbol}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{u.precision}</td>
                  <td className="px-4 py-3 text-right tabular-nums font-semibold">
                    {items.filter((i) => i.unitId === u.id).length}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => openForm(u)}
                      className="rounded p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--brand-orange)] cursor-pointer"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(u)}
                      className="ml-1 rounded p-1.5 text-[var(--text-secondary)] hover:bg-[var(--status-danger-bg)] hover:text-[var(--status-danger)] cursor-pointer"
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

      <SideDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        title={editing ? 'Edit Unit' : 'New Unit'}
        footer={
          <>
            <Button variant="outline" onClick={() => setDrawerOpen(false)}>Cancel</Button>
            <Button type="submit" form="unit-form">Save Unit</Button>
          </>
        }
      >
        <form id="unit-form" onSubmit={handleSave} className="space-y-4">
          <FormField label="Unit Name" required>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Pieces" />
          </FormField>
          <div className="grid grid-cols-2 gap-4">
            <FormField label="Symbol" required>
              <Input value={symbol} onChange={(e) => setSymbol(e.target.value)} placeholder="pcs" className="font-mono" />
            </FormField>
            <FormField label="Precision (0-4)">
              <Input type="number" min={0} max={4} value={precision} onChange={(e) => setPrecision(Number(e.target.value))} />
            </FormField>
          </div>
        </form>
      </SideDrawer>

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title={`Delete Unit "${deleteTarget?.name}"?`}
        description="Units not referenced by items can be deleted."
        confirmLabel="Delete"
        onConfirm={handleDelete}
      />
    </div>
  )
}
