import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import { formatCurrency, formatDate } from './format'

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

export function exportToCsv(
  filename: string,
  headers: string[],
  rows: (string | number | boolean | null | undefined)[][]
): void {
  const escape = (val: string | number | boolean | null | undefined): string => {
    const str = val === null || val === undefined ? '' : String(val)
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`
    }
    return str
  }

  const lines = [
    headers.map(escape).join(','),
    ...rows.map((row) => row.map(escape).join(',')),
  ]
  const csvContent = '\uFEFF' + lines.join('\r\n')
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
  downloadBlob(blob, filename.endsWith('.csv') ? filename : `${filename}.csv`)
}

export function parseCsvText(text: string): Record<string, string>[] {
  const rows: string[][] = []
  let currentRow: string[] = []
  let currentField = ''
  let inQuotes = false

  const cleaned = text.replace(/^\uFEFF/, '')

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i]
    const next = cleaned[i + 1]

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentField += '"'
        i++
      } else if (ch === '"') {
        inQuotes = false
      } else {
        currentField += ch
      }
    } else {
      if (ch === '"') {
        inQuotes = true
      } else if (ch === ',') {
        currentRow.push(currentField.trim())
        currentField = ''
      } else if (ch === '\n' || (ch === '\r' && next === '\n')) {
        currentRow.push(currentField.trim())
        if (currentRow.some((cell) => cell.length > 0)) {
          rows.push(currentRow)
        }
        currentRow = []
        currentField = ''
        if (ch === '\r') i++
      } else if (ch !== '\r') {
        currentField += ch
      }
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField.trim())
    if (currentRow.some((cell) => cell.length > 0)) {
      rows.push(currentRow)
    }
  }

  if (rows.length < 2) return []

  const headers = rows[0].map((h) => h.trim())
  return rows.slice(1).map((row) => {
    const record: Record<string, string> = {}
    headers.forEach((header, idx) => {
      record[header] = row[idx] ?? ''
    })
    return record
  })
}

export interface PdfDocumentConfig {
  title: string
  docNumber: string
  status: string
  dateLabel: string
  dateValue: string
  secondaryDateLabel?: string
  secondaryDateValue?: string
  orgName: string
  orgSubtitle?: string
  orgGst?: string
  orgAddress?: string
  partyTitle: string
  partyName: string
  partyDetails: string[]
  warehouseName?: string
  columns: string[]
  rows: (string | number)[][]
  totals?: { label: string; value: string; bold?: boolean }[]
  notes?: string
  filename: string
}

export function generateDocumentPdf(config: PdfDocumentConfig): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })

  // Aubergine header bar
  doc.setFillColor(44, 0, 30) // #2C001E
  doc.rect(0, 0, 210, 28, 'F')
  doc.setFillColor(233, 84, 32) // #E95420 accent strip
  doc.rect(0, 28, 210, 1.5, 'F')

  doc.setTextColor(255, 255, 255)
  doc.setFontSize(16)
  doc.setFont('helvetica', 'bold')
  doc.text(config.orgName, 14, 13)

  doc.setFontSize(9)
  doc.setFont('helvetica', 'normal')
  if (config.orgSubtitle) doc.text(config.orgSubtitle, 14, 19)
  if (config.orgGst) doc.text(`GSTIN: ${config.orgGst}`, 14, 24)

  doc.setFontSize(15)
  doc.setFont('helvetica', 'bold')
  doc.text(config.title.toUpperCase(), 196, 13, { align: 'right' })
  doc.setFontSize(10)
  doc.setFont('helvetica', 'normal')
  doc.text(`# ${config.docNumber}`, 196, 19, { align: 'right' })
  doc.text(`Status: ${config.status}`, 196, 24, { align: 'right' })

  // Party & Document Meta
  doc.setTextColor(36, 36, 36)
  doc.setFontSize(9)
  doc.setFont('helvetica', 'bold')
  doc.text(config.partyTitle, 14, 38)
  doc.setFont('helvetica', 'normal')
  doc.text(config.partyName, 14, 43)

  let yPos = 48
  for (const line of config.partyDetails) {
    if (line) {
      doc.text(line, 14, yPos)
      yPos += 4.5
    }
  }

  doc.setFont('helvetica', 'bold')
  doc.text(`${config.dateLabel}:`, 138, 38)
  doc.setFont('helvetica', 'normal')
  doc.text(formatDate(config.dateValue), 196, 38, { align: 'right' })

  if (config.secondaryDateLabel && config.secondaryDateValue) {
    doc.setFont('helvetica', 'bold')
    doc.text(`${config.secondaryDateLabel}:`, 138, 43)
    doc.setFont('helvetica', 'normal')
    doc.text(formatDate(config.secondaryDateValue), 196, 43, { align: 'right' })
  }

  if (config.warehouseName) {
    doc.setFont('helvetica', 'bold')
    doc.text('Warehouse:', 138, 48)
    doc.setFont('helvetica', 'normal')
    doc.text(config.warehouseName, 196, 48, { align: 'right' })
  }

  const tableStartY = Math.max(yPos + 4, 58)

  autoTable(doc, {
    startY: tableStartY,
    head: [config.columns],
    body: config.rows,
    theme: 'grid',
    headStyles: {
      fillColor: [119, 33, 111], // #77216F Aubergine
      textColor: 255,
      fontSize: 8.5,
      fontStyle: 'bold',
    },
    styles: {
      fontSize: 8.5,
      cellPadding: 3,
      textColor: [36, 36, 36],
    },
    alternateRowStyles: {
      fillColor: [246, 245, 244],
    },
  })

  const finalY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? tableStartY + 20
  let footerY = finalY + 8

  if (config.totals && config.totals.length > 0) {
    for (const totalRow of config.totals) {
      doc.setFont('helvetica', totalRow.bold ? 'bold' : 'normal')
      doc.setFontSize(totalRow.bold ? 10.5 : 9)
      doc.text(totalRow.label, 145, footerY)
      doc.text(totalRow.value, 196, footerY, { align: 'right' })
      footerY += totalRow.bold ? 6 : 5
    }
  }

  if (config.notes) {
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(9)
    doc.text('Notes:', 14, footerY + 4)
    doc.setFont('helvetica', 'normal')
    doc.text(doc.splitTextToSize(config.notes, 180), 14, footerY + 9)
  }

  doc.setFontSize(7.5)
  doc.setTextColor(110, 110, 110)
  doc.text('Generated by StockPilot (Browser-local workspace)', 14, 287)

  doc.save(config.filename.endsWith('.pdf') ? config.filename : `${config.filename}.pdf`)
}

export function generateTableReportPdf(
  title: string,
  subtitle: string,
  columns: string[],
  rows: (string | number)[][],
  filename: string
): void {
  const doc = new jsPDF({ orientation: columns.length > 6 ? 'landscape' : 'portrait', unit: 'mm', format: 'a4' })
  const pageWidth = doc.internal.pageSize.getWidth()

  doc.setFillColor(44, 0, 30)
  doc.rect(0, 0, pageWidth, 22, 'F')
  doc.setFillColor(233, 84, 32)
  doc.rect(0, 22, pageWidth, 1.2, 'F')

  doc.setTextColor(255, 255, 255)
  doc.setFontSize(14)
  doc.setFont('helvetica', 'bold')
  doc.text(`StockPilot — ${title}`, 14, 11)
  doc.setFontSize(9)
  doc.setFont('helvetica', 'normal')
  doc.text(subtitle, 14, 17)
  doc.text(`Generated: ${formatDate(new Date())}`, pageWidth - 14, 17, { align: 'right' })

  autoTable(doc, {
    startY: 28,
    head: [columns],
    body: rows,
    theme: 'grid',
    headStyles: {
      fillColor: [119, 33, 111],
      textColor: 255,
      fontSize: 8,
    },
    styles: {
      fontSize: 8,
      cellPadding: 2.5,
      textColor: [36, 36, 36],
    },
    alternateRowStyles: {
      fillColor: [246, 245, 244],
    },
  })

  doc.save(filename.endsWith('.pdf') ? filename : `${filename}.pdf`)
}

export { formatCurrency }
