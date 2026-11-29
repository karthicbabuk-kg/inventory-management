import * as React from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate } from 'react-router-dom'
import {
  Database,
  Download,
  HardDrive,
  Moon,
  Plus,
  RotateCcw,
  Save,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react'
import { toast } from 'sonner'
import { db } from '@/database/db'
import { createDefaultSettings } from '@/database/seed'
import type { AppSettings, FullBackupPayload } from '@/types'
import { exportFullBackup, resetToSampleData, restoreFullBackup } from '@/services/backupService'
import { useUIStore } from '@/stores/uiStore'
import { downloadBlob, exportToCsv } from '@/utils/export'
import { generateId } from '@/utils/format'
import { PageHeader } from '@/components/ui/PageHeader'
import { Button } from '@/components/ui/Button'
import { FormField, Input, SelectInput, Textarea } from '@/components/ui/Input'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'

export function SettingsPage() {
  const navigate = useNavigate()
  const { theme, setTheme } = useUIStore()

  const storedSettings = useLiveQuery(() => db.settings.get('default'), [])
  const warehouses = useLiveQuery(() => db.warehouses.toArray(), []) ?? []

  const [form, setForm] = React.useState<AppSettings>(() => createDefaultSettings())
  const [newTaxName, setNewTaxName] = React.useState('')
  const [newTaxRate, setNewTaxRate] = React.useState(18)
  const [newMethod, setNewMethod] = React.useState('')
  const [resetConfirmOpen, setResetConfirmOpen] = React.useState(false)
  const [resetting, setResetting] = React.useState(false)

  const importInputRef = React.useRef<HTMLInputElement | null>(null)

  React.useEffect(() => {
    if (storedSettings) {
      setForm(storedSettings)
    }
  }, [storedSettings])

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault()
    await db.settings.put({ ...form, updatedAt: new Date().toISOString() })
    toast.success('Workspace settings saved to IndexedDB')
  }

  const handleAddTaxRate = () => {
    if (!newTaxName.trim()) return
    setForm((prev) => ({
      ...prev,
      taxRates: [
        ...prev.taxRates,
        { id: generateId('tax'), name: newTaxName.trim(), rate: Number(newTaxRate) || 0 },
      ],
    }))
    setNewTaxName('')
  }

  const handleAddPaymentMethod = () => {
    if (!newMethod.trim()) return
    setForm((prev) => ({
      ...prev,
      paymentMethods: Array.from(new Set([...prev.paymentMethods, newMethod.trim()])),
    }))
    setNewMethod('')
  }

  const handleExportBackup = async () => {
    const payload = await exportFullBackup()
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
    const stamp = new Date().toISOString().slice(0, 10)
    downloadBlob(blob, `stockpilot-backup-${stamp}.json`)
    toast.success('Complete workspace backup downloaded')
  }

  const handleImportBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      const text = await file.text()
      const parsed = JSON.parse(text) as FullBackupPayload
      await restoreFullBackup(parsed)
      toast.success('Workspace backup restored successfully')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to restore backup')
    }
  }

  const handleResetDemo = async () => {
    try {
      setResetting(true)
      await resetToSampleData()
      toast.success('Demo workspace restored to initial sample records')
      setResetConfirmOpen(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Reset failed')
    } finally {
      setResetting(false)
    }
  }

  const exportCsvEntity = async (entity: 'items' | 'customers' | 'vendors' | 'invoices' | 'movements') => {
    if (entity === 'items') {
      const rows = await db.items.toArray()
      exportToCsv(
        'items.csv',
        ['SKU', 'Name', 'Type', 'PurchasePrice', 'SellingPrice', 'TaxRate%', 'ReorderLevel', 'Status'],
        rows.map((r) => [r.sku, r.name, r.itemType, r.purchasePrice, r.sellingPrice, r.taxRatePercent, r.reorderLevel, r.status])
      )
    } else if (entity === 'customers') {
      const rows = await db.customers.toArray()
      exportToCsv(
        'customers.csv',
        ['Company', 'Name', 'Email', 'Phone', 'City', 'GSTIN', 'Terms'],
        rows.map((r) => [r.company, r.name, r.email, r.phone, r.city, r.gstNumber, r.paymentTerms])
      )
    } else if (entity === 'vendors') {
      const rows = await db.vendors.toArray()
      exportToCsv(
        'vendors.csv',
        ['Company', 'Name', 'Email', 'Phone', 'City', 'GSTIN', 'Terms'],
        rows.map((r) => [r.company, r.name, r.email, r.phone, r.city, r.gstNumber, r.paymentTerms])
      )
    } else if (entity === 'invoices') {
      const rows = await db.invoices.toArray()
      exportToCsv(
        'invoices.csv',
        ['Invoice#', 'Date', 'DueDate', 'Status', 'Total', 'Paid'],
        rows.map((r) => [r.invoiceNumber, r.invoiceDate, r.dueDate, r.status, r.total, r.paidAmount])
      )
    } else {
      const rows = await db.stockMovements.toArray()
      exportToCsv(
        'stock-movements.csv',
        ['Date', 'ItemID', 'WarehouseID', 'Type', 'Change', 'BalanceAfter', 'Reference'],
        rows.map((r) => [r.date, r.itemId, r.warehouseId, r.movementType, r.quantityChange, r.balanceAfter, r.referenceNumber])
      )
    }
    toast.success(`Exported ${entity}.csv`)
  }

  return (
    <div className="flex flex-col">
      <PageHeader
        title="Workspace Settings & Data Management"
        description="Configure organization profile, Indian GST tax slabs, numbering sequences, inventory rules, theme, and backups."
        breadcrumbs={[{ label: 'Settings' }]}
        actions={
          <Button size="sm" type="submit" form="settings-form">
            <Save className="h-4 w-4" /> Save Settings
          </Button>
        }
      />

      <div className="p-4 sm:p-6 space-y-6 max-w-5xl">
        {/* Browser-only storage notice */}
        <div className="flex items-start gap-3 rounded-[8px] border border-[var(--brand-orange)]/35 bg-[var(--brand-orange-soft)] p-4 text-xs">
          <HardDrive className="mt-0.5 h-5 w-5 shrink-0 text-[var(--brand-orange)]" />
          <div className="space-y-1">
            <div className="font-bold text-[var(--text-primary)]">
              Local Browser Storage Notice (No Backend Server)
            </div>
            <p className="text-[var(--text-secondary)] leading-relaxed">
              StockPilot stores all operational records in <strong>this browser&apos;s IndexedDB</strong> on your current device, and UI preferences (theme, sidebar state) in <code>localStorage</code>. Data is private to this browser and device—export a JSON backup below before clearing browser data or moving to another device.
            </p>
          </div>
        </div>

        {/* Data Management & Backup */}
        <section className="rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Database className="h-4 w-4 text-[var(--brand-orange)]" />
            <h2 className="text-sm font-bold">Demo Data Management, Backup &amp; Restore</h2>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={handleExportBackup}>
              <Download className="h-3.5 w-3.5" /> Export Complete JSON Backup
            </Button>
            <input
              ref={importInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleImportBackup}
              className="hidden"
            />
            <Button size="sm" variant="outline" onClick={() => importInputRef.current?.click()}>
              <Upload className="h-3.5 w-3.5" /> Import JSON Backup
            </Button>
            <Button size="sm" variant="danger" onClick={() => setResetConfirmOpen(true)}>
              <RotateCcw className="h-3.5 w-3.5" /> Reset &amp; Restore Demo Data
            </Button>
          </div>

          <div className="pt-2 border-t border-[var(--border-default)]">
            <div className="text-xs font-semibold text-[var(--text-secondary)] mb-2">
              Export Individual CSV Tables
            </div>
            <div className="flex flex-wrap gap-2">
              {(['items', 'customers', 'vendors', 'invoices', 'movements'] as const).map((ent) => (
                <Button key={ent} size="sm" variant="outline" onClick={() => exportCsvEntity(ent)}>
                  <Download className="h-3 w-3" /> {ent}.csv
                </Button>
              ))}
            </div>
          </div>
        </section>

        <form id="settings-form" onSubmit={handleSaveSettings} className="space-y-6">
          {/* Organization Profile & Localization */}
          <section className="rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] p-5 space-y-4">
            <h2 className="text-sm font-bold">Organization Profile &amp; Localization</h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField label="Company Name">
                <Input
                  value={form.organization.companyName}
                  onChange={(e) =>
                    setForm({ ...form, organization: { ...form.organization, companyName: e.target.value } })
                  }
                />
              </FormField>
              <FormField label="Workspace Display Name">
                <Input
                  value={form.organization.workspaceName}
                  onChange={(e) =>
                    setForm({ ...form, organization: { ...form.organization, workspaceName: e.target.value } })
                  }
                />
              </FormField>
              <FormField label="GSTIN">
                <Input
                  value={form.organization.gstNumber}
                  onChange={(e) =>
                    setForm({ ...form, organization: { ...form.organization, gstNumber: e.target.value } })
                  }
                  className="font-mono uppercase"
                />
              </FormField>
              <FormField label="Contact Email">
                <Input
                  value={form.organization.email}
                  onChange={(e) =>
                    setForm({ ...form, organization: { ...form.organization, email: e.target.value } })
                  }
                />
              </FormField>
            </div>
            <FormField label="Registered Address">
              <Textarea
                value={form.organization.address}
                onChange={(e) =>
                  setForm({ ...form, organization: { ...form.organization, address: e.target.value } })
                }
              />
            </FormField>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <FormField label="Currency">
                <SelectInput
                  value={form.currencyCode}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      currencyCode: e.target.value,
                      currencySymbol: e.target.value === 'INR' ? '₹' : '$',
                    })
                  }
                >
                  <option value="INR">INR (₹) — Indian Rupee</option>
                  <option value="USD">USD ($) — US Dollar</option>
                </SelectInput>
              </FormField>
              <FormField label="Timezone">
                <SelectInput
                  value={form.timezone}
                  onChange={(e) => setForm({ ...form, timezone: e.target.value })}
                >
                  <option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
                  <option value="UTC">UTC</option>
                </SelectInput>
              </FormField>
              <FormField label="Date Format">
                <SelectInput
                  value={form.dateFormat}
                  onChange={(e) => setForm({ ...form, dateFormat: e.target.value })}
                >
                  <option value="DD/MM/YYYY">DD/MM/YYYY</option>
                  <option value="YYYY-MM-DD">YYYY-MM-DD</option>
                </SelectInput>
              </FormField>
            </div>
          </section>

          {/* Theme & Inventory / Warehouse Preferences */}
          <section className="rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] p-5 space-y-4">
            <h2 className="text-sm font-bold">Theme, Warehouse &amp; Inventory Preferences</h2>
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-xs font-medium text-[var(--text-secondary)]">Appearance:</span>
              <Button
                type="button"
                size="sm"
                variant={theme === 'light' ? 'primary' : 'outline'}
                onClick={() => setTheme('light')}
              >
                <Sun className="h-3.5 w-3.5" /> Light
              </Button>
              <Button
                type="button"
                size="sm"
                variant={theme === 'dark' ? 'primary' : 'outline'}
                onClick={() => setTheme('dark')}
              >
                <Moon className="h-3.5 w-3.5" /> Dark
              </Button>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField label="Default Warehouse">
                <SelectInput
                  value={form.defaultWarehouseId}
                  onChange={(e) => setForm({ ...form, defaultWarehouseId: e.target.value })}
                >
                  {warehouses.map((w) => (
                    <option key={w.id} value={w.id}>{w.name} ({w.code})</option>
                  ))}
                </SelectInput>
              </FormField>
              <div className="flex flex-col justify-center gap-2 text-xs pt-2">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.allowBackorders}
                    onChange={(e) => setForm({ ...form, allowBackorders: e.target.checked })}
                    className="accent-[var(--brand-orange)]"
                  />
                  <span>Allow Sales Order backorders when available stock is insufficient</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.allowNegativeStock}
                    onChange={(e) => setForm({ ...form, allowNegativeStock: e.target.checked })}
                    className="accent-[var(--brand-orange)]"
                  />
                  <span>Allow negative physical stock adjustments</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.lowStockAlertEnabled}
                    onChange={(e) => setForm({ ...form, lowStockAlertEnabled: e.target.checked })}
                    className="accent-[var(--brand-orange)]"
                  />
                  <span>Enable low-stock &amp; expiry notifications</span>
                </label>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 pt-2 border-t border-[var(--border-default)] text-xs">
              <Button type="button" size="sm" variant="outline" onClick={() => navigate('/items/categories')}>
                Manage Categories
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={() => navigate('/items/units')}>
                Manage Units
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={() => navigate('/inventory/warehouses')}>
                Manage Warehouses
              </Button>
            </div>
          </section>

          {/* Configurable GST Tax Rates & Payment Methods */}
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <section className="rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] p-5 space-y-3">
              <h2 className="text-sm font-bold">GST Tax Rates</h2>
              <div className="space-y-1.5 text-xs">
                {form.taxRates.map((tr) => (
                  <div
                    key={tr.id}
                    className="flex items-center justify-between rounded border border-[var(--border-default)] px-3 py-2"
                  >
                    <span>
                      <strong>{tr.name}</strong> ({tr.rate}%)
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setForm({ ...form, taxRates: form.taxRates.filter((t) => t.id !== tr.id) })
                      }
                      className="text-[var(--text-muted)] hover:text-[var(--status-danger)] cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
              <div className="flex gap-2 pt-1">
                <Input
                  placeholder="Tax name (e.g. GST 18%)"
                  value={newTaxName}
                  onChange={(e) => setNewTaxName(e.target.value)}
                  className="h-8 text-xs"
                />
                <Input
                  type="number"
                  min={0}
                  max={50}
                  value={newTaxRate}
                  onChange={(e) => setNewTaxRate(Number(e.target.value))}
                  className="h-8 w-20 text-xs"
                />
                <Button type="button" size="sm" variant="outline" onClick={handleAddTaxRate}>
                  <Plus className="h-3.5 w-3.5" />
                </Button>
              </div>
            </section>

            <section className="rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] p-5 space-y-3">
              <h2 className="text-sm font-bold">Payment Methods</h2>
              <div className="flex flex-wrap gap-2">
                {form.paymentMethods.map((m) => (
                  <span
                    key={m}
                    className="inline-flex items-center gap-1.5 rounded-[5px] border border-[var(--border-default)] bg-[var(--bg-surface-subtle)] px-2.5 py-1 text-xs"
                  >
                    {m}
                    <button
                      type="button"
                      onClick={() =>
                        setForm({ ...form, paymentMethods: form.paymentMethods.filter((x) => x !== m) })
                      }
                      className="text-[var(--text-muted)] hover:text-[var(--status-danger)] cursor-pointer"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
              <div className="flex gap-2 pt-1">
                <Input
                  placeholder="Add payment method..."
                  value={newMethod}
                  onChange={(e) => setNewMethod(e.target.value)}
                  className="h-8 text-xs"
                />
                <Button type="button" size="sm" variant="outline" onClick={handleAddPaymentMethod}>
                  <Plus className="h-3.5 w-3.5" /> Add
                </Button>
              </div>
            </section>
          </div>

          {/* Numbering Sequences */}
          <section className="rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] p-5 space-y-3">
            <h2 className="text-sm font-bold">Document Numbering Sequences</h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {(Object.keys(form.sequences) as Array<keyof AppSettings['sequences']>).map((key) => {
                const seq = form.sequences[key]
                return (
                  <div
                    key={key}
                    className="rounded-[6px] border border-[var(--border-default)] bg-[var(--bg-surface-subtle)] p-2.5 text-xs space-y-1.5"
                  >
                    <div className="font-bold uppercase text-[var(--text-secondary)]">{key}</div>
                    <Input
                      value={seq.prefix}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          sequences: {
                            ...form.sequences,
                            [key]: { ...seq, prefix: e.target.value },
                          },
                        })
                      }
                      className="h-7 font-mono text-xs"
                    />
                    <Input
                      type="number"
                      min={1}
                      value={seq.nextNumber}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          sequences: {
                            ...form.sequences,
                            [key]: { ...seq, nextNumber: Math.max(1, Number(e.target.value) || 1) },
                          },
                        })
                      }
                      className="h-7 font-mono text-xs"
                    />
                  </div>
                )
              })}
            </div>
          </section>
        </form>
      </div>

      <ConfirmDialog
        open={resetConfirmOpen}
        onOpenChange={setResetConfirmOpen}
        title="Reset Workspace & Restore Sample Data?"
        description="Warning: This will permanently erase all custom items, orders, invoices, and stock movements currently stored in this browser's IndexedDB and replace them with the initial demo dataset."
        confirmLabel="Yes, Reset Demo Data"
        loading={resetting}
        onConfirm={handleResetDemo}
      />
    </div>
  )
}
