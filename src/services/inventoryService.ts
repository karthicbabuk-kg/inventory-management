import { balanceKey, db, type StockPilotDB } from '@/database/db'
import type {
  AdjustmentReason,
  InventoryBalance,
  MovementType,
  StockAdjustment,
  StockMovement,
  WarehouseTransfer,
} from '@/types'
import { computeAvailableStock, generateId, todayISO } from '@/utils/format'
import { consumeNextSequence } from './sequenceService'

export async function ensureBalance(
  itemId: string,
  warehouseId: string,
  database: StockPilotDB = db
): Promise<InventoryBalance> {
  const key = balanceKey(itemId, warehouseId)
  const existing = await database.inventoryBalances.get(key)
  if (existing) return existing
  const created: InventoryBalance = {
    id: key,
    itemId,
    warehouseId,
    physicalQty: 0,
    reservedQty: 0,
    inTransitQty: 0,
    updatedAt: new Date().toISOString(),
  }
  await database.inventoryBalances.put(created)
  return created
}

function mapReasonToMovementType(reason: AdjustmentReason, delta: number): MovementType {
  if (reason === 'opening') return 'opening'
  if (reason === 'damage') return 'damage'
  if (reason === 'expired') return 'expired'
  return delta >= 0 ? 'adjustment_in' : 'adjustment_out'
}

export interface CreateAdjustmentInput {
  warehouseId: string
  date?: string
  reason: AdjustmentReason
  notes: string
  createdBy?: string
  lines: Array<{
    itemId: string
    adjustedQty: number
  }>
}

export async function createStockAdjustment(
  input: CreateAdjustmentInput,
  database: StockPilotDB = db
): Promise<StockAdjustment> {
  if (input.lines.length === 0) {
    throw new Error('At least one item line is required for a stock adjustment.')
  }

  return database.transaction(
    'rw',
    [database.items, database.inventoryBalances, database.stockAdjustments, database.stockMovements, database.settings],
    async () => {
      const settings = await database.settings.get('default')
      const allowNegative = settings?.allowNegativeStock ?? false
      const adjNumber = await consumeNextSequence('adj', database)
      const adjId = generateId('adj')
      const date = input.date || todayISO()
      const now = new Date().toISOString()

      const processedLines: StockAdjustment['items'] = []
      const movements: StockMovement[] = []

      for (const line of input.lines) {
        const item = await database.items.get(line.itemId)
        if (!item) throw new Error(`Item ${line.itemId} not found.`)
        if (!item.trackInventory) {
          throw new Error(`Item "${item.name}" does not track inventory.`)
        }

        const bal = await ensureBalance(line.itemId, input.warehouseId, database)
        if (!allowNegative && line.adjustedQty < 0) {
          throw new Error(`Adjusted quantity cannot be negative for ${item.name}.`)
        }
        if (!allowNegative && line.adjustedQty < bal.reservedQty) {
          throw new Error(
            `Cannot reduce ${item.name} below reserved quantity (${bal.reservedQty}).`
          )
        }

        const delta = Number((line.adjustedQty - bal.physicalQty).toFixed(4))
        bal.physicalQty = line.adjustedQty
        bal.updatedAt = now
        await database.inventoryBalances.put(bal)

        processedLines.push({
          itemId: line.itemId,
          currentQty: bal.physicalQty - delta,
          adjustedQty: line.adjustedQty,
          delta,
          unitCost: item.purchasePrice,
        })

        if (delta !== 0) {
          movements.push({
            id: generateId('mov'),
            date,
            itemId: line.itemId,
            warehouseId: input.warehouseId,
            movementType: mapReasonToMovementType(input.reason, delta),
            quantityChange: delta,
            balanceAfter: bal.physicalQty,
            referenceType: 'ADJ',
            referenceId: adjId,
            referenceNumber: adjNumber,
            notes: input.notes || `Stock adjustment (${input.reason})`,
            createdBy: input.createdBy || 'Workspace Admin',
            createdAt: now,
          })
        }
      }

      const adjustment: StockAdjustment = {
        id: adjId,
        adjustmentNumber: adjNumber,
        date,
        warehouseId: input.warehouseId,
        reason: input.reason,
        notes: input.notes,
        items: processedLines,
        status: 'confirmed',
        createdAt: now,
      }

      await database.stockAdjustments.put(adjustment)
      if (movements.length > 0) {
        await database.stockMovements.bulkPut(movements)
      }

      return adjustment
    }
  )
}

