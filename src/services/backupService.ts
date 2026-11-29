import { db, type StockPilotDB } from '@/database/db'
import { createDefaultSettings, seedDatabaseIfEmpty } from '@/database/seed'
import type { FullBackupPayload } from '@/types'

export async function exportFullBackup(
  database: StockPilotDB = db
): Promise<FullBackupPayload> {
  const [
    items,
    categories,
    units,
    itemGroups,
    warehouses,
    inventoryBalances,
    stockMovements,
    stockAdjustments,
    warehouseTransfers,
    vendors,
    purchaseOrders,
    purchaseReceives,
    bills,
    vendorPayments,
    customers,
    salesOrders,
    packages,
    shipments,
    invoices,
    customerPayments,
    salesReturns,
    purchaseReturns,
    serialNumbers,
    batches,
    settings,
  ] = await Promise.all([
    database.items.toArray(),
    database.categories.toArray(),
    database.units.toArray(),
    database.itemGroups.toArray(),
    database.warehouses.toArray(),
    database.inventoryBalances.toArray(),
    database.stockMovements.toArray(),
    database.stockAdjustments.toArray(),
    database.warehouseTransfers.toArray(),
    database.vendors.toArray(),
    database.purchaseOrders.toArray(),
    database.purchaseReceives.toArray(),
    database.bills.toArray(),
    database.vendorPayments.toArray(),
    database.customers.toArray(),
    database.salesOrders.toArray(),
    database.packages.toArray(),
    database.shipments.toArray(),
    database.invoices.toArray(),
    database.customerPayments.toArray(),
    database.salesReturns.toArray(),
    database.purchaseReturns.toArray(),
    database.serialNumbers.toArray(),
    database.batches.toArray(),
    database.settings.toArray(),
  ])

  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    appName: 'StockPilot',
    data: {
      items,
      categories,
      units,
      itemGroups,
      warehouses,
      inventoryBalances,
      stockMovements,
      stockAdjustments,
      warehouseTransfers,
      vendors,
      purchaseOrders,
      purchaseReceives,
      bills,
      vendorPayments,
      customers,
      salesOrders,
      packages,
      shipments,
      invoices,
      customerPayments,
      salesReturns,
      purchaseReturns,
      serialNumbers,
      batches,
      settings,
    },
  }
}

export async function restoreFullBackup(
  payload: FullBackupPayload,
  database: StockPilotDB = db
): Promise<void> {
  if (!payload || payload.appName !== 'StockPilot' || !payload.data) {
    throw new Error('Invalid backup file format. Expected an StockPilot JSON backup.')
  }

  const d = payload.data
  if (!Array.isArray(d.items) || !Array.isArray(d.warehouses)) {
    throw new Error('Backup payload is missing required inventory collections.')
  }

  await database.transaction(
    'rw',
    database.tables,
    async () => {
      await Promise.all(database.tables.map((t) => t.clear()))
      if (d.categories?.length) await database.categories.bulkPut(d.categories)
      if (d.units?.length) await database.units.bulkPut(d.units)
      if (d.itemGroups?.length) await database.itemGroups.bulkPut(d.itemGroups)
      if (d.warehouses?.length) await database.warehouses.bulkPut(d.warehouses)
      if (d.vendors?.length) await database.vendors.bulkPut(d.vendors)
      if (d.customers?.length) await database.customers.bulkPut(d.customers)
      if (d.items?.length) await database.items.bulkPut(d.items)
      if (d.inventoryBalances?.length) await database.inventoryBalances.bulkPut(d.inventoryBalances)
      if (d.stockMovements?.length) await database.stockMovements.bulkPut(d.stockMovements)
      if (d.stockAdjustments?.length) await database.stockAdjustments.bulkPut(d.stockAdjustments)
      if (d.warehouseTransfers?.length) await database.warehouseTransfers.bulkPut(d.warehouseTransfers)
      if (d.purchaseOrders?.length) await database.purchaseOrders.bulkPut(d.purchaseOrders)
      if (d.purchaseReceives?.length) await database.purchaseReceives.bulkPut(d.purchaseReceives)
      if (d.bills?.length) await database.bills.bulkPut(d.bills)
      if (d.vendorPayments?.length) await database.vendorPayments.bulkPut(d.vendorPayments)
      if (d.salesOrders?.length) await database.salesOrders.bulkPut(d.salesOrders)
      if (d.packages?.length) await database.packages.bulkPut(d.packages)
      if (d.shipments?.length) await database.shipments.bulkPut(d.shipments)
      if (d.invoices?.length) await database.invoices.bulkPut(d.invoices)
      if (d.customerPayments?.length) await database.customerPayments.bulkPut(d.customerPayments)
      if (d.salesReturns?.length) await database.salesReturns.bulkPut(d.salesReturns)
      if (d.purchaseReturns?.length) await database.purchaseReturns.bulkPut(d.purchaseReturns)
      if (d.serialNumbers?.length) await database.serialNumbers.bulkPut(d.serialNumbers)
      if (d.batches?.length) await database.batches.bulkPut(d.batches)
      if (d.settings?.length) {
        await database.settings.bulkPut(d.settings)
      } else {
        await database.settings.put(createDefaultSettings())
      }
    }
  )
}

export async function resetToSampleData(): Promise<void> {
  await seedDatabaseIfEmpty(true)
}

export async function clearAllWorkspaceData(database: StockPilotDB = db): Promise<void> {
  await database.transaction('rw', database.tables, async () => {
    await Promise.all(database.tables.map((t) => t.clear()))
    await database.settings.put(createDefaultSettings())
  })
}
