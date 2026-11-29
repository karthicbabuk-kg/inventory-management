import * as React from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Plus, Trash2, Upload } from 'lucide-react'
import { toast } from 'sonner'
import type { BomComponent, Category, Item, ItemGroup, TaxRate, Unit, Vendor, Warehouse } from '@/types'
import { saveItem } from '@/services/itemService'
import { SideDrawer } from '@/components/ui/SideDrawer'
import { Button } from '@/components/ui/Button'
import { FormField, Input, SelectInput, Textarea } from '@/components/ui/Input'

const itemSchema = z.object({
  name: z.string().min(2, 'Item name is required'),
  sku: z.string().min(2, 'SKU is required'),
  barcode: z.string().default(''),
  imageUrl: z.string().optional(),
  categoryId: z.string().min(1, 'Select a category'),
  brand: z.string().default(''),
  description: z.string().default(''),
  unitId: z.string().min(1, 'Select a unit'),
  sellingPrice: z.coerce.number().min(0, 'Must be >= 0'),
  purchasePrice: z.coerce.number().min(0, 'Must be >= 0'),
  taxRateId: z.string().min(1, 'Select tax rate'),
  reorderLevel: z.coerce.number().min(0, 'Must be >= 0'),
  openingStock: z.coerce.number().min(0, 'Must be >= 0'),
  openingWarehouseId: z.string().optional(),
  preferredVendorId: z.string().optional(),
  status: z.enum(['active', 'inactive']),
  trackInventory: z.boolean(),
  itemType: z.enum(['standard', 'service', 'group', 'composite']),
  groupId: z.string().optional(),
  trackSerials: z.boolean().optional(),
  trackBatches: z.boolean().optional(),
})

type ItemFormValues = z.infer<typeof itemSchema>

