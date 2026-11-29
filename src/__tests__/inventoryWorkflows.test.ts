import { beforeEach, describe, expect, it } from 'vitest'
import { StockPilotDB, balanceKey } from '@/database/db'
import { createDefaultSettings } from '@/database/seed'
import { saveItem } from '@/services/itemService'
import {
  assembleCompositeItem,
  createStockAdjustment,
  createWarehouseTransfer,
  receiveWarehouseTransfer,
} from '@/services/inventoryService'
import { confirmPurchaseReceive, savePurchaseOrder } from '@/services/purchaseService'
import {
  confirmSalesOrder,
  createAndCompleteShipment,
  createInvoice,
  createPackage,
  recordCustomerPayment,
  saveSalesOrder,
} from '@/services/salesService'
import { createAndConfirmSalesReturn } from '@/services/returnsService'
import { exportFullBackup, restoreFullBackup } from '@/services/backupService'
import { calculateLineTotals, computeAvailableStock } from '@/utils/format'

let testDb: StockPilotDB

beforeEach(async () => {
  testDb = new StockPilotDB(`TestDB_${Date.now()}_${Math.random().toString(36).slice(2)}`)
  await testDb.settings.put(createDefaultSettings())
  await testDb.warehouses.bulkPut([
    {
      id: 'wh_main',
      name: 'Main Warehouse',
      code: 'WH-MAIN',
      address: 'Ambattur',
      city: 'Chennai',
      state: 'TN',
      contactPerson: 'Senthil',
      phone: '9840111204',
      email: 'main@test.in',
      status: 'active',
      createdAt: new Date().toISOString(),
    },
    {
      id: 'wh_che',
      name: 'Chennai Warehouse',
      code: 'WH-CHE',
      address: 'Guindy',
      city: 'Chennai',
      state: 'TN',
      contactPerson: 'Divya',
      phone: '9840133490',
      email: 'che@test.in',
      status: 'active',
      createdAt: new Date().toISOString(),
    },
  ])
})

