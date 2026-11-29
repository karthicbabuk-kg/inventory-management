import { db, type StockPilotDB } from '@/database/db'
import type {
  PurchaseReturn,
  PurchaseReturnLine,
  SalesReturn,
  SalesReturnLine,
  StockMovement,
} from '@/types'
import { computeAvailableStock, generateId, todayISO } from '@/utils/format'
import { ensureBalance } from './inventoryService'
import { consumeNextSequence } from './sequenceService'

export interface CreateSalesReturnInput {
  soId?: string
  invoiceId?: string
  referenceNumber: string
  customerId: string
  warehouseId: string
  returnDate?: string
  reason: string
  notes: string
  items: SalesReturnLine[]
}

export async function createAndConfirmSalesReturn(
  input: CreateSalesReturnInput,
  database: StockPilotDB = db
): Promise<SalesReturn> {
  if (input.items.length === 0) {
    throw new Error('Select at least one returned item.')
  }

  return database.transaction(
    'rw',
    [
      database.salesReturns,
      database.items,
      database.inventoryBalances,
      database.stockMovements,
      database.settings,
    ],
    async () => {
      const returnNumber = await consumeNextSequence('sr', database)
      const srId = generateId('sr')
      const returnDate = input.returnDate || todayISO()
      const now = new Date().toISOString()
      const movements: StockMovement[] = []

      for (const line of input.items) {
        if (line.quantity <= 0) continue
        if (!line.approved || line.condition !== 'restockable') continue

        const item = await database.items.get(line.itemId)
        if (item && item.trackInventory) {
          const bal = await ensureBalance(item.id, input.warehouseId, database)
          bal.physicalQty = Number((bal.physicalQty + line.quantity).toFixed(4))
          bal.updatedAt = now
          await database.inventoryBalances.put(bal)

          movements.push({
            id: generateId('mov'),
            date: returnDate,
            itemId: item.id,
            warehouseId: input.warehouseId,
            movementType: 'sales_return',
            quantityChange: line.quantity,
            balanceAfter: bal.physicalQty,
            referenceType: 'SR',
            referenceId: srId,
            referenceNumber: returnNumber,
            notes: `Approved restockable sales return (${input.referenceNumber}): ${input.reason}`,
            createdBy: 'Returns Inspector',
            createdAt: now,
          })
        }
      }

      const sr: SalesReturn = {
        id: srId,
        returnNumber,
        soId: input.soId,
        invoiceId: input.invoiceId,
        referenceNumber: input.referenceNumber,
        customerId: input.customerId,
        warehouseId: input.warehouseId,
        returnDate,
        reason: input.reason,
        items: input.items,
        status: 'Confirmed',
        notes: input.notes,
        createdAt: now,
      }

      await database.salesReturns.put(sr)
      if (movements.length > 0) {
        await database.stockMovements.bulkPut(movements)
      }
      return sr
    }
  )
}

export interface CreatePurchaseReturnInput {
  vendorId: string
  poId?: string
  billId?: string
  receiveId?: string
  referenceNumber: string
  warehouseId: string
  returnDate?: string
  reason: string
  notes: string
  items: PurchaseReturnLine[]
}

export async function createAndConfirmPurchaseReturn(
  input: CreatePurchaseReturnInput,
  database: StockPilotDB = db
): Promise<PurchaseReturn> {
  if (input.items.length === 0) {
    throw new Error('Select at least one item to return to vendor.')
  }

  return database.transaction(
    'rw',
    [
      database.purchaseReturns,
      database.items,
      database.inventoryBalances,
      database.stockMovements,
      database.settings,
    ],
    async () => {
      const returnNumber = await consumeNextSequence('prt', database)
      const prtId = generateId('prt')
      const returnDate = input.returnDate || todayISO()
      const now = new Date().toISOString()
      const movements: StockMovement[] = []

      for (const line of input.items) {
        if (line.quantity <= 0 || !line.approved) continue

        const item = await database.items.get(line.itemId)
        if (item && item.trackInventory) {
          const bal = await ensureBalance(item.id, input.warehouseId, database)
          const available = computeAvailableStock(bal.physicalQty, bal.reservedQty)
          if (available < line.quantity) {
            throw new Error(
              `Insufficient available stock for purchase return of ${item.name} (Available: ${available}, Returning: ${line.quantity}).`
            )
          }

          bal.physicalQty = Number((bal.physicalQty - line.quantity).toFixed(4))
          bal.updatedAt = now
          await database.inventoryBalances.put(bal)

          movements.push({
            id: generateId('mov'),
            date: returnDate,
            itemId: item.id,
            warehouseId: input.warehouseId,
            movementType: 'purchase_return',
            quantityChange: -line.quantity,
            balanceAfter: bal.physicalQty,
            referenceType: 'PRT',
            referenceId: prtId,
            referenceNumber: returnNumber,
            notes: `Returned to vendor (${input.referenceNumber}): ${input.reason}`,
            createdBy: 'Procurement Ops',
            createdAt: now,
          })
        }
      }

      const prt: PurchaseReturn = {
        id: prtId,
        returnNumber,
        vendorId: input.vendorId,
        poId: input.poId,
        billId: input.billId,
        receiveId: input.receiveId,
        referenceNumber: input.referenceNumber,
        warehouseId: input.warehouseId,
        returnDate,
        reason: input.reason,
        items: input.items,
        status: 'Confirmed',
        notes: input.notes,
        createdAt: now,
      }

      await database.purchaseReturns.put(prt)
      if (movements.length > 0) {
        await database.stockMovements.bulkPut(movements)
      }
      return prt
    }
  )
}