export function ItemFormDrawer({
  open,
  onOpenChange,
  editingItem,
  defaultType = 'standard',
  categories,
  units,
  groups,
  vendors,
  warehouses,
  taxRates,
  allItems,
  onSaved,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  editingItem?: Item | null
  defaultType?: Item['itemType']
  categories: Category[]
  units: Unit[]
  groups: ItemGroup[]
  vendors: Vendor[]
  warehouses: Warehouse[]
  taxRates: TaxRate[]
  allItems: Item[]
  onSaved?: (item: Item) => void
}) {
  const [bomComponents, setBomComponents] = React.useState<BomComponent[]>([])
  const [submitting, setSubmitting] = React.useState(false)

  const defaultTax = taxRates.find((t) => t.isDefault) ?? taxRates[0]
  const activeWarehouses = warehouses.filter((w) => w.status === 'active')

  const form = useForm<ItemFormValues>({
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    resolver: zodResolver(itemSchema) as any,
    defaultValues: {
      name: '',
      sku: '',
      barcode: '',
      imageUrl: '',
      categoryId: categories[0]?.id ?? '',
      brand: '',
      description: '',
      unitId: units[0]?.id ?? '',
      sellingPrice: 0,
      purchasePrice: 0,
      taxRateId: defaultTax?.id ?? 'tax_18',
      reorderLevel: 5,
      openingStock: 0,
      openingWarehouseId: activeWarehouses[0]?.id ?? '',
      preferredVendorId: '',
      status: 'active',
      trackInventory: defaultType !== 'service',
      itemType: defaultType,
      groupId: '',
      trackSerials: false,
      trackBatches: false,
    },
  })

  React.useEffect(() => {
    if (!open) return
    if (editingItem) {
      form.reset({
        name: editingItem.name,
        sku: editingItem.sku,
        barcode: editingItem.barcode,
        imageUrl: editingItem.imageUrl ?? '',
        categoryId: editingItem.categoryId,
        brand: editingItem.brand,
        description: editingItem.description,
        unitId: editingItem.unitId,
        sellingPrice: editingItem.sellingPrice,
        purchasePrice: editingItem.purchasePrice,
        taxRateId: editingItem.taxRateId,
        reorderLevel: editingItem.reorderLevel,
        openingStock: editingItem.openingStock,
        openingWarehouseId: activeWarehouses[0]?.id ?? '',
        preferredVendorId: editingItem.preferredVendorId ?? '',
        status: editingItem.status,
        trackInventory: editingItem.trackInventory,
        itemType: editingItem.itemType,
        groupId: editingItem.groupId ?? '',
        trackSerials: editingItem.trackSerials ?? false,
        trackBatches: editingItem.trackBatches ?? false,
      })
      setBomComponents(editingItem.bomComponents ?? [])
    } else {
      form.reset({
        name: '',
        sku: '',
        barcode: `8904125${Math.floor(10000 + Math.random() * 89999)}`,
        imageUrl: '',
        categoryId: categories[0]?.id ?? '',
        brand: '',
        description: '',
        unitId: units[0]?.id ?? '',
        sellingPrice: 0,
        purchasePrice: 0,
        taxRateId: defaultTax?.id ?? 'tax_18',
        reorderLevel: 5,
        openingStock: 0,
        openingWarehouseId: activeWarehouses[0]?.id ?? '',
        preferredVendorId: vendors[0]?.id ?? '',
        status: 'active',
        trackInventory: defaultType !== 'service',
        itemType: defaultType,
        groupId: '',
        trackSerials: false,
        trackBatches: false,
      })
      setBomComponents([])
    }
  }, [open, editingItem, defaultType])

  const watchedType = form.watch('itemType')
  const watchedImage = form.watch('imageUrl')

  const handleImageFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (file.size > 512 * 1024) {
      toast.error('Please pick an image under 512 KB for local browser storage.')
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        form.setValue('imageUrl', reader.result)
      }
    }
    reader.readAsDataURL(file)
  }

  const componentOptions = allItems.filter(
    (i) => i.itemType !== 'composite' && i.itemType !== 'service' && i.id !== editingItem?.id
  )

  const addBomRow = () => {
    const first = componentOptions[0]
    if (!first) return
    setBomComponents((prev) => [...prev, { itemId: first.id, quantity: 1 }])
  }

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      setSubmitting(true)
      const pickedTax = taxRates.find((t) => t.id === values.taxRateId)
      if (values.itemType === 'composite' && bomComponents.length === 0) {
        toast.error('Composite items require at least one BOM component.')
        setSubmitting(false)
        return
      }

      const saved = await saveItem({
        id: editingItem?.id,
        name: values.name,
        sku: values.sku,
        barcode: values.barcode,
        imageUrl: values.imageUrl || undefined,
        categoryId: values.categoryId,
        brand: values.brand,
        description: values.description,
        unitId: values.unitId,
        sellingPrice: values.sellingPrice,
        purchasePrice: values.purchasePrice,
        taxRateId: values.taxRateId,
        taxRatePercent: pickedTax?.rate ?? 18,
        reorderLevel: values.reorderLevel,
        openingStock: values.openingStock,
        openingWarehouseId: values.openingWarehouseId,
        preferredVendorId: values.preferredVendorId || undefined,
        status: values.status,
        trackInventory: values.itemType === 'service' ? false : values.trackInventory,
        itemType: values.itemType,
        groupId: values.groupId || undefined,
        bomComponents: values.itemType === 'composite' ? bomComponents : undefined,
        trackSerials: values.trackSerials,
        trackBatches: values.trackBatches,
      })
      toast.success(editingItem ? `Updated ${saved.sku}` : `Created item ${saved.sku}`)
      onSaved?.(saved)
      onOpenChange(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save item')
    } finally {
      setSubmitting(false)
    }
  })

  return (
    <SideDrawer
      open={open}
      onOpenChange={onOpenChange}
      title={editingItem ? `Edit Item — ${editingItem.sku}` : 'Create New Item'}
      description="Configure SKU, pricing, GST rate, inventory tracking, and optional BOM."
      widthClass="max-w-2xl"
      footer={
        <>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" form="item-form" disabled={submitting}>
            {submitting ? 'Saving...' : editingItem ? 'Save Changes' : 'Create Item'}
          </Button>
        </>
      }
    >
      <form id="item-form" onSubmit={onSubmit} className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField label="Item Name" required error={form.formState.errors.name?.message}>
            <Input {...form.register('name')} placeholder="e.g. Mixer Grinder 750W" />
          </FormField>
          <FormField label="SKU" required error={form.formState.errors.sku?.message}>
            <Input {...form.register('sku')} placeholder="e.g. KIT-MIX-01" className="font-mono uppercase" />
          </FormField>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <FormField label="Item Type" required>
            <SelectInput {...form.register('itemType')}>
              <option value="standard">Standard Item</option>
              <option value="service">Service Item</option>
              <option value="group">Group Variant</option>
              <option value="composite">Composite Bundle (BOM)</option>
            </SelectInput>
          </FormField>
          <FormField label="Category" required error={form.formState.errors.categoryId?.message}>
            <SelectInput {...form.register('categoryId')}>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </SelectInput>
          </FormField>
          <FormField label="Unit" required error={form.formState.errors.unitId?.message}>
            <SelectInput {...form.register('unitId')}>
              {units.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({u.symbol})
                </option>
              ))}
            </SelectInput>
          </FormField>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <FormField label="Barcode / EAN">
            <Input {...form.register('barcode')} className="font-mono" />
          </FormField>
          <FormField label="Brand">
            <Input {...form.register('brand')} placeholder="e.g. Lenovo, APC" />
          </FormField>
          <FormField label="Status">
            <SelectInput {...form.register('status')}>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </SelectInput>
          </FormField>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <FormField label="Purchase Price (₹)" required error={form.formState.errors.purchasePrice?.message}>
            <Input type="number" step="0.01" {...form.register('purchasePrice')} />
          </FormField>
          <FormField label="Selling Price (₹)" required error={form.formState.errors.sellingPrice?.message}>
            <Input type="number" step="0.01" {...form.register('sellingPrice')} />
          </FormField>
          <FormField label="GST Tax Rate" required>
            <SelectInput {...form.register('taxRateId')}>
              {taxRates.map((tr) => (
                <option key={tr.id} value={tr.id}>
                  {tr.name} ({tr.rate}%)
                </option>
              ))}
            </SelectInput>
          </FormField>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <FormField label="Reorder Level">
            <Input type="number" step="1" {...form.register('reorderLevel')} />
          </FormField>
          <FormField label="Preferred Vendor">
            <SelectInput {...form.register('preferredVendorId')}>
              <option value="">— None —</option>
              {vendors.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.company}
                </option>
              ))}
            </SelectInput>
          </FormField>
          <FormField label="Item Group (Optional)">
            <SelectInput {...form.register('groupId')}>
              <option value="">— Standalone —</option>
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </SelectInput>
          </FormField>
        </div>

        {!editingItem && watchedType !== 'service' && (
          <div className="grid grid-cols-1 gap-4 rounded-[6px] border border-[var(--border-default)] bg-[var(--bg-surface-subtle)] p-3 sm:grid-cols-2">
            <FormField label="Opening Stock Quantity" hint="Recorded automatically in stock movement history">
              <Input type="number" min={0} step="1" {...form.register('openingStock')} />
            </FormField>
            <FormField label="Opening Warehouse">
              <SelectInput {...form.register('openingWarehouseId')}>
                {activeWarehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name} ({w.code})
                  </option>
                ))}
              </SelectInput>
            </FormField>
          </div>
        )}

        {watchedType !== 'service' && (
          <div className="flex flex-wrap gap-6 rounded-[6px] border border-[var(--border-default)] px-4 py-3 text-xs">
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" {...form.register('trackInventory')} className="accent-[var(--brand-orange)]" />
              <span className="font-medium">Track Inventory Balances</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" {...form.register('trackSerials')} className="accent-[var(--brand-orange)]" />
              <span>Track Serial Numbers</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" {...form.register('trackBatches')} className="accent-[var(--brand-orange)]" />
              <span>Track Batch &amp; Expiry</span>
            </label>
          </div>
        )}

        {watchedType === 'composite' && (
          <div className="space-y-2 rounded-[6px] border border-[var(--brand-aubergine)]/30 bg-[var(--brand-aubergine)]/5 p-3.5">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-xs font-bold text-[var(--text-primary)]">
                  Bill of Materials (BOM Components)
                </h4>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  Components consumed when assembling 1 unit of this composite item.
                </p>
              </div>
              <Button type="button" size="sm" variant="outline" onClick={addBomRow}>
                <Plus className="h-3.5 w-3.5" /> Add Component
              </Button>
            </div>
            <div className="space-y-2">
              {bomComponents.map((comp, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <SelectInput
                    value={comp.itemId}
                    onChange={(e) =>
                      setBomComponents((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, itemId: e.target.value } : row))
                      )
                    }
                    className="h-8 text-xs flex-1"
                  >
                    {componentOptions.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.sku} — {opt.name}
                      </option>
                    ))}
                  </SelectInput>
                  <Input
                    type="number"
                    min={1}
                    value={comp.quantity}
                    onChange={(e) =>
                      setBomComponents((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, quantity: Math.max(1, Number(e.target.value) || 1) } : row
                        )
                      )
                    }
                    className="h-8 w-20 text-xs text-right"
                  />
                  <button
                    type="button"
                    onClick={() => setBomComponents((prev) => prev.filter((_, i) => i !== idx))}
                    className="rounded p-1.5 text-[var(--text-muted)] hover:bg-[var(--status-danger-bg)] hover:text-[var(--status-danger)] cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField label="Product Image URL or Upload">
            <div className="flex gap-2">
              <Input {...form.register('imageUrl')} placeholder="https://... or upload" />
              <label className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-[6px] border border-[var(--border-default)] bg-[var(--bg-surface-subtle)] px-3 text-xs font-medium hover:bg-[var(--bg-surface-hover)]">
                <Upload className="h-3.5 w-3.5" />
                Upload
                <input type="file" accept="image/*" onChange={handleImageFile} className="hidden" />
              </label>
            </div>
            {watchedImage && (
              <img
                src={watchedImage}
                alt="Preview"
                className="mt-2 h-16 w-16 rounded border border-[var(--border-default)] object-cover"
              />
            )}
          </FormField>
          <FormField label="Description">
            <Textarea {...form.register('description')} placeholder="Technical specs, warranty or HSN notes..." />
          </FormField>
        </div>
      </form>
    </SideDrawer>
  )
}
