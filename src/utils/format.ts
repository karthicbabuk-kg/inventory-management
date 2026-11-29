import { format, parseISO, isValid } from 'date-fns'
import type { DocumentLineItem, NumberingSequence } from '@/types'

export function generateId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 12)}`
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`
}

export function formatCurrency(amount: number, symbol = '₹'): string {
  const safe = Number.isFinite(amount) ? amount : 0
  return `${symbol}${safe.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

export function formatCompactCurrency(amount: number, symbol = '₹'): string {
  const safe = Number.isFinite(amount) ? amount : 0
  if (Math.abs(safe) >= 10_000_000) {
    return `${symbol}${(safe / 10_000_000).toFixed(2)} Cr`
  }
  if (Math.abs(safe) >= 100_000) {
    return `${symbol}${(safe / 100_000).toFixed(2)} L`
  }
  return formatCurrency(safe, symbol)
}

export function formatDate(dateInput?: string | Date | null, dateFmt = 'dd/MM/yyyy'): string {
  if (!dateInput) return '—'
  const date = typeof dateInput === 'string' ? parseISO(dateInput) : dateInput
  if (!isValid(date)) {
    const fallback = typeof dateInput === 'string' ? new Date(dateInput) : dateInput
    return isValid(fallback) ? format(fallback, dateFmt) : String(dateInput)
  }
  return format(date, dateFmt)
}

export function formatDateTime(dateInput?: string | Date | null): string {
  return formatDate(dateInput, 'dd/MM/yyyy HH:mm')
}

export function todayISO(): string {
  return new Date().toISOString().slice(0, 10)
}

export function formatSequenceNumber(seq: NumberingSequence): string {
  return `${seq.prefix}${String(seq.nextNumber).padStart(seq.padding, '0')}`
}

export function calculateLineTotals(
  quantity: number,
  rate: number,
  discountPercent: number,
  taxRatePercent: number
): { taxableAmount: number; discountAmount: number; taxAmount: number; lineTotal: number } {
  const gross = Math.max(0, quantity) * Math.max(0, rate)
  const discountAmount = (gross * Math.min(100, Math.max(0, discountPercent))) / 100
  const taxableAmount = gross - discountAmount
  const taxAmount = (taxableAmount * Math.max(0, taxRatePercent)) / 100
  const lineTotal = Number((taxableAmount + taxAmount).toFixed(2))
  return {
    taxableAmount: Number(taxableAmount.toFixed(2)),
    discountAmount: Number(discountAmount.toFixed(2)),
    taxAmount: Number(taxAmount.toFixed(2)),
    lineTotal,
  }
}

export function summarizeDocumentLines(lines: DocumentLineItem[]): {
  subtotal: number
  discountTotal: number
  taxTotal: number
  total: number
} {
  let subtotal = 0
  let discountTotal = 0
  let taxTotal = 0
  let total = 0

  for (const line of lines) {
    const gross = line.quantity * line.rate
    const calc = calculateLineTotals(
      line.quantity,
      line.rate,
      line.discountPercent,
      line.taxRatePercent
    )
    subtotal += gross
    discountTotal += calc.discountAmount
    taxTotal += calc.taxAmount
    total += calc.lineTotal
  }

  return {
    subtotal: Number(subtotal.toFixed(2)),
    discountTotal: Number(discountTotal.toFixed(2)),
    taxTotal: Number(taxTotal.toFixed(2)),
    total: Number(total.toFixed(2)),
  }
}

export function computeAvailableStock(physicalQty: number, reservedQty: number): number {
  return Number((physicalQty - reservedQty).toFixed(4))
}

export function getStockHealthStatus(
  physicalQty: number,
  reservedQty: number,
  reorderLevel: number
): 'Out of Stock' | 'Low Stock' | 'In Stock' {
  const available = computeAvailableStock(physicalQty, reservedQty)
  if (physicalQty <= 0 || available <= 0) return 'Out of Stock'
  if (available <= reorderLevel) return 'Low Stock'
  return 'In Stock'
}
