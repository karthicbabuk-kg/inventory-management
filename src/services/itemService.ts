import { balanceKey, db, type StockPilotDB } from '@/database/db'
import type { Item, StockMovement } from '@/types'
import { generateId, todayISO } from '@/utils/format'

export interface SaveItemInput extends Omit<Item, 'id' | 'createdAt' | 'updatedAt'> {
  id?: string
  openingWarehouseId?: string
}

export async function saveItem(
  input: SaveItemInput,
  database: StockPilotDB = db
): Promise<Item> {
  return database.transaction(
    'rw',
    [database.items, database.inventoryBalances, database.stockMovements, database.warehouses, database.settings],
    async () => {
      const now = new Date().toISOString()
      const existing = input.id ? await database.items.get(input.id) : undefined

      // Enforce unique SKU
      const skuConflict = await database.items.where('sku').equalsIgnoreCase(input.sku.trim()).first()
      if (skuConflict && skuConflict.id !== existing?.id) {
        throw new Error(`SKU "${input.sku}" is already assigned to "${skuConflict.name}".`)
      }

      const item: Item = {
        id: existing?.id ?? generateId('itm'),
        name: input.name.trim(),
        sku: input.sku.trim().toUpperCase(),
        barcode: input.barcode.trim(),
        imageUrl: input.imageUrl,
        categoryId: input.categoryId,
        brand: input.brand.trim(),
        description: input.description.trim(),
        unitId: input.unitId,
        sellingPrice: Number(input.sellingPrice),
        purchasePrice: Number(input.purchasePrice),
        taxRateId: input.taxRateId,
        taxRatePercent: Number(input.taxRatePercent),
        reorderLevel: Number(input.reorderLevel),
        openingStock: Number(input.openingStock),
        preferredVendorId: input.preferredVendorId,
        status: input.status,
        trackInventory: input.itemType === 'service' ? false : input.trackInventory,
        itemType: input.itemType,
        groupId: input.groupId,
        bomComponents: input.bomComponents,
        trackSerials: input.trackSerials,
        trackBatches: input.trackBatches,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      }

      await database.items.put(item)

      // On initial creation, record opening stock balance & movement if openingStock > 0
      if (!existing && item.trackInventory && item.openingStock > 0) {
        const settings = await database.settings.get('default')
        let targetWh = input.openingWarehouseId || settings?.defaultWarehouseId
        if (!targetWh) {
          const firstWh = await database.warehouses.toCollection().first()
          targetWh = firstWh?.id
        }
        if (targetWh) {
          const key = balanceKey(item.id, targetWh)
          await database.inventoryBalances.put({
            id: key,
            itemId: item.id,
            warehouseId: targetWh,
            physicalQty: item.openingStock,
            reservedQty: 0,
            inTransitQty: 0,
            updatedAt: now,
          })

          const mov: StockMovement = {
            id: generateId('mov'),
            date: todayISO(),
            itemId: item.id,
            warehouseId: targetWh,
            movementType: 'opening',
            quantityChange: item.openingStock,
            balanceAfter: item.openingStock,
            referenceType: 'INIT',
            referenceId: item.id,
            referenceNumber: `OPEN-${item.sku}`,
            notes: 'Opening stock on item creation',
            createdBy: 'Workspace Admin',
            createdAt: now,
          }
          await database.stockMovements.put(mov)
        }
      }

      return item
    }
  )
}

export async function deleteItems(
  itemIds: string[],
  database: StockPilotDB = db
): Promise<void> {
  await database.transaction(
    'rw',
    [database.items, database.inventoryBalances],
    async () => {
      await database.items.bulkDelete(itemIds)
      for (const id of itemIds) {
        await database.inventoryBalances.where('itemId').equals(id).delete()
      }
    }
  )
}

export async function duplicateItem(
  itemId: string,
  database: StockPilotDB = db
): Promise<Item> {
  const source = await database.items.get(itemId)
  if (!source) throw new Error('Source item not found.')

  const suffix = Math.floor(100 + Math.random() * 900)
  return saveItem(
    {
      ...source,
      id: undefined,
      name: `${source.name} (Copy)`,
      sku: `${source.sku}-COPY-${suffix}`,
      barcode: `${source.barcode.slice(0, 9)}${suffix}`,
      openingStock: 0,
    },
    database
  )
}
