import * as React from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Edit3, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { db } from '@/database/db'
import type { ItemGroup } from '@/types'
import { generateId } from '@/utils/format'
import { PageHeader } from '@/components/ui/PageHeader'
import { Button } from '@/components/ui/Button'
import { FormField, Input, SelectInput, Textarea } from '@/components/ui/Input'
import { SideDrawer } from '@/components/ui/SideDrawer'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'

export function ItemGroupsPage() {
  const groups = useLiveQuery(() => db.itemGroups.toArray(), []) ?? []
  const categories = useLiveQuery(() => db.categories.toArray(), []) ?? []
  const units = useLiveQuery(() => db.units.toArray(), []) ?? []
  const items = useLiveQuery(() => db.items.toArray(), []) ?? []

  const [drawerOpen, setDrawerOpen] = React.useState(false)
  const [editing, setEditing] = React.useState<ItemGroup | null>(null)
  const [name, setName] = React.useState('')
  const [description, setDescription] = React.useState('')
  const [categoryId, setCategoryId] = React.useState('')
  const [unitId, setUnitId] = React.useState('')
  const [attributesText, setAttributesText] = React.useState('Size, Color')
  const [deleteTarget, setDeleteTarget] = React.useState<ItemGroup | null>(null)

  const catMap = new Map(categories.map((c) => [c.id, c.name]))
  const unitMap = new Map(units.map((u) => [u.id, u.symbol]))

  const openForm = (grp?: ItemGroup) => {
    setEditing(grp ?? null)
    setName(grp?.name ?? '')
    setDescription(grp?.description ?? '')
    setCategoryId(grp?.categoryId ?? categories[0]?.id ?? '')
    setUnitId(grp?.unitId ?? units[0]?.id ?? '')
    setAttributesText(grp?.attributes.join(', ') ?? 'Capacity, Form Factor')
    setDrawerOpen(true)
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) {
      toast.error('Group name is required.')
      return
    }
    const attributes = attributesText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
    await db.itemGroups.put({
      id: editing?.id ?? generateId('grp'),
      name: name.trim(),
      description: description.trim(),
      categoryId,
      unitId,
      attributes,
      createdAt: editing?.createdAt ?? new Date().toISOString(),
    })
    toast.success(editing ? 'Item group updated' : 'Item group created')
    setDrawerOpen(false)
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    await db.itemGroups.delete(deleteTarget.id)
    toast.success('Item group deleted')
    setDeleteTarget(null)
  }

  return (
    <div className="flex flex-col">
      <PageHeader
        title="Item Groups"
        description="Group variant SKUs sharing attributes such as capacity, length, or rating."
        breadcrumbs={[{ label: 'Items', to: '/items' }, { label: 'Item Groups' }]}
        actions={
          <Button size="sm" onClick={() => openForm()}>
            <Plus className="h-4 w-4" /> New Item Group
          </Button>
        }
      />

      <div className="p-4 sm:p-6">
        <div className="overflow-hidden rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)]">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[var(--border-default)] bg-[var(--bg-surface-subtle)] text-[11px] font-semibold uppercase text-[var(--text-secondary)]">
              <tr>
                <th className="px-4 py-2.5">Group Name</th>
                <th className="px-4 py-2.5">Category</th>
                <th className="px-4 py-2.5">Attributes</th>
                <th className="px-4 py-2.5">Unit</th>
                <th className="px-4 py-2.5 text-right">Linked SKUs</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-default)]">
              {groups.map((grp) => {
                const linked = items.filter((i) => i.groupId === grp.id)
                return (
                  <tr key={grp.id} className="hover:bg-[var(--bg-surface-hover)]/60">
                    <td className="px-4 py-3">
                      <div className="font-medium">{grp.name}</div>
                      <div className="text-xs text-[var(--text-secondary)]">{grp.description}</div>
                    </td>
                    <td className="px-4 py-3 text-xs">{catMap.get(grp.categoryId) ?? '—'}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {grp.attributes.map((attr) => (
                          <span
                            key={attr}
                            className="rounded bg-[var(--bg-surface-subtle)] border border-[var(--border-default)] px-2 py-0.5 text-[11px]"
                          >
                            {attr}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">{unitMap.get(grp.unitId) ?? 'pcs'}</td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums">{linked.length}</td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => openForm(grp)}
                        className="rounded p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--brand-orange)] cursor-pointer"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(grp)}
                        className="ml-1 rounded p-1.5 text-[var(--text-secondary)] hover:bg-[var(--status-danger-bg)] hover:text-[var(--status-danger)] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      <SideDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        title={editing ? 'Edit Item Group' : 'New Item Group'}
        footer={
          <>
            <Button variant="outline" onClick={() => setDrawerOpen(false)}>Cancel</Button>
            <Button type="submit" form="grp-form">Save Group</Button>
          </>
        }
      >
        <form id="grp-form" onSubmit={handleSave} className="space-y-4">
          <FormField label="Group Name" required>
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </FormField>
          <div className="grid grid-cols-2 gap-4">
            <FormField label="Category">
              <SelectInput value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </SelectInput>
            </FormField>
            <FormField label="Unit">
              <SelectInput value={unitId} onChange={(e) => setUnitId(e.target.value)}>
                {units.map((u) => (
                  <option key={u.id} value={u.id}>{u.name} ({u.symbol})</option>
                ))}
              </SelectInput>
            </FormField>
          </div>
          <FormField label="Variant Attributes (comma-separated)">
            <Input value={attributesText} onChange={(e) => setAttributesText(e.target.value)} />
          </FormField>
          <FormField label="Description">
            <Textarea value={description} onChange={(e) => setDescription(e.target.value)} />
          </FormField>
        </form>
      </SideDrawer>

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title={`Delete Group "${deleteTarget?.name}"?`}
        description="Existing variant items will become standalone items."
        confirmLabel="Delete"
        onConfirm={handleDelete}
      />
    </div>
  )
}
