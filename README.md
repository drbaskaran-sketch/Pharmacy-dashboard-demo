# Pharmacy Inventory Control, Stock Position & Movement Dashboard — Version 2

A fully **offline** analytics product for hospital pharmacy inventory.
No installation, no server, no login, no internet. Double-click `index.html` and it opens in Chrome/Edge.

---

## 1. What Version 2 does

Version 1 answered one question: *how much stock moved out of Central Pharmacy?*
Version 2 keeps that module and adds the full inventory picture the CFO needs:

- **Opening inventory** at the start of each month
- **Purchases / inward receipts (GRN)** during the month
- **Transfer In / Transfer Out** between units
- **Consumption / sales / department issues**
- **Returns, expiry/write-off, adjustments** (where data is supplied)
- **Closing inventory** quantity and value, by unit and consolidated
- High-value (Tier A) exposure, critical low-stock medicines, non-moving stock
- Month-on-month trends and an automatic **reconciliation check**

## 2. Outbound Transfer Analysis vs Inventory Position Analysis

| | Outbound Transfer Analysis (Module 4) | Inventory Position (Modules 1–3, 5–8) |
|---|---|---|
| Question | *What did Central Pharmacy send out?* | *What stock does each unit hold, and how did it change?* |
| Data file | Transfer CSV (6 columns) | Inventory CSV (5 required + optional columns) |
| Works without the other? | **Yes** — old transfer-only months keep working | Yes — but reconciliation improves with consecutive months |

## 3. Folder structure

| File / folder | Purpose |
|---|---|
| `index.html` | **The dashboard.** Double-click to open. |
| `data_builder.html` | Monthly update tool (two modes: Transfer / Inventory). |
| `data/unit_master.js` | **Unit Master** — all pharmacy/branch names + settings. Edit in Notepad. |
| `data/months.js` | Demo months (MAR + APR 2026, clearly badged "DEMO / SAMPLE DATA"). |
| `data/month_YYYY-MM.js` | One generated file per real reporting month. |
| `js/core.js`, `js/app.js` | Application logic (no need to touch). |
| `vendor/` | Chart.js, DataTables, jQuery, Tailwind — bundled locally, offline. |

## 4. How to open

Double-click **`index.html`**. Use the left menu to move between the nine modules.

## 5. Filters

Every module obeys the filter bar at the top:
**Report Month** · **Reporting Level** (Consolidated / Primary / Secondary / Branch) ·
**Unit Type** · **Location** · **Item Search** (name, stock ID, HSN, barcode) ·
**ABC Category** · **Critical only** · **Movement** (high / slow / non-moving) · **↺ Reset**.

## 6. Adding a new month (~10 minutes)

1. Export the month's data from your ERP (Krainium etc.) to Excel → arrange columns → save as **CSV**.
2. Open **`data_builder.html`** → pick **Mode A** (transfers) or **Mode B** (inventory position).
3. Paste the CSV. In Mode B, click **Read Columns & Map** and confirm the column mapping
   (you can save the mapping as a profile, e.g. "Krainium Export", for next month).
4. Review the **validation report, totals and reconciliation summary**, then download `month_YYYY-MM.js`.
5. Move the file into the **`data/`** folder.
6. Open `index.html` in Notepad and paste the script line the builder gives you into the
   marked section near the top (below `data/months.js`):
   ```html
   <script src="data/month_2026-05.js"></script>
   ```
7. Re-open the dashboard — the month appears in the Report Month dropdown.

> The builder cannot edit `index.html` automatically — browsers do not allow an offline
> page to modify files on your computer. Step 6 is always manual (10 seconds in Notepad).

## 7–8. CSV templates

**Transfer CSV (Mode A) — for Central Pharmacy outbound:**
```
StockID,ItemName,HSN,DestBranch,Qty,UCP
```

**Inventory CSV (Mode B) — one row per item per unit:**

