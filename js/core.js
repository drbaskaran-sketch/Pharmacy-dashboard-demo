/* ════════════════════════════════════════════════════════════════
   CORE DATA LAYER — Version 2
   Normalizes v1 transfer months + v2 inventory months into one
   registry, resolves units via the Unit Master, computes ABC,
   stock status, movement status and reconciliation figures.
   No network calls; everything runs locally in the browser.
   ════════════════════════════════════════════════════════════════ */
window.PharmaCore = (function () {
  'use strict';

  /* ── Number handling (never trust text) ───────────────────────── */
  function num(v) {
    if (typeof v === 'number') return isFinite(v) ? v : 0;
    const n = parseFloat(String(v == null ? '' : v).replace(/[₹,\s]/g, ''));
    return isFinite(n) ? n : 0;
  }
  function numOrNull(v) {
    if (v === null || v === undefined || v === '') return null;
    const n = parseFloat(String(v).replace(/[₹,\s]/g, ''));
    return isFinite(n) ? n : null;
  }
  function has(obj, k) { return obj != null && obj[k] !== undefined && obj[k] !== null && obj[k] !== ''; }
  function bool(v) {
    if (typeof v === 'boolean') return v;
    return ['true','yes','y','1','critical'].includes(String(v || '').trim().toLowerCase());
  }

  /* ── Indian currency formatting ───────────────────────────────── */
  const _inr  = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
  const _inr2 = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fmtNum  = v => _inr.format(Math.round(num(v)));
  const fmtINR  = v => '₹' + _inr.format(Math.round(num(v)));
  const fmtINR2 = v => '₹' + _inr2.format(num(v));
  function inrCompact(v) {
    v = num(v);
    const s = v < 0 ? '-' : ''; v = Math.abs(v);
    if (v >= 1e7) return s + '₹' + (v / 1e7).toFixed(2) + ' Cr';
    if (v >= 1e5) return s + '₹' + (v / 1e5).toFixed(1) + ' L';
    return s + '₹' + _inr.format(Math.round(v));
  }

  /* ── Unit Master ──────────────────────────────────────────────── */
  const UM = window.PHARMA_UNIT_MASTER || { settings: {}, units: [] };
  const SETTINGS = Object.assign({
    qtyTolerance: 0.01, valueTolerance: 100, materialVarianceValue: 5000,
    lowStockFactor: 1.5, excessStockMonths: 6,
    highMovementTurnover: 2, slowMovementTurnover: 0.5
  }, UM.settings || {});

  const UNITS = (UM.units || []).filter(u => u.active !== false)
    .slice().sort((a, b) => (a.order || 0) - (b.order || 0));

  const unitIndex = {};
  UNITS.forEach(u => {
    unitIndex[String(u.code).toUpperCase()] = u;
    unitIndex[String(u.name).toUpperCase()] = u;
    (u.aliases || []).forEach(a => { unitIndex[String(a).toUpperCase()] = u; });
  });

  const _unmappedCache = {};
  function resolveUnit(codeOrName) {
    if (!codeOrName) return null;
    const key = String(codeOrName).trim().toUpperCase();
    if (unitIndex[key]) return unitIndex[key];
    if (!_unmappedCache[key]) {
      _unmappedCache[key] = {
        code: 'UNMAPPED_' + key.replace(/[^A-Z0-9]/g, '_'),
        name: codeOrName + ' — Unmapped Unit (Needs Configuration)',
        type: 'Unmapped', parent: 'GROUP', unmapped: true
      };
    }
    return _unmappedCache[key];
  }
  function unmappedUnits() { return Object.values(_unmappedCache); }

  /* ── Record normalization ─────────────────────────────────────── */
  const QTY_FIELDS = ['openingQty','purchaseQty','transferInQty','transferOutQty',
    'consumptionQty','returnQty','expiryWriteoffQty','adjustmentQty','closingQty'];
  const VAL_FIELDS = ['openingValue','purchaseValue','transferInValue','transferOutValue',
    'consumptionValue','returnValue','expiryWriteoffValue','adjustmentValue','closingValue'];

  function normInventory(raw) {
    const unit = resolveUnit(raw.unitCode || raw.unitName) || resolveUnit('GROUP');
    const r = {
      unitCode: unit.code, unitName: unit.name, unitType: unit.type,
      stockId: String(raw.stockId || '').trim(),
      itemName: String(raw.itemName || '').trim(),
      hsn: String(raw.hsn || '').trim(),
      barcode: raw.barcode ? String(raw.barcode).trim() : null,
      category: raw.category ? String(raw.category).trim() : null,
      primaryUom: raw.primaryUom || null,
      secondaryUom: raw.secondaryUom || null,
      conversionFactor: numOrNull(raw.conversionFactor),
      ucp: numOrNull(raw.ucp),
      criticalItemFlag: has(raw, 'criticalItemFlag') ? bool(raw.criticalItemFlag) : null,
      reorderLevel: numOrNull(raw.reorderLevel),
      expiryDate: raw.expiryDate || null,
      referenceNo: raw.referenceNo || null,
      _p: {}                                  // field-presence flags
    };
    QTY_FIELDS.forEach(f => { r._p[f] = has(raw, f); r[f] = num(raw[f]); });
    VAL_FIELDS.forEach(f => { r._p[f] = has(raw, f); r[f] = num(raw[f]); });

    // derive UCP / values where possible — never invent data otherwise
    if (r.ucp == null && r._p.closingValue && r.closingQty > 0) r.ucp = r.closingValue / r.closingQty;
    if (r.ucp != null) {
      QTY_FIELDS.forEach((qf, i) => {
        const vf = VAL_FIELDS[i];
        if (!r._p[vf] && r._p[qf]) { r[vf] = r[qf] * r.ucp; r._p[vf] = true; }
      });
    }
    return r;
  }

  function normTransfer(raw) {
    const src = resolveUnit(raw.sourceUnitCode || raw.sourceUnitName || 'CENTRAL_PHARM');
    const dst = resolveUnit(raw.destinationUnitCode || raw.destinationUnitName || raw.dest);
    const qty = num(raw.qty), ucp = num(raw.ucp);
    return {
      sourceUnitCode: src.code, sourceUnitName: src.name, sourceUnitType: src.type,
      destinationUnitCode: dst ? dst.code : '', destinationUnitName: dst ? dst.name : '',
      destinationUnitType: dst ? dst.type : '',
      stockId: String(raw.stockId || '').trim(),
      itemName: String(raw.itemName || '').trim(),
      hsn: String(raw.hsn || '').trim(),
      qty, ucp, value: has(raw, 'value') ? num(raw.value) : qty * ucp,
      referenceNo: raw.referenceNo || null, date: raw.date || null
    };
  }

  /* ── ABC (Pareto) classification ──────────────────────────────── */
  function classifyABC(rows, valueKey) {
    const total = rows.reduce((s, r) => s + num(r[valueKey]), 0);
    if (total <= 0) { rows.forEach(r => r.tier = 'C'); return; }
    const sorted = rows.slice().sort((a, b) => num(b[valueKey]) - num(a[valueKey]));
    let cum = 0;
    sorted.forEach(r => {
      cum += num(r[valueKey]);
      r.tier = cum <= total * 0.70 ? 'A' : cum <= total * 0.90 ? 'B' : 'C';
    });
  }

  /* ── Stock & movement status ──────────────────────────────────── */
  function stockStatus(r) {
    if (r.closingQty <= 0) return 'Zero Stock';
    if (r.reorderLevel == null) {
      if (r.consumptionQty > 0 && r.closingQty > r.consumptionQty * SETTINGS.excessStockMonths) return 'Excess Stock';
      return 'Not Configured';
    }
    if (r.closingQty <= r.reorderLevel) return 'Reorder Required';
    if (r.closingQty <= r.reorderLevel * SETTINGS.lowStockFactor) return 'Low Stock';
    if (r.consumptionQty > 0 && r.closingQty > r.consumptionQty * SETTINGS.excessStockMonths) return 'Excess Stock';
    return 'Healthy';
  }
  function movementStatus(r) {
    const outQty = r.consumptionQty + r.transferOutQty;
    if (outQty <= 0 && r.openingQty <= 0 && (r.purchaseQty > 0 || r.transferInQty > 0)) return 'New Item';
    if (outQty <= 0) return 'Non-Moving';
    const outVal = r.consumptionValue + r.transferOutValue;
    const base = Math.max(r.closingValue, 1);
    const t = outVal / base;
    if (t >= SETTINGS.highMovementTurnover) return 'High Movement';
    if (t < SETTINGS.slowMovementTurnover) return 'Slow Moving';
    return 'Normal Movement';
  }

  /* ── Reconciliation math ──────────────────────────────────────── */
  function expectedClosingQty(r) {
    return r.openingQty + r.purchaseQty + r.transferInQty - r.transferOutQty
         - r.consumptionQty + r.returnQty - r.expiryWriteoffQty + r.adjustmentQty;
  }
  function expectedClosingValue(r) {
    return r.openingValue + r.purchaseValue + r.transferInValue - r.transferOutValue
         - r.consumptionValue + r.returnValue - r.expiryWriteoffValue + r.adjustmentValue;
  }
  function reconStatus(qtyVar, valVar, comparable) {
    if (!comparable) return 'Missing Data';
    const aq = Math.abs(qtyVar), av = Math.abs(valVar);
    if (aq <= SETTINGS.qtyTolerance && av <= SETTINGS.valueTolerance) return 'Matched';
    if (av >= SETTINGS.materialVarianceValue) return 'Material Variance';
    return 'Minor Variance';
  }

  /* ── Month registry (v1 + v2 merged) ──────────────────────────── */
  let _months = null;
  function blankMonth(id) {
    return { id, label: id, isDemo: false, skuMaster: null, inventory: [], transfers: [], hasInventory: false };
  }
  function buildMonths() {
    const map = {};
    (window.PHARMA_MONTHS || []).forEach(m => {
      const e = map[m.id] = map[m.id] || blankMonth(m.id);
      e.label = m.label || e.label;
      e.skuMaster = m.skuMaster || e.skuMaster;
      (m.rows || []).forEach(r => e.transfers.push(normTransfer(r)));
    });
    Object.keys(window.PHARMACY_MONTH_DATA || {}).forEach(id => {
      const d = window.PHARMACY_MONTH_DATA[id];
      const e = map[id] = map[id] || blankMonth(id);
      e.label = d.monthLabel || e.label;
      if (d.isDemo) e.isDemo = true;
      (d.inventoryRecords || []).forEach(r => e.inventory.push(normInventory(r)));
      (d.transferRecords || []).forEach(r => e.transfers.push(normTransfer(r)));
    });
    (window.PHARMA_DEMO_MONTHS || []).forEach(id => { if (map[id]) map[id].isDemo = true; });

    const arr = Object.keys(map).map(k => map[k]).sort((a, b) => a.id.localeCompare(b.id));
    arr.forEach(m => {
      m.hasInventory = m.inventory.length > 0;
      classifyABC(m.transfers, 'value');          // transfer module ABC = transfer value
      classifyABC(m.inventory, 'closingValue');   // inventory modules ABC = closing value
      m.inventory.forEach(r => {
        r.stockStatus = stockStatus(r);
        r.movementStatus = movementStatus(r);
        r.expClosingQty = expectedClosingQty(r);
        r.expClosingValue = expectedClosingValue(r);
        const comparable = r._p.closingQty && r._p.openingQty;
        r.reconStatus = reconStatus(r.expClosingQty - r.closingQty, r.expClosingValue - r.closingValue, comparable);
      });
    });
    return arr;
  }
  function months() { if (!_months) _months = buildMonths(); return _months; }
  function monthById(id) { return months().find(m => m.id === id) || null; }
  function prevMonth(id) {
    const arr = months(); const i = arr.findIndex(m => m.id === id);
    return i > 0 ? arr[i - 1] : null;
  }

  /* ── Aggregation & filtering ──────────────────────────────────── */
  function aggregate(rows) {
    const t = {};
    QTY_FIELDS.concat(VAL_FIELDS).forEach(f => { t[f] = 0; });
    rows.forEach(r => { QTY_FIELDS.concat(VAL_FIELDS).forEach(f => { t[f] += num(r[f]); }); });
    t.skuCount = new Set(rows.map(r => r.stockId)).size;
    return t;
  }

  function matchesSearch(r, q) {
    if (!q) return true;
    q = q.toLowerCase();
    return (r.itemName || '').toLowerCase().includes(q)
        || (r.stockId || '').toLowerCase().includes(q)
        || (r.hsn || '').toLowerCase().includes(q)
        || (r.barcode || '').toLowerCase().includes(q);
  }

  function filterInventory(rows, F) {
    return rows.filter(r => {
      if (F.level && F.level !== 'ALL' && r.unitType !== F.level) return false;
      if (F.unitType && F.unitType !== 'ALL' && r.unitType !== F.unitType) return false;
      if (F.unit && F.unit !== 'ALL' && r.unitCode !== F.unit) return false;
      if (F.abc && F.abc !== 'ALL' && r.tier !== F.abc) return false;
      if (F.critical === 'CRITICAL' && r.criticalItemFlag !== true) return false;
      if (F.movement && F.movement !== 'ALL' && r.movementStatus !== F.movement) return false;
      if (!matchesSearch(r, F.search)) return false;
      return true;
    });
  }

  function filterTransfers(rows, F) {
    return rows.filter(r => {
      const unitHit = c => (F.unit && F.unit !== 'ALL') ? (r.sourceUnitCode === F.unit || r.destinationUnitCode === F.unit) : true;
      if (!unitHit()) return false;
      if (F.level && F.level !== 'ALL' && r.sourceUnitType !== F.level && r.destinationUnitType !== F.level) return false;
      if (F.unitType && F.unitType !== 'ALL' && r.sourceUnitType !== F.unitType && r.destinationUnitType !== F.unitType) return false;
      if (F.abc && F.abc !== 'ALL' && r.tier !== F.abc) return false;
      if (!matchesSearch(r, F.search)) return false;
      return true;
    });
  }

  /* ── UOM display: "18 Boxes + 4 Strips" ───────────────────────── */
  function formatQtyWithUom(qty, r) {
    qty = num(qty);
    if (!r || !r.primaryUom) return fmtNum(qty);
    if (!r.secondaryUom || !r.conversionFactor || r.conversionFactor <= 1) {
      return fmtNum(qty) + ' ' + r.primaryUom;
    }
    const whole = Math.floor(qty), frac = qty - whole;
    if (frac < 1e-9) return fmtNum(whole) + ' ' + r.primaryUom;
    const sub = Math.round(frac * r.conversionFactor);
    return fmtNum(whole) + ' ' + r.primaryUom + ' + ' + sub + ' ' + r.secondaryUom;
  }

  /* ── CSV export (offline, Blob download) ──────────────────────── */
  function exportCSV(filename, columns, rows) {
    const esc = v => {
      v = v == null ? '' : String(v);
      return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
    };
    const lines = [columns.map(c => esc(c[0])).join(',')];
    rows.forEach(r => {
      lines.push(columns.map(c => esc(typeof c[1] === 'function' ? c[1](r) : r[c[1]])).join(','));
    });
    const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return {
    num, numOrNull, fmtNum, fmtINR, fmtINR2, inrCompact,
    SETTINGS, UNITS, resolveUnit, unmappedUnits,
    months, monthById, prevMonth,
    aggregate, filterInventory, filterTransfers,
    classifyABC, formatQtyWithUom, exportCSV,
    QTY_FIELDS, VAL_FIELDS
  };
})();
