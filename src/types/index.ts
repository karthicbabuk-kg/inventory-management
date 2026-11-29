export type ItemType = 'standard' | 'service' | 'group' | 'composite'
export type EntityStatus = 'active' | 'inactive'

export interface BomComponent {
  itemId: string
  quantity: number
}

export interface Item {
  id: string
  name: string
  sku: string
  barcode: string
  imageUrl?: string
  categoryId: string
  brand: string
  description: string
  unitId: string
  sellingPrice: number
  purchasePrice: number
  taxRateId: string
  taxRatePercent: number
  reorderLevel: number
  openingStock: number
  preferredVendorId?: string
  status: EntityStatus
  trackInventory: boolean
  itemType: ItemType
  groupId?: string
  bomComponents?: BomComponent[]
  trackSerials?: boolean
  trackBatches?: boolean
  createdAt: string
  updatedAt: string
}

export interface Category {
  id: string
  name: string
  code: string
  description: string
  color: string
  createdAt: string
}

export interface Unit {
  id: string
  name: string
  symbol: string
  precision: number
  createdAt: string
}

export interface ItemGroup {
  id: string
  name: string
  description: string
  categoryId: string
  unitId: string
  attributes: string[]
  createdAt: string
}

export type WarehouseStatus = 'active' | 'archived'

export interface Warehouse {
  id: string
  name: string
  code: string
  address: string
  city: string
  state: string
  contactPerson: string
  phone: string
  email: string
  status: WarehouseStatus
  isPrimary?: boolean
  createdAt: string
}

export interface InventoryBalance {
  id: string // `${itemId}__${warehouseId}`
  itemId: string
  warehouseId: string
  physicalQty: number
  reservedQty: number
  inTransitQty: number
  updatedAt: string
}

export type MovementType =
  | 'opening'
  | 'purchase_receive'
  | 'sale_shipment'
  | 'adjustment_in'
  | 'adjustment_out'
  | 'damage'
  | 'expired'
  | 'transfer_out'
  | 'transfer_in'
  | 'sales_return'
  | 'purchase_return'
  | 'composite_build'

export type ReferenceType =
  | 'INIT'
  | 'PO'
  | 'PR'
  | 'SO'
  | 'SHP'
  | 'ADJ'
  | 'TRF'
  | 'SR'
  | 'PRT'

export interface StockMovement {
  id: string
  date: string
  itemId: string
  warehouseId: string
  movementType: MovementType
  quantityChange: number
  balanceAfter: number
  referenceType: ReferenceType
  referenceId: string
  referenceNumber: string
  notes: string
  createdBy: string
  createdAt: string
}

export type AdjustmentReason =
  | 'increase'
  | 'decrease'
  | 'damage'
  | 'expired'
  | 'opening'
  | 'cycle_count'

export interface AdjustmentLine {
  itemId: string
  currentQty: number
  adjustedQty: number
  delta: number
  unitCost: number
}

export interface StockAdjustment {
  id: string
  adjustmentNumber: string
  date: string
  warehouseId: string
  reason: AdjustmentReason
  notes: string
  items: AdjustmentLine[]
  status: 'draft' | 'confirmed'
  createdAt: string
}

export type TransferStatus = 'draft' | 'in_transit' | 'received' | 'cancelled'

export interface TransferLine {
  itemId: string
  quantity: number
  unitCost: number
}

export interface WarehouseTransfer {
  id: string
  transferNumber: string
  date: string
  sourceWarehouseId: string
  destinationWarehouseId: string
  status: TransferStatus
  notes: string
  items: TransferLine[]
  createdAt: string
  receivedAt?: string
}

export interface Vendor {
  id: string
  name: string
  company: string
  email: string
  phone: string
  address: string
  city: string
  state: string
  gstNumber: string
  paymentTerms: string
  openingBalance: number
  status: EntityStatus
  createdAt: string
}

export interface DocumentLineItem {
  id: string
  itemId: string
  itemName: string
  sku: string
  quantity: number
  rate: number
  discountPercent: number
  taxRatePercent: number
  lineTotal: number
  receivedQty?: number
  fulfilledQty?: number
}