Required minimum:
```
UnitName,StockID,ItemName,ClosingQty  + (UCP or ClosingValue)
```
Recommended full template:
```
UnitCode,UnitName,UnitType,StockID,ItemName,HSN,Category,Barcode,
PrimaryUOM,SecondaryUOM,ConversionFactor,
OpeningQty,OpeningValue,PurchaseQty,PurchaseValue,
TransferInQty,TransferInValue,TransferOutQty,TransferOutValue,
ConsumptionQty,ConsumptionValue,ReturnQty,ReturnValue,
ExpiryWriteoffQty,ExpiryWriteoffValue,AdjustmentQty,AdjustmentValue,
ClosingQty,ClosingValue,UCP,CriticalItemFlag,ReorderLevel,ExpiryDate,ReferenceNo
```
Column names don't have to match exactly — the builder auto-detects common variations
and lets you map any header manually.

## 9. Configuring a new branch / pharmacy / unit

Open **`data/unit_master.js`** in Notepad, copy an existing block, and edit:
`code` (unique, UPPERCASE), `name`, `type` (Primary / Secondary / Branch Unit),
`parent`, `active`, `order`, and `aliases` (the spellings your ERP uses).
The placeholder **"Additional Pharmacy / Unit"** can be renamed to any unit later.
Unit names in data files that don't match anything appear as
**"Unmapped Unit — Needs Configuration"** (also listed in Module 9).

## 10. Registering a generated month file

See step 6 above — move file to `data/`, add one `<script>` line to `index.html`.

## 11. How reconciliation works (Module 8)

```
Expected Closing = Opening + Purchase/Inward + Transfer In − Transfer Out
                 − Consumption/Sales/Issues + Returns − Expiry/Write-off ± Adjustments
```
The dashboard compares **expected vs reported closing** (quantity and value) at
consolidated, unit and item level, and also checks
**last month's closing = this month's opening**. Statuses: Matched · Minor Variance ·
Material Variance · Missing Data · Not Comparable.
Tolerances are editable in `data/unit_master.js`
(default: qty ±0.01, value ±₹100, material ≥ ₹5,000).

## 12. ABC classification

Items are ranked by value; the top **70%** of capital = **Tier A**, the next **20%** =
**Tier B**, the last **10%** = **Tier C**. Inventory modules classify by **closing
inventory value**; the transfer module classifies by **transfer value** (as in Version 1).

## 13. Stock status & critical medicines

- **Reorder Required** — closing ≤ reorder level. **Low Stock** — within 1.5× of it.
- **Zero Stock** — closing is zero. **Excess Stock** — closing > 6× monthly consumption.
- **Not Configured** — no reorder level supplied for the item.
- **Critical medicines** are rows where `CriticalItemFlag = Yes`; the watchlist
  (Module 7) combines the flag with stock status.

## 14. Limitations when data fields are missing

The dashboard **never invents data**. If a column wasn't uploaded, the dependent
analysis shows *"Not available in current month data — upload … to enable this
analysis."* Examples: near-expiry needs `ExpiryDate`; critical alerts need
`CriticalItemFlag` + `ReorderLevel`; the daily audit ledger needs a `Date` column
(month-level entries are shown until then).

## 15. Data privacy

This file contains hospital financial and inventory data. Everything runs locally;
nothing is sent anywhere. Still: share the folder only through approved channels
(hospital shared drive, official email), and avoid public hosting services.
Demo months are synthetic and safe to share.

---

## CFO Monthly Review Checklist (5 minutes)

1. **Module 8** — Opening vs prior closing reconciliation: any Material Variance?
2. **Module 1** — Total closing inventory value by unit: any unit ballooning?
3. **Module 1/7** — Tier A inventory exposure: how much capital is locked in few items?
4. **Module 7** — Critical low-stock medicines: anything at zero?
5. **Module 7** — Non-moving inventory value: what should be redistributed or returned?
6. **Module 7** — Excess stock / slow movers: which unit over-ordered?
7. **Module 4** — High-value transfer-out items: do the destinations make sense?
8. **Module 8** — Investigate every Material Variance before sign-off.
