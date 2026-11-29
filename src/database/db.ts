import Dexie, { type Table } from 'dexie'
import type {
  AppSettings,
  BatchRecord,
  Bill,
  Category,
  Customer,
  CustomerPayment,
  InventoryBalance,
  Invoice,
  Item,
  ItemGroup,
  PackageRecord,
  PurchaseOrder,
  PurchaseReceive,
  PurchaseReturn,
  SalesOrder,
  SalesReturn,
  SerialNumberRecord,
  Shipment,
  StockAdjustment,
  StockMovement,
  Unit,
  Vendor,
  VendorPayment,
  Warehouse,
  WarehouseTransfer,
} from '@/types'

export class StockPilotDB extends Dexie {
  items!: Table<Item, string>
  categories!: Table<Category, string>
  units!: Table<Unit, string>
  itemGroups!: Table<ItemGroup, string>
  warehouses!: Table<Warehouse, string>
  inventoryBalances!: Table<InventoryBalance, string>
  stockMovements!: Table<StockMovement, string>
  stockAdjustments!: Table<StockAdjustment, string>
  warehouseTransfers!: Table<WarehouseTransfer, string>
  vendors!: Table<Vendor, string>
  purchaseOrders!: Table<PurchaseOrder, string>
  purchaseReceives!: Table<PurchaseReceive, string>
  bills!: Table<Bill, string>
  vendorPayments!: Table<VendorPayment, string>
  customers!: Table<Customer, string>
  salesOrders!: Table<SalesOrder, string>
  packages!: Table<PackageRecord, string>
  shipments!: Table<Shipment, string>
  invoices!: Table<Invoice, string>
  customerPayments!: Table<CustomerPayment, string>
  salesReturns!: Table<SalesReturn, string>
  purchaseReturns!: Table<PurchaseReturn, string>
  serialNumbers!: Table<SerialNumberRecord, string>
  batches!: Table<BatchRecord, string>
  settings!: Table<AppSettings, string>

  constructor(name = 'StockPilotDB') {
    super(name)
    this.version(1).stores({
      items: 'id, sku, barcode, name, categoryId, itemType, status',
      categories: 'id, name, code',
      units: 'id, name, symbol',
      itemGroups: 'id, name, categoryId',
      warehouses: 'id, code, name, status',
      inventoryBalances: 'id, itemId, warehouseId, [itemId+warehouseId]',
      stockMovements: 'id, date, itemId, warehouseId, movementType, referenceId, referenceNumber, createdAt',
      stockAdjustments: 'id, adjustmentNumber, date, warehouseId, status',
      warehouseTransfers: 'id, transferNumber, date, sourceWarehouseId, destinationWarehouseId, status',
      vendors: 'id, name, company, gstNumber, status',
      purchaseOrders: 'id, poNumber, vendorId, warehouseId, orderDate, status',
      purchaseReceives: 'id, receiveNumber, poId, vendorId, warehouseId, receiveDate',
      bills: 'id, billNumber, vendorId, poId, receiveId, dueDate, status',
      vendorPayments: 'id, paymentNumber, vendorId, billId, paymentDate',
      customers: 'id, name, company, gstNumber, status',
      salesOrders: 'id, soNumber, customerId, warehouseId, orderDate, status',
      packages: 'id, packageNumber, soId, customerId, warehouseId, status',
      shipments: 'id, shipmentNumber, packageId, soId, customerId, status',
      invoices: 'id, invoiceNumber, soId, customerId, invoiceDate, dueDate, status',
      customerPayments: 'id, paymentNumber, customerId, invoiceId, paymentDate',
      salesReturns: 'id, returnNumber, soId, invoiceId, customerId, warehouseId, status',
      purchaseReturns: 'id, returnNumber, vendorId, poId, billId, warehouseId, status',
      serialNumbers: 'id, serialNumber, itemId, warehouseId, status',
      batches: 'id, batchNumber, itemId, warehouseId, expiryDate, status',
      settings: 'id',
    })
  }
}

export const db = new StockPilotDB()

export function balanceKey(itemId: string, warehouseId: string): string {
  return `${itemId}__${warehouseId}`
}
