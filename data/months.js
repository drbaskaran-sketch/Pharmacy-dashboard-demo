/* ════════════════════════════════════════════════════════════════
   PHARMACY NETWORK DASHBOARD — MONTHLY DATA REGISTRY
   ════════════════════════════════════════════════════════════════
   HOW TO ADD A NEW MONTH (takes ~2 minutes):
     1. Open data_builder.html (in the app folder) in your browser.
     2. Export your "Consolidated Stock Statement" sheet as CSV with
        columns:  StockID, ItemName, HSN, DestBranch, Qty, UCP
     3. Paste the CSV, set the month label, click GENERATE.
     4. Save the downloaded file into this data/ folder, then add ONE
        line to index.html next to the existing month <script> tags:
           <script src="data/month_2026-05.js"></script>
     5. Done — the month appears in the dashboard dropdown.

   Each month object:
     id        : 'YYYY-MM'  (used for sorting + trend deltas)
     label     : display name, e.g. 'APR-2026'
     skuMaster : total active SKUs on the full ledger (optional —
                 if omitted, distinct rows in the payload are counted)
     rows      : [{ stockId, itemName, hsn, dest, qty, ucp }]
                 ABC tier + value are computed by the app (Pareto).
   ════════════════════════════════════════════════════════════════ */
window.PHARMA_MONTHS = window.PHARMA_MONTHS || [];

/* Friendly names for cost-centre codes (edit freely) */
window.PHARMA_BRANCH_LABELS = {
  '1012PR': 'Chetpet Retail',
  '9018PR': 'IP Pharmacy',
  '7737PR': 'OT New Block',
  '4410PR': 'Kolathur Retail',
  '5521PR': 'Gummidipoondi',
  '6633PR': 'Ambattur Clinic',
  '2205PR': 'Emergency / Casualty',
};

/* ── DEMO DATA GENERATOR ─────────────────────────────────────────
   The two months below are deterministic mock data calibrated to
   the audited network totals (APR ₹4.52 Cr, MAR ₹4.23 Cr).
   Replace them with real files produced by data_builder.html.     */
