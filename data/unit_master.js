/* ════════════════════════════════════════════════════════════════
   PHARMACY UNIT MASTER + APP SETTINGS  (Version 2)
   ════════════════════════════════════════════════════════════════
   THIS IS THE ONLY PLACE UNIT NAMES ARE CONFIGURED.
   A non-technical user can edit this file in Notepad.

   Each unit:
     code    : short unique code used in data files (UPPERCASE, no spaces)
     name    : display name shown on the dashboard
     type    : 'Primary Unit' | 'Secondary Unit' | 'Branch Unit'
     parent  : code of the parent unit ('GROUP' = top level)
     active  : true / false  (inactive units are hidden)
     order   : display order (smaller = higher)
     aliases : other spellings/codes that appear in your ERP exports —
               the dashboard maps them to this unit automatically.

   To add a new pharmacy or branch: copy one block, change the values,
   make sure the code is unique, save, and re-open index.html.
   ════════════════════════════════════════════════════════════════ */
window.PHARMA_UNIT_MASTER = {

  /* ── Reconciliation & analysis settings (editable) ───────────── */
  settings: {
    qtyTolerance:          0.01,   // qty variance treated as matched
    valueTolerance:        100,    // ₹ variance treated as matched
    materialVarianceValue: 5000,   // ₹ variance treated as MATERIAL
    lowStockFactor:        1.5,    // low stock when closing ≤ 1.5 × reorder level
    excessStockMonths:     6,      // excess when closing > 6 × monthly consumption
    highMovementTurnover:  2,      // outflow value ÷ closing value ≥ 2 → High Movement
    slowMovementTurnover:  0.5     // below 0.5 → Slow Moving (0 outflow → Non-Moving)
  },

  units: [
    /* ── GROUP ──────────────────────────────────────────────────── */
    { code:'GROUP', name:'All Units Consolidated', type:'Group', parent:null, active:true, order:0 },

    /* ── PRIMARY UNITS ──────────────────────────────────────────── */
    { code:'CENTRAL_PHARM', name:'Central Pharmacy', type:'Primary Unit', parent:'GROUP',
      active:true, order:1, aliases:['7192PS','CENTRAL','CENTRAL PHARMACY','MAIN STORE'] },

    /* ── SECONDARY HOSPITAL UNITS ───────────────────────────────── */
    { code:'RETAIL_PHARM', name:'Retail Pharmacy', type:'Secondary Unit', parent:'CENTRAL_PHARM',
      active:true, order:10, aliases:['RETAIL','RETAIL PHARMACY'] },
    { code:'IP_PHARM', name:'IP Pharmacy', type:'Secondary Unit', parent:'CENTRAL_PHARM',
      active:true, order:11, aliases:['9018PR','IP','IP PHARMACY','INPATIENT PHARMACY'] },
    { code:'OLD_BLOCK', name:'Old Block Pharmacy', type:'Secondary Unit', parent:'CENTRAL_PHARM',
      active:true, order:12, aliases:['OLD BLOCK','OLD BLOCK PHARMACY'] },
    { code:'NEW_BLOCK', name:'New Block Pharmacy', type:'Secondary Unit', parent:'CENTRAL_PHARM',
      active:true, order:13, aliases:['NEW BLOCK','NEW BLOCK PHARMACY'] },
    { code:'OT_PHARM', name:'OT Pharmacy (New Block)', type:'Secondary Unit', parent:'CENTRAL_PHARM',
      active:true, order:14, aliases:['7737PR','OT','OT NEW BLOCK','OT PHARMACY'] },
    { code:'EMERGENCY_PHARM', name:'Emergency / Casualty Pharmacy', type:'Secondary Unit', parent:'CENTRAL_PHARM',
      active:true, order:15, aliases:['2205PR','EMERGENCY','CASUALTY'] },
    { code:'ICU_PHARM', name:'ICU Pharmacy', type:'Secondary Unit', parent:'CENTRAL_PHARM',
      active:true, order:16, aliases:['ICU'] },

    /* Flexible placeholder — rename this to your actual unit when known */
    { code:'ADDITIONAL_UNIT', name:'Additional Pharmacy / Unit', type:'Secondary Unit', parent:'CENTRAL_PHARM',
      active:true, order:19, aliases:[] },

    /* ── BRANCH UNITS ───────────────────────────────────────────── */
    { code:'CHETPET', name:'Chetpet Branch', type:'Branch Unit', parent:'GROUP',
      active:true, order:30, aliases:['1012PR','CHETPET RETAIL','CHETPET BRANCH'] },
    { code:'KOLATHUR', name:'Kolathur Branch', type:'Branch Unit', parent:'GROUP',
      active:true, order:31, aliases:['4410PR','KOLATHUR RETAIL','KOLATHUR BRANCH'] },
    { code:'GUMMIDIPOONDI', name:'Gummidipoondi Branch', type:'Branch Unit', parent:'GROUP',
      active:true, order:32, aliases:['5521PR','GUMMIDI','GUMMIDIPOONDI BRANCH'] },
    { code:'AMBATTUR', name:'Ambattur Clinic', type:'Branch Unit', parent:'GROUP',
      active:true, order:33, aliases:['6633PR','AMBATTUR CLINIC','AMBATTUR BRANCH'] }
  ]
};
