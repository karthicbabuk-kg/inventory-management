import { db, type StockPilotDB } from '@/database/db'
import type {
  CustomerPayment,
  DocumentLineItem,
  Invoice,
  PackageRecord,
  SalesOrder,
  SalesOrderStatus,
  Shipment,
  StockMovement,
} from '@/types'
import { computeAvailableStock, generateId, summarizeDocumentLines, todayISO } from '@/utils/format'
import { ensureBalance } from './inventoryService'
import { consumeNextSequence } from './sequenceService'

export interface SalesOrderInput {
  id?: string
  customerId: string
  orderDate: string
  deliveryDate: string
  warehouseId: string
  items: DocumentLineItem[]
  notes: string
}

export async function saveSalesOrder(
  input: SalesOrderInput,
  database: StockPilotDB = db
): Promise<SalesOrder> {
  if (input.items.length === 0) {
    throw new Error('Add at least one product line to the sales order.')
  }

  return database.transaction('rw', [database.salesOrders, database.settings], async () => {
    const now = new Date().toISOString()
    const existing = input.id ? await database.salesOrders.get(input.id) : undefined
    if (existing && existing.status !== 'Draft') {
      throw new Error(`Sales Order ${existing.soNumber} cannot be edited once confirmed.`)
    }

    const soNumber = existing?.soNumber ?? (await consumeNextSequence('so', database))
    const summary = summarizeDocumentLines(input.items)

    const so: SalesOrder = {
      id: existing?.id ?? generateId('so'),
      soNumber,
      customerId: input.customerId,
      orderDate: input.orderDate,
      deliveryDate: input.deliveryDate,
      warehouseId: input.warehouseId,
      items: input.items.map((l) => ({ ...l, fulfilledQty: l.fulfilledQty ?? 0 })),
      ...summary,
      notes: input.notes,
      status: existing?.status ?? 'Draft',
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    }

    await database.salesOrders.put(so)
    return so
  })
}

export async function confirmSalesOrder(
  soId: string,
  database: StockPilotDB = db
): Promise<SalesOrder> {
  return database.transaction(
    'rw',
    [database.salesOrders, database.items, database.inventoryBalances, database.settings],
    async () => {
      const so = await database.salesOrders.get(soId)
      if (!so) throw new Error('Sales Order not found.')
      if (so.status !== 'Draft') {
        throw new Error(`Sales Order ${so.soNumber} is already ${so.status}.`)
      }

      const settings = await database.settings.get('default')
      const allowBackorders = settings?.allowBackorders ?? false
      const now = new Date().toISOString()

      // Check availability first
      for (const line of so.items) {
        const item = await database.items.get(line.itemId)
        if (!item) throw new Error(`Item ${line.sku} not found.`)
        if (!item.trackInventory) continue

        const bal = await ensureBalance(item.id, so.warehouseId, database)
        const available = computeAvailableStock(bal.physicalQty, bal.reservedQty)
        if (!allowBackorders && available < line.quantity) {
          throw new Error(
            `Insufficient available stock for ${item.name} (Available: ${available}, Ordered: ${line.quantity}). Enable backorders in Settings or adjust quantity.`
          )
        }
      }

      // Reserve stock
      for (const line of so.items) {
        const item = await database.items.get(line.itemId)
        if (!item || !item.trackInventory) continue
        const bal = await ensureBalance(item.id, so.warehouseId, database)
        bal.reservedQty = Number((bal.reservedQty + line.quantity).toFixed(4))
        bal.updatedAt = now
        await database.inventoryBalances.put(bal)
      }

      const updated: SalesOrder = {
        ...so,
        status: 'Confirmed',
        updatedAt: now,
      }
      await database.salesOrders.put(updated)
      return updated
    }
  )
}

