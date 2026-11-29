import * as React from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Edit3, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { db } from '@/database/db'
import type { Category } from '@/types'
import { generateId } from '@/utils/format'
import { PageHeader } from '@/components/ui/PageHeader'
import { Button } from '@/components/ui/Button'
import { FormField, Input, Textarea } from '@/components/ui/Input'
import { SideDrawer } from '@/components/ui/SideDrawer'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'

export function CategoriesPage() {
  const categories = useLiveQuery(() => db.categories.toArray(), []) ?? []
  const items = useLiveQuery(() => db.items.toArray(), []) ?? []

  const [drawerOpen, setDrawerOpen] = React.useState(false)
  const [editing, setEditing] = React.useState<Category | null>(null)
  const [name, setName] = React.useState('')
  const [code, setCode] = React.useState('')
  const [color, setColor] = React.useState('#E95420')
  const [description, setDescription] = React.useState('')
  const [deleteTarget, setDeleteTarget] = React.useState<Category | null>(null)

  const openForm = (cat?: Category) => {
    setEditing(cat ?? null)
    setName(cat?.name ?? '')
    setCode(cat?.code ?? '')
    setColor(cat?.color ?? '#E95420')
    setDescription(cat?.description ?? '')
    setDrawerOpen(true)
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim() || !code.trim()) {
      toast.error('Name and code are required.')
      return
    }
    const record: Category = {
      id: editing?.id ?? generateId('cat'),
      name: name.trim(),
      code: code.trim().toUpperCase(),
      color,
      description: description.trim(),
      createdAt: editing?.createdAt ?? new Date().toISOString(),
    }
    await db.categories.put(record)
    toast.success(editing ? 'Category updated' : 'Category created')
    setDrawerOpen(false)
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    const inUse = items.some((i) => i.categoryId === deleteTarget.id)
    if (inUse) {
      toast.error('Cannot delete a category assigned to existing items.')
      setDeleteTarget(null)
      return
    }
    await db.categories.delete(deleteTarget.id)
    toast.success('Category deleted')
    setDeleteTarget(null)
  }

  return (
    <div className="flex flex-col">
      <PageHeader
        title="Item Categories"
        description="Organize inventory items into structured product lines."
        breadcrumbs={[{ label: 'Items', to: '/items' }, { label: 'Categories' }]}
        actions={
          <Button size="sm" onClick={() => openForm()}>
            <Plus className="h-4 w-4" /> New Category
          </Button>
        }
      />

      <div className="p-4 sm:p-6">
        <div className="overflow-hidden rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)]">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[var(--border-default)] bg-[var(--bg-surface-subtle)] text-[11px] font-semibold uppercase text-[var(--text-secondary)]">
              <tr>
                <th className="px-4 py-2.5">Category</th>
                <th className="px-4 py-2.5">Code</th>
                <th className="px-4 py-2.5">Description</th>
                <th className="px-4 py-2.5 text-right">Items</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-default)]">
              {categories.map((cat) => {
                const count = items.filter((i) => i.categoryId === cat.id).length
                return (
                  <tr key={cat.id} className="hover:bg-[var(--bg-surface-hover)]/60">
                    <td className="px-4 py-3 font-medium">
                      <span className="inline-flex items-center gap-2">
                        <span className="h-3 w-3 rounded-full" style={{ backgroundColor: cat.color }} />
                        {cat.name}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">{cat.code}</td>
                    <td className="px-4 py-3 text-xs text-[var(--text-secondary)]">{cat.description}</td>
                    <td className="px-4 py-3 text-right tabular-nums font-semibold">{count}</td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => openForm(cat)}
                        className="rounded p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--brand-orange)] cursor-pointer"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(cat)}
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
        title={editing ? 'Edit Category' : 'New Category'}
        footer={
          <>
            <Button variant="outline" onClick={() => setDrawerOpen(false)}>Cancel</Button>
            <Button type="submit" form="cat-form">Save Category</Button>
          </>
        }
      >
        <form id="cat-form" onSubmit={handleSave} className="space-y-4">
          <FormField label="Category Name" required>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Kitchen Appliances" />
          </FormField>
          <div className="grid grid-cols-2 gap-4">
            <FormField label="Short Code" required>
              <Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="NET" className="font-mono uppercase" />
            </FormField>
            <FormField label="Accent Color">
              <Input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-9 p-1" />
            </FormField>
          </div>
          <FormField label="Description">
            <Textarea value={description} onChange={(e) => setDescription(e.target.value)} />
          </FormField>
        </form>
      </SideDrawer>

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title={`Delete Category "${deleteTarget?.name}"?`}
        description="Categories not used by any item can be safely deleted."
        confirmLabel="Delete"
        onConfirm={handleDelete}
      />
    </div>
  )
}
