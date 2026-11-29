import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AppLayout } from '@/layouts/AppLayout'
import { DashboardPage } from '@/features/dashboard/DashboardPage'
import { ItemsPage } from '@/features/items/ItemsPage'
import { ItemGroupsPage } from '@/features/items/ItemGroupsPage'
import { CompositeItemsPage } from '@/features/items/CompositeItemsPage'
import { CategoriesPage } from '@/features/items/CategoriesPage'
import { UnitsPage } from '@/features/items/UnitsPage'
import { StockOverviewPage } from '@/features/inventory/StockOverviewPage'
import { WarehousesPage } from '@/features/warehouses/WarehousesPage'
import { StockAdjustmentsPage } from '@/features/inventory/StockAdjustmentsPage'
import { WarehouseTransfersPage } from '@/features/inventory/WarehouseTransfersPage'
import { SerialNumbersPage } from '@/features/inventory/SerialNumbersPage'
import { BatchTrackingPage } from '@/features/inventory/BatchTrackingPage'
import { VendorsPage } from '@/features/vendors/VendorsPage'
import { PurchaseOrdersPage } from '@/features/purchases/PurchaseOrdersPage'
import { PurchaseOrderDetailPage } from '@/features/purchases/PurchaseOrderDetailPage'
import { PurchaseReceivesPage } from '@/features/purchases/PurchaseReceivesPage'
import { BillsPage } from '@/features/purchases/BillsPage'
import { VendorPaymentsPage } from '@/features/purchases/VendorPaymentsPage'
import { PurchaseReturnsPage } from '@/features/purchases/PurchaseReturnsPage'
import { CustomersPage } from '@/features/customers/CustomersPage'
import { SalesOrdersPage } from '@/features/sales/SalesOrdersPage'
import { SalesOrderDetailPage } from '@/features/sales/SalesOrderDetailPage'
import { PackagesPage } from '@/features/sales/PackagesPage'
import { ShipmentsPage } from '@/features/sales/ShipmentsPage'
import { InvoicesPage } from '@/features/sales/InvoicesPage'
import { InvoiceDetailPage } from '@/features/sales/InvoiceDetailPage'
import { CustomerPaymentsPage } from '@/features/sales/CustomerPaymentsPage'
import { SalesReturnsPage } from '@/features/sales/SalesReturnsPage'
import { ReportsPage } from '@/features/reports/ReportsPage'
import { SettingsPage } from '@/features/settings/SettingsPage'

export function AppRouter() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppLayout />}>
          <Route path="/" element={<DashboardPage />} />

          {/* Items */}
          <Route path="/items" element={<ItemsPage />} />
          <Route path="/items/groups" element={<ItemGroupsPage />} />
          <Route path="/items/composite" element={<CompositeItemsPage />} />
          <Route path="/items/categories" element={<CategoriesPage />} />
          <Route path="/items/units" element={<UnitsPage />} />

          {/* Inventory */}
          <Route path="/inventory" element={<StockOverviewPage />} />
          <Route path="/inventory/warehouses" element={<WarehousesPage />} />
          <Route path="/inventory/adjustments" element={<StockAdjustmentsPage />} />
          <Route path="/inventory/transfers" element={<WarehouseTransfersPage />} />
          <Route path="/inventory/serials" element={<SerialNumbersPage />} />
          <Route path="/inventory/batches" element={<BatchTrackingPage />} />

          {/* Purchases */}
          <Route path="/purchases/vendors" element={<VendorsPage />} />
          <Route path="/purchases/orders" element={<PurchaseOrdersPage />} />
          <Route path="/purchases/orders/:id" element={<PurchaseOrderDetailPage />} />
          <Route path="/purchases/receives" element={<PurchaseReceivesPage />} />
          <Route path="/purchases/bills" element={<BillsPage />} />
          <Route path="/purchases/payments" element={<VendorPaymentsPage />} />
          <Route path="/purchases/returns" element={<PurchaseReturnsPage />} />

          {/* Sales */}
          <Route path="/sales/customers" element={<CustomersPage />} />
          <Route path="/sales/orders" element={<SalesOrdersPage />} />
          <Route path="/sales/orders/:id" element={<SalesOrderDetailPage />} />
          <Route path="/sales/packages" element={<PackagesPage />} />
          <Route path="/sales/shipments" element={<ShipmentsPage />} />
          <Route path="/sales/invoices" element={<InvoicesPage />} />
          <Route path="/sales/invoices/:id" element={<InvoiceDetailPage />} />
          <Route path="/sales/payments" element={<CustomerPaymentsPage />} />
          <Route path="/sales/returns" element={<SalesReturnsPage />} />

          {/* Reports & Settings */}
          <Route path="/reports" element={<ReportsPage />} />
          <Route path="/settings" element={<SettingsPage />} />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
