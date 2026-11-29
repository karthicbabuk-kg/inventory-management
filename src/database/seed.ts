import { db, balanceKey } from './db'
import type {
  AppSettings,
  BatchRecord,
  Bill,
  Category,
  Customer,
  CustomerPayment,
  DocumentLineItem,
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
import { calculateLineTotals, summarizeDocumentLines } from '@/utils/format'

function daysAgoISO(days: number): string {
  const d = new Date()
  d.setDate(d.getDate() - days)
  return d.toISOString().slice(0, 10)
}

function daysFromNowISO(days: number): string {
  const d = new Date()
  d.setDate(d.getDate() + days)
  return d.toISOString().slice(0, 10)
}

function isoTimestamp(daysAgo: number, hour = 10): string {
  const d = new Date()
  d.setDate(d.getDate() - daysAgo)
  d.setHours(hour, 30, 0, 0)
  return d.toISOString()
}

export function createDefaultSettings(): AppSettings {
  return {
    id: 'default',
    organization: {
      companyName: 'Kaveri Home & Supply Pvt Ltd',
      tagline: 'Home, Kitchen & Everyday Essentials',
      gstNumber: '33AABCK4821M1Z7',
      email: 'ops@kaverihome.in',
      phone: '+91 44 2624 8810',
      address: 'Plot 42, SIDCO Industrial Estate, Ambattur',
      city: 'Chennai',
      state: 'Tamil Nadu',
      pincode: '600098',
      workspaceName: 'Kaveri Home — India Ops',
    },
    currencyCode: 'INR',
    currencySymbol: '₹',
    timezone: 'Asia/Kolkata',
    dateFormat: 'DD/MM/YYYY',
    taxRates: [
      { id: 'tax_0', name: 'GST 0% (Exempt)', rate: 0 },
      { id: 'tax_5', name: 'GST 5%', rate: 5 },
      { id: 'tax_12', name: 'GST 12%', rate: 12 },
      { id: 'tax_18', name: 'GST 18%', rate: 18, isDefault: true },
      { id: 'tax_28', name: 'GST 28%', rate: 28 },
    ],
    paymentMethods: ['NEFT / RTGS', 'UPI', 'Bank Transfer', 'Cheque', 'Corporate Card', 'Cash'],
    sequences: {
      po: { prefix: 'PO-2026-', nextNumber: 17, padding: 4 },
      pr: { prefix: 'PR-2026-', nextNumber: 12, padding: 4 },
      bill: { prefix: 'BILL-2026-', nextNumber: 12, padding: 4 },
      so: { prefix: 'SO-2026-', nextNumber: 22, padding: 4 },
      pkg: { prefix: 'PKG-2026-', nextNumber: 15, padding: 4 },
      shp: { prefix: 'SHP-2026-', nextNumber: 15, padding: 4 },
      inv: { prefix: 'INV-2026-', nextNumber: 17, padding: 4 },
      adj: { prefix: 'ADJ-2026-', nextNumber: 6, padding: 4 },
      trf: { prefix: 'TRF-2026-', nextNumber: 6, padding: 4 },
      sr: { prefix: 'SR-2026-', nextNumber: 4, padding: 4 },
      prt: { prefix: 'PRT-2026-', nextNumber: 4, padding: 4 },
      vpay: { prefix: 'VPAY-2026-', nextNumber: 10, padding: 4 },
      cpay: { prefix: 'CPAY-2026-', nextNumber: 14, padding: 4 },
    },
    allowNegativeStock: false,
    allowBackorders: false,
    defaultWarehouseId: 'wh_main',
    lowStockAlertEnabled: true,
    updatedAt: new Date().toISOString(),
  }
}

export async function seedDatabaseIfEmpty(force = false): Promise<boolean> {
  if (!force) {
    const existingCount = await db.items.count()
    const existingSettings = await db.settings.count()
    if (existingCount > 0 || existingSettings > 0) {
      return false
    }
  }

  const now = new Date().toISOString()

  const categories: Category[] = [
    { id: 'cat_net', name: 'Kitchen Appliances', code: 'KIT', description: 'Mixers, fridges, microwaves, kettles, and water purifiers', color: '#E95420', createdAt: now },
    { id: 'cat_ws', name: 'Large Appliances', code: 'APL', description: 'TVs, washing machines, air conditioners, fans, and coolers', color: '#77216F', createdAt: now },
    { id: 'cat_sto', name: 'Groceries & Pantry', code: 'GRO', description: 'Rice, flour, oil, tea, sugar, and dal', color: '#3584E4', createdAt: now },
    { id: 'cat_pwr', name: 'Lighting & Electricals', code: 'ELE', description: 'Bulbs, inverters, extension boards, and batteries', color: '#2E8B57', createdAt: now },
    { id: 'cat_per', name: 'Stationery & Office', code: 'STA', description: 'Notebooks, pens, paper, files, and markers', color: '#E5A000', createdAt: now },
    { id: 'cat_iot', name: 'Personal Care & Health', code: 'CAR', description: 'Sanitizers, soaps, shampoo, tissues, and health monitors', color: '#9E3A94', createdAt: now },
    { id: 'cat_cab', name: 'Furniture & Storage', code: 'FUR', description: 'Chairs, stools, storage boxes, wardrobes, and racks', color: '#666666', createdAt: now },
    { id: 'cat_srv', name: 'Delivery & Services', code: 'SRV', description: 'Home delivery, installation, and appliance care plans', color: '#2C001E', createdAt: now },
  ]

  const units: Unit[] = [
    { id: 'unit_pcs', name: 'Pieces', symbol: 'pcs', precision: 0, createdAt: now },
    { id: 'unit_box', name: 'Box', symbol: 'box', precision: 0, createdAt: now },
    { id: 'unit_set', name: 'Set', symbol: 'set', precision: 0, createdAt: now },
    { id: 'unit_mtr', name: 'Meters', symbol: 'mtr', precision: 2, createdAt: now },
    { id: 'unit_kg', name: 'Kilograms', symbol: 'kg', precision: 2, createdAt: now },
    { id: 'unit_hrs', name: 'Hours', symbol: 'hrs', precision: 1, createdAt: now },
    { id: 'unit_pack', name: 'Pack', symbol: 'pack', precision: 0, createdAt: now },
    { id: 'unit_roll', name: 'Roll', symbol: 'roll', precision: 0, createdAt: now },
  ]

  const warehouses: Warehouse[] = [
    {
      id: 'wh_main',
      name: 'Main Warehouse',
      code: 'WH-MAIN',
      address: 'Plot 42, SIDCO Industrial Estate, Ambattur',
      city: 'Chennai',
      state: 'Tamil Nadu',
      contactPerson: 'Senthil Nathan',
      phone: '+91 98401 11204',
      email: 'main.wh@kaverihome.in',
      status: 'active',
      isPrimary: true,
      createdAt: now,
    },
    {
      id: 'wh_che',
      name: 'Chennai Warehouse',
      code: 'WH-CHE',
      address: '18, Industrial Road, Guindy',
      city: 'Chennai',
      state: 'Tamil Nadu',
      contactPerson: 'Divya Subramanian',
      phone: '+91 98401 33490',
      email: 'guindy.wh@kaverihome.in',
      status: 'active',
      createdAt: now,
    },
    {
      id: 'wh_mdu',
      name: 'Madurai Warehouse',
      code: 'WH-MDU',
      address: '7, Kappalur Industrial Estate, NH-44',
      city: 'Madurai',
      state: 'Tamil Nadu',
      contactPerson: 'Karthikeyan R',
      phone: '+91 94432 77812',
      email: 'madurai.wh@kaverihome.in',
      status: 'active',
      createdAt: now,
    },
    {
      id: 'wh_cbe',
      name: 'Coimbatore Warehouse',
      code: 'WH-CBE',
      address: '104, Avinashi Road, Peelamedu',
      city: 'Coimbatore',
      state: 'Tamil Nadu',
      contactPerson: 'Anitha Venkatesh',
      phone: '+91 98940 55421',
      email: 'cbe.wh@kaverihome.in',
      status: 'active',
      createdAt: now,
    },
  ]

  const vendors: Vendor[] = [
    { id: 'ven_01', name: 'Rajeshwari Nair', company: 'Southern Home Appliances Distributors', email: 'sales@southernappliances.in', phone: '+91 44 2815 4401', address: '29 Mount Road, Anna Salai', city: 'Chennai', state: 'Tamil Nadu', gstNumber: '33AAACS8812K1Z4', paymentTerms: 'Net 30', openingBalance: 45000, status: 'active', createdAt: now },
    { id: 'ven_02', name: 'Vikramaditya Rao', company: 'Deccan Kitchenware & Appliances LLP', email: 'orders@deccankitchen.in', phone: '+91 80 4123 9980', address: '84 Koramangala 4th Block', city: 'Bengaluru', state: 'Karnataka', gstNumber: '29AABCD7721E1Z9', paymentTerms: 'Net 30', openingBalance: 22000, status: 'active', createdAt: now },
    { id: 'ven_03', name: 'Meenakshi Sundaram', company: 'Cauvery Electricals & Lighting', email: 'supply@cauveryelectricals.com', phone: '+91 422 254 1180', address: '12 Trichy Road', city: 'Coimbatore', state: 'Tamil Nadu', gstNumber: '33AABCC1029L1Z2', paymentTerms: 'Net 15', openingBalance: 0, status: 'active', createdAt: now },
    { id: 'ven_04', name: 'Arjun Deshmukh', company: 'Sahyadri Stationery Traders', email: 'b2b@sahyadristationery.in', phone: '+91 20 6721 3300', address: 'Plot 9, Hinjewadi Phase II', city: 'Pune', state: 'Maharashtra', gstNumber: '27AADCS9930P1Z1', paymentTerms: 'Net 45', openingBalance: 18500, status: 'active', createdAt: now },
    { id: 'ven_05', name: 'Farhan Siddiqui', company: 'Apex Grocery & Staples India', email: 'dispatch@apexgrocery.in', phone: '+91 22 4901 7722', address: '302 Lamington Road', city: 'Mumbai', state: 'Maharashtra', gstNumber: '27AAACA4410R1Z8', paymentTerms: 'Net 30', openingBalance: 0, status: 'active', createdAt: now },
    { id: 'ven_06', name: 'Lakshmi Narayanan', company: 'Vellore Furniture Works', email: 'sales@vellorefurniture.in', phone: '+91 416 222 8090', address: '45 Katpadi Main Road', city: 'Vellore', state: 'Tamil Nadu', gstNumber: '33AABCV6612G1Z5', paymentTerms: 'Net 15', openingBalance: 12000, status: 'active', createdAt: now },
    { id: 'ven_07', name: 'Sandeep Kulkarni', company: 'Indus Health & Personal Care', email: 'orders@indushealth.in', phone: '+91 40 2311 5544', address: 'Hitech City, Madhapur', city: 'Hyderabad', state: 'Telangana', gstNumber: '36AAACI3301H1Z3', paymentTerms: 'Net 30', openingBalance: 0, status: 'active', createdAt: now },
    { id: 'ven_08', name: 'Priya Menon', company: 'Malabar Home Electronics', email: 'accounts@malabarhome.in', phone: '+91 484 234 9001', address: 'MG Road, Ernakulam', city: 'Kochi', state: 'Kerala', gstNumber: '32AABCM5542N1Z6', paymentTerms: 'Net 30', openingBalance: 15000, status: 'active', createdAt: now },
    { id: 'ven_09', name: 'Gautam Chopra', company: 'NorthStar Steel Furnishings Co.', email: 'info@northstarsteel.in', phone: '+91 124 401 7811', address: 'Udyog Vihar Phase III', city: 'Gurugram', state: 'Haryana', gstNumber: '06AAACN8871B1Z0', paymentTerms: 'Net 45', openingBalance: 0, status: 'active', createdAt: now },
    { id: 'ven_10', name: 'Bala Murugan', company: 'Madurai Office Supplies', email: 'vendor@maduraioffice.in', phone: '+91 452 253 7711', address: '81 West Masi Street', city: 'Madurai', state: 'Tamil Nadu', gstNumber: '33AABCB9123D1Z1', paymentTerms: 'Due on Receipt', openingBalance: 0, status: 'active', createdAt: now },
  ]

  const customers: Customer[] = [
    { id: 'cus_01', name: 'Karthik Rajagopal', company: 'Sri Lakshmi Super Mart', email: 'purchase@srilakshmimart.in', phone: '+91 44 6612 9000', billingAddress: 'Tidel Park, Taramani', shippingAddress: 'Tidel Park, Taramani, 4th Floor', city: 'Chennai', state: 'Tamil Nadu', gstNumber: '33AAACZ1192K1Z8', paymentTerms: 'Net 30', openingBalance: 0, status: 'active', createdAt: now },
    { id: 'cus_02', name: 'Shalini Krishnan', company: 'Apollo Family Clinic', email: 'stores@apolloclinic.in', phone: '+91 44 2829 4411', billingAddress: '21 Greams Lane', shippingAddress: '21 Greams Lane, Lab Annex', city: 'Chennai', state: 'Tamil Nadu', gstNumber: '33AABCA8870M1Z4', paymentTerms: 'Net 15', openingBalance: 24000, status: 'active', createdAt: now },
    { id: 'cus_03', name: 'Prakash Natarajan', company: 'Kongu Textiles Hostel', email: 'stores@kongutex.com', phone: '+91 421 224 5500', billingAddress: 'Avinashi Highway, Tiruppur', shippingAddress: 'Plant 2, Perumanallur', city: 'Tiruppur', state: 'Tamil Nadu', gstNumber: '33AAACK6654R1Z2', paymentTerms: 'Net 30', openingBalance: 0, status: 'active', createdAt: now },
    { id: 'cus_04', name: 'Nandini Iyer', company: 'PSG Hostel & Mess', email: 'mess@psghostel.edu.in', phone: '+91 422 257 2177', billingAddress: 'Peelamedu Campus', shippingAddress: 'Central IT Stores, Peelamedu', city: 'Coimbatore', state: 'Tamil Nadu', gstNumber: '33AAATP2219F1Z5', paymentTerms: 'Net 30', openingBalance: 0, status: 'active', createdAt: now },
    { id: 'cus_05', name: 'Vigneshwaran P', company: 'Pandian Residency Hotel', email: 'ops@pandianhotel.in', phone: '+91 452 248 9120', billingAddress: 'Mattuthavani Ring Road', shippingAddress: 'Cold Hub 3, Ring Road', city: 'Madurai', state: 'Tamil Nadu', gstNumber: '33AABCP7743L1Z9', paymentTerms: 'Net 15', openingBalance: 12500, status: 'active', createdAt: now },
    { id: 'cus_06', name: 'Deepak Sharma', company: 'Namma Home Stores', email: 'orders@nammahome.in', phone: '+91 80 6712 8800', billingAddress: 'Whitefield ITPL Main Rd', shippingAddress: 'DC-2 Cage B, Whitefield', city: 'Bengaluru', state: 'Karnataka', gstNumber: '29AAACN4412P1Z1', paymentTerms: 'Net 30', openingBalance: 0, status: 'active', createdAt: now },
    { id: 'cus_07', name: 'Revathi Balasubramanian', company: 'Sundaram Guest House', email: 'purchase@sundaramguest.in', phone: '+91 4344 276 800', billingAddress: 'SIPCOT Phase I, Hosur', shippingAddress: 'Gate 4 Receiving, SIPCOT', city: 'Hosur', state: 'Tamil Nadu', gstNumber: '33AAACS9912T1Z6', paymentTerms: 'Net 45', openingBalance: 0, status: 'active', createdAt: now },
    { id: 'cus_08', name: 'Joseph Mathew', company: 'Cochin Bay Apartments', email: 'admin@cochinbay.in', phone: '+91 484 266 7100', billingAddress: 'Willingdon Island', shippingAddress: 'Berth 9 IT Office', city: 'Kochi', state: 'Kerala', gstNumber: '32AAACC3341H1Z0', paymentTerms: 'Net 30', openingBalance: 0, status: 'active', createdAt: now },
    { id: 'cus_09', name: 'Aishwarya Reddy', company: 'Charminar Residency', email: 'admin@charminarresidency.in', phone: '+91 40 2781 3344', billingAddress: 'Banjara Hills Road 12', shippingAddress: 'Unit 5, Genome Valley', city: 'Hyderabad', state: 'Telangana', gstNumber: '36AAACC8821N1Z3', paymentTerms: 'Net 30', openingBalance: 0, status: 'active', createdAt: now },
    { id: 'cus_10', name: 'Suresh Babu M', company: 'Trichy Family Mart', email: 'shop@trichymart.in', phone: '+91 431 255 6120', billingAddress: 'Thuvakudi Industrial Area', shippingAddress: 'Main Gate Stores, Thuvakudi', city: 'Tiruchirappalli', state: 'Tamil Nadu', gstNumber: '33AAACT7702E1Z7', paymentTerms: 'Net 30', openingBalance: 18000, status: 'active', createdAt: now },
    { id: 'cus_11', name: 'Rohan Joshi', company: 'Pune Home Decor', email: 'hello@punedecor.in', phone: '+91 20 2565 4490', billingAddress: 'Baner High Street', shippingAddress: 'Lab 204, Baner', city: 'Pune', state: 'Maharashtra', gstNumber: '27AAACP5531K1Z4', paymentTerms: 'Due on Receipt', openingBalance: 0, status: 'active', createdAt: now },
    { id: 'cus_12', name: 'Anandhi Selvam', company: 'Salem Steel Canteen', email: 'canteen@salemsteel.in', phone: '+91 427 238 1190', billingAddress: 'Omalur Main Road', shippingAddress: 'Admin Block, Omalur', city: 'Salem', state: 'Tamil Nadu', gstNumber: '33AAACS5520J1Z2', paymentTerms: 'Net 30', openingBalance: 0, status: 'active', createdAt: now },
    { id: 'cus_13', name: 'Harishankar V', company: 'Kanyakumari Beach Resort', email: 'stores@kkresort.in', phone: '+91 4652 229 440', billingAddress: 'Nagercoil Bypass', shippingAddress: 'Substation Telemetry Hub', city: 'Nagercoil', state: 'Tamil Nadu', gstNumber: '33AAACK4418M1Z5', paymentTerms: 'Net 30', openingBalance: 0, status: 'active', createdAt: now },
    { id: 'cus_14', name: 'Kavitha Gopal', company: 'Vellore Student Hostel', email: 'purchase@vellorehostel.edu.in', phone: '+91 416 220 2020', billingAddress: 'Katpadi Road', shippingAddress: 'Central Store, Vellore', city: 'Vellore', state: 'Tamil Nadu', gstNumber: '33AAATV1120A1Z9', paymentTerms: 'Net 30', openingBalance: 0, status: 'active', createdAt: now },
    { id: 'cus_15', name: 'Manoj Tiwari', company: 'Indore Fresh Mart', email: 'procure@indorefresh.in', phone: '+91 731 402 9910', billingAddress: 'Vijay Nagar Square', shippingAddress: 'Warehouse 4, Dewas Naka', city: 'Indore', state: 'Madhya Pradesh', gstNumber: '23AAACI9910D1Z6', paymentTerms: 'Net 15', openingBalance: 0, status: 'active', createdAt: now },
    { id: 'cus_16', name: 'Geetha Ramamurthy', company: 'Thoothukudi Traders', email: 'shop@tuticorintraders.in', phone: '+91 461 235 4400', billingAddress: 'Harbour Express Road', shippingAddress: 'Gate 2 Control Room', city: 'Thoothukudi', state: 'Tamil Nadu', gstNumber: '33AAACT2218H1Z1', paymentTerms: 'Net 30', openingBalance: 0, status: 'active', createdAt: now },
  ]

  const itemGroups: ItemGroup[] = [
    { id: 'grp_cat6', name: 'Plastic Furniture Range', description: 'Armchairs and stools in matching colours and sizes', categoryId: 'cat_cab', unitId: 'unit_pcs', attributes: ['Colour', 'Size'], createdAt: now },
    { id: 'grp_nvme', name: 'Pantry Staples', description: 'Everyday rice, flour, and cooking oil in standard pack sizes', categoryId: 'cat_sto', unitId: 'unit_pcs', attributes: ['Pack Size', 'Brand'], createdAt: now },
    { id: 'grp_ups', name: 'LED Lighting Range', description: 'Energy-saving LED bulbs and tube lights', categoryId: 'cat_pwr', unitId: 'unit_pcs', attributes: ['Wattage', 'Type'], createdAt: now },
  ]

  const itemSeedSpecs: Array<{
    id: string
    sku: string
    name: string
    categoryId: string
    brand: string
    unitId: string
    purchasePrice: number
    sellingPrice: number
    taxRateId: string
    taxRatePercent: number
    reorderLevel: number
    vendorId: string
    itemType?: Item['itemType']
    trackInventory?: boolean
    groupId?: string
    trackSerials?: boolean
    trackBatches?: boolean
    bomComponents?: { itemId: string; quantity: number }[]
    stock: [number, number, number, number] // Main, Chennai, Madurai, Coimbatore
  }> = [
    // Kitchen Appliances (6)
    { id: 'itm_01', sku: 'KIT-MIX-01', name: 'Mixer Grinder 750W (3 Jars)', categoryId: 'cat_net', brand: 'Preethi', unitId: 'unit_pcs', purchasePrice: 3800, sellingPrice: 4999, taxRateId: 'tax_18', taxRatePercent: 18, reorderLevel: 8, vendorId: 'ven_02', trackSerials: true, stock: [18, 10, 6, 8] },
    { id: 'itm_02', sku: 'KIT-FRG-02', name: 'Double Door Refrigerator 350L', categoryId: 'cat_net', brand: 'Samsung', unitId: 'unit_pcs', purchasePrice: 28000, sellingPrice: 34500, taxRateId: 'tax_18', taxRatePercent: 18, reorderLevel: 4, vendorId: 'ven_02', trackSerials: true, stock: [6, 3, 1, 2] },
    { id: 'itm_03', sku: 'KIT-MWO-03', name: 'Microwave Oven 28L', categoryId: 'cat_net', brand: 'LG', unitId: 'unit_pcs', purchasePrice: 8200, sellingPrice: 10900, taxRateId: 'tax_18', taxRatePercent: 18, reorderLevel: 10, vendorId: 'ven_02', trackSerials: true, stock: [14, 7, 4, 5] },
    { id: 'itm_04', sku: 'KIT-KET-04', name: 'Electric Kettle 1.8L Steel', categoryId: 'cat_net', brand: 'Philips', unitId: 'unit_pcs', purchasePrice: 900, sellingPrice: 1399, taxRateId: 'tax_18', taxRatePercent: 18, reorderLevel: 12, vendorId: 'ven_02', stock: [22, 14, 5, 9] },
    { id: 'itm_05', sku: 'KIT-TST-05', name: '2-Slice Bread Toaster', categoryId: 'cat_net', brand: 'Bajaj', unitId: 'unit_pcs', purchasePrice: 700, sellingPrice: 1099, taxRateId: 'tax_18', taxRatePercent: 18, reorderLevel: 20, vendorId: 'ven_02', stock: [45, 20, 12, 18] },
    { id: 'itm_06', sku: 'KIT-WTR-06', name: 'RO Water Purifier 8L', categoryId: 'cat_net', brand: 'Kent', unitId: 'unit_pcs', purchasePrice: 9500, sellingPrice: 12900, taxRateId: 'tax_18', taxRatePercent: 18, reorderLevel: 5, vendorId: 'ven_02', trackSerials: true, stock: [2, 1, 0, 0] }, // Low stock alert

    // Large Appliances (6)
    { id: 'itm_07', sku: 'APL-TV43-01', name: '43-inch Smart LED TV', categoryId: 'cat_ws', brand: 'Sony', unitId: 'unit_pcs', purchasePrice: 28000, sellingPrice: 35900, taxRateId: 'tax_18', taxRatePercent: 18, reorderLevel: 6, vendorId: 'ven_01', trackSerials: true, stock: [12, 8, 3, 5] },
    { id: 'itm_08', sku: 'APL-WSH-02', name: 'Front Load Washing Machine 8kg', categoryId: 'cat_ws', brand: 'IFB', unitId: 'unit_pcs', purchasePrice: 26000, sellingPrice: 33900, taxRateId: 'tax_18', taxRatePercent: 18, reorderLevel: 4, vendorId: 'ven_01', trackSerials: true, stock: [5, 2, 1, 2] },
    { id: 'itm_09', sku: 'APL-AC15-03', name: 'Split Air Conditioner 1.5 Ton', categoryId: 'cat_ws', brand: 'Voltas', unitId: 'unit_pcs', purchasePrice: 31000, sellingPrice: 39900, taxRateId: 'tax_18', taxRatePercent: 18, reorderLevel: 10, vendorId: 'ven_01', trackSerials: true, stock: [16, 9, 4, 6] },
    { id: 'itm_10', sku: 'APL-REF-04', name: 'Side-by-Side Refrigerator 600L', categoryId: 'cat_ws', brand: 'LG', unitId: 'unit_pcs', purchasePrice: 68000, sellingPrice: 84900, taxRateId: 'tax_18', taxRatePercent: 18, reorderLevel: 3, vendorId: 'ven_01', trackSerials: true, stock: [0, 0, 0, 0] }, // Out of stock!
    { id: 'itm_11', sku: 'APL-FAN-05', name: 'Ceiling Fan 1200mm', categoryId: 'cat_ws', brand: 'Havells', unitId: 'unit_pcs', purchasePrice: 1800, sellingPrice: 2599, taxRateId: 'tax_18', taxRatePercent: 18, reorderLevel: 15, vendorId: 'ven_01', stock: [28, 16, 8, 12] },
    { id: 'itm_12', sku: 'APL-COOL-06', name: 'Room Air Cooler 40L', categoryId: 'cat_ws', brand: 'Symphony', unitId: 'unit_pcs', purchasePrice: 7200, sellingPrice: 9500, taxRateId: 'tax_18', taxRatePercent: 18, reorderLevel: 20, vendorId: 'ven_07', stock: [34, 15, 10, 14] },

    // Groceries & Pantry (6)
    { id: 'itm_13', sku: 'GRO-RICE-01', name: 'Basmati Rice 5kg Bag', categoryId: 'cat_sto', brand: 'India Gate', unitId: 'unit_pcs', purchasePrice: 520, sellingPrice: 690, taxRateId: 'tax_18', taxRatePercent: 18, reorderLevel: 15, vendorId: 'ven_05', groupId: 'grp_nvme', stock: [36, 18, 9, 12] },
    { id: 'itm_14', sku: 'GRO-ATTA-02', name: 'Whole Wheat Flour (Atta) 10kg', categoryId: 'cat_sto', brand: 'Aashirvaad', unitId: 'unit_pcs', purchasePrice: 410, sellingPrice: 540, taxRateId: 'tax_18', taxRatePercent: 18, reorderLevel: 10, vendorId: 'ven_05', groupId: 'grp_nvme', stock: [22, 10, 4, 8] },
    { id: 'itm_15', sku: 'GRO-OIL-03', name: 'Sunflower Cooking Oil 5L Can', categoryId: 'cat_sto', brand: 'Fortune', unitId: 'unit_pcs', purchasePrice: 780, sellingPrice: 960, taxRateId: 'tax_18', taxRatePercent: 18, reorderLevel: 6, vendorId: 'ven_05', groupId: 'grp_nvme', stock: [9, 4, 2, 3] },
    { id: 'itm_16', sku: 'GRO-TEA-04', name: 'Tea Powder 1kg Pack', categoryId: 'cat_sto', brand: 'Tata Tea', unitId: 'unit_pcs', purchasePrice: 380, sellingPrice: 490, taxRateId: 'tax_18', taxRatePercent: 18, reorderLevel: 10, vendorId: 'ven_05', stock: [18, 8, 4, 6] },
    { id: 'itm_17', sku: 'GRO-SUG-05', name: 'Sugar 5kg Bag', categoryId: 'cat_sto', brand: 'Madhur', unitId: 'unit_pcs', purchasePrice: 215, sellingPrice: 275, taxRateId: 'tax_18', taxRatePercent: 18, reorderLevel: 12, vendorId: 'ven_05', stock: [24, 12, 6, 10] },
    { id: 'itm_18', sku: 'GRO-DAL-06', name: 'Toor Dal 5kg Bag', categoryId: 'cat_sto', brand: 'Tata Sampann', unitId: 'unit_pcs', purchasePrice: 640, sellingPrice: 820, taxRateId: 'tax_18', taxRatePercent: 18, reorderLevel: 4, vendorId: 'ven_05', trackSerials: true, stock: [4, 2, 1, 1] },

    // Lighting & Electricals (5)
    { id: 'itm_19', sku: 'ELE-LED9-01', name: 'LED Bulb 9W (Pack of 4)', categoryId: 'cat_pwr', brand: 'Philips', unitId: 'unit_pcs', purchasePrice: 280, sellingPrice: 399, taxRateId: 'tax_18', taxRatePercent: 18, reorderLevel: 8, vendorId: 'ven_03', groupId: 'grp_ups', stock: [12, 6, 4, 5] },
    { id: 'itm_20', sku: 'ELE-INV-02', name: 'Home Inverter 900VA', categoryId: 'cat_pwr', brand: 'Luminous', unitId: 'unit_pcs', purchasePrice: 8800, sellingPrice: 11500, taxRateId: 'tax_18', taxRatePercent: 18, reorderLevel: 5, vendorId: 'ven_03', trackSerials: true, stock: [5, 2, 1, 2] },
    { id: 'itm_21', sku: 'ELE-EXT-03', name: 'Extension Board 6-Socket 3m', categoryId: 'cat_pwr', brand: 'Anchor', unitId: 'unit_pcs', purchasePrice: 420, sellingPrice: 590, taxRateId: 'tax_18', taxRatePercent: 18, reorderLevel: 10, vendorId: 'ven_03', stock: [18, 8, 4, 6] },
    { id: 'itm_22', sku: 'ELE-BAT-04', name: 'AA Batteries (Pack of 10)', categoryId: 'cat_pwr', brand: 'Duracell', unitId: 'unit_pcs', purchasePrice: 230, sellingPrice: 320, taxRateId: 'tax_28', taxRatePercent: 28, reorderLevel: 30, vendorId: 'ven_03', trackBatches: true, stock: [48, 24, 16, 20] },
    { id: 'itm_23', sku: 'ELE-TUBE-05', name: 'LED Tube Light 20W', categoryId: 'cat_pwr', brand: 'Syska', unitId: 'unit_pcs', purchasePrice: 210, sellingPrice: 320, taxRateId: 'tax_18', taxRatePercent: 18, reorderLevel: 20, vendorId: 'ven_03', groupId: 'grp_ups', stock: [4, 2, 0, 1] }, // Low stock alert

    // Stationery & Office (6)
    { id: 'itm_24', sku: 'STA-NB-01', name: 'A4 Ruled Notebook 200 Pages', categoryId: 'cat_per', brand: 'Classmate', unitId: 'unit_pcs', purchasePrice: 60, sellingPrice: 90, taxRateId: 'tax_18', taxRatePercent: 18, reorderLevel: 8, vendorId: 'ven_08', stock: [15, 9, 4, 6] },
    { id: 'itm_25', sku: 'STA-PEN-02', name: 'Ball Pen (Box of 50)', categoryId: 'cat_per', brand: 'Reynolds', unitId: 'unit_pcs', purchasePrice: 220, sellingPrice: 340, taxRateId: 'tax_18', taxRatePercent: 18, reorderLevel: 4, vendorId: 'ven_08', stock: [6, 3, 1, 2] },
    { id: 'itm_26', sku: 'STA-PAP-03', name: 'A4 Copier Paper (500 Sheets)', categoryId: 'cat_per', brand: 'JK Paper', unitId: 'unit_pcs', purchasePrice: 235, sellingPrice: 320, taxRateId: 'tax_18', taxRatePercent: 18, reorderLevel: 8, vendorId: 'ven_04', stock: [14, 6, 3, 5] },
    { id: 'itm_27', sku: 'STA-STP-04', name: 'Stapler with Pins', categoryId: 'cat_per', brand: 'Kangaro', unitId: 'unit_pcs', purchasePrice: 85, sellingPrice: 140, taxRateId: 'tax_18', taxRatePercent: 18, reorderLevel: 12, vendorId: 'ven_04', stock: [25, 12, 6, 10] },
    { id: 'itm_28', sku: 'STA-FIL-05', name: 'Document File Folder', categoryId: 'cat_per', brand: 'Solo', unitId: 'unit_pcs', purchasePrice: 45, sellingPrice: 75, taxRateId: 'tax_18', taxRatePercent: 18, reorderLevel: 15, vendorId: 'ven_04', stock: [32, 16, 8, 12] },
    { id: 'itm_29', sku: 'STA-MRK-06', name: 'Whiteboard Marker (Pack of 10)', categoryId: 'cat_per', brand: 'Camlin', unitId: 'unit_pcs', purchasePrice: 180, sellingPrice: 270, taxRateId: 'tax_18', taxRatePercent: 18, reorderLevel: 6, vendorId: 'ven_04', stock: [0, 0, 0, 0] }, // Out of stock!

    // Personal Care & Health (5)
    { id: 'itm_30', sku: 'CAR-BPM-01', name: 'Digital Blood Pressure Monitor', categoryId: 'cat_iot', brand: 'Omron', unitId: 'unit_pcs', purchasePrice: 1500, sellingPrice: 2199, taxRateId: 'tax_18', taxRatePercent: 18, reorderLevel: 6, vendorId: 'ven_07', trackSerials: true, stock: [12, 5, 4, 7] },
    { id: 'itm_31', sku: 'CAR-SAN-02', name: 'Hand Sanitizer 500ml', categoryId: 'cat_iot', brand: 'Dettol', unitId: 'unit_pcs', purchasePrice: 130, sellingPrice: 190, taxRateId: 'tax_18', taxRatePercent: 18, reorderLevel: 15, vendorId: 'ven_07', trackBatches: true, stock: [28, 10, 14, 8] },
    { id: 'itm_32', sku: 'CAR-SOAP-03', name: 'Bathing Soap (Pack of 4)', categoryId: 'cat_iot', brand: 'Dove', unitId: 'unit_pcs', purchasePrice: 140, sellingPrice: 200, taxRateId: 'tax_18', taxRatePercent: 18, reorderLevel: 10, vendorId: 'ven_10', stock: [20, 10, 8, 9] },
    { id: 'itm_33', sku: 'CAR-SHP-04', name: 'Shampoo 650ml Bottle', categoryId: 'cat_iot', brand: 'Clinic Plus', unitId: 'unit_pcs', purchasePrice: 250, sellingPrice: 360, taxRateId: 'tax_18', taxRatePercent: 18, reorderLevel: 6, vendorId: 'ven_10', stock: [10, 5, 3, 4] },
    { id: 'itm_34', sku: 'CAR-TIS-05', name: 'Tissue Paper Roll', categoryId: 'cat_iot', brand: 'Origami', unitId: 'unit_roll', purchasePrice: 38, sellingPrice: 60, taxRateId: 'tax_12', taxRatePercent: 12, reorderLevel: 40, vendorId: 'ven_10', trackBatches: true, stock: [95, 40, 25, 35] },

    // Furniture & Storage (5)
    { id: 'itm_35', sku: 'FUR-CHR-01', name: 'Plastic Armchair', categoryId: 'cat_cab', brand: 'Nilkamal', unitId: 'unit_pcs', purchasePrice: 650, sellingPrice: 990, taxRateId: 'tax_18', taxRatePercent: 18, reorderLevel: 50, vendorId: 'ven_06', groupId: 'grp_cat6', stock: [140, 60, 40, 50] },
    { id: 'itm_36', sku: 'FUR-STL-02', name: 'Plastic Stool', categoryId: 'cat_cab', brand: 'Nilkamal', unitId: 'unit_pcs', purchasePrice: 220, sellingPrice: 350, taxRateId: 'tax_18', taxRatePercent: 18, reorderLevel: 40, vendorId: 'ven_06', groupId: 'grp_cat6', stock: [110, 45, 30, 40] },
    { id: 'itm_37', sku: 'FUR-BOX-03', name: 'Storage Box 50L (Carton of 6)', categoryId: 'cat_cab', brand: 'Cello', unitId: 'unit_box', purchasePrice: 1250, sellingPrice: 1620, taxRateId: 'tax_18', taxRatePercent: 18, reorderLevel: 8, vendorId: 'ven_06', stock: [16, 8, 4, 6] },
    { id: 'itm_38', sku: 'FUR-WRD-04', name: 'Steel Wardrobe 2-Door', categoryId: 'cat_cab', brand: 'Godrej', unitId: 'unit_pcs', purchasePrice: 9800, sellingPrice: 12800, taxRateId: 'tax_18', taxRatePercent: 18, reorderLevel: 3, vendorId: 'ven_09', stock: [4, 2, 1, 1] },
    { id: 'itm_39', sku: 'FUR-SHF-05', name: '4-Tier Shoe Rack', categoryId: 'cat_cab', brand: 'Nilkamal', unitId: 'unit_pcs', purchasePrice: 1900, sellingPrice: 2600, taxRateId: 'tax_18', taxRatePercent: 18, reorderLevel: 6, vendorId: 'ven_09', stock: [3, 1, 1, 0] }, // Low stock

    // Service Items (3)
    { id: 'itm_40', sku: 'SRV-INST-01', name: 'Home Appliance Installation', categoryId: 'cat_srv', brand: 'Kaveri Ops', unitId: 'unit_hrs', purchasePrice: 300, sellingPrice: 600, taxRateId: 'tax_18', taxRatePercent: 18, reorderLevel: 0, vendorId: 'ven_02', itemType: 'service', trackInventory: false, stock: [0, 0, 0, 0] },
    { id: 'itm_41', sku: 'SRV-AMC-02', name: 'Annual Appliance Care Plan', categoryId: 'cat_srv', brand: 'Kaveri Ops', unitId: 'unit_set', purchasePrice: 3000, sellingPrice: 5500, taxRateId: 'tax_18', taxRatePercent: 18, reorderLevel: 0, vendorId: 'ven_01', itemType: 'service', trackInventory: false, stock: [0, 0, 0, 0] },
    { id: 'itm_42', sku: 'SRV-DEL-03', name: 'Home Delivery Service', categoryId: 'cat_srv', brand: 'Kaveri Ops', unitId: 'unit_pcs', purchasePrice: 80, sellingPrice: 200, taxRateId: 'tax_18', taxRatePercent: 18, reorderLevel: 0, vendorId: 'ven_07', itemType: 'service', trackInventory: false, stock: [0, 0, 0, 0] },

    // Composite Items with BOMs (3) -> Total 45 items!
    {
      id: 'itm_43',
      sku: 'CMP-KITCH-01',
      name: 'Home Kitchen Starter Bundle (Mixer + Microwave + Kettle + Toaster + Water Purifier)',
      categoryId: 'cat_net',
      brand: 'Kaveri Bundles',
      unitId: 'unit_set',
      purchasePrice: 23100,
      sellingPrice: 29900,
      taxRateId: 'tax_18',
      taxRatePercent: 18,
      reorderLevel: 3,
      vendorId: 'ven_02',
      itemType: 'composite',
      trackInventory: true,
      bomComponents: [
        { itemId: 'itm_01', quantity: 1 },
        { itemId: 'itm_03', quantity: 1 },
        { itemId: 'itm_04', quantity: 1 },
        { itemId: 'itm_05', quantity: 1 },
        { itemId: 'itm_06', quantity: 1 },
      ],
      stock: [5, 2, 1, 2],
    },
    {
      id: 'itm_44',
      sku: 'CMP-PANTRY-02',
      name: 'Monthly Grocery Hamper (Rice + Atta + Oil + Tea + Sugar + Dal)',
      categoryId: 'cat_sto',
      brand: 'Kaveri Bundles',
      unitId: 'unit_set',
      purchasePrice: 2945,
      sellingPrice: 3799,
      taxRateId: 'tax_18',
      taxRatePercent: 18,
      reorderLevel: 2,
      vendorId: 'ven_05',
      itemType: 'composite',
      trackInventory: true,
      bomComponents: [
        { itemId: 'itm_13', quantity: 1 },
        { itemId: 'itm_14', quantity: 1 },
        { itemId: 'itm_15', quantity: 1 },
        { itemId: 'itm_16', quantity: 1 },
        { itemId: 'itm_17', quantity: 1 },
        { itemId: 'itm_18', quantity: 1 },
      ],
      stock: [3, 1, 1, 1],
    },
    {
      id: 'itm_45',
      sku: 'CMP-STUDY-03',
      name: 'Study Desk Starter Kit (5 Notebooks + Pen Box + Markers)',
      categoryId: 'cat_per',
      brand: 'Kaveri Bundles',
      unitId: 'unit_set',
      purchasePrice: 700,
      sellingPrice: 990,
      taxRateId: 'tax_12',
      taxRatePercent: 12,
      reorderLevel: 4,
      vendorId: 'ven_10',
      itemType: 'composite',
      trackInventory: true,
      bomComponents: [
        { itemId: 'itm_24', quantity: 5 },
        { itemId: 'itm_25', quantity: 1 },
        { itemId: 'itm_29', quantity: 1 },
      ],
      stock: [6, 3, 2, 2],
    },
  ]

  const items: Item[] = itemSeedSpecs.map((spec, idx) => {
    const openingStock = spec.stock.reduce((sum, q) => sum + q, 0)
    return {
      id: spec.id,
      name: spec.name,
      sku: spec.sku,
      barcode: `8904125${String(1001 + idx).padStart(5, '0')}`,
      categoryId: spec.categoryId,
      brand: spec.brand,
      description: `${spec.brand} ${spec.name} — quality product for everyday home and shop use.`,
      unitId: spec.unitId,
      sellingPrice: spec.sellingPrice,
      purchasePrice: spec.purchasePrice,
      taxRateId: spec.taxRateId,
      taxRatePercent: spec.taxRatePercent,
      reorderLevel: spec.reorderLevel,
      openingStock,
      preferredVendorId: spec.vendorId,
      status: 'active',
      trackInventory: spec.trackInventory ?? true,
      itemType: spec.itemType ?? 'standard',
      groupId: spec.groupId,
      bomComponents: spec.bomComponents,
      trackSerials: spec.trackSerials,
      trackBatches: spec.trackBatches,
      createdAt: isoTimestamp(85, 9),
      updatedAt: isoTimestamp(5, 14),
    }
  })

  // Create inventory balances and opening stock movements
  const warehouseIds = warehouses.map((w) => w.id)
  const balancesMap = new Map<string, InventoryBalance>()
  const stockMovements: StockMovement[] = []

  itemSeedSpecs.forEach((spec) => {
    if (spec.trackInventory === false) return
    warehouseIds.forEach((whId, wIdx) => {
      const qty = spec.stock[wIdx] ?? 0
      const key = balanceKey(spec.id, whId)
      balancesMap.set(key, {
        id: key,
        itemId: spec.id,
        warehouseId: whId,
        physicalQty: qty,
        reservedQty: 0,
        inTransitQty: 0,
        updatedAt: isoTimestamp(60, 9),
      })
      if (qty > 0) {
        stockMovements.push({
          id: `mov_open_${spec.id}_${whId}`,
          date: daysAgoISO(75),
          itemId: spec.id,
          warehouseId: whId,
          movementType: 'opening',
          quantityChange: qty,
          balanceAfter: qty,
          referenceType: 'INIT',
          referenceId: 'seed',
          referenceNumber: 'OPENING-2026',
          notes: 'Initial warehouse opening balance',
          createdBy: 'System Seed',
          createdAt: isoTimestamp(75, 9),
        })
      }
    })
  })

  const itemById = new Map(items.map((i) => [i.id, i]))

  const makeLine = (
    idx: number,
    itemId: string,
    qty: number,
    usePurchase: boolean,
    discountPercent = 0,
    receivedQty = 0,
    fulfilledQty = 0
  ): DocumentLineItem => {
    const itm = itemById.get(itemId)!
    const rate = usePurchase ? itm.purchasePrice : itm.sellingPrice
    const calc = calculateLineTotals(qty, rate, discountPercent, itm.taxRatePercent)
    return {
      id: `line_${idx}_${itemId}`,
      itemId: itm.id,
      itemName: itm.name,
      sku: itm.sku,
      quantity: qty,
      rate,
      discountPercent,
      taxRatePercent: itm.taxRatePercent,
      lineTotal: calc.lineTotal,
      receivedQty,
      fulfilledQty,
    }
  }

  // Build 16 Purchase Orders
  const poConfigs: Array<{
    num: number
    vendorId: string
    whId: string
    daysAgo: number
    status: PurchaseOrder['status']
    lines: Array<{ itemId: string; qty: number; rec: number }>
  }> = [
    { num: 1, vendorId: 'ven_02', whId: 'wh_main', daysAgo: 62, status: 'Received', lines: [{ itemId: 'itm_01', qty: 10, rec: 10 }, { itemId: 'itm_04', qty: 12, rec: 12 }] },
    { num: 2, vendorId: 'ven_01', whId: 'wh_main', daysAgo: 55, status: 'Received', lines: [{ itemId: 'itm_07', qty: 6, rec: 6 }, { itemId: 'itm_09', qty: 8, rec: 8 }] },
    { num: 3, vendorId: 'ven_05', whId: 'wh_che', daysAgo: 48, status: 'Received', lines: [{ itemId: 'itm_13', qty: 20, rec: 20 }, { itemId: 'itm_16', qty: 8, rec: 8 }] },
    { num: 4, vendorId: 'ven_03', whId: 'wh_main', daysAgo: 42, status: 'Received', lines: [{ itemId: 'itm_19', qty: 6, rec: 6 }, { itemId: 'itm_22', qty: 30, rec: 30 }] },
    { num: 5, vendorId: 'ven_08', whId: 'wh_cbe', daysAgo: 38, status: 'Received', lines: [{ itemId: 'itm_24', qty: 8, rec: 8 }, { itemId: 'itm_25', qty: 3, rec: 3 }] },
    { num: 6, vendorId: 'ven_06', whId: 'wh_main', daysAgo: 34, status: 'Received', lines: [{ itemId: 'itm_35', qty: 60, rec: 60 }, { itemId: 'itm_36', qty: 40, rec: 40 }] },
    { num: 7, vendorId: 'ven_07', whId: 'wh_mdu', daysAgo: 29, status: 'Received', lines: [{ itemId: 'itm_30', qty: 5, rec: 5 }, { itemId: 'itm_31', qty: 14, rec: 14 }] },
    { num: 8, vendorId: 'ven_04', whId: 'wh_che', daysAgo: 24, status: 'Received', lines: [{ itemId: 'itm_27', qty: 12, rec: 12 }, { itemId: 'itm_28', qty: 16, rec: 16 }] },
    { num: 9, vendorId: 'ven_10', whId: 'wh_main', daysAgo: 19, status: 'Received', lines: [{ itemId: 'itm_32', qty: 10, rec: 10 }, { itemId: 'itm_33', qty: 6, rec: 6 }] },
    { num: 10, vendorId: 'ven_09', whId: 'wh_main', daysAgo: 14, status: 'Received', lines: [{ itemId: 'itm_38', qty: 3, rec: 3 }] },
    { num: 11, vendorId: 'ven_02', whId: 'wh_che', daysAgo: 10, status: 'Partially Received', lines: [{ itemId: 'itm_02', qty: 4, rec: 2 }, { itemId: 'itm_05', qty: 20, rec: 10 }] },
    { num: 12, vendorId: 'ven_01', whId: 'wh_main', daysAgo: 7, status: 'Sent', lines: [{ itemId: 'itm_10', qty: 5, rec: 0 }, { itemId: 'itm_08', qty: 4, rec: 0 }] },
    { num: 13, vendorId: 'ven_04', whId: 'wh_main', daysAgo: 5, status: 'Sent', lines: [{ itemId: 'itm_29', qty: 8, rec: 0 }] },
    { num: 14, vendorId: 'ven_03', whId: 'wh_cbe', daysAgo: 3, status: 'Sent', lines: [{ itemId: 'itm_23', qty: 25, rec: 0 }] },
    { num: 15, vendorId: 'ven_05', whId: 'wh_mdu', daysAgo: 2, status: 'Draft', lines: [{ itemId: 'itm_14', qty: 10, rec: 0 }, { itemId: 'itm_17', qty: 12, rec: 0 }] },
    { num: 16, vendorId: 'ven_06', whId: 'wh_main', daysAgo: 20, status: 'Cancelled', lines: [{ itemId: 'itm_37', qty: 10, rec: 0 }] },
  ]

  const purchaseOrders: PurchaseOrder[] = []
  const purchaseReceives: PurchaseReceive[] = []
  const bills: Bill[] = []
  const vendorPayments: VendorPayment[] = []

  poConfigs.forEach((cfg) => {
    const poId = `po_${String(cfg.num).padStart(2, '0')}`
    const poNumber = `PO-2026-${String(cfg.num).padStart(4, '0')}`
    const lines = cfg.lines.map((l, idx) => makeLine(idx + 1, l.itemId, l.qty, true, 0, l.rec, 0))
    const summary = summarizeDocumentLines(lines)

    purchaseOrders.push({
      id: poId,
      poNumber,
      vendorId: cfg.vendorId,
      orderDate: daysAgoISO(cfg.daysAgo),
      expectedDeliveryDate: daysAgoISO(Math.max(0, cfg.daysAgo - 5)),
      warehouseId: cfg.whId,
      items: lines,
      ...summary,
      notes: `Standard GST procurement for ${cfg.whId.toUpperCase()}`,
      status: cfg.status,
      createdAt: isoTimestamp(cfg.daysAgo, 10),
      updatedAt: isoTimestamp(Math.max(0, cfg.daysAgo - 2), 15),
    })

    if (cfg.status === 'Received' || cfg.status === 'Partially Received') {
      const prId = `pr_${String(cfg.num).padStart(2, '0')}`
      const prNumber = `PR-2026-${String(cfg.num).padStart(4, '0')}`
      const receiveDate = daysAgoISO(Math.max(1, cfg.daysAgo - 3))
      purchaseReceives.push({
        id: prId,
        receiveNumber: prNumber,
        poId,
        poNumber,
        vendorId: cfg.vendorId,
        warehouseId: cfg.whId,
        receiveDate,
        notes: 'QC checked at dock; accepted into bin location',
        items: lines.map((l, idx) => ({
          lineId: l.id,
          itemId: l.itemId,
          itemName: l.itemName,
          sku: l.sku,
          orderedQty: l.quantity,
          previouslyReceivedQty: 0,
          acceptedQty: cfg.lines[idx].rec,
          damagedQty: 0,
          unitRate: l.rate,
          taxRatePercent: l.taxRatePercent,
        })),
        status: 'Confirmed',
        createdAt: isoTimestamp(Math.max(1, cfg.daysAgo - 3), 14),
      })

      // Record purchase_receive movements
      lines.forEach((l, idx) => {
        const recQty = cfg.lines[idx].rec
        if (recQty > 0) {
          const bal = balancesMap.get(balanceKey(l.itemId, cfg.whId))
          stockMovements.push({
            id: `mov_pr_${cfg.num}_${l.itemId}`,
            date: receiveDate,
            itemId: l.itemId,
            warehouseId: cfg.whId,
            movementType: 'purchase_receive',
            quantityChange: recQty,
            balanceAfter: bal ? bal.physicalQty : recQty,
            referenceType: 'PR',
            referenceId: prId,
            referenceNumber: prNumber,
            notes: `Received against ${poNumber}`,
            createdBy: 'Senthil Nathan',
            createdAt: isoTimestamp(Math.max(1, cfg.daysAgo - 3), 14),
          })
        }
      })

      // Create corresponding Bill
      const billId = `bill_${String(cfg.num).padStart(2, '0')}`
      const billNumber = `BILL-2026-${String(cfg.num).padStart(4, '0')}`
      const receivedLines = lines.map((l, idx) =>
        makeLine(idx + 1, l.itemId, cfg.lines[idx].rec, true)
      )
      const billSum = summarizeDocumentLines(receivedLines)
      const paidAmount =
        cfg.num <= 7
          ? billSum.total
          : cfg.num === 8
            ? Math.round(billSum.total * 0.5)
            : 0
      const billStatus: Bill['status'] =
        paidAmount >= billSum.total
          ? 'Paid'
          : paidAmount > 0
            ? 'Partially Paid'
            : cfg.num === 9
              ? 'Overdue'
              : 'Unpaid'

      bills.push({
        id: billId,
        billNumber,
        vendorId: cfg.vendorId,
        poId,
        poNumber,
        receiveId: prId,
        receiveNumber: prNumber,
        billDate: receiveDate,
        dueDate: cfg.num === 9 ? daysAgoISO(3) : daysFromNowISO(15),
        items: receivedLines,
        subtotal: billSum.subtotal,
        taxTotal: billSum.taxTotal,
        total: billSum.total,
        paidAmount,
        status: billStatus,
        notes: `Vendor tax invoice linked to ${prNumber}`,
        createdAt: isoTimestamp(Math.max(1, cfg.daysAgo - 3), 16),
      })

      if (paidAmount > 0) {
        vendorPayments.push({
          id: `vpay_${String(cfg.num).padStart(2, '0')}`,
          paymentNumber: `VPAY-2026-${String(cfg.num).padStart(4, '0')}`,
          vendorId: cfg.vendorId,
          billId,
          billNumber,
          paymentDate: daysAgoISO(Math.max(1, cfg.daysAgo - 6)),
          amount: paidAmount,
          method: cfg.num % 2 === 0 ? 'NEFT / RTGS' : 'Bank Transfer',
          reference: `UTR2611${String(1040 + cfg.num)}`,
          notes: paidAmount >= billSum.total ? 'Full settlement' : '50% part payment',
          createdAt: isoTimestamp(Math.max(1, cfg.daysAgo - 6), 11),
        })
      }
    }
  })

  // Build 21 Sales Orders + Packages + Shipments + 16 Invoices + Customer Payments
  const soConfigs: Array<{
    num: number
    customerId: string
    whId: string
    daysAgo: number
    status: SalesOrder['status']
    lines: Array<{ itemId: string; qty: number; ful: number }>
  }> = [
    { num: 1, customerId: 'cus_01', whId: 'wh_main', daysAgo: 58, status: 'Fulfilled', lines: [{ itemId: 'itm_07', qty: 3, ful: 3 }, { itemId: 'itm_24', qty: 3, ful: 3 }] },
    { num: 2, customerId: 'cus_02', whId: 'wh_che', daysAgo: 52, status: 'Fulfilled', lines: [{ itemId: 'itm_31', qty: 6, ful: 6 }, { itemId: 'itm_11', qty: 4, ful: 4 }] },
    { num: 3, customerId: 'cus_03', whId: 'wh_cbe', daysAgo: 46, status: 'Fulfilled', lines: [{ itemId: 'itm_01', qty: 2, ful: 2 }, { itemId: 'itm_35', qty: 15, ful: 15 }] },
    { num: 4, customerId: 'cus_04', whId: 'wh_cbe', daysAgo: 41, status: 'Fulfilled', lines: [{ itemId: 'itm_04', qty: 5, ful: 5 }, { itemId: 'itm_19', qty: 2, ful: 2 }] },
    { num: 5, customerId: 'cus_05', whId: 'wh_mdu', daysAgo: 36, status: 'Fulfilled', lines: [{ itemId: 'itm_30', qty: 2, ful: 2 }, { itemId: 'itm_31', qty: 8, ful: 8 }] },
    { num: 6, customerId: 'cus_06', whId: 'wh_main', daysAgo: 32, status: 'Fulfilled', lines: [{ itemId: 'itm_15', qty: 4, ful: 4 }, { itemId: 'itm_17', qty: 8, ful: 8 }] },
    { num: 7, customerId: 'cus_07', whId: 'wh_main', daysAgo: 28, status: 'Fulfilled', lines: [{ itemId: 'itm_32', qty: 5, ful: 5 }, { itemId: 'itm_33', qty: 2, ful: 2 }, { itemId: 'itm_34', qty: 20, ful: 20 }] },
    { num: 8, customerId: 'cus_08', whId: 'wh_che', daysAgo: 25, status: 'Fulfilled', lines: [{ itemId: 'itm_03', qty: 3, ful: 3 }, { itemId: 'itm_21', qty: 4, ful: 4 }] },
    { num: 9, customerId: 'cus_09', whId: 'wh_main', daysAgo: 21, status: 'Fulfilled', lines: [{ itemId: 'itm_09', qty: 4, ful: 4 }, { itemId: 'itm_13', qty: 8, ful: 8 }] },
    { num: 10, customerId: 'cus_10', whId: 'wh_mdu', daysAgo: 18, status: 'Fulfilled', lines: [{ itemId: 'itm_20', qty: 1, ful: 1 }, { itemId: 'itm_36', qty: 10, ful: 10 }] },
    { num: 11, customerId: 'cus_11', whId: 'wh_main', daysAgo: 15, status: 'Fulfilled', lines: [{ itemId: 'itm_12', qty: 10, ful: 10 }, { itemId: 'itm_27', qty: 6, ful: 6 }] },
    { num: 12, customerId: 'cus_12', whId: 'wh_cbe', daysAgo: 12, status: 'Fulfilled', lines: [{ itemId: 'itm_18', qty: 1, ful: 1 }, { itemId: 'itm_16', qty: 4, ful: 4 }] },
    { num: 13, customerId: 'cus_13', whId: 'wh_mdu', daysAgo: 9, status: 'Fulfilled', lines: [{ itemId: 'itm_30', qty: 2, ful: 2 }, { itemId: 'itm_22', qty: 8, ful: 8 }] },
    { num: 14, customerId: 'cus_14', whId: 'wh_che', daysAgo: 7, status: 'Fulfilled', lines: [{ itemId: 'itm_24', qty: 4, ful: 4 }, { itemId: 'itm_26', qty: 4, ful: 4 }] },
    { num: 15, customerId: 'cus_15', whId: 'wh_main', daysAgo: 5, status: 'Partially Fulfilled', lines: [{ itemId: 'itm_31', qty: 10, ful: 6 }, { itemId: 'itm_34', qty: 15, ful: 10 }] },
    { num: 16, customerId: 'cus_16', whId: 'wh_main', daysAgo: 4, status: 'Confirmed', lines: [{ itemId: 'itm_01', qty: 2, ful: 0 }, { itemId: 'itm_03', qty: 2, ful: 0 }] },
    { num: 17, customerId: 'cus_01', whId: 'wh_che', daysAgo: 3, status: 'Confirmed', lines: [{ itemId: 'itm_07', qty: 2, ful: 0 }, { itemId: 'itm_28', qty: 4, ful: 0 }] },
    { num: 18, customerId: 'cus_06', whId: 'wh_main', daysAgo: 2, status: 'Confirmed', lines: [{ itemId: 'itm_14', qty: 3, ful: 0 }, { itemId: 'itm_05', qty: 6, ful: 0 }] },
    { num: 19, customerId: 'cus_04', whId: 'wh_cbe', daysAgo: 2, status: 'Draft', lines: [{ itemId: 'itm_44', qty: 1, ful: 0 }] },
    { num: 20, customerId: 'cus_03', whId: 'wh_main', daysAgo: 1, status: 'Draft', lines: [{ itemId: 'itm_43', qty: 1, ful: 0 }] },
    { num: 21, customerId: 'cus_09', whId: 'wh_main', daysAgo: 14, status: 'Cancelled', lines: [{ itemId: 'itm_02', qty: 2, ful: 0 }] },
  ]

  const salesOrders: SalesOrder[] = []
  const packages: PackageRecord[] = []
  const shipments: Shipment[] = []
  const invoices: Invoice[] = []
  const customerPayments: CustomerPayment[] = []

  soConfigs.forEach((cfg) => {
    const soId = `so_${String(cfg.num).padStart(2, '0')}`
    const soNumber = `SO-2026-${String(cfg.num).padStart(4, '0')}`
    const lines = cfg.lines.map((l, idx) => makeLine(idx + 1, l.itemId, l.qty, false, 0, 0, l.ful))
    const summary = summarizeDocumentLines(lines)

    salesOrders.push({
      id: soId,
      soNumber,
      customerId: cfg.customerId,
      orderDate: daysAgoISO(cfg.daysAgo),
      deliveryDate: daysAgoISO(Math.max(0, cfg.daysAgo - 4)),
      warehouseId: cfg.whId,
      items: lines,
      ...summary,
      notes: 'Dispatch with GST tax invoice and E-Way bill where applicable.',
      status: cfg.status,
      createdAt: isoTimestamp(cfg.daysAgo, 11),
      updatedAt: isoTimestamp(Math.max(0, cfg.daysAgo - 1), 16),
    })

    // Reserve unfulfilled quantities for Confirmed & Partially Fulfilled SOs
    if (cfg.status === 'Confirmed' || cfg.status === 'Partially Fulfilled') {
      lines.forEach((l, idx) => {
        const remaining = l.quantity - cfg.lines[idx].ful
        if (remaining > 0) {
          const bal = balancesMap.get(balanceKey(l.itemId, cfg.whId))
          if (bal) {
            bal.reservedQty = Math.min(bal.physicalQty, bal.reservedQty + remaining)
          }
        }
      })
    }

    // Create packages, shipments, and invoices for Fulfilled & Partially Fulfilled
    if (cfg.status === 'Fulfilled' || cfg.status === 'Partially Fulfilled') {
      const pkgId = `pkg_${String(cfg.num).padStart(2, '0')}`
      const pkgNumber = `PKG-2026-${String(cfg.num).padStart(4, '0')}`
      const shpId = `shp_${String(cfg.num).padStart(2, '0')}`
      const shpNumber = `SHP-2026-${String(cfg.num).padStart(4, '0')}`
      const shipDate = daysAgoISO(Math.max(1, cfg.daysAgo - 2))

      const packedItems = lines.map((l, idx) => ({
        lineId: l.id,
        itemId: l.itemId,
        itemName: l.itemName,
        sku: l.sku,
        quantity: cfg.lines[idx].ful,
      }))

      packages.push({
        id: pkgId,
        packageNumber: pkgNumber,
        soId,
        soNumber,
        customerId: cfg.customerId,
        warehouseId: cfg.whId,
        packageDate: shipDate,
        items: packedItems,
        weightKg: 8.5 + (cfg.num % 7) * 2.5,
        dimensions: '48 × 36 × 24 cm',
        notes: 'Packed with anti-static foam & StockPilot seal',
        status: 'Delivered',
        createdAt: isoTimestamp(Math.max(1, cfg.daysAgo - 2), 13),
      })

      shipments.push({
        id: shpId,
        shipmentNumber: shpNumber,
        packageId: pkgId,
        packageNumber: pkgNumber,
        soId,
        soNumber,
        customerId: cfg.customerId,
        warehouseId: cfg.whId,
        carrierName: cfg.num % 2 === 0 ? 'BlueDart Surface' : 'Delhivery B2B',
        trackingNumber: `BD${90210000 + cfg.num * 37}`,
        shipmentDate: shipDate,
        deliveryDate: daysAgoISO(Math.max(0, cfg.daysAgo - 3)),
        status: 'Delivered',
        notes: 'Signed POD received',
        createdAt: isoTimestamp(Math.max(1, cfg.daysAgo - 2), 15),
      })

      packedItems.forEach((pi) => {
        if (pi.quantity > 0) {
          const bal = balancesMap.get(balanceKey(pi.itemId, cfg.whId))
          stockMovements.push({
            id: `mov_shp_${cfg.num}_${pi.itemId}`,
            date: shipDate,
            itemId: pi.itemId,
            warehouseId: cfg.whId,
            movementType: 'sale_shipment',
            quantityChange: -pi.quantity,
            balanceAfter: bal ? bal.physicalQty : 0,
            referenceType: 'SHP',
            referenceId: shpId,
            referenceNumber: shpNumber,
            notes: `Shipped against ${soNumber}`,
            createdBy: 'Divya Subramanian',
            createdAt: isoTimestamp(Math.max(1, cfg.daysAgo - 2), 15),
          })
        }
      })
    }

    // Create 16 invoices (SO 1..16)
    if (cfg.num <= 16) {
      const invId = `inv_${String(cfg.num).padStart(2, '0')}`
      const invNumber = `INV-2026-${String(cfg.num).padStart(4, '0')}`
      const invDate = daysAgoISO(Math.max(1, cfg.daysAgo - 1))
      const paidAmount =
        cfg.num <= 10
          ? summary.total
          : cfg.num <= 13
            ? Math.round(summary.total * 0.45)
            : 0
      const invStatus: Invoice['status'] =
        paidAmount >= summary.total
          ? 'Paid'
          : paidAmount > 0
            ? 'Partially Paid'
            : cfg.num === 14
              ? 'Overdue'
              : cfg.num === 16
                ? 'Draft'
                : 'Sent'

      invoices.push({
        id: invId,
        invoiceNumber: invNumber,
        soId,
        soNumber,
        customerId: cfg.customerId,
        invoiceDate: invDate,
        dueDate: cfg.num === 14 ? daysAgoISO(2) : daysFromNowISO(20),
        items: lines,
        ...summary,
        paidAmount,
        status: invStatus,
        notes: 'Thank you for your business. Subject to Chennai jurisdiction.',
        createdAt: isoTimestamp(Math.max(1, cfg.daysAgo - 1), 16),
      })

      if (paidAmount > 0) {
        customerPayments.push({
          id: `cpay_${String(cfg.num).padStart(2, '0')}`,
          paymentNumber: `CPAY-2026-${String(cfg.num).padStart(4, '0')}`,
          customerId: cfg.customerId,
          invoiceId: invId,
          invoiceNumber: invNumber,
          paymentDate: daysAgoISO(Math.max(0, cfg.daysAgo - 4)),
          amount: paidAmount,
          method: cfg.num % 3 === 0 ? 'UPI' : 'NEFT / RTGS',
          reference: `IMPS26${String(44100 + cfg.num)}`,
          notes: paidAmount >= summary.total ? 'Invoice settled in full' : 'Partial advance payment',
          createdAt: isoTimestamp(Math.max(0, cfg.daysAgo - 4), 12),
        })
      }
    }
  })

  // Seed Stock Adjustments
  const stockAdjustments: StockAdjustment[] = [
    {
      id: 'adj_01',
      adjustmentNumber: 'ADJ-2026-0001',
      date: daysAgoISO(26),
      warehouseId: 'wh_main',
      reason: 'cycle_count',
      notes: 'Q4 physical cycle count reconciliation',
      items: [{ itemId: 'itm_35', currentQty: 135, adjustedQty: 140, delta: 5, unitCost: 240 }],
      status: 'confirmed',
      createdAt: isoTimestamp(26, 17),
    },
    {
      id: 'adj_02',
      adjustmentNumber: 'ADJ-2026-0002',
      date: daysAgoISO(16),
      warehouseId: 'wh_che',
      reason: 'damage',
      notes: 'Forklift pallet scrape damaged 2 surge strips',
      items: [{ itemId: 'itm_23', currentQty: 4, adjustedQty: 2, delta: -2, unitCost: 1450 }],
      status: 'confirmed',
      createdAt: isoTimestamp(16, 16),
    },
    {
      id: 'adj_03',
      adjustmentNumber: 'ADJ-2026-0003',
      date: daysAgoISO(8),
      warehouseId: 'wh_mdu',
      reason: 'expired',
      notes: 'Expired adhesive roll batch written off',
      items: [{ itemId: 'itm_34', currentQty: 28, adjustedQty: 25, delta: -3, unitCost: 380 }],
      status: 'confirmed',
      createdAt: isoTimestamp(8, 11),
    },
  ]

  stockMovements.push(
    {
      id: 'mov_adj_01',
      date: daysAgoISO(26),
      itemId: 'itm_35',
      warehouseId: 'wh_main',
      movementType: 'adjustment_in',
      quantityChange: 5,
      balanceAfter: 140,
      referenceType: 'ADJ',
      referenceId: 'adj_01',
      referenceNumber: 'ADJ-2026-0001',
      notes: 'Q4 physical cycle count reconciliation',
      createdBy: 'Senthil Nathan',
      createdAt: isoTimestamp(26, 17),
    },
    {
      id: 'mov_adj_02',
      date: daysAgoISO(16),
      itemId: 'itm_23',
      warehouseId: 'wh_che',
      movementType: 'damage',
      quantityChange: -2,
      balanceAfter: 2,
      referenceType: 'ADJ',
      referenceId: 'adj_02',
      referenceNumber: 'ADJ-2026-0002',
      notes: 'Forklift pallet scrape damaged 2 surge strips',
      createdBy: 'Divya Subramanian',
      createdAt: isoTimestamp(16, 16),
    },
    {
      id: 'mov_adj_03',
      date: daysAgoISO(8),
      itemId: 'itm_34',
      warehouseId: 'wh_mdu',
      movementType: 'expired',
      quantityChange: -3,
      balanceAfter: 25,
      referenceType: 'ADJ',
      referenceId: 'adj_03',
      referenceNumber: 'ADJ-2026-0003',
      notes: 'Expired adhesive roll batch written off',
      createdBy: 'Karthikeyan R',
      createdAt: isoTimestamp(8, 11),
    }
  )

  // Seed Warehouse Transfers
  const warehouseTransfers: WarehouseTransfer[] = [
    {
      id: 'trf_01',
      transferNumber: 'TRF-2026-0001',
      date: daysAgoISO(22),
      sourceWarehouseId: 'wh_main',
      destinationWarehouseId: 'wh_mdu',
      status: 'received',
      notes: 'Replenish Madurai branch stock for cold-chain rollout',
      items: [
        { itemId: 'itm_30', quantity: 2, unitCost: 16500 },
        { itemId: 'itm_31', quantity: 6, unitCost: 3800 },
      ],
      createdAt: isoTimestamp(22, 10),
      receivedAt: isoTimestamp(20, 15),
    },
    {
      id: 'trf_02',
      transferNumber: 'TRF-2026-0002',
      date: daysAgoISO(11),
      sourceWarehouseId: 'wh_main',
      destinationWarehouseId: 'wh_cbe',
      status: 'received',
      notes: 'Coimbatore industrial order rebalance',
      items: [{ itemId: 'itm_01', quantity: 3, unitCost: 18500 }],
      createdAt: isoTimestamp(11, 9),
      receivedAt: isoTimestamp(9, 14),
    },
    {
      id: 'trf_03',
      transferNumber: 'TRF-2026-0003',
      date: daysAgoISO(1),
      sourceWarehouseId: 'wh_main',
      destinationWarehouseId: 'wh_che',
      status: 'in_transit',
      notes: 'Guindy hub restock van dispatch #4',
      items: [{ itemId: 'itm_13', quantity: 4, unitCost: 6200 }],
      createdAt: isoTimestamp(1, 15),
    },
  ]

  // Reflect in-transit on destination balance
  const trf3Dest = balancesMap.get(balanceKey('itm_13', 'wh_che'))
  if (trf3Dest) trf3Dest.inTransitQty += 4

  stockMovements.push(
    {
      id: 'mov_trf_01_out',
      date: daysAgoISO(22),
      itemId: 'itm_30',
      warehouseId: 'wh_main',
      movementType: 'transfer_out',
      quantityChange: -2,
      balanceAfter: 12,
      referenceType: 'TRF',
      referenceId: 'trf_01',
      referenceNumber: 'TRF-2026-0001',
      notes: 'Transferred to Madurai Warehouse',
      createdBy: 'Senthil Nathan',
      createdAt: isoTimestamp(22, 10),
    },
    {
      id: 'mov_trf_01_in',
      date: daysAgoISO(20),
      itemId: 'itm_30',
      warehouseId: 'wh_mdu',
      movementType: 'transfer_in',
      quantityChange: 2,
      balanceAfter: 4,
      referenceType: 'TRF',
      referenceId: 'trf_01',
      referenceNumber: 'TRF-2026-0001',
      notes: 'Received from Main Warehouse',
      createdBy: 'Karthikeyan R',
      createdAt: isoTimestamp(20, 15),
    }
  )

  // Seed Sales Returns & Purchase Returns
  const salesReturns: SalesReturn[] = [
    {
      id: 'sr_01',
      returnNumber: 'SR-2026-0001',
      soId: 'so_07',
      invoiceId: 'inv_07',
      referenceNumber: 'INV-2026-0007',
      customerId: 'cus_07',
      warehouseId: 'wh_main',
      returnDate: daysAgoISO(12),
      reason: 'Customer over-ordered barcode scanners',
      items: [
        {
          itemId: 'itm_32',
          itemName: 'Rugged 2D Wireless Warehouse Barcode Scanner',
          sku: 'IOT-SCN2D-03',
          quantity: 1,
          condition: 'restockable',
          unitPrice: 9800,
          approved: true,
        },
      ],
      status: 'Confirmed',
      notes: 'Box unopened; returned to shelf stock',
      createdAt: isoTimestamp(12, 14),
    },
  ]

  stockMovements.push({
    id: 'mov_sr_01',
    date: daysAgoISO(12),
    itemId: 'itm_32',
    warehouseId: 'wh_main',
    movementType: 'sales_return',
    quantityChange: 1,
    balanceAfter: 20,
    referenceType: 'SR',
    referenceId: 'sr_01',
    referenceNumber: 'SR-2026-0001',
    notes: 'Restockable customer return from Sundaram Auto',
    createdBy: 'Senthil Nathan',
    createdAt: isoTimestamp(12, 14),
  })

  const purchaseReturns: PurchaseReturn[] = [
    {
      id: 'prt_01',
      returnNumber: 'PRT-2026-0001',
      vendorId: 'ven_05',
      poId: 'po_03',
      billId: 'bill_03',
      receiveId: 'pr_03',
      referenceNumber: 'BILL-2026-0003',
      warehouseId: 'wh_che',
      returnDate: daysAgoISO(10),
      reason: 'DOA drive replaced via vendor RMA',
      items: [
        {
          itemId: 'itm_16',
          itemName: 'IronWolf Pro 8TB SATA NAS Drive',
          sku: 'STO-NAS8T-04',
          quantity: 1,
          unitRate: 16800,
          approved: true,
        },
      ],
      status: 'Confirmed',
      notes: 'Credit note issued by Apex Storage',
      createdAt: isoTimestamp(10, 15),
    },
  ]

  stockMovements.push({
    id: 'mov_prt_01',
    date: daysAgoISO(10),
    itemId: 'itm_16',
    warehouseId: 'wh_che',
    movementType: 'purchase_return',
    quantityChange: -1,
    balanceAfter: 8,
    referenceType: 'PRT',
    referenceId: 'prt_01',
    referenceNumber: 'PRT-2026-0001',
    notes: 'RMA return to Apex Storage & Flash India',
    createdBy: 'Divya Subramanian',
    createdAt: isoTimestamp(10, 15),
  })

  // Seed Serial Numbers
  const serialNumbers: SerialNumberRecord[] = [
    { id: 'ser_01', serialNumber: 'SN-PRE-MIX-8801', itemId: 'itm_01', warehouseId: 'wh_main', status: 'In Stock', purchaseReference: 'PO-2026-0001', createdAt: isoTimestamp(59, 14) },
    { id: 'ser_02', serialNumber: 'SN-PRE-MIX-8802', itemId: 'itm_01', warehouseId: 'wh_main', status: 'In Stock', purchaseReference: 'PO-2026-0001', createdAt: isoTimestamp(59, 14) },
    { id: 'ser_03', serialNumber: 'SN-PRE-MIX-8803', itemId: 'itm_01', warehouseId: 'wh_main', status: 'Reserved', purchaseReference: 'PO-2026-0001', salesReference: 'SO-2026-0016', createdAt: isoTimestamp(59, 14) },
    { id: 'ser_04', serialNumber: 'SN-PRE-MIX-8804', itemId: 'itm_01', warehouseId: 'wh_cbe', status: 'Sold', purchaseReference: 'PO-2026-0001', salesReference: 'SO-2026-0003', createdAt: isoTimestamp(59, 14) },
    { id: 'ser_05', serialNumber: 'SN-SNY-TV43-4410', itemId: 'itm_07', warehouseId: 'wh_main', status: 'In Stock', purchaseReference: 'PO-2026-0002', createdAt: isoTimestamp(52, 14) },
    { id: 'ser_06', serialNumber: 'SN-SNY-TV43-4411', itemId: 'itm_07', warehouseId: 'wh_che', status: 'Reserved', purchaseReference: 'PO-2026-0002', salesReference: 'SO-2026-0017', createdAt: isoTimestamp(52, 14) },
    { id: 'ser_07', serialNumber: 'SN-SNY-TV43-4412', itemId: 'itm_07', warehouseId: 'wh_main', status: 'Sold', purchaseReference: 'PO-2026-0002', salesReference: 'SO-2026-0001', createdAt: isoTimestamp(52, 14) },
    { id: 'ser_08', serialNumber: 'SN-OMR-BPM-1901', itemId: 'itm_30', warehouseId: 'wh_mdu', status: 'In Stock', purchaseReference: 'PO-2026-0007', createdAt: isoTimestamp(26, 14) },
    { id: 'ser_09', serialNumber: 'SN-OMR-BPM-1902', itemId: 'itm_30', warehouseId: 'wh_mdu', status: 'Sold', purchaseReference: 'PO-2026-0007', salesReference: 'SO-2026-0005', createdAt: isoTimestamp(26, 14) },
    { id: 'ser_10', serialNumber: 'SN-LUM-INV-7701', itemId: 'itm_20', warehouseId: 'wh_main', status: 'In Stock', purchaseReference: 'PO-2026-0004', createdAt: isoTimestamp(39, 14) },
  ]

  // Seed Batch Records (demonstrating FEFO & expiry alerts)
  const batches: BatchRecord[] = [
    { id: 'bat_01', batchNumber: 'B-DRC-2026-01', itemId: 'itm_22', warehouseId: 'wh_main', manufacturingDate: daysAgoISO(320), expiryDate: daysFromNowISO(18), quantity: 18, status: 'Expiring Soon', createdAt: isoTimestamp(40, 10) },
    { id: 'bat_02', batchNumber: 'B-DRC-2026-08', itemId: 'itm_22', warehouseId: 'wh_main', manufacturingDate: daysAgoISO(90), expiryDate: daysFromNowISO(260), quantity: 30, status: 'Active', createdAt: isoTimestamp(20, 10) },
    { id: 'bat_03', batchNumber: 'B-DET-2025-11', itemId: 'itm_31', warehouseId: 'wh_mdu', manufacturingDate: daysAgoISO(380), expiryDate: daysAgoISO(5), quantity: 2, status: 'Expired', createdAt: isoTimestamp(60, 10) },
    { id: 'bat_04', batchNumber: 'B-DET-2026-04', itemId: 'itm_31', warehouseId: 'wh_mdu', manufacturingDate: daysAgoISO(45), expiryDate: daysFromNowISO(315), quantity: 12, status: 'Active', createdAt: isoTimestamp(25, 10) },
    { id: 'bat_05', batchNumber: 'B-ORG-2026-02', itemId: 'itm_34', warehouseId: 'wh_main', manufacturingDate: daysAgoISO(150), expiryDate: daysFromNowISO(24), quantity: 35, status: 'Expiring Soon', createdAt: isoTimestamp(30, 10) },
    { id: 'bat_06', batchNumber: 'B-ORG-2026-09', itemId: 'itm_34', warehouseId: 'wh_main', manufacturingDate: daysAgoISO(30), expiryDate: daysFromNowISO(335), quantity: 60, status: 'Active', createdAt: isoTimestamp(12, 10) },
    { id: 'bat_07', batchNumber: 'B-DRC-2026-05', itemId: 'itm_22', warehouseId: 'wh_che', manufacturingDate: daysAgoISO(120), expiryDate: daysFromNowISO(220), quantity: 24, status: 'Active', createdAt: isoTimestamp(35, 10) },
  ]

  const settings = createDefaultSettings()

  await db.transaction(
    'rw',
    [
      db.categories,
      db.units,
      db.itemGroups,
      db.warehouses,
      db.vendors,
      db.customers,
      db.items,
      db.inventoryBalances,
      db.stockMovements,
      db.stockAdjustments,
      db.warehouseTransfers,
      db.purchaseOrders,
      db.purchaseReceives,
      db.bills,
      db.vendorPayments,
      db.salesOrders,
      db.packages,
      db.shipments,
      db.invoices,
      db.customerPayments,
      db.salesReturns,
      db.purchaseReturns,
      db.serialNumbers,
      db.batches,
      db.settings,
    ],
    async () => {
      if (force) {
        await Promise.all(db.tables.map((table) => table.clear()))
      }
      await db.categories.bulkPut(categories)
      await db.units.bulkPut(units)
      await db.itemGroups.bulkPut(itemGroups)
      await db.warehouses.bulkPut(warehouses)
      await db.vendors.bulkPut(vendors)
      await db.customers.bulkPut(customers)
      await db.items.bulkPut(items)
      await db.inventoryBalances.bulkPut(Array.from(balancesMap.values()))
      await db.stockMovements.bulkPut(stockMovements)
      await db.stockAdjustments.bulkPut(stockAdjustments)
      await db.warehouseTransfers.bulkPut(warehouseTransfers)
      await db.purchaseOrders.bulkPut(purchaseOrders)
      await db.purchaseReceives.bulkPut(purchaseReceives)
      await db.bills.bulkPut(bills)
      await db.vendorPayments.bulkPut(vendorPayments)
      await db.salesOrders.bulkPut(salesOrders)
      await db.packages.bulkPut(packages)
      await db.shipments.bulkPut(shipments)
      await db.invoices.bulkPut(invoices)
      await db.customerPayments.bulkPut(customerPayments)
      await db.salesReturns.bulkPut(salesReturns)
      await db.purchaseReturns.bulkPut(purchaseReturns)
      await db.serialNumbers.bulkPut(serialNumbers)
      await db.batches.bulkPut(batches)
      await db.settings.put(settings)
    }
  )

  return true
}