export type PurchaseOrderStatus =
  | 'Draft'
  | 'Sent'
  | 'Partially Received'
  | 'Received'
  | 'Cancelled'

export interface PurchaseOrder {
  id: string
  poNumber: string
  vendorId: string
  orderDate: string
  expectedDeliveryDate: string
  warehouseId: string
  items: DocumentLineItem[]
  subtotal: number
  discountTotal: number
  taxTotal: number
  total: number
  notes: string
  status: PurchaseOrderStatus
  createdAt: string
  updatedAt: string
}

export interface PurchaseReceiveLine {
  lineId: string
  itemId: string
  itemName: string
  sku: string
  orderedQty: number
  previouslyReceivedQty: number
  acceptedQty: number
  damagedQty: number
  unitRate: number
  taxRatePercent: number
}

export interface PurchaseReceive {
  id: string
  receiveNumber: string
  poId: string
  poNumber: string
  vendorId: string
  warehouseId: string
  receiveDate: string
  notes: string
  items: PurchaseReceiveLine[]
  status: 'Confirmed'
  createdAt: string
}

export type BillStatus = 'Unpaid' | 'Partially Paid' | 'Paid' | 'Overdue'

export interface Bill {
  id: string
  billNumber: string
  vendorId: string
  poId?: string
  poNumber?: string
  receiveId?: string
  receiveNumber?: string
  billDate: string
  dueDate: string
  items: DocumentLineItem[]
  subtotal: number
  taxTotal: number
  total: number
  paidAmount: number
  status: BillStatus
  notes: string
  createdAt: string
}

export interface VendorPayment {
  id: string
  paymentNumber: string
  vendorId: string
  billId: string
  billNumber: string
  paymentDate: string
  amount: number
  method: string
  reference: string
  notes: string
  createdAt: string
}

export interface Customer {
  id: string
  name: string
  company: string
  email: string
  phone: string
  billingAddress: string
  shippingAddress: string
  city: string
  state: string
  gstNumber: string
  paymentTerms: string
  openingBalance: number
  status: EntityStatus
  createdAt: string
}

export type SalesOrderStatus =
  | 'Draft'
  | 'Confirmed'
  | 'Partially Fulfilled'
  | 'Fulfilled'
  | 'Cancelled'

export interface SalesOrder {
  id: string
  soNumber: string
  customerId: string
  orderDate: string
  deliveryDate: string
  warehouseId: string
  items: DocumentLineItem[]
  subtotal: number
  discountTotal: number
  taxTotal: number
  total: number
  notes: string
  status: SalesOrderStatus
  createdAt: string
  updatedAt: string
}

export interface PackageLine {
  lineId: string
  itemId: string
  itemName: string
  sku: string
  quantity: number
}

export interface PackageRecord {
  id: string
  packageNumber: string
  soId: string
  soNumber: string
  customerId: string
  warehouseId: string
  packageDate: string
  items: PackageLine[]
  weightKg: number
  dimensions: string
  notes: string
  status: 'Packed' | 'Shipped' | 'Delivered'
  createdAt: string
}

export interface Shipment {
  id: string
  shipmentNumber: string
  packageId: string
  packageNumber: string
  soId: string
  soNumber: string
  customerId: string
  warehouseId: string
  carrierName: string
  trackingNumber: string
  shipmentDate: string
  deliveryDate?: string
  status: 'In Transit' | 'Delivered' | 'Cancelled'
  notes: string
  createdAt: string
}

export type InvoiceStatus = 'Draft' | 'Sent' | 'Partially Paid' | 'Paid' | 'Overdue'

export interface Invoice {
  id: string
  invoiceNumber: string
  soId?: string
  soNumber?: string
  customerId: string
  invoiceDate: string
  dueDate: string
  items: DocumentLineItem[]
  subtotal: number
  discountTotal: number
  taxTotal: number
  total: number
  paidAmount: number
  status: InvoiceStatus
  notes: string
  createdAt: string
}

