import { db, type StockPilotDB } from '@/database/db'
import type {
  Bill,
  DocumentLineItem,
  PurchaseOrder,
  PurchaseOrderStatus,
  PurchaseReceive,
  StockMovement,
  VendorPayment,
} from '@/types'
import { generateId, summarizeDocumentLines, todayISO } from '@/utils/format'
import { ensureBalance } from './inventoryService'
import { consumeNextSequence } from './sequenceService'

export interface PurchaseOrderInput {
  id?: string
  vendorId: string
  orderDate: string
  expectedDeliveryDate: string
  warehouseId: string
  items: DocumentLineItem[]
  notes: string
  status?: PurchaseOrderStatus
}

export async function savePurchaseOrder(
  input: PurchaseOrderInput,
  database: StockPilotDB = db
): Promise<PurchaseOrder> {
  if (input.items.length === 0) {
    throw new Error('Add at least one line item to the purchase order.')
  }

  return database.transaction(
    'rw',
    [database.purchaseOrders, database.settings],
    async () => {
      const now = new Date().toISOString()
      const existing = input.id ? await database.purchaseOrders.get(input.id) : undefined
      if (existing && existing.status !== 'Draft' && existing.status !== 'Sent') {
        throw new Error(`Purchase Order ${existing.poNumber} cannot be edited in ${existing.status} state.`)
      }

      const poNumber = existing?.poNumber ?? (await consumeNextSequence('po', database))
      const summary = summarizeDocumentLines(input.items)

      const po: PurchaseOrder = {
        id: existing?.id ?? generateId('po'),
        poNumber,
        vendorId: input.vendorId,
        orderDate: input.orderDate,
        expectedDeliveryDate: input.expectedDeliveryDate,
        warehouseId: input.warehouseId,
        items: input.items.map((l) => ({ ...l, receivedQty: l.receivedQty ?? 0 })),
        ...summary,
        notes: input.notes,
        status: input.status ?? existing?.status ?? 'Draft',
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      }

      // Note: Creating/updating a PO NEVER modifies inventory stock.
      await database.purchaseOrders.put(po)
      return po
    }
  )
}

export async function updatePurchaseOrderStatus(
  poId: string,
  status: PurchaseOrderStatus,
  database: StockPilotDB = db
): Promise<PurchaseOrder> {
  const po = await database.purchaseOrders.get(poId)
  if (!po) throw new Error('Purchase order not found.')
  if (po.status === 'Received' && status === 'Cancelled') {
    throw new Error('Cannot cancel a fully received purchase order.')
  }
  const updated: PurchaseOrder = {
    ...po,
    status,
    updatedAt: new Date().toISOString(),
  }
  await database.purchaseOrders.put(updated)
  return updated
}

export interface ConfirmReceiveInput {
  poId: string
  warehouseId: string
  receiveDate?: string
  notes: string
  createdBy?: string
  lines: Array<{
    lineId: string
    acceptedQty: number
    damagedQty: number
  }>
}

export async function confirmPurchaseReceive(
  input: ConfirmReceiveInput,
  database: StockPilotDB = db
): Promise<PurchaseReceive> {
  return database.transaction(
    'rw',
    [
      database.purchaseOrders,
      database.purchaseReceives,
      database.items,
      database.inventoryBalances,
      database.stockMovements,
      database.settings,
    ],
    async () => {
      const po = await database.purchaseOrders.get(input.poId)
      if (!po) throw new Error('Purchase Order not found.')
      if (po.status === 'Cancelled' || po.status === 'Received') {
        throw new Error(`Cannot receive against PO ${po.poNumber} with status ${po.status}.`)
      }

      const totalIncoming = input.lines.reduce(
        (sum, l) => sum + Math.max(0, l.acceptedQty) + Math.max(0, l.damagedQty),
        0
      )
      if (totalIncoming <= 0) {
        throw new Error('Enter at least one accepted or damaged quantity to confirm receipt.')
      }

      const receiveNumber = await consumeNextSequence('pr', database)
      const receiveId = generateId('pr')
      const receiveDate = input.receiveDate || todayISO()
      const now = new Date().toISOString()

      const receiveLines: PurchaseReceive['items'] = []
      const movements: StockMovement[] = []
      const updatedPoItems = po.items.map((poLine) => ({ ...poLine }))

      for (const reqLine of input.lines) {
        const poLine = updatedPoItems.find((l) => l.id === reqLine.lineId)
        if (!poLine) continue

        const accepted = Math.max(0, reqLine.acceptedQty)
        const damaged = Math.max(0, reqLine.damagedQty)
        const prevRec = poLine.receivedQty ?? 0
        const remaining = Math.max(0, poLine.quantity - prevRec)

        if (accepted + damaged > remaining) {
          throw new Error(
            `Received + damaged (${accepted + damaged}) exceeds remaining ordered qty (${remaining}) for ${poLine.sku}.`
          )
        }

        if (accepted === 0 && damaged === 0) continue

        receiveLines.push({
          lineId: poLine.id,
          itemId: poLine.itemId,
          itemName: poLine.itemName,
          sku: poLine.sku,
          orderedQty: poLine.quantity,
          previouslyReceivedQty: prevRec,
          acceptedQty: accepted,
          damagedQty: damaged,
          unitRate: poLine.rate,
          taxRatePercent: poLine.taxRatePercent,
        })

        // Accepted qty counts toward PO fulfilment (damaged items are logged separately)
        poLine.receivedQty = prevRec + accepted

        if (accepted > 0) {
          const item = await database.items.get(poLine.itemId)
          if (item && item.trackInventory) {
            const bal = await ensureBalance(item.id, input.warehouseId, database)
            bal.physicalQty = Number((bal.physicalQty + accepted).toFixed(4))
            bal.updatedAt = now
            await database.inventoryBalances.put(bal)

            movements.push({
              id: generateId('mov'),
              date: receiveDate,
              itemId: item.id,
              warehouseId: input.warehouseId,
              movementType: 'purchase_receive',
              quantityChange: accepted,
              balanceAfter: bal.physicalQty,
              referenceType: 'PR',
              referenceId: receiveId,
              referenceNumber: receiveNumber,
              notes: `Accepted ${accepted} unit(s) from ${po.poNumber}${damaged > 0 ? ` (${damaged} damaged rejected)` : ''}`,
              createdBy: input.createdBy || 'Warehouse Receiver',
              createdAt: now,
            })
          }
        }
      }

      if (receiveLines.length === 0) {
        throw new Error('No valid quantities entered for receiving.')
      }

      const allReceived = updatedPoItems.every((l) => (l.receivedQty ?? 0) >= l.quantity)
      const anyReceived = updatedPoItems.some((l) => (l.receivedQty ?? 0) > 0)
      const nextPoStatus: PurchaseOrderStatus = allReceived
        ? 'Received'
        : anyReceived
          ? 'Partially Received'
          : po.status

      const updatedPo: PurchaseOrder = {
        ...po,
        items: updatedPoItems,
        status: nextPoStatus,
        updatedAt: now,
      }

      const receiveRecord: PurchaseReceive = {
        id: receiveId,
        receiveNumber,
        poId: po.id,
        poNumber: po.poNumber,
        vendorId: po.vendorId,
        warehouseId: input.warehouseId,
        receiveDate,
        notes: input.notes,
        items: receiveLines,
        status: 'Confirmed',
        createdAt: now,
      }

      await database.purchaseOrders.put(updatedPo)
      await database.purchaseReceives.put(receiveRecord)
      if (movements.length > 0) {
        await database.stockMovements.bulkPut(movements)
      }

      return receiveRecord
    }
  )
}