export async function cancelSalesOrder(
  soId: string,
  database: StockPilotDB = db
): Promise<SalesOrder> {
  return database.transaction(
    'rw',
    [database.salesOrders, database.items, database.inventoryBalances],
    async () => {
      const so = await database.salesOrders.get(soId)
      if (!so) throw new Error('Sales Order not found.')
      if (so.status === 'Fulfilled' || so.status === 'Cancelled') {
        throw new Error(`Cannot cancel Sales Order in ${so.status} status.`)
      }

      const now = new Date().toISOString()
      if (so.status === 'Confirmed' || so.status === 'Partially Fulfilled') {
        for (const line of so.items) {
          const item = await database.items.get(line.itemId)
          if (!item || !item.trackInventory) continue
          const unfulfilled = Math.max(0, line.quantity - (line.fulfilledQty ?? 0))
          if (unfulfilled > 0) {
            const bal = await ensureBalance(item.id, so.warehouseId, database)
            bal.reservedQty = Math.max(0, Number((bal.reservedQty - unfulfilled).toFixed(4)))
            bal.updatedAt = now
            await database.inventoryBalances.put(bal)
          }
        }
      }

      const updated: SalesOrder = {
        ...so,
        status: 'Cancelled',
        updatedAt: now,
      }
      await database.salesOrders.put(updated)
      return updated
    }
  )
}

export interface CreatePackageInput {
  soId: string
  packageDate?: string
  weightKg: number
  dimensions: string
  notes: string
  lines: Array<{
    lineId: string
    quantity: number
  }>
}

export async function createPackage(
  input: CreatePackageInput,
  database: StockPilotDB = db
): Promise<PackageRecord> {
  return database.transaction(
    'rw',
    [database.salesOrders, database.packages, database.settings],
    async () => {
      const so = await database.salesOrders.get(input.soId)
      if (!so) throw new Error('Sales Order not found.')
      if (so.status !== 'Confirmed' && so.status !== 'Partially Fulfilled') {
        throw new Error(`Sales Order ${so.soNumber} must be Confirmed before creating a package.`)
      }

      const existingPackages = await database.packages.where('soId').equals(so.id).toArray()
      const packedByLine = new Map<string, number>()
      for (const pkg of existingPackages) {
        if (pkg.status === 'Packed') {
          for (const pl of pkg.items) {
            packedByLine.set(pl.lineId, (packedByLine.get(pl.lineId) ?? 0) + pl.quantity)
          }
        }
      }

      const pkgItems: PackageRecord['items'] = []
      for (const reqLine of input.lines) {
        if (reqLine.quantity <= 0) continue
        const soLine = so.items.find((l) => l.id === reqLine.lineId)
        if (!soLine) continue
        const fulfilled = soLine.fulfilledQty ?? 0
        const alreadyPacked = packedByLine.get(soLine.id) ?? 0
        const remainingToPack = Math.max(0, soLine.quantity - fulfilled - alreadyPacked)
        if (reqLine.quantity > remainingToPack) {
          throw new Error(
            `Pack quantity (${reqLine.quantity}) exceeds remaining unpackaged qty (${remainingToPack}) for ${soLine.sku}.`
          )
        }
        pkgItems.push({
          lineId: soLine.id,
          itemId: soLine.itemId,
          itemName: soLine.itemName,
          sku: soLine.sku,
          quantity: reqLine.quantity,
        })
      }

      if (pkgItems.length === 0) {
        throw new Error('Select at least one item quantity to pack.')
      }

      const packageNumber = await consumeNextSequence('pkg', database)
      const now = new Date().toISOString()

      const pkg: PackageRecord = {
        id: generateId('pkg'),
        packageNumber,
        soId: so.id,
        soNumber: so.soNumber,
        customerId: so.customerId,
        warehouseId: so.warehouseId,
        packageDate: input.packageDate || todayISO(),
        items: pkgItems,
        weightKg: input.weightKg,
        dimensions: input.dimensions,
        notes: input.notes,
        status: 'Packed',
        createdAt: now,
      }

      await database.packages.put(pkg)
      return pkg
    }
  )
}