export interface CreateTransferInput {
  sourceWarehouseId: string
  destinationWarehouseId: string
  date?: string
  notes: string
  immediateReceive?: boolean
  createdBy?: string
  lines: Array<{
    itemId: string
    quantity: number
  }>
}

export async function createWarehouseTransfer(
  input: CreateTransferInput,
  database: StockPilotDB = db
): Promise<WarehouseTransfer> {
  if (input.sourceWarehouseId === input.destinationWarehouseId) {
    throw new Error('Source and destination warehouses must be different.')
  }
  if (input.lines.length === 0) {
    throw new Error('Add at least one item to transfer.')
  }

  return database.transaction(
    'rw',
    [database.items, database.inventoryBalances, database.warehouseTransfers, database.stockMovements, database.settings],
    async () => {
      const trfNumber = await consumeNextSequence('trf', database)
      const trfId = generateId('trf')
      const date = input.date || todayISO()
      const now = new Date().toISOString()

      const transferLines: WarehouseTransfer['items'] = []
      const movements: StockMovement[] = []

      for (const line of input.lines) {
        if (line.quantity <= 0) {
          throw new Error('Transfer quantity must be greater than zero.')
        }
        const item = await database.items.get(line.itemId)
        if (!item) throw new Error(`Item ${line.itemId} not found.`)
        if (!item.trackInventory) {
          throw new Error(`Service item "${item.name}" cannot be transferred.`)
        }

        const srcBal = await ensureBalance(line.itemId, input.sourceWarehouseId, database)
        const available = computeAvailableStock(srcBal.physicalQty, srcBal.reservedQty)
        if (available < line.quantity) {
          throw new Error(
            `Insufficient available stock for ${item.name} in source warehouse (Available: ${available}, Requested: ${line.quantity}).`
          )
        }

        srcBal.physicalQty = Number((srcBal.physicalQty - line.quantity).toFixed(4))
        srcBal.updatedAt = now
        await database.inventoryBalances.put(srcBal)

        movements.push({
          id: generateId('mov'),
          date,
          itemId: line.itemId,
          warehouseId: input.sourceWarehouseId,
          movementType: 'transfer_out',
          quantityChange: -line.quantity,
          balanceAfter: srcBal.physicalQty,
          referenceType: 'TRF',
          referenceId: trfId,
          referenceNumber: trfNumber,
          notes: input.notes || `Transfer out to destination warehouse`,
          createdBy: input.createdBy || 'Workspace Admin',
          createdAt: now,
        })

        const dstBal = await ensureBalance(line.itemId, input.destinationWarehouseId, database)
        if (input.immediateReceive) {
          dstBal.physicalQty = Number((dstBal.physicalQty + line.quantity).toFixed(4))
          dstBal.updatedAt = now
          await database.inventoryBalances.put(dstBal)

          movements.push({
            id: generateId('mov'),
            date,
            itemId: line.itemId,
            warehouseId: input.destinationWarehouseId,
            movementType: 'transfer_in',
            quantityChange: line.quantity,
            balanceAfter: dstBal.physicalQty,
            referenceType: 'TRF',
            referenceId: trfId,
            referenceNumber: trfNumber,
            notes: input.notes || `Transfer received from source warehouse`,
            createdBy: input.createdBy || 'Workspace Admin',
            createdAt: now,
          })
        } else {
          dstBal.inTransitQty = Number((dstBal.inTransitQty + line.quantity).toFixed(4))
          dstBal.updatedAt = now
          await database.inventoryBalances.put(dstBal)
        }

        transferLines.push({
          itemId: line.itemId,
          quantity: line.quantity,
          unitCost: item.purchasePrice,
        })
      }

      const transfer: WarehouseTransfer = {
        id: trfId,
        transferNumber: trfNumber,
        date,
        sourceWarehouseId: input.sourceWarehouseId,
        destinationWarehouseId: input.destinationWarehouseId,
        status: input.immediateReceive ? 'received' : 'in_transit',
        notes: input.notes,
        items: transferLines,
        createdAt: now,
        receivedAt: input.immediateReceive ? now : undefined,
      }

      await database.warehouseTransfers.put(transfer)
      await database.stockMovements.bulkPut(movements)
      return transfer
    }
  )
}