export interface CreateBillInput {
  vendorId: string
  poId?: string
  poNumber?: string
  receiveId?: string
  receiveNumber?: string
  billDate: string
  dueDate: string
  items: DocumentLineItem[]
  notes: string
}

export async function createBill(
  input: CreateBillInput,
  database: StockPilotDB = db
): Promise<Bill> {
  if (input.items.length === 0) {
    throw new Error('Bill must include at least one line item.')
  }
  return database.transaction('rw', [database.bills, database.settings], async () => {
    const billNumber = await consumeNextSequence('bill', database)
    const summary = summarizeDocumentLines(input.items)
    const now = new Date().toISOString()

    const bill: Bill = {
      id: generateId('bill'),
      billNumber,
      vendorId: input.vendorId,
      poId: input.poId,
      poNumber: input.poNumber,
      receiveId: input.receiveId,
      receiveNumber: input.receiveNumber,
      billDate: input.billDate,
      dueDate: input.dueDate,
      items: input.items,
      subtotal: summary.subtotal,
      taxTotal: summary.taxTotal,
      total: summary.total,
      paidAmount: 0,
      status: input.dueDate < todayISO() ? 'Overdue' : 'Unpaid',
      notes: input.notes,
      createdAt: now,
    }

    await database.bills.put(bill)
    return bill
  })
}

export interface RecordVendorPaymentInput {
  billId: string
  amount: number
  paymentDate: string
  method: string
  reference: string
  notes: string
}

export async function recordVendorPayment(
  input: RecordVendorPaymentInput,
  database: StockPilotDB = db
): Promise<VendorPayment> {
  if (input.amount <= 0) throw new Error('Payment amount must be greater than zero.')

  return database.transaction(
    'rw',
    [database.bills, database.vendorPayments, database.settings],
    async () => {
      const bill = await database.bills.get(input.billId)
      if (!bill) throw new Error('Bill not found.')

      const remaining = Number((bill.total - bill.paidAmount).toFixed(2))
      if (input.amount > remaining + 0.01) {
        throw new Error(`Payment exceeds outstanding bill balance (${remaining}).`)
      }

      const paymentNumber = await consumeNextSequence('vpay', database)
      const now = new Date().toISOString()
      const newPaid = Number((bill.paidAmount + input.amount).toFixed(2))
      const newStatus: Bill['status'] =
        newPaid >= bill.total - 0.01 ? 'Paid' : 'Partially Paid'

      const payment: VendorPayment = {
        id: generateId('vpay'),
        paymentNumber,
        vendorId: bill.vendorId,
        billId: bill.id,
        billNumber: bill.billNumber,
        paymentDate: input.paymentDate,
        amount: input.amount,
        method: input.method,
        reference: input.reference,
        notes: input.notes,
        createdAt: now,
      }

      await database.vendorPayments.put(payment)
      await database.bills.put({
        ...bill,
        paidAmount: Math.min(bill.total, newPaid),
        status: newStatus,
      })

      return payment
    }
  )
}
