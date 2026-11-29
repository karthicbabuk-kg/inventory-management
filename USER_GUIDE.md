# Ubuntu Inventory — Step-by-Step Illustrated Guide (Explained Like You're 5!)

Welcome to **Ubuntu Inventory**!

Imagine you own a super-organized **Toy & Gadget Store** with **4 Storage Rooms** (called *Warehouses* in Chennai, Madurai, and Coimbatore). Every day:
1. Factories send you new boxes (**Purchases**).
2. You count them, stack them on shelves, and move boxes between rooms (**Inventory**).
3. Customers buy things from you, you pack their boxes, put them on delivery trucks, and collect money (**Sales**).
4. At the end of the day, you check your report card (**Dashboard & Reports**) and lock your rulebook (**Settings**).

Everything in this app is saved right inside **your own web browser** (using IndexedDB), so there is no outside server needed!

---

## The 3 Golden Rules of the Store (Why Things Work This Way)

Before clicking anything, remember these 3 simple rules:

1. **Writing a shopping list does NOT put toys on your shelf!**
   Creating a **Purchase Order** only *asks* a factory for items. Your shelf count only goes UP when the truck actually arrives and you press **Confirm Receipt** on **Purchase Receives** (and broken items in the box don't go on the sellable shelf!).
2. **Putting a sticky note on a box protects it for a customer!**
   When you **Confirm** a **Sales Order**, we put a sticky note ("*Reserved*") on those items so nobody else steals them. Your **Available Stock** is always:
   $$\text{Available Stock} = \text{Physical Stock on Shelf} - \text{Reserved Sticky Notes}$$
   When the delivery truck leaves (**Complete Shipment**), the box leaves the shelf AND the sticky note comes off!
3. **Money paper does NOT move boxes!**
   Printing an **Invoice** or recording a **Payment** only counts rupees (`₹`)—it never adds or removes boxes from the warehouse.

---

## Table of Contents

- [0. Navigation, Theme & Quick Search](#0-navigation-theme--quick-search)
- [1. Dashboard (The Store Control Tower)](#1-dashboard-the-store-control-tower)
- [2. Items Module (Your Catalog & Recipes)](#2-items-module-your-catalog--recipes)
- [3. Inventory Module (Shelves, Rooms & Tracking)](#3-inventory-module-shelves-rooms--tracking)
- [4. Purchases Module (Buying From Factories)](#4-purchases-module-buying-from-factories)
- [5. Sales Module (Selling to Customers)](#5-sales-module-selling-to-customers)
- [6. Reports Module (Your Store Report Card)](#6-reports-module-your-store-report-card)
- [7. Settings & Backup (Your Rulebook & Safe)](#7-settings--backup-your-rulebook--safe)

---

## 0. Navigation, Theme & Quick Search

### Daytime (Light) & Nighttime (Dark) Mode
Look at the top bar:
- **Left dark-purple bar (Sidebar):** Your map to every room in the app. Click the `<` arrow next to **Ubuntu Inventory** to shrink it if you want more screen space.
- **Top bar:** Lets you pick your workspace, search anything, press **+ Quick Create** to make a new order fast, check the **Bell** for low-stock warnings, or switch between **Light Mode** and **Dark Mode** (click the Moon/Sun icon).

![Dashboard Dark Theme](./docs/screenshots/02-dashboard-dark.png)

### Finding Anything Fast (`Ctrl + K` Global Search)
Forgot where you put something? Press **`Ctrl + K`** (or click the search bar at the top). Type any word like `Switch`, `SO-2026`, or a customer's name, and click a result to jump straight there!

![Global Search Modal](./docs/screenshots/03-global-search.png)

---

## 1. Dashboard (The Store Control Tower)

**Screen:** `Dashboard` (`/`)

**ELI5 Explanation:**
Think of the Dashboard as the **window of your treehouse** where you can see your whole store in one glance:
- **8 Big Number Boxes (KPIs):** Tell you how many different products you have (`45`), how much all your shelves are worth (`₹1.81 Cr`), how many warehouses are open (`4`), which items are running low (`3`) or completely empty (`2`), how many factory orders and customer orders are waiting, and how much money customers still owe you.
- **5 Colorful Charts:** Show if you are selling more than you are buying, which warehouse holds the most treasure, which category is worth the most, what is moving in and out, and your best-selling items.
- **Filters at the top right:** Pick `Last 7 / 30 / 90 Days` or pick just one warehouse to zoom in! Every single number is calculated live from your real records.

![Operations Dashboard](./docs/screenshots/01-dashboard-light.png)

---

## 2. Items Module (Your Catalog & Recipes)

Before you can buy or sell anything, your store needs a **list of what exists**.

### Step 2.1 — All Items (`Items → All Items`)
**ELI5 Explanation:**
This is your **big sticker book of every product and service**. Each row has a name, a secret code (**SKU**), a barcode, how much you buy it for, how much you sell it for, its GST tax %, and how many are left on the shelf.

**How to use it step by step:**
1. Click **+ New Item** to add a new product (you can even upload a photo and set opening stock).
2. Click **Import CSV** or **Export CSV** to bring in or save spreadsheets.
3. Check the boxes on the left to **Bulk Delete** items, or use the icons on the right to **View**, **Edit**, or **Duplicate** an item.

![All Items Catalog](./docs/screenshots/04-items-catalog.png)

Click any row to slide open the **Item Detail Drawer**, where you see its picture, prices, how many sit in each warehouse, and its recent history!

![Item Detail Drawer](./docs/screenshots/05-item-detail-drawer.png)

### Step 2.2 — Item Groups (`Items → Item Groups`)
**ELI5 Explanation:**
Suppose you sell the *same* orange cable in 1-meter and 3-meter sizes, or SSDs in 1TB, 2TB, and 4TB sizes. Instead of losing track of cousins in the same family, **Item Groups** keeps sibling products grouped together by shared traits (like `Capacity` or `Length`).

![Item Groups](./docs/screenshots/06-item-groups.png)

### Step 2.3 — Composite Items / Bundles (`Items → Composite Items`)
**ELI5 Explanation:**
Think of this as a **Lego Set Box**! A *Developer Desk Bundle* isn't bought as one magic piece—you build it by taking 1 Laptop + 1 Monitor + 1 Dock + 1 Keyboard + 1 Mouse off your shelves.
- Click **Assemble** on any bundle, pick a warehouse and quantity, and click **Confirm Assembly**. The app automatically subtracts all the ingredients and adds 1 finished bundle to your shelf!

![Composite Items](./docs/screenshots/07-composite-items.png)

### Step 2.4 — Categories (`Items → Categories`)
**ELI5 Explanation:**
Categories are the **colored labels on your toy bins** (Networking, Workstations, Power & UPS, Services, etc.) so your Dashboard charts and Reports can group things neatly.

![Categories](./docs/screenshots/08-categories.png)

### Step 2.5 — Units (`Items → Units`)
**ELI5 Explanation:**
Do you count something by **Pieces (`pcs`)**, **Boxes (`box`)**, **Meters (`mtr`)**, **Hours (`hrs`)**, or **Rolls (`roll`)**? Units tell the store how to count each item and how many decimal places it allows.

![Units](./docs/screenshots/09-units.png)

---

## 3. Inventory Module (Shelves, Rooms & Tracking)

Now that we know *what* items exist, let's see *where* they live and *what happens* to them.

### Step 3.1 — Stock Overview (`Inventory → Stock Overview`)
**ELI5 Explanation:**
This is the **clipboard for every shelf in every warehouse**. For each item + warehouse pair, you see:
- **Physical:** Actually sitting on the shelf right now.
- **Reserved:** Has a customer sticky note on it (confirmed Sales Order, not shipped yet).
- **Available:** `Physical − Reserved` (the amount you are actually allowed to sell to someone new!).
- **In-Transit:** Currently riding on a truck from another warehouse.
- **Status:** Green (`In Stock`), Yellow (`Low Stock`), or Red (`Out of Stock`).

![Stock Overview](./docs/screenshots/10-stock-overview.png)

### Step 3.2 — Stock Movement Ledger (`Inventory → Stock Overview → Stock Movement Ledger Tab`)
**ELI5 Explanation:**
We **never** erase numbers silently with a pencil! Every single time stock goes up or down—whether from a purchase, a shipment, a transfer, damage, or a return—the store writes a permanent ink line in this **Diary**. That way, you always know *who* changed the count, *when*, and *why*.

![Stock Movement Ledger](./docs/screenshots/11-stock-movement-ledger.png)

### Step 3.3 — Warehouses (`Inventory → Warehouses`)
**ELI5 Explanation:**
These are your **4 Toy Rooms** (`Main Warehouse`, `Chennai Warehouse`, `Madurai Warehouse`, `Coimbatore Warehouse`). Each room keeps its own separate shelf counts and total rupee valuation. Click any warehouse row to open its private stock list and movement history, or click **+ Add Warehouse** to open a new branch.

![Warehouses](./docs/screenshots/12-warehouses.png)

### Step 3.4 — Stock Adjustments (`Inventory → Stock Adjustments`)
**ELI5 Explanation:**
Sometimes you count your shelves and find 5 extra cables—or oops, a forklift squished 2 surge strips, or 3 label rolls expired! Click **+ New Adjustment**, pick the warehouse and reason (`Increase`, `Decrease`, `Damaged`, `Expired`, or `Cycle Count`), enter the real count, and confirm. The shelf updates and writes a line in the Diary!

![Stock Adjustments](./docs/screenshots/13-stock-adjustments.png)

### Step 3.5 — Warehouse Transfers (`Inventory → Warehouse Transfers`)
**ELI5 Explanation:**
When Madurai runs low on sensors and Main Warehouse has plenty, you send a van!
1. Click **+ New Transfer**, pick **Source** → **Destination** warehouse, and add items.
2. Leave **Complete immediately** checked for instant hand-off, OR uncheck it to put items **In Transit**.
3. When the van arrives, click **Mark Received** on the row—both warehouses update accurately!

![Warehouse Transfers](./docs/screenshots/14-warehouse-transfers.png)

### Step 3.6 — Serial Numbers (`Inventory → Serial Numbers`)
**ELI5 Explanation:**
Expensive laptops and switches each have their own **birth certificate number** stamped on the bottom (like `SN-LNV-P14-4410`). This screen tracks each individual unit's status (`In Stock`, `Reserved`, `Sold`, `Returned`, `Damaged`) and which PO brought it in or which SO sold it.

![Serial Numbers](./docs/screenshots/15-serial-numbers.png)

### Step 3.7 — Batch Tracking & FEFO (`Inventory → Batch Tracking`)
**ELI5 Explanation:**
Batteries and thermal rolls have **birthday and expiry dates**!
- Red badges warn you about **Expired** batches; yellow warns about **Expiring Soon** (within 30 days).
- The orange **FEFO Pick Next** tag (*First Expired, First Out*) points to the oldest safe batch so you always ship older stock before it spoils!

![Batch Tracking](./docs/screenshots/16-batch-tracking.png)

---

## 4. Purchases Module (Buying From Factories)

How do new products enter your store? Follow the **Factory → Shelf** path in order:

```text
1. Vendor (Who we buy from)
   └─► 2. Purchase Order (Shopping list — stock does NOT change yet!)
          └─► 3. Purchase Receive (Truck arrives! Good items go on shelf; broken ones don't)
                 └─► 4. Vendor Bill (Factory asks for money)
                        └─► 5. Vendor Payment (We pay the factory)
   (Optional: 6. Purchase Return — send bad items back to factory & remove from shelf)
```

### Step 4.1 — Vendors (`Purchases → Vendors`)
**ELI5 Explanation:**
Your **address book of factories and suppliers**—complete with company name, contact person, GSTIN, payment terms (`Net 30`), and how much money you currently owe each one.

![Vendors](./docs/screenshots/17-vendors.png)

### Step 4.2 — Purchase Orders (`Purchases → Purchase Orders`)
**ELI5 Explanation:**
Click **+ New Purchase Order** to make a shopping list for a vendor and pick which warehouse should receive it. You can save it as a **Draft** or **Save & Mark Sent**.
Remember Golden Rule #1: **stock stays unchanged until the truck arrives!**

![Purchase Orders](./docs/screenshots/18-purchase-orders.png)

Click any PO row to open its full **PO Document Page**, where you can **Print**, **Download PDF**, click **Receive Goods**, **Create Bill**, or **Cancel**.

![Purchase Order Detail](./docs/screenshots/19-purchase-order-detail.png)

### Step 4.3 — Purchase Receives (`Purchases → Purchase Receives`)
**ELI5 Explanation:**
The delivery truck is at your dock!
1. Click **+ Receive Purchase Order** (or **Receive Goods** from a PO).
2. Count the box: type how many are **Accepted** (good) and how many arrived **Damaged** (broken).
3. Click **Confirm Receipt & Update Stock**.
Only **Accepted** items increase your physical warehouse stock! Partial deliveries are supported too.

![Purchase Receives](./docs/screenshots/20-purchase-receives.png)

### Step 4.4 — Bills (`Purchases → Bills`)
**ELI5 Explanation:**
This is the **factory's invoice asking us to pay them**. You can link a Bill directly to a PO, see its due date, check whether it's `Unpaid`, `Partially Paid`, `Overdue`, or `Paid`, and click **Pay** right on the row.

![Vendor Bills](./docs/screenshots/21-bills.png)

### Step 4.5 — Vendor Payments (`Purchases → Vendor Payments`)
**ELI5 Explanation:**
Your **receipt book showing every rupee paid to vendors** (with payment method like NEFT/RTGS or UPI and UTR reference number).

![Vendor Payments](./docs/screenshots/22-vendor-payments.png)

### Step 4.6 — Purchase Returns (`Purchases → Purchase Returns`)
**ELI5 Explanation:**
Found a dead-on-arrival drive? Use **+ New Purchase Return**, pick the vendor, bill, and warehouse, and confirm. The store safely removes those returned units from your physical shelf!

![Purchase Returns](./docs/screenshots/23-purchase-returns.png)

---

## 5. Sales Module (Selling to Customers)

How do products leave your store and turn into money? Follow the **Customer → Cash** path in order:

```text
1. Customer (Who buys from us)
   └─► 2. Sales Order (Draft → Confirm puts "Reserved" sticky notes on shelf!)
          └─► 3. Package (Put reserved items into a cardboard box)
                 └─► 4. Shipment (Truck leaves! Shelf count drops & sticky note removed)
                        └─► 5. Invoice (Tax bill sent to customer)
                               └─► 6. Customer Payment (Money collected!)
   (Optional: 7. Sales Return — customer sends item back; only GOOD ones return to shelf)
```

### Step 5.1 — Customers (`Sales → Customers`)
**ELI5 Explanation:**
Your **list of friendly buyers and companies**, storing both billing and shipping addresses, GSTINs, payment terms, and how much money they currently owe you.

![Customers](./docs/screenshots/24-customers.png)

### Step 5.2 — Sales Orders (`Sales → Sales Orders`)
**ELI5 Explanation:**
Click **+ New Sales Order** when a customer wants to buy items from a specific warehouse.
- Saving as **Draft** does not touch stock.
- Clicking **Save & Confirm Order** checks if you have enough **Available** stock (`Physical − Reserved`). If yes, it reserves the items for this customer! If not enough is available, it stops you from over-promising (unless you allow backorders in Settings).

![Sales Orders](./docs/screenshots/25-sales-orders.png)

Click any Sales Order to open its **SO Detail Page** where you can **Confirm**, **Create Package**, **Create Invoice**, **Print**, **Download PDF**, or **Cancel** (which safely gives back any unused reservations!).

![Sales Order Detail](./docs/screenshots/26-sales-order-detail.png)

### Step 5.3 — Packages (`Sales → Packages`)
**ELI5 Explanation:**
Before a truck can pick up an order, warehouse staff put the items into a cardboard box! Click **+ Create Package**, pick a confirmed Sales Order, choose how many units fit in this box (partial packing works too!), enter weight/dimensions, and click **Create Package**. Next, click **Ship Package** on the row!

![Packages](./docs/screenshots/27-packages.png)

### Step 5.4 — Shipments (`Sales → Shipments`)
**ELI5 Explanation:**
Time to put the box on the courier truck (BlueDart, Delhivery, etc.)!
Click **+ Complete Shipment** (or **Ship Package**), enter the carrier and tracking AWB number, and submit. At that exact moment:
1. Physical stock goes **DOWN**.
2. The customer's Reserved sticky note is **RELEASED**.
3. The Sales Order turns **Partially Fulfilled** or **Fulfilled**!

![Shipments](./docs/screenshots/28-shipments.png)

### Step 5.5 — Invoices (`Sales → Invoices`)
**ELI5 Explanation:**
This is the **official GST bill you send your customer** so they know how much to pay. You can create an invoice straight from a Sales Order, print it, download a clean PDF, or click **Pay** to record money coming in.

![Invoices](./docs/screenshots/29-invoices.png)

Click any Invoice to open its **Invoice Detail Page** with full GST breakdown, **Download PDF**, **Record Payment**, and its complete payment history!

![Invoice Detail](./docs/screenshots/30-invoice-detail.png)

### Step 5.6 — Customer Payments (`Sales → Customer Payments`)
**ELI5 Explanation:**
Your **piggy-bank log of every rupee customers have paid** (both partial advances and full settlements). Recording payments updates the Invoice status (`Partially Paid` → `Paid`) and **never** changes warehouse stock!

![Customer Payments](./docs/screenshots/31-customer-payments.png)

### Step 5.7 — Sales Returns (`Sales → Sales Returns`)
**ELI5 Explanation:**
Sometimes a customer sends something back! On **Sales Returns**, an inspector checks each returned item and marks it either:
- **Restockable** (still brand new! Goes back onto the sellable warehouse shelf), OR
- **Damaged** (broken! Logged for record-keeping, but kept *off* the sellable shelf).

![Sales Returns](./docs/screenshots/32-sales-returns.png)

---

## 6. Reports Module (Your Store Report Card)

**Screen:** `Reports` (`/reports`)

**ELI5 Explanation:**
Want to answer big business questions like *"Which warehouse holds the most money?"*, *"Who owes us money?"*, *"How much GST did we collect vs pay?"*, or *"Roughly how much profit are we making?"*
Pick any of the **14 live reports** on the left, filter by **Date**, **Warehouse**, **Category**, or **Search**, and click **Export CSV**, **Download PDF**, or **Print**!
*(Note: The Profitability Estimate clearly reminds you it is an estimate using catalog purchase cost vs sales revenue.)*

![Inventory & Business Reports](./docs/screenshots/33-reports.png)

---

## 7. Settings & Backup (Your Rulebook & Safe)

**Screen:** `Settings` (`/settings`)

**ELI5 Explanation:**
This is your **Store Control Panel & Treasure Chest**. Because Ubuntu Inventory keeps everything locally in **this browser's IndexedDB** (with zero backend server):
- **Export Complete JSON Backup:** Saves a single `.json` file containing every item, warehouse, order, invoice, payment, and setting—like putting your entire store in a backpack to carry to another computer!
- **Import JSON Backup:** Restores everything from a saved `.json` file.
- **Export Individual CSV Tables:** Download raw spreadsheets for `items`, `customers`, `vendors`, `invoices`, or `stock-movements`.
- **Reset & Restore Demo Data:** Wipes changes and restores the starter sample store (with a clear safety warning first!).
- **Organization, Currency (`INR ₹`), GST Tax Slabs, Numbering Sequences & Preferences:** Customize your company GSTIN, dark/light theme, default warehouse, backorder rules, and document prefixes (`PO-2026-`, `SO-2026-`, `INV-2026-`, etc.).

![Settings & Data Management](./docs/screenshots/34-settings.png)