describe('StockPilot Core Workflows & Stock Calculations', () => {
  it('enforces PO -> Receive -> SO Confirm -> Ship -> Invoice -> Pay -> Transfer -> Return -> Backup', async () => {
    // 1. Create product with 0 opening stock
    const item = await saveItem(
      {
        name: 'Test PoE Switch',
        sku: 'TEST-SW-01',
        barcode: '8901234567890',
        categoryId: 'cat_net',
        brand: 'MikroTik',
        description: '24 port switch',
        unitId: 'unit_pcs',
        purchasePrice: 10000,
        sellingPrice: 15000,
        taxRateId: 'tax_18',
        taxRatePercent: 18,
        reorderLevel: 2,
        openingStock: 0,
        status: 'active',
        trackInventory: true,
        itemType: 'standard',
      },
      testDb
    )

    // 2. Create PO -> must NOT increase stock
    const calcPo = calculateLineTotals(10, 10000, 0, 18)
    const po = await savePurchaseOrder(
      {
        vendorId: 'ven_01',
        orderDate: '2026-11-29',
        expectedDeliveryDate: '2026-12-05',
        warehouseId: 'wh_main',
        items: [
          {
            id: 'line_1',
            itemId: item.id,
            itemName: item.name,
            sku: item.sku,
            quantity: 10,
            rate: 10000,
            discountPercent: 0,
            taxRatePercent: 18,
            lineTotal: calcPo.lineTotal,
          },
        ],
        notes: 'Test PO',
        status: 'Sent',
      },
      testDb
    )

    let balMain = await testDb.inventoryBalances.get(balanceKey(item.id, 'wh_main'))
    expect(balMain?.physicalQty ?? 0).toBe(0)

    // 3. Receive 8 accepted + 2 damaged -> physical stock increases ONLY by 8!
    const pr = await confirmPurchaseReceive(
      {
        poId: po.id,
        warehouseId: 'wh_main',
        notes: '2 damaged on arrival',
        lines: [{ lineId: 'line_1', acceptedQty: 8, damagedQty: 2 }],
      },
      testDb
    )
    expect(pr.items[0].acceptedQty).toBe(8)

    balMain = await testDb.inventoryBalances.get(balanceKey(item.id, 'wh_main'))
    expect(balMain?.physicalQty).toBe(8)
    const updatedPo = await testDb.purchaseOrders.get(po.id)
    expect(updatedPo?.status).toBe('Partially Received')

    // 4. Create Sales Order for 9 units -> Confirm should FAIL because available is 8
    const calcSoExcess = calculateLineTotals(9, 15000, 0, 18)
    const soExcess = await saveSalesOrder(
      {
        customerId: 'cus_01',
        orderDate: '2026-11-29',
        deliveryDate: '2026-12-02',
        warehouseId: 'wh_main',
        items: [
          {
            id: 'sline_1',
            itemId: item.id,
            itemName: item.name,
            sku: item.sku,
            quantity: 9,
            rate: 15000,
            discountPercent: 0,
            taxRatePercent: 18,
            lineTotal: calcSoExcess.lineTotal,
          },
        ],
        notes: 'Too many',
      },
      testDb
    )
    await expect(confirmSalesOrder(soExcess.id, testDb)).rejects.toThrow(/Insufficient available stock/)

    // 5. Create Sales Order for 5 units -> Confirm reserves 5 -> Available = 8 - 5 = 3
    const calcSo = calculateLineTotals(5, 15000, 0, 18)
    const so = await saveSalesOrder(
      {
        customerId: 'cus_01',
        orderDate: '2026-11-29',
        deliveryDate: '2026-12-02',
        warehouseId: 'wh_main',
        items: [
          {
            id: 'sline_ok',
            itemId: item.id,
            itemName: item.name,
            sku: item.sku,
            quantity: 5,
            rate: 15000,
            discountPercent: 0,
            taxRatePercent: 18,
            lineTotal: calcSo.lineTotal,
          },
        ],
        notes: 'Valid SO',
      },
      testDb
    )
    const confirmedSo = await confirmSalesOrder(so.id, testDb)
    expect(confirmedSo.status).toBe('Confirmed')

    balMain = await testDb.inventoryBalances.get(balanceKey(item.id, 'wh_main'))
    expect(balMain?.physicalQty).toBe(8)
    expect(balMain?.reservedQty).toBe(5)
    expect(computeAvailableStock(balMain!.physicalQty, balMain!.reservedQty)).toBe(3)

    // 6. Create Package for 5 & Complete Shipment -> Physical becomes 3, Reserved becomes 0
    const pkg = await createPackage(
      {
        soId: so.id,
        weightKg: 12,
        dimensions: '40x30x20',
        notes: 'Packed',
        lines: [{ lineId: 'sline_ok', quantity: 5 }],
      },
      testDb
    )
    await createAndCompleteShipment(
      {
        packageId: pkg.id,
        carrierName: 'BlueDart',
        trackingNumber: 'BD123456',
        notes: 'Delivered',
      },
      testDb
    )

    balMain = await testDb.inventoryBalances.get(balanceKey(item.id, 'wh_main'))
    expect(balMain?.physicalQty).toBe(3)
    expect(balMain?.reservedQty).toBe(0)
    const fulfilledSo = await testDb.salesOrders.get(so.id)
    expect(fulfilledSo?.status).toBe('Fulfilled')

    // 7. Create Invoice + Partial Payment + Full Payment -> Must NOT alter stock
    const inv = await createInvoice(
      {
        soId: so.id,
        soNumber: so.soNumber,
        customerId: so.customerId,
        invoiceDate: '2026-11-29',
        dueDate: '2026-12-29',
        items: so.items,
        notes: 'Invoice',
      },
      testDb
    )
    await recordCustomerPayment(
      {
        invoiceId: inv.id,
        amount: 30000,
        paymentDate: '2026-11-29',
        method: 'NEFT',
        reference: 'UTR1',
        notes: 'Part 1',
      },
      testDb
    )
    let invAfter = await testDb.invoices.get(inv.id)
    expect(invAfter?.status).toBe('Partially Paid')

    await recordCustomerPayment(
      {
        invoiceId: inv.id,
        amount: Number((inv.total - 30000).toFixed(2)),
        paymentDate: '2026-11-29',
        method: 'UPI',
        reference: 'UTR2',
        notes: 'Final',
      },
      testDb
    )
    invAfter = await testDb.invoices.get(inv.id)
    expect(invAfter?.status).toBe('Paid')
    balMain = await testDb.inventoryBalances.get(balanceKey(item.id, 'wh_main'))
    expect(balMain?.physicalQty).toBe(3)

    // 8. Transfer 2 units from Main -> Chennai (in_transit then receive)
    const trf = await createWarehouseTransfer(
      {
        sourceWarehouseId: 'wh_main',
        destinationWarehouseId: 'wh_che',
        notes: 'Rebalance',
        immediateReceive: false,
        lines: [{ itemId: item.id, quantity: 2 }],
      },
      testDb
    )
    balMain = await testDb.inventoryBalances.get(balanceKey(item.id, 'wh_main'))
    let balChe = await testDb.inventoryBalances.get(balanceKey(item.id, 'wh_che'))
    expect(balMain?.physicalQty).toBe(1)
    expect(balChe?.inTransitQty).toBe(2)
    expect(balChe?.physicalQty).toBe(0)

    await receiveWarehouseTransfer(trf.id, 'Divya', testDb)
    balChe = await testDb.inventoryBalances.get(balanceKey(item.id, 'wh_che'))
    expect(balChe?.inTransitQty).toBe(0)
    expect(balChe?.physicalQty).toBe(2)

    // 9. Sales Return: 1 restockable + 1 damaged -> only 1 restocked into Main
    await createAndConfirmSalesReturn(
      {
        soId: so.id,
        invoiceId: inv.id,
        referenceNumber: inv.invoiceNumber,
        customerId: so.customerId,
        warehouseId: 'wh_main',
        reason: 'Partial return',
        notes: '1 good, 1 damaged',
        items: [
          {
            itemId: item.id,
            itemName: item.name,
            sku: item.sku,
            quantity: 1,
            condition: 'restockable',
            unitPrice: 15000,
            approved: true,
          },
          {
            itemId: item.id,
            itemName: item.name,
            sku: item.sku,
            quantity: 1,
            condition: 'damaged',
            unitPrice: 15000,
            approved: true,
          },
        ],
      },
      testDb
    )
    balMain = await testDb.inventoryBalances.get(balanceKey(item.id, 'wh_main'))
    expect(balMain?.physicalQty).toBe(2) // 1 + 1 restockable

    // 10. Backup & Restore round-trip
    const backup = await exportFullBackup(testDb)
    await testDb.items.clear()
    expect(await testDb.items.count()).toBe(0)
    await restoreFullBackup(backup, testDb)
    expect(await testDb.items.count()).toBe(1)
    const restoredBal = await testDb.inventoryBalances.get(balanceKey(item.id, 'wh_main'))
    expect(restoredBal?.physicalQty).toBe(2)
  })

  it('consumes BOM components when assembling a composite item and logs stock adjustments', async () => {
    const compA = await saveItem(
      {
        name: 'Component Keyboard',
        sku: 'COMP-KB',
        barcode: '111',
        categoryId: 'cat_per',
        brand: 'Keychron',
        description: '',
        unitId: 'unit_pcs',
        purchasePrice: 3000,
        sellingPrice: 4500,
        taxRateId: 'tax_18',
        taxRatePercent: 18,
        reorderLevel: 2,
        openingStock: 10,
        openingWarehouseId: 'wh_main',
        status: 'active',
        trackInventory: true,
        itemType: 'standard',
      },
      testDb
    )

    const bundle = await saveItem(
      {
        name: 'Desk Bundle',
        sku: 'BND-DESK',
        barcode: '222',
        categoryId: 'cat_per',
        brand: 'Kaveri',
        description: '',
        unitId: 'unit_set',
        purchasePrice: 6000,
        sellingPrice: 8000,
        taxRateId: 'tax_18',
        taxRatePercent: 18,
        reorderLevel: 1,
        openingStock: 0,
        status: 'active',
        trackInventory: true,
        itemType: 'composite',
        bomComponents: [{ itemId: compA.id, quantity: 2 }],
      },
      testDb
    )

    await assembleCompositeItem(bundle.id, 'wh_main', 3, 'Build 3 bundles', testDb)

    const compBal = await testDb.inventoryBalances.get(balanceKey(compA.id, 'wh_main'))
    const bundleBal = await testDb.inventoryBalances.get(balanceKey(bundle.id, 'wh_main'))
    expect(compBal?.physicalQty).toBe(4) // 10 - (3 * 2)
    expect(bundleBal?.physicalQty).toBe(3)

    // Adjustment damage -1
    await createStockAdjustment(
      {
        warehouseId: 'wh_main',
        reason: 'damage',
        notes: 'Damaged 1 bundle',
        lines: [{ itemId: bundle.id, adjustedQty: 2 }],
      },
      testDb
    )
    const afterAdj = await testDb.inventoryBalances.get(balanceKey(bundle.id, 'wh_main'))
    expect(afterAdj?.physicalQty).toBe(2)
  })
})