export async function receiveWarehouseTransfer(
  transferId: string,
  createdBy = 'Workspace Admin',
  database: StockPilotDB = db
): Promise<WarehouseTransfer> {
  return database.transaction(
    'rw',
    [database.inventoryBalances, database.warehouseTransfers, database.stockMovements],
    async () => {
      const transfer = await database.warehouseTransfers.get(transferId)
      if (!transfer) throw new Error('Transfer not found.')
      if (transfer.status !== 'in_transit') {
        throw new Error(`Transfer ${transfer.transferNumber} is already ${transfer.status}.`)
      }

      const now = new Date().toISOString()
      const date = todayISO()
      const movements: StockMovement[] = []

      for (const line of transfer.items) {
        const dstBal = await ensureBalance(line.itemId, transfer.destinationWarehouseId, database)
        dstBal.inTransitQty = Math.max(0, Number((dstBal.inTransitQty - line.quantity).toFixed(4)))
        dstBal.physicalQty = Number((dstBal.physicalQty + line.quantity).toFixed(4))
        dstBal.updatedAt = now
        await database.inventoryBalances.put(dstBal)

        movements.push({
          id: generateId('mov'),
          date,
          itemId: line.itemId,
          warehouseId: transfer.destinationWarehouseId,
          movementType: 'transfer_in',
          quantityChange: line.quantity,
          balanceAfter: dstBal.physicalQty,
          referenceType: 'TRF',
          referenceId: transfer.id,
          referenceNumber: transfer.transferNumber,
          notes: `Transfer received at destination warehouse`,
          createdBy,
          createdAt: now,
        })
      }

      const updated: WarehouseTransfer = {
        ...transfer,
        status: 'received',
        receivedAt: now,
      }
      await database.warehouseTransfers.put(updated)
      await database.stockMovements.bulkPut(movements)
      return updated
    }
  )
}

export async function assembleCompositeItem(
  compositeItemId: string,
  warehouseId: string,
  quantity: number,
  notes = 'Composite bundle assembly',
  database: StockPilotDB = db
): Promise<void> {
  if (quantity <= 0) throw new Error('Assembly quantity must be greater than zero.')

  await database.transaction(
    'rw',
    [database.items, database.inventoryBalances, database.stockMovements],
    async () => {
      const composite = await database.items.get(compositeItemId)
      if (!composite || composite.itemType !== 'composite' || !composite.bomComponents?.length) {
        throw new Error('Selected item is not a valid composite item with BOM components.')
      }

      const now = new Date().toISOString()
      const date = todayISO()
      const refId = generateId('bom')
      const refNum = `ASM-${date.replace(/-/g, '')}`
      const movements: StockMovement[] = []

      for (const comp of composite.bomComponents) {
        const required = comp.quantity * quantity
        const compItem = await database.items.get(comp.itemId)
        if (!compItem) throw new Error(`Component item ${comp.itemId} not found.`)

        const compBal = await ensureBalance(comp.itemId, warehouseId, database)
        const avail = computeAvailableStock(compBal.physicalQty, compBal.reservedQty)
        if (avail < required) {
          throw new Error(
            `Insufficient component "${compItem.name}" (Need ${required}, Available ${avail}).`
          )
        }

        compBal.physicalQty = Number((compBal.physicalQty - required).toFixed(4))
        compBal.updatedAt = now
        await database.inventoryBalances.put(compBal)

        movements.push({
          id: generateId('mov'),
          date,
          itemId: comp.itemId,
          warehouseId,
          movementType: 'composite_build',
          quantityChange: -required,
          balanceAfter: compBal.physicalQty,
          referenceType: 'ADJ',
          referenceId: refId,
          referenceNumber: refNum,
          notes: `Consumed to assemble ${quantity} × ${composite.sku}`,
          createdBy: 'Workspace Admin',
          createdAt: now,
        })
      }

      const bundleBal = await ensureBalance(compositeItemId, warehouseId, database)
      bundleBal.physicalQty = Number((bundleBal.physicalQty + quantity).toFixed(4))
      bundleBal.updatedAt = now
      await database.inventoryBalances.put(bundleBal)

      movements.push({
        id: generateId('mov'),
        date,
        itemId: compositeItemId,
        warehouseId,
        movementType: 'composite_build',
        quantityChange: quantity,
        balanceAfter: bundleBal.physicalQty,
        referenceType: 'ADJ',
        referenceId: refId,
        referenceNumber: refNum,
        notes,
        createdBy: 'Workspace Admin',
        createdAt: now,
      })

      await database.stockMovements.bulkPut(movements)
    }
  )
}