(function () {
  function mulberry32(seed) {
    return function () {
      seed |= 0; seed = seed + 0x6D2B79F5 | 0;
      let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  const BRANCHES = Object.keys(window.PHARMA_BRANCH_LABELS);

  // [name, hsn, ucpLow, ucpHigh, volumeClass]
  const FORMULARY = [
    ['Inj. Human Albumin 20% 100ml',      '30021290',  3400,  4600, 'lo'],
    ['Inj. Meropenem 1g',                 '30042039',  1450,  2100, 'lo'],
    ['Inj. Immunoglobulin IV 5g',         '30021020',  9500, 14500, 'lo'],
    ['Inj. Rituximab 500mg',              '30021410', 22000, 32000, 'lo'],
    ['Inj. Enoxaparin 60mg PFS',          '30049099',   520,   780, 'lo'],
    ['Inj. Piperacillin+Tazobactam 4.5g', '30042034',   380,   560, 'lo'],
    ['Drug Eluting Coronary Stent',       '90219090', 24000, 29500, 'lo'],
    ['Inj. Caspofungin 50mg',             '30042099',  7800, 10500, 'lo'],
    ['Inj. Tocilizumab 400mg',            '30021420', 17500, 24000, 'lo'],
    ['Inj. Colistimethate 1MIU',          '30042050',  2100,  3300, 'lo'],
    ['Tab. Rivaroxaban 20mg (14s)',       '30049079',   420,   610, 'md'],
    ['Inj. Ondansetron 4mg',              '30049034',    11,    19, 'hi'],
    ['Tab. Pantoprazole 40mg (15s)',      '30049011',    42,    78, 'hi'],
    ['Inj. Ceftriaxone 1g',               '30042021',    28,    52, 'hi'],
    ['IV Set with Airvent',               '90183930',    14,    26, 'hi'],
    ['Syringe 10ml Luer Lock',            '90183100',     5,     8, 'hi'],
    ['Tab. Ecosprin AV 75 (15s)',         '30049099',    28,    44, 'hi'],
    ['Inj. Noradrenaline 4mg/4ml',        '30043912',    88,   140, 'md'],
    ['Inj. Tranexamic Acid 500mg',        '30049059',    22,    38, 'hi'],
    ['Surgical Gloves Sterile 7.5',       '40151100',    18,    30, 'hi'],
    ['Inj. Vancomycin 500mg',             '30042031',   140,   230, 'md'],
    ['Tab. Metformin SR 1g (20s)',        '30049017',    24,    40, 'hi'],
    ['Inj. Fentanyl 100mcg/2ml',          '30049062',    35,    60, 'hi'],
    ['Nebule Budesonide 0.5mg',           '30049049',    16,    27, 'hi'],
    ['Inj. Levetiracetam 500mg',          '30049076',   180,   290, 'md'],
    ['Central Venous Catheter 7Fr',       '90183990',  1500,  2300, 'md'],
    ['Foley Catheter 16Fr Silicone',      '90183920',    95,   160, 'hi'],
    ['Inj. Insulin Glargine 100IU Pen',   '30043110',   640,   890, 'md'],
    ['Tab. Clopidogrel 75mg (15s)',       '30049069',    30,    55, 'hi'],
    ['Inj. Dexmedetomidine 200mcg',       '30049065',   340,   520, 'md'],
    ['Suture Polyglactin 2-0 (12s)',      '30061010',  1450,  2050, 'md'],
    ['Inj. Amiodarone 150mg',             '30049039',    55,    90, 'hi'],
    ['Bone Cement 40g Radiopaque',        '30064000',  3800,  5200, 'lo'],
    ['Inj. Erythropoietin 4000IU',        '30021310',   750,  1100, 'md'],
    ['Tab. Linezolid 600mg (10s)',        '30042049',   260,   420, 'md'],
    ['Inhaler Tiotropium 18mcg',          '30049049',   480,   660, 'md'],
  ];

  function genMonth(seed, targetValue) {
    const rand = mulberry32(seed);
    const rows = [];
    let sid = 400115;
    FORMULARY.forEach(([name, hsn, lo, hi, vol]) => {
      const copies = 3 + Math.floor(rand() * 3);
      const used = new Set();
      for (let i = 0; i < copies; i++) {
        let b;
        do { b = BRANCHES[Math.floor(rand() * BRANCHES.length)]; } while (used.has(b));
        used.add(b);
        const ucp = lo + rand() * (hi - lo);
        const qty = vol === 'lo' ? 4 + Math.floor(rand() * 60)
                  : vol === 'md' ? 30 + Math.floor(rand() * 320)
                  : 150 + Math.floor(rand() * 2400);
        rows.push({ stockId: 'STK' + (sid += 7), itemName: name, hsn, dest: b, qty, ucp: +ucp.toFixed(2) });
      }
    });
    // calibrate total to the audited network figure
    const raw = rows.reduce((s, r) => s + r.qty * r.ucp, 0);
    const k = targetValue / raw;
    rows.forEach(r => { r.qty = Math.max(1, Math.round(r.qty * k)); });
    return rows;
  }

  window.PHARMA_MONTHS.push({
    id: '2026-03', label: 'MAR-2026', skuMaster: 3552,
    rows: genMonth(20260301, 4_23_38_000),
  });
  window.PHARMA_MONTHS.push({
    id: '2026-04', label: 'APR-2026', skuMaster: 3664,
    rows: genMonth(20260401, 4_52_18_660),
  });
})();

/* ════════════════════════════════════════════════════════════════
   DEMO / SAMPLE INVENTORY-POSITION DATA  (Version 2)
   ────────────────────────────────────────────────────────────────
   The block below creates SAMPLE inventory-position records for
   MAR-2026 and APR-2026 so every Version-2 module can be seen
   working before real ERP data is loaded.

   ▸ These months are flagged as DEMO and badged on screen.
   ▸ Real months generated with data_builder.html are NOT demo.
   ▸ Once real data is loaded you may delete everything from
     "DEMO / SAMPLE INVENTORY-POSITION DATA" down to the end
     of this file (and the demo transfer generator above).
   ════════════════════════════════════════════════════════════════ */
window.PHARMACY_MONTH_DATA = window.PHARMACY_MONTH_DATA || {};
window.PHARMA_DEMO_MONTHS = ['2026-03', '2026-04'];

(function () {
  function mulberry32(seed) {
    return function () {
      seed |= 0; seed = seed + 0x6D2B79F5 | 0;
      let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  /* stockId, name, hsn, category, ucp, [primaryUom, secondaryUom, conv], critical, reorderLevel */
  const ITEMS = [
    ['MED001','Inj. Meropenem 1g','30042039','Antibiotics',1685,['Box','Vial',10],true,60],
    ['MED002','Inj. Human Albumin 20% 100ml','30021290','Blood Products',4120,['Carton','Bottle',24],true,24],
    ['MED003','Inj. Rituximab 500mg','30021410','Oncology',27500,null,false,null],
    ['MED004','Inj. Piperacillin+Tazobactam 4.5g','30042034','Antibiotics',470,['Box','Vial',25],true,150],
    ['MED005','Tab. Pantoprazole 40mg (15s)','30049011','Gastro',55,['Box','Strip',10],false,400],
    ['MED006','Inj. Enoxaparin 60mg PFS','30049099','Anticoagulants',650,null,true,80],
    ['MED007','Syringe 10ml Luer Lock','90183100','Consumables',6.2,['Box','Piece',100],false,2000],
    ['MED008','Inj. Noradrenaline 4mg/4ml','30043912','Critical Care',115,null,true,100],
    ['MED009','Drug Eluting Coronary Stent','90219090','Cardiac Devices',26500,null,false,null],
    ['MED010','Tab. Ecosprin AV 75 (15s)','30049099','Cardiac',36,['Box','Strip',20],false,600],
    ['MED011','Inj. Insulin Glargine 100IU Pen','30043110','Diabetes',760,['Box','Pen',5],true,50],
    ['MED012','Surgical Gloves Sterile 7.5','40151100','Consumables',24,['Box','Pair',50],false,1500],
    ['MED013','Inj. Vancomycin 500mg','30042031','Antibiotics',185,null,false,120],
    ['MED014','IV Set with Airvent','90183930','Consumables',19,['Box','Piece',50],false,800],
    ['MED015','Inj. Immunoglobulin IV 5g','30021020','Blood Products',11800,null,true,10],
    ['MED016','Suture Polyglactin 2-0 (12s)','30061010','Surgical',1720,['Box','Piece',12],false,40]
  ];

  const UNITS = ['CENTRAL_PHARM','RETAIL_PHARM','OLD_BLOCK','NEW_BLOCK','CHETPET','KOLATHUR'];

  function genInventoryMonth(seed, openingMap) {
    const rand = mulberry32(seed);
    const records = [];
    const closingMap = {};

    ITEMS.forEach(([stockId, itemName, hsn, category, ucp, uom, critical, reorder]) => {
      // spokes receive transfer-in; central's transfer-out equals their sum
      const spokes = UNITS.slice(1);
      const tinMap = {};
      let centralTout = 0;
      spokes.forEach(u => {
        const q = Math.round((rand() * 0.8 + 0.2) * (reorder ? reorder * 2 : 30));
        tinMap[u] = q; centralTout += q;
      });

      UNITS.forEach(unitCode => {
        const key = unitCode + '|' + stockId;
        const isCentral = unitCode === 'CENTRAL_PHARM';
        const opening = openingMap
          ? (openingMap[key] || 0)
          : Math.round((rand() * 2 + (isCentral ? 3 : 0.5)) * (reorder ? reorder * 1.6 : 25));
        const purchase   = isCentral ? Math.round(centralTout * (0.9 + rand() * 0.4)) : 0;
        const transferIn = isCentral ? 0 : tinMap[unitCode];
        const transferOut= isCentral ? centralTout : 0;
        const available  = opening + purchase + transferIn - transferOut;
        // MED016 at KOLATHUR stays untouched → demo Non-Moving stock
        const consumption = (stockId === 'MED016' && unitCode === 'KOLATHUR')
          ? 0
          : Math.min(Math.max(available, 0), Math.round(Math.max(available, 0) * (isCentral ? 0.05 : 0.45 + rand() * 0.35)));
        // small return / expiry rows for demo variety
        const returnQty  = (stockId === 'MED005' && unitCode === 'RETAIL_PHARM') ? 12 : 0;
        const expiryQty  = (stockId === 'MED013' && unitCode === 'OLD_BLOCK')    ? 6  : 0;
        const closing    = available - consumption + returnQty - expiryQty;
        closingMap[key]  = closing;

        records.push({
          unitCode, stockId, itemName, hsn, category,
          primaryUom:  uom ? uom[0] : null,
          secondaryUom:uom ? uom[1] : null,
          conversionFactor: uom ? uom[2] : null,
          openingQty: opening,          openingValue: +(opening * ucp).toFixed(2),
          purchaseQty: purchase,        purchaseValue: +(purchase * ucp).toFixed(2),
          transferInQty: transferIn,    transferInValue: +(transferIn * ucp).toFixed(2),
          transferOutQty: transferOut,  transferOutValue: +(transferOut * ucp).toFixed(2),
          consumptionQty: consumption,  consumptionValue: +(consumption * ucp).toFixed(2),
          returnQty,                    returnValue: +(returnQty * ucp).toFixed(2),
          expiryWriteoffQty: expiryQty, expiryWriteoffValue: +(expiryQty * ucp).toFixed(2),
          adjustmentQty: 0,             adjustmentValue: 0,
          closingQty: closing,          closingValue: +(closing * ucp).toFixed(2),
          ucp, criticalItemFlag: critical, reorderLevel: reorder,
          expiryDate: null, referenceNo: null
        });
      });
    });
    return { records, closingMap };
  }

  const mar = genInventoryMonth(20260310, null);
  // APR opening = MAR closing, EXCEPT two deliberate mismatches that
  // demonstrate the Data Quality & Reconciliation module:
  const aprOpening = Object.assign({}, mar.closingMap);
  aprOpening['RETAIL_PHARM|MED004'] = (aprOpening['RETAIL_PHARM|MED004'] || 0) + 25;  // pending GRN example
  aprOpening['CHETPET|MED007']      = Math.max(0, (aprOpening['CHETPET|MED007'] || 0) - 150); // posting gap example
  const apr = genInventoryMonth(20260410, aprOpening);

  window.PHARMACY_MONTH_DATA['2026-03'] = {
    monthId: '2026-03', monthLabel: 'MAR-2026', isDemo: true,
    inventoryRecords: mar.records
  };
  window.PHARMACY_MONTH_DATA['2026-04'] = {
    monthId: '2026-04', monthLabel: 'APR-2026', isDemo: true,
    inventoryRecords: apr.records
  };
})();