export interface CompleteShipmentInput {
  packageId: string
  carrierName: string
  trackingNumber: string
  shipmentDate?: string
  markDelivered?: boolean
  notes: string
  createdBy?: string
}

export async function createAndCompleteShipment(
  input: CompleteShipmentInput,
  database: StockPilotDB = db
): Promise<Shipment> {
  return database.transaction(
    'rw',
    [
      database.packages,
      database.shipments,
      database.salesOrders,
      database.items,
      database.inventoryBalances,
      database.stockMovements,
      database.settings,
    ],
    async () => {
      const pkg = await database.packages.get(input.packageId)
      if (!pkg) throw new Error('Package not found.')
      if (pkg.status !== 'Packed') {
        throw new Error(`Package ${pkg.packageNumber} has already been shipped.`)
      }

      const so = await database.salesOrders.get(pkg.soId)
      if (!so) throw new Error('Associated Sales Order not found.')

      const shipmentNumber = await consumeNextSequence('shp', database)
      const shipmentId = generateId('shp')
      const shipDate = input.shipmentDate || todayISO()
      const now = new Date().toISOString()
      const movements: StockMovement[] = []
      const updatedSoItems = so.items.map((l) => ({ ...l }))

      for (const pkgLine of pkg.items) {
        const soLine = updatedSoItems.find((l) => l.id === pkgLine.lineId)
        if (!soLine) continue

        soLine.fulfilledQty = (soLine.fulfilledQty ?? 0) + pkgLine.quantity

        const item = await database.items.get(pkgLine.itemId)
        if (item && item.trackInventory) {
          const bal = await ensureBalance(item.id, pkg.warehouseId, database)
          const settings = await database.settings.get('default')
          if (!settings?.allowNegativeStock && bal.physicalQty < pkgLine.quantity) {
            throw new Error(
              `Insufficient physical stock for ${item.name} in warehouse (Physical: ${bal.physicalQty}, Shipping: ${pkgLine.quantity}).`
            )
          }

          bal.physicalQty = Number((bal.physicalQty - pkgLine.quantity).toFixed(4))
          bal.reservedQty = Math.max(0, Number((bal.reservedQty - pkgLine.quantity).toFixed(4)))
          bal.updatedAt = now
          await database.inventoryBalances.put(bal)

          movements.push({
            id: generateId('mov'),
            date: shipDate,
            itemId: item.id,
            warehouseId: pkg.warehouseId,
            movementType: 'sale_shipment',
            quantityChange: -pkgLine.quantity,
            balanceAfter: bal.physicalQty,
            referenceType: 'SHP',
            referenceId: shipmentId,
            referenceNumber: shipmentNumber,
            notes: `Shipped via ${input.carrierName} (${input.trackingNumber}) for ${so.soNumber}`,
            createdBy: input.createdBy || 'Dispatch Operator',
            createdAt: now,
          })
        }
      }

      const allFulfilled = updatedSoItems.every((l) => (l.fulfilledQty ?? 0) >= l.quantity)
      const anyFulfilled = updatedSoItems.some((l) => (l.fulfilledQty ?? 0) > 0)
      const nextSoStatus: SalesOrderStatus = allFulfilled
        ? 'Fulfilled'
        : anyFulfilled
          ? 'Partially Fulfilled'
          : so.status

      const shipmentStatus = input.markDelivered === false ? 'In Transit' : 'Delivered'

      const shipment: Shipment = {
        id: shipmentId,
        shipmentNumber,
        packageId: pkg.id,
        packageNumber: pkg.packageNumber,
        soId: so.id,
        soNumber: so.soNumber,
        customerId: so.customerId,
        warehouseId: pkg.warehouseId,
        carrierName: input.carrierName,
        trackingNumber: input.trackingNumber,
        shipmentDate: shipDate,
        deliveryDate: shipmentStatus === 'Delivered' ? shipDate : undefined,
        status: shipmentStatus,
        notes: input.notes,
        createdAt: now,
      }

      await database.shipments.put(shipment)
      await database.packages.put({
        ...pkg,
        status: shipmentStatus === 'Delivered' ? 'Delivered' : 'Shipped',
      })
      await database.salesOrders.put({
        ...so,
        items: updatedSoItems,
        status: nextSoStatus,
        updatedAt: now,
      })
      if (movements.length > 0) {
        await database.stockMovements.bulkPut(movements)
      }

      return shipment
    }
  )
}

