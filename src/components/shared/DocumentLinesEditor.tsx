import { Plus, Trash2 } from 'lucide-react'
import type { DocumentLineItem, Item } from '@/types'
import { calculateLineTotals, formatCurrency } from '@/utils/format'
import { Button } from '@/components/ui/Button'
import { Input, SelectInput } from '@/components/ui/Input'

export function DocumentLinesEditor({
  lines,
  items,
  mode,
  onChange,
  currencySymbol = '₹',
}: {
  lines: DocumentLineItem[]
  items: Item[]
  mode: 'purchase' | 'sales'
  onChange: (lines: DocumentLineItem[]) => void
  currencySymbol?: string
}) {
  const activeItems = items.filter((i) => i.status === 'active')

  const handleAddLine = () => {
    const first = activeItems[0]
    if (!first) return
    const rate = mode === 'purchase' ? first.purchasePrice : first.sellingPrice
    const calc = calculateLineTotals(1, rate, 0, first.taxRatePercent)
    onChange([
      ...lines,
      {
        id: `line_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        itemId: first.id,
        itemName: first.name,
        sku: first.sku,
        quantity: 1,
        rate,
        discountPercent: 0,
        taxRatePercent: first.taxRatePercent,
        lineTotal: calc.lineTotal,
      },
    ])
  }

  const updateLine = (index: number, patch: Partial<DocumentLineItem>) => {
    const updated = lines.map((line, idx) => {
      if (idx !== index) return line
      const next = { ...line, ...patch }
      if (patch.itemId) {
        const picked = items.find((i) => i.id === patch.itemId)
        if (picked) {
          next.itemName = picked.name
          next.sku = picked.sku
          next.rate = mode === 'purchase' ? picked.purchasePrice : picked.sellingPrice
          next.taxRatePercent = picked.taxRatePercent
        }
      }
      const calc = calculateLineTotals(
        next.quantity,
        next.rate,
        next.discountPercent,
        next.taxRatePercent
      )
      next.lineTotal = calc.lineTotal
      return next
    })
    onChange(updated)
  }

  const removeLine = (index: number) => {
    onChange(lines.filter((_, idx) => idx !== index))
  }

  return (
    <div className="space-y-2">
      <div className="overflow-x-auto rounded-[6px] border border-[var(--border-default)]">
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="border-b border-[var(--border-default)] bg-[var(--bg-surface-subtle)] text-[11px] font-semibold uppercase text-[var(--text-secondary)]">
              <th className="px-3 py-2 text-left min-w-[220px]">Item</th>
              <th className="px-2 py-2 text-right w-24">Qty</th>
              <th className="px-2 py-2 text-right w-28">Rate ({currencySymbol})</th>
              <th className="px-2 py-2 text-right w-20">Disc %</th>
              <th className="px-2 py-2 text-right w-20">Tax %</th>
              <th className="px-3 py-2 text-right w-28">Line Total</th>
              <th className="px-2 py-2 w-10" />
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-default)]">
            {lines.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-6 text-center text-[var(--text-muted)]">
                  No line items added yet. Click &ldquo;Add Line Item&rdquo; below.
                </td>
              </tr>
            ) : (
              lines.map((line, idx) => (
                <tr key={line.id} className="bg-[var(--bg-surface)]">
                  <td className="px-2 py-2">
                    <SelectInput
                      value={line.itemId}
                      onChange={(e) => updateLine(idx, { itemId: e.target.value })}
                      className="h-8 text-xs"
                    >
                      {activeItems.map((itm) => (
                        <option key={itm.id} value={itm.id}>
                          {itm.sku} — {itm.name}
                        </option>
                      ))}
                    </SelectInput>
                  </td>
                  <td className="px-2 py-2">
                    <Input
                      type="number"
                      min={1}
                      step="1"
                      value={line.quantity}
                      onChange={(e) =>
                        updateLine(idx, { quantity: Math.max(1, Number(e.target.value) || 0) })
                      }
                      className="h-8 text-right text-xs tabular-nums"
                    />
                  </td>
                  <td className="px-2 py-2">
                    <Input
                      type="number"
                      min={0}
                      step="0.01"
                      value={line.rate}
                      onChange={(e) =>
                        updateLine(idx, { rate: Math.max(0, Number(e.target.value) || 0) })
                      }
                      className="h-8 text-right text-xs tabular-nums"
                    />
                  </td>
                  <td className="px-2 py-2">
                    <Input
                      type="number"
                      min={0}
                      max={100}
                      step="0.5"
                      value={line.discountPercent}
                      onChange={(e) =>
                        updateLine(idx, {
                          discountPercent: Math.min(100, Math.max(0, Number(e.target.value) || 0)),
                        })
                      }
                      className="h-8 text-right text-xs tabular-nums"
                    />
                  </td>
                  <td className="px-2 py-2">
                    <Input
                      type="number"
                      min={0}
                      max={50}
                      step="1"
                      value={line.taxRatePercent}
                      onChange={(e) =>
                        updateLine(idx, {
                          taxRatePercent: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="h-8 text-right text-xs tabular-nums"
                    />
                  </td>
                  <td className="px-3 py-2 text-right font-semibold tabular-nums">
                    {formatCurrency(line.lineTotal, currencySymbol)}
                  </td>
                  <td className="px-2 py-2 text-center">
                    <button
                      type="button"
                      onClick={() => removeLine(idx)}
                      aria-label="Remove line"
                      className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--status-danger-bg)] hover:text-[var(--status-danger)] cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      <Button type="button" variant="outline" size="sm" onClick={handleAddLine}>
        <Plus className="h-3.5 w-3.5" />
        Add Line Item
      </Button>
    </div>
  )
}
