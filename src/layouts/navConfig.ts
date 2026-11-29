import type { LucideIcon } from 'lucide-react'
import {
  ArrowLeftRight,
  BarChart3,
  Boxes,
  Building2,
  ClipboardCheck,
  CreditCard,
  FileSpreadsheet,
  FileText,
  FolderTree,
  Layers,
  LayoutDashboard,
  Package,
  PackageCheck,
  PackagePlus,
  Receipt,
  RotateCcw,
  Ruler,
  ScanBarcode,
  Settings,
  ShoppingBag,
  ShoppingCart,
  SlidersHorizontal,
  Truck,
  Undo2,
  Users,
  Warehouse,
} from 'lucide-react'

export interface NavChild {
  label: string
  to: string
  icon: LucideIcon
}

export interface NavGroup {
  id: string
  label: string
  icon: LucideIcon
  to?: string
  children?: NavChild[]
}

export const NAV_GROUPS: NavGroup[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    icon: LayoutDashboard,
    to: '/',
  },
  {
    id: 'items',
    label: 'Items',
    icon: Package,
    children: [
      { label: 'All Items', to: '/items', icon: Boxes },
      { label: 'Item Groups', to: '/items/groups', icon: Layers },
      { label: 'Composite Items', to: '/items/composite', icon: PackagePlus },
      { label: 'Categories', to: '/items/categories', icon: FolderTree },
      { label: 'Units', to: '/items/units', icon: Ruler },
    ],
  },
  {
    id: 'inventory',
    label: 'Inventory',
    icon: Warehouse,
    children: [
      { label: 'Stock Overview', to: '/inventory', icon: ClipboardCheck },
      { label: 'Warehouses', to: '/inventory/warehouses', icon: Building2 },
      { label: 'Stock Adjustments', to: '/inventory/adjustments', icon: SlidersHorizontal },
      { label: 'Warehouse Transfers', to: '/inventory/transfers', icon: ArrowLeftRight },
      { label: 'Serial Numbers', to: '/inventory/serials', icon: ScanBarcode },
      { label: 'Batch Tracking', to: '/inventory/batches', icon: Layers },
    ],
  },
  {
    id: 'purchases',
    label: 'Purchases',
    icon: ShoppingBag,
    children: [
      { label: 'Vendors', to: '/purchases/vendors', icon: Users },
      { label: 'Purchase Orders', to: '/purchases/orders', icon: FileText },
      { label: 'Purchase Receives', to: '/purchases/receives', icon: PackageCheck },
      { label: 'Bills', to: '/purchases/bills', icon: Receipt },
      { label: 'Vendor Payments', to: '/purchases/payments', icon: CreditCard },
      { label: 'Purchase Returns', to: '/purchases/returns', icon: Undo2 },
    ],
  },
  {
    id: 'sales',
    label: 'Sales',
    icon: ShoppingCart,
    children: [
      { label: 'Customers', to: '/sales/customers', icon: Users },
      { label: 'Sales Orders', to: '/sales/orders', icon: FileSpreadsheet },
      { label: 'Packages', to: '/sales/packages', icon: Package },
      { label: 'Shipments', to: '/sales/shipments', icon: Truck },
      { label: 'Invoices', to: '/sales/invoices', icon: FileText },
      { label: 'Customer Payments', to: '/sales/payments', icon: CreditCard },
      { label: 'Sales Returns', to: '/sales/returns', icon: RotateCcw },
    ],
  },
  {
    id: 'reports',
    label: 'Reports',
    icon: BarChart3,
    to: '/reports',
  },
  {
    id: 'settings',
    label: 'Settings',
    icon: Settings,
    to: '/settings',
  },
]