export async function markShipmentDelivered(
  shipmentId: string,
  database: StockPilotDB = db
): Promise<Shipment> {
  return database.transaction('rw', [database.shipments, database.packages], async () => {
    const shp = await database.shipments.get(shipmentId)
    if (!shp) throw new Error('Shipment not found.')
    const updated: Shipment = {
      ...shp,
      status: 'Delivered',
      deliveryDate: todayISO(),
    }
    await database.shipments.put(updated)
    const pkg = await database.packages.get(shp.packageId)
    if (pkg) {
      await database.packages.put({ ...pkg, status: 'Delivered' })
    }
    return updated
  })
}

export interface CreateInvoiceInput {
  soId?: string
  soNumber?: string
  customerId: string
  invoiceDate: string
  dueDate: string
  items: DocumentLineItem[]
  notes: string
  status?: Invoice['status']
}

export async function createInvoice(
  input: CreateInvoiceInput,
  database: StockPilotDB = db
): Promise<Invoice> {
  if (input.items.length === 0) {
    throw new Error('Invoice must include at least one item.')
  }
  return database.transaction('rw', [database.invoices, database.settings], async () => {
    const invoiceNumber = await consumeNextSequence('inv', database)
    const summary = summarizeDocumentLines(input.items)
    const now = new Date().toISOString()

    const invoice: Invoice = {
      id: generateId('inv'),
      invoiceNumber,
      soId: input.soId,
      soNumber: input.soNumber,
      customerId: input.customerId,
      invoiceDate: input.invoiceDate,
      dueDate: input.dueDate,
      items: input.items,
      ...summary,
      paidAmount: 0,
      status: input.status ?? 'Sent',
      notes: input.notes,
      createdAt: now,
    }

    await database.invoices.put(invoice)
    return invoice
  })
}

export async function recordCustomerPayment(
  input: {
    invoiceId: string
    amount: number
    paymentDate: string
    method: string
    reference: string
    notes: string
  },
  database: StockPilotDB = db
): Promise<CustomerPayment> {
  if (input.amount <= 0) throw new Error('Payment amount must be greater than zero.')

  return database.transaction(
    'rw',
    [database.invoices, database.customerPayments, database.settings],
    async () => {
      const invoice = await database.invoices.get(input.invoiceId)
      if (!invoice) throw new Error('Invoice not found.')

      const remaining = Number((invoice.total - invoice.paidAmount).toFixed(2))
      if (input.amount > remaining + 0.01) {
        throw new Error(`Payment exceeds outstanding invoice balance (${remaining}).`)
      }

      const paymentNumber = await consumeNextSequence('cpay', database)
      const now = new Date().toISOString()
      const newPaid = Number((invoice.paidAmount + input.amount).toFixed(2))
      const newStatus: Invoice['status'] =
        newPaid >= invoice.total - 0.01 ? 'Paid' : 'Partially Paid'

      const payment: CustomerPayment = {
        id: generateId('cpay'),
        paymentNumber,
        customerId: invoice.customerId,
        invoiceId: invoice.id,
        invoiceNumber: invoice.invoiceNumber,
        paymentDate: input.paymentDate,
        amount: input.amount,
        method: input.method,
        reference: input.reference,
        notes: input.notes,
        createdAt: now,
      }

      // Invoice payments NEVER modify inventory stock!
      await database.customerPayments.put(payment)
      await database.invoices.put({
        ...invoice,
        paidAmount: Math.min(invoice.total, newPaid),
        status: newStatus,
      })

      return payment
    }
  )
}