export interface CustomerPayment {
  id: string
  paymentNumber: string
  customerId: string
  invoiceId: string
  invoiceNumber: string
  paymentDate: string
  amount: number
  method: string
  reference: string
  notes: string
  createdAt: string
}

export interface SalesReturnLine {
  itemId: string
  itemName: string
  sku: string
  quantity: number
  condition: 'restockable' | 'damaged'
  unitPrice: number
  approved: boolean
}

export interface SalesReturn {
  id: string
  returnNumber: string
  soId?: string
  invoiceId?: string
  referenceNumber: string
  customerId: string
  warehouseId: string
  returnDate: string
  reason: string
  items: SalesReturnLine[]
  status: 'Pending' | 'Confirmed'
  notes: string
  createdAt: string
}

export interface PurchaseReturnLine {
  itemId: string
  itemName: string
  sku: string
  quantity: number
  unitRate: number
  approved: boolean
}

export interface PurchaseReturn {
  id: string
  returnNumber: string
  vendorId: string
  poId?: string
  billId?: string
  receiveId?: string
  referenceNumber: string
  warehouseId: string
  returnDate: string
  reason: string
  items: PurchaseReturnLine[]
  status: 'Pending' | 'Confirmed'
  notes: string
  createdAt: string
}

export type SerialStatus = 'In Stock' | 'Reserved' | 'Sold' | 'Returned' | 'Damaged'

export interface SerialNumberRecord {
  id: string
  serialNumber: string
  itemId: string
  warehouseId: string
  status: SerialStatus
  purchaseReference?: string
  salesReference?: string
  notes?: string
  createdAt: string
}

export type BatchStatus = 'Active' | 'Expiring Soon' | 'Expired' | 'Depleted'

export interface BatchRecord {
  id: string
  batchNumber: string
  itemId: string
  warehouseId: string
  manufacturingDate: string
  expiryDate: string
  quantity: number
  status: BatchStatus
  createdAt: string
}

export interface TaxRate {
  id: string
  name: string
  rate: number
  isDefault?: boolean
}

export interface NumberingSequence {
  prefix: string
  nextNumber: number
  padding: number
}

export interface AppSettings {
  id: 'default'
  organization: {
    companyName: string
    tagline: string
    gstNumber: string
    email: string
    phone: string
    address: string
    city: string
    state: string
    pincode: string
    workspaceName: string
  }
  currencyCode: string
  currencySymbol: string
  timezone: string
  dateFormat: string
  taxRates: TaxRate[]
  paymentMethods: string[]
  sequences: {
    po: NumberingSequence
    pr: NumberingSequence
    bill: NumberingSequence
    so: NumberingSequence
    pkg: NumberingSequence
    shp: NumberingSequence
    inv: NumberingSequence
    adj: NumberingSequence
    trf: NumberingSequence
    sr: NumberingSequence
    prt: NumberingSequence
    vpay: NumberingSequence
    cpay: NumberingSequence
  }
  allowNegativeStock: boolean
  allowBackorders: boolean
  defaultWarehouseId: string
  lowStockAlertEnabled: boolean
  updatedAt: string
}

export interface FullBackupPayload {
  version: number
  exportedAt: string
  appName: string
  data: {
    items: Item[]
    categories: Category[]
    units: Unit[]
    itemGroups: ItemGroup[]
    warehouses: Warehouse[]
    inventoryBalances: InventoryBalance[]
    stockMovements: StockMovement[]
    stockAdjustments: StockAdjustment[]
    warehouseTransfers: WarehouseTransfer[]
    vendors: Vendor[]
    purchaseOrders: PurchaseOrder[]
    purchaseReceives: PurchaseReceive[]
    bills: Bill[]
    vendorPayments: VendorPayment[]
    customers: Customer[]
    salesOrders: SalesOrder[]
    packages: PackageRecord[]
    shipments: Shipment[]
    invoices: Invoice[]
    customerPayments: CustomerPayment[]
    salesReturns: SalesReturn[]
    purchaseReturns: PurchaseReturn[]
    serialNumbers: SerialNumberRecord[]
    batches: BatchRecord[]
    settings: AppSettings[]
  }
}
