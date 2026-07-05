/* ════════════════════════════════════════════════════════════════
   APP LAYER — Version 2
   Navigation, global filters and the nine dashboard modules.
   Renders entirely from PharmaCore's normalized month registry.
   ════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  const C = window.PharmaCore;
  const el = id => document.getElementById(id);
  const NA = '<span class="text-slate-400">Not Available</span>';

  /* ── Global filter state ──────────────────────────────────────── */
  const F = { month: null, level: 'ALL', unitType: 'ALL', unit: 'ALL',
              search: '', abc: 'ALL', critical: 'ALL', movement: 'ALL' };
  let activeModule = 'overview';

  /* ── Chart & table registries (destroy/reuse safely) ──────────── */
  const CHARTS = {};
  function chart(id, cfg) {
    const cv = el(id); if (!cv) return;
    if (CHARTS[id]) { CHARTS[id].destroy(); delete CHARTS[id]; }
    CHARTS[id] = new Chart(cv, cfg);
  }
  const TABLES = {};
  function ensureDT(id, cfg) {
    if (!TABLES[id]) TABLES[id] = $('#' + id).DataTable(cfg);
    return TABLES[id];
  }
  function setDT(id, rows) { if (TABLES[id]) TABLES[id].clear().rows.add(rows).draw(); }

  /* ── Small HTML helpers ───────────────────────────────────────── */
  function kpiCard(label, value, sub, trendHtml, tip, accent) {
    return `<div class="kpi-card bg-white rounded-xl p-4 border-l-4 ${accent || 'border-hub'} shadow-sm">
      <p class="text-[10px] font-bold uppercase tracking-wider text-slate-500">${label}
        ${tip ? `<span class="info-dot" title="${tip}">i</span>` : ''}</p>
      <p class="text-xl font-extrabold mt-1.5 break-words">${value}</p>
      ${sub ? `<p class="text-[11px] text-slate-500 mt-0.5">${sub}</p>` : ''}
      ${trendHtml ? `<p class="text-[11px] font-semibold mt-1">${trendHtml}</p>` : ''}
    </div>`;
  }
  function trendHtml(cur, prev, invertGood) {
    if (prev == null || !isFinite(prev) || prev === 0) return '<span class="text-slate-400">No prior month</span>';
    const d = (cur - prev) / Math.abs(prev) * 100;
    const up = d >= 0;
    const good = invertGood ? !up : up;
    return `<span class="${good ? 'text-emerald-600' : 'text-red-600'}">${up ? '▲' : '▼'} ${Math.abs(d).toFixed(1)}% vs prior month</span>`;
  }
  const BADGE_STYLES = {
    'Critical':'bg-red-100 text-red-700 border-red-300', 'Attention Needed':'bg-amber-100 text-amber-700 border-amber-300',
    'Monitor':'bg-blue-100 text-blue-700 border-blue-300', 'Healthy':'bg-emerald-100 text-emerald-700 border-emerald-300',
    'Low Stock':'bg-amber-100 text-amber-700 border-amber-300', 'Zero Stock':'bg-red-100 text-red-700 border-red-300',
    'Excess Stock':'bg-purple-100 text-purple-700 border-purple-300', 'Reorder Required':'bg-red-100 text-red-700 border-red-300',
    'Not Configured':'bg-slate-100 text-slate-500 border-slate-300',
    'High Movement':'bg-emerald-100 text-emerald-700 border-emerald-300', 'Normal Movement':'bg-blue-100 text-blue-700 border-blue-300',
    'Slow Moving':'bg-amber-100 text-amber-700 border-amber-300', 'Non-Moving':'bg-red-100 text-red-700 border-red-300',
    'New Item':'bg-sky-100 text-sky-700 border-sky-300',
    'Matched':'bg-emerald-100 text-emerald-700 border-emerald-300', 'Minor Variance':'bg-amber-100 text-amber-700 border-amber-300',
    'Material Variance':'bg-red-100 text-red-700 border-red-300', 'Missing Data':'bg-slate-100 text-slate-500 border-slate-300',
    'Not Comparable':'bg-slate-100 text-slate-500 border-slate-300'
  };
  function badge(s) {
    return `<span class="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold border ${BADGE_STYLES[s] || 'bg-slate-100 text-slate-600 border-slate-300'}">${s}</span>`;
  }
  function tierBadge(t) { return `<span class="badge badge-${t}">TIER ${t}</span>`; }
  function noticeBox(msg) {
    return `<div class="rounded-lg bg-blue-50 border border-blue-200 text-blue-800 text-sm px-4 py-3">${msg}</div>`;
  }
  const MSG_NO_INV = 'Inventory-position data is not loaded for this month — only transfer analysis is available. ' +
    'Generate an inventory month file with data_builder.html (Mode B: Inventory Position &amp; Movement) to enable this view.';

  /* ── Data context for current filters ─────────────────────────── */
  function ctx() {
    const m = C.monthById(F.month);
    const prev = m ? C.prevMonth(m.id) : null;
    const inv = m ? C.filterInventory(m.inventory, F) : [];
    const trf = m ? C.filterTransfers(m.transfers, F) : [];
    return { m, prev, inv, trf, agg: C.aggregate(inv),
             prevInv: prev ? C.filterInventory(prev.inventory, F) : [],
             prevAgg: prev ? C.aggregate(C.filterInventory(prev.inventory, F)) : null };
  }
  function groupSum(rows, keyFn, valFn) {
    const map = {};
    rows.forEach(r => {
      const k = keyFn(r);
      if (!map[k]) map[k] = { key: k, label: k, value: 0, ref: r };
      map[k].value += C.num(valFn(r));
    });
    return Object.values(map).sort((a, b) => b.value - a.value);
  }
  const HBAR_OPTS = title => ({
    indexAxis: 'y', responsive: true, maintainAspectRatio: false,
    plugins: { legend: { display: false }, title: title ? { display: true, text: title, font: { size: 12 } } : { display: false },
      tooltip: { callbacks: { label: c => ' ' + C.fmtINR(c.parsed.x) } } },
    scales: { x: { ticks: { callback: v => C.inrCompact(v), font: { size: 10 } }, grid: { color: '#f1f5f9' } },
              y: { ticks: { font: { size: 10 } }, grid: { display: false } } }
  });
  function hbar(id, items, color) {
    chart(id, { type: 'bar',
      data: { labels: items.map(i => i.label), datasets: [{ data: items.map(i => Math.round(i.value)),
        backgroundColor: items.map((_, i) => i === 0 ? '#1d4ed8' : (color || '#60a5fa')), borderRadius: 5, barPercentage: .7 }] },
      options: HBAR_OPTS() });
  }

  /* ════════════════════════════════════════════════════════════════
     MODULE 1 — EXECUTIVE OVERVIEW
  ════════════════════════════════════════════════════════════════ */
  function renderOverview() {
    const { m, prev, inv, trf, agg, prevAgg } = ctx();
    const K = el('ovKpis'); const chartsWrap = el('ovCharts');
    if (!m) return;

    if (!m.hasInventory) {
      const tv = trf.reduce((s, r) => s + r.value, 0);
      const ta = trf.filter(r => r.tier === 'A').reduce((s, r) => s + r.value, 0);
      K.innerHTML =
        kpiCard('Total Transfer Value', C.fmtINR(tv), C.inrCompact(tv) + ' · ' + m.label, '', 'Value of outbound transfers in this month', 'border-hub') +
        kpiCard('Transfer Lines', C.fmtNum(trf.length), 'Item–destination lines', '', '', 'border-steel') +
        kpiCard('Tier A Transfer Value', C.fmtINR(ta), 'Top 70% of transfer capital', '', 'ABC computed on transfer value', 'border-tierA');
      el('ovNotice').innerHTML = noticeBox(MSG_NO_INV);
      chartsWrap.classList.add('hidden');
      return;
    }
    el('ovNotice').innerHTML = '';
    chartsWrap.classList.remove('hidden');

    const inward = agg.purchaseValue + agg.transferInValue;
    const tierAVal = inv.filter(r => r.tier === 'A').reduce((s, r) => s + r.closingValue, 0);
    const hasCrit = inv.some(r => r.criticalItemFlag !== null);
    const hasReorder = inv.some(r => r.reorderLevel != null);
    const critLow = (hasCrit && hasReorder)
      ? inv.filter(r => r.criticalItemFlag && ['Low Stock','Zero Stock','Reorder Required'].includes(r.stockStatus)).length : null;
    const nonMoving = inv.filter(r => r.movementStatus === 'Non-Moving').reduce((s, r) => s + r.closingValue, 0);

    // opening vs previous closing mismatch (same filters applied to both months)
    let mismatch = null;
    if (prev && prev.hasInventory && prevAgg) mismatch = agg.openingValue - prevAgg.closingValue;

    const p = prevAgg && prev && prev.hasInventory ? prevAgg : null;
    K.innerHTML =
      kpiCard('Opening Inventory Value', C.fmtINR(agg.openingValue), C.inrCompact(agg.openingValue),
        trendHtml(agg.openingValue, p && p.openingValue), 'Inventory value at the start of the month', 'border-steel') +
      kpiCard('Purchase / Inward Value', C.fmtINR(agg.purchaseValue), C.inrCompact(agg.purchaseValue),
        trendHtml(agg.purchaseValue, p && p.purchaseValue), 'Goods received from suppliers (GRN) during the month', 'border-hub') +
      kpiCard('Transfer In Value', C.fmtINR(agg.transferInValue), C.inrCompact(agg.transferInValue),
        trendHtml(agg.transferInValue, p && p.transferInValue), 'Stock received from other units', 'border-hub') +
      kpiCard('Transfer Out Value', C.fmtINR(agg.transferOutValue), C.inrCompact(agg.transferOutValue),
        trendHtml(agg.transferOutValue, p && p.transferOutValue), 'Stock sent to other units', 'border-amber-500') +
      kpiCard('Consumption / Sales / Issue Value', C.fmtINR(agg.consumptionValue), C.inrCompact(agg.consumptionValue),
        trendHtml(agg.consumptionValue, p && p.consumptionValue), 'Stock consumed, sold or issued to departments', 'border-amber-500') +
      kpiCard('Closing Inventory Value', C.fmtINR(agg.closingValue), C.inrCompact(agg.closingValue),
        trendHtml(agg.closingValue, p && p.closingValue), 'Inventory value at the end of the month', 'border-hub') +
      kpiCard('Tier A Inventory Value', C.fmtINR(tierAVal), (agg.closingValue ? (tierAVal / agg.closingValue * 100).toFixed(0) : 0) + '% of closing inventory',
        '', 'Items holding the top 70% of closing inventory capital', 'border-tierA') +
      kpiCard('Critical Low Stock Items', critLow == null ? NA : C.fmtNum(critLow),
        critLow == null ? 'Needs Critical Flag + Reorder Level in data' : 'Critical items at/below low-stock level',
        '', 'Critical medicines that are low, zero or below reorder level', 'border-tierA') +
      kpiCard('Non-Moving Stock Value', C.fmtINR(nonMoving), 'No consumption or transfer-out this month',
        trendHtml(nonMoving, null, true), 'Closing value of items with zero outward movement', 'border-purple-500') +
      kpiCard('Opening vs Prior Closing Mismatch', mismatch == null ? NA : C.fmtINR(Math.abs(mismatch)),
        mismatch == null ? 'Needs inventory data in prior month' :
          (Math.abs(mismatch) <= C.SETTINGS.valueTolerance ? 'Reconciled ✓' : 'See Data Quality module'),
        '', 'Difference between this month\'s opening and last month\'s closing inventory value',
        mismatch != null && Math.abs(mismatch) > C.SETTINGS.valueTolerance ? 'border-tierA' : 'border-tierC');

    /* A. Inventory Flow Waterfall */
    const adjNet = agg.returnValue - agg.expiryWriteoffValue + agg.adjustmentValue;
    const steps = [
      ['Opening', agg.openingValue], ['+ Purchase / Inward', agg.purchaseValue],
      ['+ Transfer In', agg.transferInValue], ['− Transfer Out', -agg.transferOutValue],
      ['− Consumption / Issues', -agg.consumptionValue], ['± Adjustments', adjNet]
    ];
    let run = 0; const wf = [];
    steps.forEach(([lbl, v]) => { wf.push({ lbl, range: [run, run + v], v }); run += v; });
    wf.push({ lbl: 'Closing (computed)', range: [0, run], v: run });
    chart('chWaterfall', { type: 'bar',
      data: { labels: wf.map(w => w.lbl), datasets: [{
        data: wf.map(w => w.range),
        backgroundColor: wf.map((w, i) => i === 0 ? '#64748b' : i === wf.length - 1 ? '#1d4ed8' : (w.v >= 0 ? '#059669' : '#dc2626')),
        borderRadius: 4, barPercentage: .7 }] },
      options: { responsive: true, maintainAspectRatio: false,
        plugins: { legend: { display: false },
          tooltip: { callbacks: { label: c => ' ' + C.fmtINR(wf[c.dataIndex].v) } } },
        scales: { y: { ticks: { callback: v => C.inrCompact(v), font: { size: 10 } }, grid: { color: '#f1f5f9' } },
                  x: { ticks: { font: { size: 9 }, maxRotation: 30 }, grid: { display: false } } } } });
    const rep = agg.closingValue;
    el('wfNote').innerHTML = Math.abs(run - rep) <= C.SETTINGS.valueTolerance
      ? `<span class="text-emerald-700">✔ Computed closing matches reported closing (${C.fmtINR(rep)})</span>`
      : `<span class="text-amber-700">⚠ Reported closing is ${C.fmtINR(rep)} — variance ${C.fmtINR(run - rep)} vs formula. See Data Quality module.</span>`;

    /* B. Closing value by unit */
    hbar('chClosingByUnit', groupSum(inv, r => r.unitName, r => r.closingValue).slice(0, 15));

    /* C. Top 20 high-value closing items */
    hbar('chTopItems', groupSum(inv, r => r.itemName, r => r.closingValue).slice(0, 20), '#93c5fd');

    /* D. ABC composition */
    const tiers = { A: { v: 0, n: 0 }, B: { v: 0, n: 0 }, C: { v: 0, n: 0 } };
    inv.forEach(r => { tiers[r.tier].v += r.closingValue; tiers[r.tier].n++; });
    chart('chABC', { type: 'doughnut',
      data: { labels: ['Tier A — Critical Capital', 'Tier B — Moderate', 'Tier C — Routine'],
        datasets: [{ data: [tiers.A.v, tiers.B.v, tiers.C.v], backgroundColor: ['#dc2626', '#d97706', '#059669'],
          borderColor: '#fff', borderWidth: 3 }] },
      options: { responsive: true, maintainAspectRatio: false, cutout: '60%',
        plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 10 } } },
          tooltip: { callbacks: { label: c => ' ' + C.inrCompact(c.parsed) } } } } });
    el('abcCounts').innerHTML = ['A','B','C'].map(t =>
      `<div class="text-center"><span class="badge badge-${t}">TIER ${t}</span>
       <p class="text-[11px] mt-1 text-slate-600">${tiers[t].n} lines · ${C.inrCompact(tiers[t].v)}</p></div>`).join('');

    /* E. Month-on-month trend (all inventory months, same filters) */
    const invMonths = C.months().filter(mm => mm.hasInventory);
    const lbls = invMonths.map(mm => mm.label);
    const series = key => invMonths.map(mm => Math.round(C.aggregate(C.filterInventory(mm.inventory, F))[key]));
    const inwardSeries = invMonths.map(mm => { const a = C.aggregate(C.filterInventory(mm.inventory, F)); return Math.round(a.purchaseValue + a.transferInValue); });
    chart('chTrend', { type: 'line',
      data: { labels: lbls, datasets: [
        { label: 'Opening Value', data: series('openingValue'), borderColor: '#64748b', backgroundColor: '#64748b', tension: .3 },
        { label: 'Inward Value', data: inwardSeries, borderColor: '#059669', backgroundColor: '#059669', tension: .3 },
        { label: 'Consumption Value', data: series('consumptionValue'), borderColor: '#d97706', backgroundColor: '#d97706', tension: .3 },
        { label: 'Closing Value', data: series('closingValue'), borderColor: '#1d4ed8', backgroundColor: '#1d4ed8', tension: .3 }] },
      options: { responsive: true, maintainAspectRatio: false,
        plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 10 } } },
          tooltip: { callbacks: { label: c => ' ' + c.dataset.label + ': ' + C.fmtINR(c.parsed.y) } } },
        scales: { y: { ticks: { callback: v => C.inrCompact(v), font: { size: 10 } } }, x: { ticks: { font: { size: 10 } } } } } });
    el('trendNote').innerHTML = invMonths.length < 3
      ? `<span class="text-slate-500">Trend shows ${invMonths.length} month(s) — it strengthens automatically as more monthly files are added.</span>` : '';
  }

  /* ════════════════════════════════════════════════════════════════
     MODULE 2 — INVENTORY POSITION
  ════════════════════════════════════════════════════════════════ */
  let posRows = [];
  function renderPosition() {
    const { m, inv, agg } = ctx();
    if (!m) return;
    if (!m.hasInventory) { el('posNotice').innerHTML = noticeBox(MSG_NO_INV); el('posBody').classList.add('hidden'); return; }
    el('posNotice').innerHTML = ''; el('posBody').classList.remove('hidden');

    const tierACount = inv.filter(r => r.tier === 'A').length;
    const critLow = inv.filter(r => r.criticalItemFlag && ['Low Stock','Reorder Required'].includes(r.stockStatus)).length;
    const critZero = inv.filter(r => r.criticalItemFlag && r.stockStatus === 'Zero Stock').length;
    const nonMoving = inv.filter(r => r.movementStatus === 'Non-Moving').length;

    el('posKpis').innerHTML =
      kpiCard('Opening', `${C.fmtNum(agg.openingQty)} qty`, C.fmtINR(agg.openingValue), '', 'Opening quantity and value', 'border-steel') +
      kpiCard('Purchase / Inward', `${C.fmtNum(agg.purchaseQty)} qty`, C.fmtINR(agg.purchaseValue), '', '', 'border-hub') +
      kpiCard('Transfer In', `${C.fmtNum(agg.transferInQty)} qty`, C.fmtINR(agg.transferInValue), '', '', 'border-hub') +
      kpiCard('Transfer Out', `${C.fmtNum(agg.transferOutQty)} qty`, C.fmtINR(agg.transferOutValue), '', '', 'border-amber-500') +
      kpiCard('Consumption / Issues', `${C.fmtNum(agg.consumptionQty)} qty`, C.fmtINR(agg.consumptionValue), '', '', 'border-amber-500') +
      kpiCard('Adjust / Expiry / Return', `${C.fmtNum(agg.returnQty - agg.expiryWriteoffQty + agg.adjustmentQty)} qty (net)`,
        C.fmtINR(agg.returnValue - agg.expiryWriteoffValue + agg.adjustmentValue) + ' (net)', '', 'Returns + adjustments − expiry/write-off', 'border-purple-500') +
      kpiCard('Closing', `${C.fmtNum(agg.closingQty)} qty`, C.fmtINR(agg.closingValue), '', '', 'border-hub') +
      kpiCard('Active SKUs', C.fmtNum(agg.skuCount),
        `${tierACount} Tier-A lines · ${critLow} critical low · ${critZero} critical zero · ${nonMoving} non-moving`, '', '', 'border-tierC');

    posRows = inv.map(r => ({
      stockId: r.stockId, itemName: r.itemName, hsn: r.hsn, category: r.category || '—',
      unitName: r.unitName, unitType: r.unitType,
      puom: r.primaryUom || '—', suom: r.secondaryUom || '—', conv: r.conversionFactor || '—',
      openQ: r.openingQty, purQ: r.purchaseQty, tinQ: r.transferInQty, toutQ: r.transferOutQty,
      consQ: r.consumptionQty, adjQ: r.returnQty - r.expiryWriteoffQty + r.adjustmentQty,
      closQ: r.closingQty, closQDisp: C.formatQtyWithUom(r.closingQty, r),
      ucp: r.ucp == null ? null : +r.ucp.toFixed(2),
      openV: Math.round(r.openingValue), inwV: Math.round(r.purchaseValue + r.transferInValue),
      consV: Math.round(r.consumptionValue), closV: Math.round(r.closingValue),
      tier: r.tier, crit: r.criticalItemFlag === null ? '—' : (r.criticalItemFlag ? 'YES' : 'No'),
      reorder: r.reorderLevel == null ? '—' : r.reorderLevel,
      stockStatus: r.stockStatus, moveStatus: r.movementStatus
    }));

    ensureDT('dtPos', {
      data: [], pageLength: 15, lengthMenu: [15, 25, 50, 100], scrollX: true, order: [[20, 'desc']],
      columns: [
        { data: 'stockId', render: d => `<span class="font-mono text-[11px]">${d}</span>` },
        { data: 'itemName', render: d => `<span class="font-medium">${d}</span>` },
        { data: 'hsn' }, { data: 'category' }, { data: 'unitName' }, { data: 'unitType' },
        { data: 'puom' }, { data: 'suom' }, { data: 'conv' },
        { data: 'openQ', className: 'text-right' }, { data: 'purQ', className: 'text-right' },
        { data: 'tinQ', className: 'text-right' }, { data: 'toutQ', className: 'text-right' },
        { data: 'consQ', className: 'text-right' }, { data: 'adjQ', className: 'text-right' },
        { data: 'closQ', className: 'text-right font-semibold', render: (d, t, row) => t === 'display' ? row.closQDisp : d },
        { data: 'ucp', className: 'text-right', render: (d, t) => t === 'display' ? (d == null ? '—' : C.fmtINR2(d)) : d },
        { data: 'openV', className: 'text-right', render: (d, t) => t === 'display' ? C.fmtINR(d) : d },
        { data: 'inwV', className: 'text-right', render: (d, t) => t === 'display' ? C.fmtINR(d) : d },
        { data: 'consV', className: 'text-right', render: (d, t) => t === 'display' ? C.fmtINR(d) : d },
        { data: 'closV', className: 'text-right font-semibold', render: (d, t) => t === 'display' ? C.fmtINR(d) : d },
        { data: 'tier', className: 'text-center', render: (d, t) => t === 'display' ? tierBadge(d) : d },
        { data: 'crit', className: 'text-center', render: (d, t) => t === 'display' && d === 'YES' ? '<span class="text-red-600 font-bold">YES</span>' : d },
        { data: 'reorder', className: 'text-right' },
        { data: 'stockStatus', render: (d, t) => t === 'display' ? badge(d) : d },
        { data: 'moveStatus', render: (d, t) => t === 'display' ? badge(d) : d }
      ]
    });
    setDT('dtPos', posRows);
  }
  function exportPosition() {
    const { m } = ctx();
    C.exportCSV(`inventory_position_${m ? m.id : 'month'}.csv`, [
      ['StockID','stockId'],['ItemName','itemName'],['HSN','hsn'],['Category','category'],
      ['UnitName','unitName'],['UnitType','unitType'],['PrimaryUOM','puom'],['SecondaryUOM','suom'],['ConversionFactor','conv'],
      ['OpeningQty','openQ'],['PurchaseQty','purQ'],['TransferInQty','tinQ'],['TransferOutQty','toutQ'],
      ['ConsumptionQty','consQ'],['NetAdjustmentQty','adjQ'],['ClosingQty','closQ'],['UCP','ucp'],
      ['OpeningValue','openV'],['InwardValue','inwV'],['ConsumptionValue','consV'],['ClosingValue','closV'],
      ['ABCTier','tier'],['CriticalItem','crit'],['ReorderLevel','reorder'],['StockStatus','stockStatus'],['MovementStatus','moveStatus']
    ], posRows);
  }

  /* ════════════════════════════════════════════════════════════════
     MODULE 3 — INVENTORY MOVEMENT
  ════════════════════════════════════════════════════════════════ */
  function renderMovement() {
    const { m, inv, agg } = ctx();
    if (!m) return;
    if (!m.hasInventory) { el('mvNotice').innerHTML = noticeBox(MSG_NO_INV); el('mvBody').classList.add('hidden'); return; }
    el('mvNotice').innerHTML = ''; el('mvBody').classList.remove('hidden');

    el('mvCards').innerHTML = [
      ['Opening', agg.openingValue, 'border-steel'], ['Purchase / Inward', agg.purchaseValue, 'border-hub'],
      ['Transfer In', agg.transferInValue, 'border-hub'], ['Transfer Out', agg.transferOutValue, 'border-amber-500'],
      ['Consumption / Issues', agg.consumptionValue, 'border-amber-500'], ['Returns', agg.returnValue, 'border-purple-500'],
      ['Expiry / Write-off', agg.expiryWriteoffValue, 'border-tierA'], ['Adjustments', agg.adjustmentValue, 'border-purple-500'],
      ['Closing', agg.closingValue, 'border-hub']
    ].map(([l, v, a]) => kpiCard(l, C.inrCompact(v), C.fmtINR(v), '', '', a)).join('');

    /* 1. Monthly movement trend */
    const invMonths = C.months().filter(mm => mm.hasInventory);
    const aggs = invMonths.map(mm => C.aggregate(C.filterInventory(mm.inventory, F)));
    chart('chMvTrend', { type: 'bar',
      data: { labels: invMonths.map(mm => mm.label), datasets: [
        { label: 'Inward (Purchase + Transfer In)', data: aggs.map(a => Math.round(a.purchaseValue + a.transferInValue)), backgroundColor: '#059669', borderRadius: 4 },
        { label: 'Outward (Consumption + Transfer Out)', data: aggs.map(a => Math.round(a.consumptionValue + a.transferOutValue)), backgroundColor: '#dc2626', borderRadius: 4 },
        { label: 'Closing Value', type: 'line', data: aggs.map(a => Math.round(a.closingValue)), borderColor: '#1d4ed8', backgroundColor: '#1d4ed8', tension: .3 }] },
      options: { responsive: true, maintainAspectRatio: false,
        plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 10 } } },
          tooltip: { callbacks: { label: c => ' ' + c.dataset.label + ': ' + C.fmtINR(c.parsed.y) } } },
        scales: { y: { ticks: { callback: v => C.inrCompact(v), font: { size: 10 } } } } } });

    /* 2. Inward vs outward by unit */
    const units = groupSum(inv, r => r.unitName, r => r.closingValue).map(u => u.label);
    const byUnit = key2 => units.map(u => Math.round(inv.filter(r => r.unitName === u).reduce((s, r) => s + key2(r), 0)));
    chart('chMvInOut', { type: 'bar',
      data: { labels: units, datasets: [
        { label: 'Inward', data: byUnit(r => r.purchaseValue + r.transferInValue), backgroundColor: '#059669', borderRadius: 4 },
        { label: 'Outward', data: byUnit(r => r.consumptionValue + r.transferOutValue), backgroundColor: '#dc2626', borderRadius: 4 }] },
      options: { indexAxis: 'y', responsive: true, maintainAspectRatio: false,
        plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 10 } } },
          tooltip: { callbacks: { label: c => ' ' + c.dataset.label + ': ' + C.fmtINR(c.parsed.x) } } },
        scales: { x: { ticks: { callback: v => C.inrCompact(v), font: { size: 10 } } }, y: { ticks: { font: { size: 10 } } } } } });

    /* 3-5. Top-20 charts */
    hbar('chMvConsumed', groupSum(inv.filter(r => r.consumptionValue > 0), r => r.itemName, r => r.consumptionValue).slice(0, 20), '#f59e0b');
    hbar('chMvTransferOut', groupSum(inv.filter(r => r.transferOutValue > 0), r => r.itemName, r => r.transferOutValue).slice(0, 20), '#fb7185');
    hbar('chMvPurchase', groupSum(inv.filter(r => r.purchaseValue > 0), r => r.itemName, r => r.purchaseValue).slice(0, 20), '#34d399');

    /* 6. Slow / non-moving value by unit */
    const slow = inv.filter(r => ['Slow Moving', 'Non-Moving'].includes(r.movementStatus));
    hbar('chMvSlowUnit', groupSum(slow, r => r.unitName, r => r.closingValue).slice(0, 15), '#a78bfa');

    /* 7. Heat map: unit × movement type */
    const types = [['Purchase', r => r.purchaseValue], ['Transfer In', r => r.transferInValue],
      ['Transfer Out', r => r.transferOutValue], ['Consumption', r => r.consumptionValue],
      ['Returns', r => r.returnValue], ['Expiry/W-off', r => r.expiryWriteoffValue], ['Adjustment', r => r.adjustmentValue]];
    let max = 1;
    const grid = units.map(u => types.map(([_, fn]) => {
      const v = inv.filter(r => r.unitName === u).reduce((s, r) => s + fn(r), 0);
      max = Math.max(max, Math.abs(v)); return v;
    }));
    el('mvHeat').innerHTML = `<table class="w-full text-[11px] border-collapse">
      <thead><tr><th class="text-left p-2 bg-ink text-slate-200 rounded-tl-lg">Unit</th>${types.map(t =>
        `<th class="p-2 bg-ink text-slate-200 text-right">${t[0]}</th>`).join('')}</tr></thead>
      <tbody>${units.map((u, i) => `<tr class="border-b border-slate-100"><td class="p-2 font-semibold">${u}</td>${grid[i].map(v =>
        `<td class="p-2 text-right" style="background:rgba(29,78,216,${(Math.abs(v) / max * 0.55).toFixed(3)});${Math.abs(v)/max>0.35?'color:#fff':''}">${v ? C.inrCompact(v) : '—'}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  }

  /* ════════════════════════════════════════════════════════════════
     MODULE 4 — OUTBOUND TRANSFER ANALYSIS (v1 preserved + enhanced)
  ════════════════════════════════════════════════════════════════ */
  let trfRows = [];
  function renderTransfer() {
    const { m, trf } = ctx();
    if (!m) return;
    if (!trf.length) { el('trfNotice').innerHTML = noticeBox('No transfer records for this month under the current filters.'); }
    else el('trfNotice').innerHTML = '';

    // local source / destination filters
    const srcSel = el('tSource'), dstSel = el('tDest');
    const keepSrc = srcSel.value, keepDst = dstSel.value;
    const srcs = [...new Set(trf.map(r => r.sourceUnitName))].sort();
    const dsts = [...new Set(trf.map(r => r.destinationUnitName))].sort();
    srcSel.innerHTML = '<option value="ALL">All Source Units</option>' + srcs.map(s => `<option>${s}</option>`).join('');
    dstSel.innerHTML = '<option value="ALL">All Destination Units</option>' + dsts.map(s => `<option>${s}</option>`).join('');
    if (srcs.includes(keepSrc)) srcSel.value = keepSrc;
    if (dsts.includes(keepDst)) dstSel.value = keepDst;

    const rows = trf.filter(r =>
      (srcSel.value === 'ALL' || r.sourceUnitName === srcSel.value) &&
      (dstSel.value === 'ALL' || r.destinationUnitName === dstSel.value));
    const total = rows.reduce((s, r) => s + r.value, 0);

    const tiers = { A: 0, B: 0, C: 0 };
    rows.forEach(r => { tiers[r.tier] += r.value; });
    el('trfKpis').innerHTML =
      kpiCard('Total Transfer Value', C.fmtINR(total), C.inrCompact(total) + ' · ' + m.label, '', 'Value of transfers matching current filters', 'border-hub') +
      kpiCard('Transfer Lines', C.fmtNum(rows.length), 'Item–destination lines', '', '', 'border-steel') +
      kpiCard('Tier A Transfer Value', C.fmtINR(tiers.A), total ? (tiers.A / total * 100).toFixed(0) + '% of transfer capital' : '', '', 'ABC computed on transfer value', 'border-tierA') +
      kpiCard('Receiving Units', C.fmtNum(new Set(rows.map(r => r.destinationUnitCode)).size), 'Destinations in scope', '', '', 'border-tierC');

    chart('chTrfABC', { type: 'doughnut',
      data: { labels: ['Tier A', 'Tier B', 'Tier C'], datasets: [{ data: [tiers.A, tiers.B, tiers.C],
        backgroundColor: ['#dc2626', '#d97706', '#059669'], borderColor: '#fff', borderWidth: 3 }] },
      options: { responsive: true, maintainAspectRatio: false, cutout: '60%',
        plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 10 } } },
          tooltip: { callbacks: { label: c => ' ' + C.inrCompact(c.parsed) } } } } });

    hbar('chTrfDest', groupSum(rows, r => r.destinationUnitName, r => r.value).slice(0, 15));
    hbar('chTrfTopItems', groupSum(rows, r => r.itemName, r => r.value).slice(0, 15), '#93c5fd');

    // transfer trend across all months (respecting global filters)
    const all = C.months();
    chart('chTrfTrend', { type: 'bar',
      data: { labels: all.map(mm => mm.label), datasets: [{ label: 'Transfer value',
        data: all.map(mm => Math.round(C.filterTransfers(mm.transfers, F).reduce((s, r) => s + r.value, 0))),
        backgroundColor: all.map(mm => mm.id === m.id ? '#1d4ed8' : '#93c5fd'), borderRadius: 5 }] },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false },
          tooltip: { callbacks: { label: c => ' ' + C.fmtINR(c.parsed.y) } } },
        scales: { y: { ticks: { callback: v => C.inrCompact(v), font: { size: 10 } } } } } });

    // transfer value by destination unit type
    const byType = groupSum(rows, r => r.destinationUnitType || 'Unknown', r => r.value);
    el('trfByType').innerHTML = byType.map(t =>
      `<div class="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-center">
        <p class="text-[10px] font-bold uppercase text-slate-500">${t.label}</p>
        <p class="text-sm font-extrabold">${C.inrCompact(t.value)}</p></div>`).join('');

    trfRows = rows.map(r => ({
      src: r.sourceUnitName, dst: r.destinationUnitName, dstType: r.destinationUnitType,
      stockId: r.stockId, itemName: r.itemName, hsn: r.hsn,
      qty: r.qty, ucp: +r.ucp.toFixed(2), value: Math.round(r.value), tier: r.tier
    }));
    ensureDT('dtTrf', {
      data: [], pageLength: 10, lengthMenu: [10, 25, 50, 100], order: [[8, 'desc']], scrollX: true,
      columns: [
        { data: 'src' }, { data: 'dst' }, { data: 'dstType' },
        { data: 'stockId', render: d => `<span class="font-mono text-[11px]">${d}</span>` },
        { data: 'itemName', render: d => `<span class="font-medium">${d}</span>` },
        { data: 'hsn' },
        { data: 'qty', className: 'text-right', render: (d, t) => t === 'display' ? C.fmtNum(d) : d },
        { data: 'ucp', className: 'text-right', render: (d, t) => t === 'display' ? C.fmtINR2(d) : d },
        { data: 'value', className: 'text-right font-semibold', render: (d, t) => t === 'display' ? C.fmtINR(d) : d },
        { data: 'tier', className: 'text-center', render: (d, t) => t === 'display' ? tierBadge(d) : d }
      ]
    });
    setDT('dtTrf', trfRows);
  }
  function exportTransfer() {
    const { m } = ctx();
    C.exportCSV(`transfer_audit_${m ? m.id : 'month'}.csv`, [
      ['SourceUnit','src'],['DestinationUnit','dst'],['DestinationType','dstType'],['StockID','stockId'],
      ['ItemName','itemName'],['HSN','hsn'],['Qty','qty'],['UCP','ucp'],['Value','value'],['ABCTier','tier']
    ], trfRows);
  }

  /* ════════════════════════════════════════════════════════════════
     MODULE 5 — UNIT / BRANCH ANALYSIS
  ════════════════════════════════════════════════════════════════ */
  function renderUnits() {
    const { m, inv, prev } = ctx();
    if (!m) return;
    if (!m.hasInventory) { el('unNotice').innerHTML = noticeBox(MSG_NO_INV); el('unBody').classList.add('hidden'); return; }
    el('unNotice').innerHTML = ''; el('unBody').classList.remove('hidden');

    const codes = [...new Set(inv.map(r => r.unitCode))];
    const rows = codes.map(code => {
      const rs = inv.filter(r => r.unitCode === code);
      const a = C.aggregate(rs);
      const tierA = rs.filter(r => r.tier === 'A').reduce((s, r) => s + r.closingValue, 0);
      const critLow = rs.filter(r => r.criticalItemFlag && ['Low Stock','Zero Stock','Reorder Required'].includes(r.stockStatus)).length;
      const nonMov = rs.filter(r => r.movementStatus === 'Non-Moving').reduce((s, r) => s + r.closingValue, 0);
      const avgInv = (a.openingValue + a.closingValue) / 2;
      const turnover = avgInv > 0 ? (a.consumptionValue + a.transferOutValue) / avgInv : 0;
      // unit-level formula reconciliation
      const expClose = rs.reduce((s, r) => s + r.expClosingValue, 0);
      const varV = expClose - a.closingValue;
      let recon = Math.abs(varV) <= C.SETTINGS.valueTolerance ? 'Matched'
        : Math.abs(varV) >= C.SETTINGS.materialVarianceValue ? 'Material Variance' : 'Minor Variance';
      if (prev && prev.hasInventory) {
        const pc = prev.inventory.filter(r => r.unitCode === code).reduce((s, r) => s + r.closingValue, 0);
        if (Math.abs(a.openingValue - pc) > C.SETTINGS.valueTolerance && recon === 'Matched') recon = 'Minor Variance';
      }
      return { code, unit: rs[0].unitName, type: rs[0].unitType,
        open: Math.round(a.openingValue), pur: Math.round(a.purchaseValue), tin: Math.round(a.transferInValue),
        tout: Math.round(a.transferOutValue), cons: Math.round(a.consumptionValue), clos: Math.round(a.closingValue),
        tierA: Math.round(tierA), critLow, nonMov: Math.round(nonMov), turnover: +turnover.toFixed(2), recon };
    }).sort((a, b) => b.clos - a.clos);

    ensureDT('dtUnits', {
      data: [], pageLength: 25, paging: false, searching: false, info: false, order: [[7, 'desc']], scrollX: true,
      columns: [
        { data: 'unit', render: (d, t, row) => `<button class="unit-drill text-hub font-semibold underline underline-offset-2" data-code="${row.code}">${d}</button>` },
        { data: 'type' },
        { data: 'open', className: 'text-right', render: (d, t) => t === 'display' ? C.fmtINR(d) : d },
        { data: 'pur', className: 'text-right', render: (d, t) => t === 'display' ? C.fmtINR(d) : d },
        { data: 'tin', className: 'text-right', render: (d, t) => t === 'display' ? C.fmtINR(d) : d },
        { data: 'tout', className: 'text-right', render: (d, t) => t === 'display' ? C.fmtINR(d) : d },
        { data: 'cons', className: 'text-right', render: (d, t) => t === 'display' ? C.fmtINR(d) : d },
        { data: 'clos', className: 'text-right font-semibold', render: (d, t) => t === 'display' ? C.fmtINR(d) : d },
        { data: 'tierA', className: 'text-right', render: (d, t) => t === 'display' ? C.fmtINR(d) : d },
        { data: 'critLow', className: 'text-center' },
        { data: 'nonMov', className: 'text-right', render: (d, t) => t === 'display' ? C.fmtINR(d) : d },
        { data: 'turnover', className: 'text-center', render: (d, t) => t === 'display'
            ? `<span class="${d >= 1 ? 'text-emerald-700' : d > 0.3 ? 'text-amber-600' : 'text-red-600'} font-bold">${d}×</span>` : d },
        { data: 'recon', render: (d, t) => t === 'display' ? badge(d) : d }
      ]
    });
    setDT('dtUnits', rows);
    // drill-down: click a unit → open Inventory Position filtered to it
    $('#dtUnits tbody').off('click', '.unit-drill').on('click', '.unit-drill', function () {
      F.unit = this.dataset.code; el('fUnit').value = F.unit;
      switchModule('position');
    });
  }

  /* ════════════════════════════════════════════════════════════════
     MODULE 6 — ITEM SEARCH & AUDIT
  ════════════════════════════════════════════════════════════════ */
  let selectedItem = null;
  function itemUniverse() {
    const map = {};
    C.months().forEach(m => {
      m.inventory.concat(m.transfers).forEach(r => {
        if (!r.stockId) return;
        if (!map[r.stockId]) map[r.stockId] = { stockId: r.stockId, itemName: r.itemName, hsn: r.hsn, barcode: r.barcode || null };
      });
    });
    return Object.values(map);
  }
  function renderItemSearch() {
    const q = el('itemQ').value.trim().toLowerCase();
    const box = el('itemResults');
    if (!q) { box.innerHTML = '<p class="text-xs text-slate-400 px-1">Type at least 2 characters to search by medicine name, item name, stock ID, HSN or barcode.</p>'; return; }
    if (q.length < 2) { box.innerHTML = ''; return; }
    const hits = itemUniverse().filter(i =>
      i.itemName.toLowerCase().includes(q) || i.stockId.toLowerCase().includes(q) ||
      (i.hsn || '').toLowerCase().includes(q) || (i.barcode || '').toLowerCase().includes(q)).slice(0, 15);
    box.innerHTML = hits.length
      ? hits.map(i => `<button class="item-hit w-full text-left px-3 py-2 rounded-lg border border-slate-200 hover:bg-blue-50 text-sm"
          data-id="${i.stockId}"><span class="font-semibold">${i.itemName}</span>
          <span class="text-[11px] text-slate-500 font-mono ml-2">${i.stockId} · HSN ${i.hsn || '—'}</span></button>`).join('')
      : '<p class="text-xs text-slate-500 px-1">No items match this search.</p>';
    box.querySelectorAll('.item-hit').forEach(b => b.addEventListener('click', () => { selectedItem = b.dataset.id; renderItemDetail(); }));
  }
  function renderItemDetail() {
    const wrap = el('itemDetail');
    if (!selectedItem) { wrap.innerHTML = ''; return; }
    const { m } = ctx();
    const months = C.months();
    const invAll = months.flatMap(mm => mm.inventory.filter(r => r.stockId === selectedItem).map(r => ({ ...r, _m: mm })));
    const trfAll = months.flatMap(mm => mm.transfers.filter(r => r.stockId === selectedItem).map(r => ({ ...r, _m: mm })));
    const ref = invAll[invAll.length - 1] || trfAll[trfAll.length - 1];
    if (!ref) { wrap.innerHTML = noticeBox('Item not found.'); return; }
    const lastUcp = ref.ucp != null ? C.fmtINR2(ref.ucp) : 'Not Available';

    /* A. summary */
    let html = `<div class="bg-white rounded-xl shadow-sm p-5">
      <div class="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 class="font-bold text-base">${ref.itemName}</h3>
          <p class="text-xs text-slate-500 font-mono mt-1">${ref.stockId} · HSN ${ref.hsn || '—'} ${ref.barcode ? '· Barcode ' + ref.barcode : ''}</p>
        </div>
        <div class="flex gap-2">${ref.tier ? tierBadge(ref.tier) : ''}
          ${ref.criticalItemFlag ? badge('Critical') : ''}</div>
      </div>
      <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4 text-xs">
        <div><p class="text-slate-500">Category</p><p class="font-semibold">${ref.category || 'Not Available'}</p></div>
        <div><p class="text-slate-500">Primary / Secondary UOM</p><p class="font-semibold">${ref.primaryUom || '—'} / ${ref.secondaryUom || '—'}
          ${ref.conversionFactor ? `(1 ${ref.primaryUom} = ${ref.conversionFactor} ${ref.secondaryUom})` : ''}</p></div>
        <div><p class="text-slate-500">Last available UCP</p><p class="font-semibold">${lastUcp}</p></div>
        <div><p class="text-slate-500">Reorder Level</p><p class="font-semibold">${ref.reorderLevel != null ? ref.reorderLevel : 'Not Available'}</p></div>
      </div></div>`;

    /* B. location-wise inventory for the selected month */
    const inMonth = m ? m.inventory.filter(r => r.stockId === selectedItem) : [];
    html += `<div class="bg-white rounded-xl shadow-sm p-5">
      <h4 class="font-bold text-sm mb-3">Location-Wise Inventory — ${m ? m.label : ''}</h4>`;
    if (inMonth.length) {
      html += `<div class="overflow-x-auto"><table class="w-full text-xs">
        <thead><tr class="bg-ink text-slate-200">${['Unit','Type','Opening','Purchase','Transfer In','Transfer Out','Consumption','Closing','Closing Value','Reorder','Status']
          .map(h => `<th class="p-2 text-left">${h}</th>`).join('')}</tr></thead><tbody>` +
        inMonth.map(r => `<tr class="border-b border-slate-100">
          <td class="p-2 font-semibold">${r.unitName}</td><td class="p-2">${r.unitType}</td>
          <td class="p-2 text-right">${C.fmtNum(r.openingQty)}</td><td class="p-2 text-right">${C.fmtNum(r.purchaseQty)}</td>
          <td class="p-2 text-right">${C.fmtNum(r.transferInQty)}</td><td class="p-2 text-right">${C.fmtNum(r.transferOutQty)}</td>
          <td class="p-2 text-right">${C.fmtNum(r.consumptionQty)}</td>
          <td class="p-2 text-right font-semibold">${C.formatQtyWithUom(r.closingQty, r)}</td>
          <td class="p-2 text-right font-semibold">${C.fmtINR(r.closingValue)}</td>
          <td class="p-2 text-right">${r.reorderLevel != null ? r.reorderLevel : '—'}</td>
          <td class="p-2">${badge(r.stockStatus)}</td></tr>`).join('') + '</tbody></table></div>';
    } else html += noticeBox('No inventory-position records for this item in the selected month.');
    html += '</div>';

    /* C. month-wise trend */
    html += `<div class="bg-white rounded-xl shadow-sm p-5">
      <h4 class="font-bold text-sm mb-3">Month-Wise Trend (all units)</h4>
      <div class="relative h-56"><canvas id="chItemTrend"></canvas></div></div>`;

    /* D. audit ledger (month-level; date column only if dates exist) */
    const ledger = [];
    invAll.forEach(r => {
      [['Opening', r.openingQty, r.openingValue], ['Purchase / Inward', r.purchaseQty, r.purchaseValue],
       ['Transfer In', r.transferInQty, r.transferInValue], ['Transfer Out', r.transferOutQty, r.transferOutValue],
       ['Consumption / Issue', r.consumptionQty, r.consumptionValue], ['Return', r.returnQty, r.returnValue],
       ['Expiry / Write-off', r.expiryWriteoffQty, r.expiryWriteoffValue], ['Adjustment', r.adjustmentQty, r.adjustmentValue],
       ['Closing', r.closingQty, r.closingValue]]
      .forEach(([type, q, v]) => { if (q || v) ledger.push({ date: null, month: r._m.label, type, src: r.unitName, dst: '—', qty: q, value: v, ucp: r.ucp, ref: r.referenceNo }); });
    });
    trfAll.forEach(r => ledger.push({ date: r.date, month: r._m.label, type: 'Inter-Unit Transfer', src: r.sourceUnitName, dst: r.destinationUnitName, qty: r.qty, value: r.value, ucp: r.ucp, ref: r.referenceNo }));
    const hasDates = ledger.some(l => l.date);
    const hasRefs = ledger.some(l => l.ref);
    html += `<div class="bg-white rounded-xl shadow-sm p-5">
      <h4 class="font-bold text-sm mb-1">Audit Ledger</h4>
      <p class="text-[11px] text-slate-500 mb-3">${hasDates ? '' : 'Transaction dates are not present in the loaded data — showing month-level entries. Add a Date column in future uploads for a daily ledger.'}</p>
      <div class="overflow-x-auto max-h-96 overflow-y-auto"><table class="w-full text-xs">
      <thead class="sticky top-0"><tr class="bg-ink text-slate-200">${(hasDates ? ['Date'] : []).concat(['Month','Movement Type','Source Unit','Destination Unit','Qty','Value','UCP']).concat(hasRefs ? ['Reference'] : [])
        .map(h => `<th class="p-2 text-left">${h}</th>`).join('')}</tr></thead><tbody>` +
      ledger.map(l => `<tr class="border-b border-slate-100">${hasDates ? `<td class="p-2">${l.date || '—'}</td>` : ''}
        <td class="p-2">${l.month}</td><td class="p-2 font-semibold">${l.type}</td>
        <td class="p-2">${l.src}</td><td class="p-2">${l.dst}</td>
        <td class="p-2 text-right">${C.fmtNum(l.qty)}</td><td class="p-2 text-right">${C.fmtINR(l.value)}</td>
        <td class="p-2 text-right">${l.ucp != null ? C.fmtINR2(l.ucp) : '—'}</td>
        ${hasRefs ? `<td class="p-2">${l.ref || '—'}</td>` : ''}</tr>`).join('') + '</tbody></table></div></div>';

    wrap.innerHTML = html;

    const invMonths = months.filter(mm => mm.inventory.some(r => r.stockId === selectedItem));
    const sum = (mm, key) => mm.inventory.filter(r => r.stockId === selectedItem).reduce((s, r) => s + r[key], 0);
    chart('chItemTrend', { type: 'line',
      data: { labels: invMonths.map(mm => mm.label), datasets: [
        { label: 'Opening Qty', data: invMonths.map(mm => sum(mm, 'openingQty')), borderColor: '#64748b', tension: .3 },
        { label: 'Inward Qty', data: invMonths.map(mm => sum(mm, 'purchaseQty') + sum(mm, 'transferInQty')), borderColor: '#059669', tension: .3 },
        { label: 'Consumption Qty', data: invMonths.map(mm => sum(mm, 'consumptionQty')), borderColor: '#d97706', tension: .3 },
        { label: 'Closing Qty', data: invMonths.map(mm => sum(mm, 'closingQty')), borderColor: '#1d4ed8', tension: .3 }] },
      options: { responsive: true, maintainAspectRatio: false,
        plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 10 } } } },
        scales: { y: { ticks: { font: { size: 10 } } }, x: { ticks: { font: { size: 10 } } } } } });
  }

  /* ════════════════════════════════════════════════════════════════
     MODULE 7 — CRITICAL STOCK WATCHLIST
  ════════════════════════════════════════════════════════════════ */
  function renderWatchlist() {
    const { m, prev, inv } = ctx();
    const box = el('watchBody');
    if (!m) return;
    if (!m.hasInventory) { box.innerHTML = noticeBox(MSG_NO_INV); return; }

    const hasCrit = inv.some(r => r.criticalItemFlag !== null);
    const hasReorder = inv.some(r => r.reorderLevel != null);
    const hasExpiry = inv.some(r => r.expiryDate);
    const missingMsg = f => noticeBox(`Not available in current month data — upload <b>${f}</b> to enable this analysis.`);

    function listTable(rows, cols) {
      if (!rows.length) return '<p class="text-xs text-slate-500 flex items-center gap-2 mt-1">' + badge('Healthy') + ' No items in this category for the current filters.</p>';
      return `<div class="overflow-x-auto mt-2"><table class="w-full text-xs">
        <thead><tr class="bg-slate-100">${cols.map(c => `<th class="p-2 text-left font-bold text-slate-600">${c[0]}</th>`).join('')}</tr></thead>
        <tbody>${rows.map(r => `<tr class="border-b border-slate-100">${cols.map(c => `<td class="p-2">${c[1](r)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    }
    const itemCols = [
      ['Item', r => `<span class="font-semibold">${r.itemName}</span> <span class="font-mono text-[10px] text-slate-400">${r.stockId}</span>`],
      ['Unit', r => r.unitName], ['Closing Qty', r => C.fmtNum(r.closingQty)],
      ['Reorder Level', r => r.reorderLevel != null ? r.reorderLevel : '—'],
      ['Closing Value', r => C.fmtINR(r.closingValue)], ['Status', r => badge(r.stockStatus)]
    ];
    function section(title, badgeLabel, body, tip) {
      return `<div class="bg-white rounded-xl shadow-sm p-5">
        <div class="flex items-center gap-2 flex-wrap"><h3 class="font-bold text-sm">${title}</h3>${badge(badgeLabel)}
        ${tip ? `<span class="info-dot" title="${tip}">i</span>` : ''}</div>${body}</div>`;
    }

    let html = '';
    // 1 & 2 — critical low / zero
    if (hasCrit && hasReorder) {
      const low = inv.filter(r => r.criticalItemFlag && ['Low Stock','Reorder Required'].includes(r.stockStatus));
      const zero = inv.filter(r => r.criticalItemFlag && r.stockStatus === 'Zero Stock');
      html += section('1 · Critical Medicines — Low Stock / Below Reorder', low.length ? 'Critical' : 'Healthy', listTable(low, itemCols));
      html += section('2 · Critical Medicines — Zero Stock', zero.length ? 'Critical' : 'Healthy', listTable(zero, itemCols));
    } else {
      html += section('1 · Critical Low / Zero Stock Medicines', 'Monitor', missingMsg('Critical Flag and Reorder Level columns'));
    }
    // 3 — high value, low movement
    const hvlm = inv.filter(r => r.tier === 'A' && ['Slow Moving','Non-Moving'].includes(r.movementStatus))
      .sort((a, b) => b.closingValue - a.closingValue).slice(0, 15);
    html += section('3 · High-Value Stock with Low Movement', hvlm.length ? 'Attention Needed' : 'Healthy',
      listTable(hvlm, itemCols.slice(0, 5).concat([['Movement', r => badge(r.movementStatus)]])),
      'Tier A items with little or no outward movement — working capital locked up');
    // 4 — near expiry
    html += section('4 · Near-Expiry Items', hasExpiry ? 'Attention Needed' : 'Monitor',
      hasExpiry ? listTable(inv.filter(r => r.expiryDate).sort((a, b) => String(a.expiryDate).localeCompare(String(b.expiryDate))).slice(0, 20),
        itemCols.slice(0, 5).concat([['Expiry', r => r.expiryDate]]))
      : missingMsg('Expiry Date column'));
    // 5 — Tier A exposure
    const tierATop = inv.filter(r => r.tier === 'A').sort((a, b) => b.closingValue - a.closingValue).slice(0, 15);
    html += section('5 · High-Value Tier A Inventory (Top 15)', 'Monitor', listTable(tierATop, itemCols.slice(0, 5)));
    // 6 — below reorder (all items)
    html += section('6 · All Items Below Reorder Level', hasReorder ? 'Attention Needed' : 'Monitor',
      hasReorder ? listTable(inv.filter(r => r.stockStatus === 'Reorder Required'), itemCols) : missingMsg('Reorder Level column'));
    // 7 — consumption spike vs prior month
    if (prev && prev.hasInventory) {
      const prevBy = {}; prev.inventory.forEach(r => { prevBy[r.unitCode + '|' + r.stockId] = (prevBy[r.unitCode + '|' + r.stockId] || 0) + r.consumptionValue; });
      const spikes = inv.filter(r => {
        const p = prevBy[r.unitCode + '|' + r.stockId] || 0;
        return p > 0 && r.consumptionValue > p * 1.5 && r.consumptionValue - p > 1000;
      }).sort((a, b) => b.consumptionValue - a.consumptionValue).slice(0, 15);
      html += section('7 · Sudden Consumption Increase (>150% of prior month)', spikes.length ? 'Attention Needed' : 'Healthy',
        listTable(spikes, [itemCols[0], itemCols[1], ['This Month', r => C.fmtINR(r.consumptionValue)],
          ['Prior Month', r => C.fmtINR(prevBy[r.unitCode + '|' + r.stockId] || 0)]]));
    } else {
      html += section('7 · Sudden Consumption Increase', 'Monitor', missingMsg('inventory data for the prior month'));
    }
    // 8 — excess stock
    const excess = inv.filter(r => r.stockStatus === 'Excess Stock').sort((a, b) => b.closingValue - a.closingValue).slice(0, 15);
    html += section(`8 · Excess Stock (closing > ${C.SETTINGS.excessStockMonths}× monthly consumption)`, excess.length ? 'Attention Needed' : 'Healthy',
      listTable(excess, itemCols.slice(0, 5).concat([['Monthly Consumption', r => C.fmtNum(r.consumptionQty)]])));

    box.innerHTML = html;
  }

  /* ════════════════════════════════════════════════════════════════
     MODULE 8 — DATA QUALITY & RECONCILIATION
  ════════════════════════════════════════════════════════════════ */
  function renderRecon() {
    const { m, prev, inv, agg } = ctx();
    const box = el('reconSummary');
    if (!m) return;
    if (!m.hasInventory) { box.innerHTML = noticeBox(MSG_NO_INV); el('reconBody').classList.add('hidden'); return; }
    el('reconBody').classList.remove('hidden');

    const S = C.SETTINGS;
    // consolidated: prior closing vs current opening
    let card1;
    if (prev && prev.hasInventory) {
      const pc = C.aggregate(C.filterInventory(prev.inventory, F)).closingValue;
      const varV = agg.openingValue - pc;
      const st = Math.abs(varV) <= S.valueTolerance ? 'Matched' : Math.abs(varV) >= S.materialVarianceValue ? 'Material Variance' : 'Minor Variance';
      card1 = `<div class="bg-white rounded-xl shadow-sm p-5">
        <h3 class="font-bold text-sm mb-2">Prior Month Closing vs This Month Opening ${badge(st)}</h3>
        <div class="grid grid-cols-3 gap-3 text-center text-sm">
          <div><p class="text-[10px] text-slate-500 uppercase font-bold">${prev.label} Closing</p><p class="font-extrabold">${C.fmtINR(pc)}</p></div>
          <div><p class="text-[10px] text-slate-500 uppercase font-bold">${m.label} Opening</p><p class="font-extrabold">${C.fmtINR(agg.openingValue)}</p></div>
          <div><p class="text-[10px] text-slate-500 uppercase font-bold">Variance</p><p class="font-extrabold ${Math.abs(varV) > S.valueTolerance ? 'text-red-600' : 'text-emerald-600'}">${C.fmtINR(varV)}</p></div>
        </div></div>`;
    } else {
      card1 = `<div class="bg-white rounded-xl shadow-sm p-5"><h3 class="font-bold text-sm mb-2">Prior Month Closing vs This Month Opening ${badge('Not Comparable')}</h3>
        <p class="text-xs text-slate-500">No inventory data loaded for the prior month.</p></div>`;
    }
    // consolidated: movement-formula check
    const expClose = inv.reduce((s, r) => s + r.expClosingValue, 0);
    const expCloseQ = inv.reduce((s, r) => s + r.expClosingQty, 0);
    const varV2 = expClose - agg.closingValue, varQ2 = expCloseQ - agg.closingQty;
    const st2 = Math.abs(varQ2) <= S.qtyTolerance && Math.abs(varV2) <= S.valueTolerance ? 'Matched'
      : Math.abs(varV2) >= S.materialVarianceValue ? 'Material Variance' : 'Minor Variance';
    const card2 = `<div class="bg-white rounded-xl shadow-sm p-5">
      <h3 class="font-bold text-sm mb-1">Movement Formula Check — ${m.label} ${badge(st2)}</h3>
      <p class="text-[11px] text-slate-500 mb-3">Expected Closing = Opening + Purchase/Inward + Transfer In − Transfer Out − Consumption + Returns − Expiry/Write-off ± Adjustments</p>
      <div class="grid grid-cols-2 sm:grid-cols-3 gap-3 text-center text-sm">
        <div><p class="text-[10px] text-slate-500 uppercase font-bold">Expected Closing Value</p><p class="font-extrabold">${C.fmtINR(expClose)}</p></div>
        <div><p class="text-[10px] text-slate-500 uppercase font-bold">Reported Closing Value</p><p class="font-extrabold">${C.fmtINR(agg.closingValue)}</p></div>
        <div><p class="text-[10px] text-slate-500 uppercase font-bold">Value Variance</p><p class="font-extrabold ${Math.abs(varV2) > S.valueTolerance ? 'text-red-600' : 'text-emerald-600'}">${C.fmtINR(varV2)}</p></div>
        <div><p class="text-[10px] text-slate-500 uppercase font-bold">Expected Closing Qty</p><p class="font-extrabold">${C.fmtNum(expCloseQ)}</p></div>
        <div><p class="text-[10px] text-slate-500 uppercase font-bold">Reported Closing Qty</p><p class="font-extrabold">${C.fmtNum(agg.closingQty)}</p></div>
        <div><p class="text-[10px] text-slate-500 uppercase font-bold">Qty Variance</p><p class="font-extrabold ${Math.abs(varQ2) > S.qtyTolerance ? 'text-red-600' : 'text-emerald-600'}">${C.fmtNum(varQ2)}</p></div>
      </div></div>`;
    box.innerHTML = card1 + card2 +
      `<p class="text-[11px] text-slate-500">Tolerances (editable in data/unit_master.js): qty ±${S.qtyTolerance} · value ±${C.fmtINR(S.valueTolerance)} · material variance ≥ ${C.fmtINR(S.materialVarianceValue)}</p>`;

    // unit-level table
    const codes = [...new Set(inv.map(r => r.unitCode))];
    el('reconUnits').innerHTML = `<table class="w-full text-xs">
      <thead><tr class="bg-ink text-slate-200">${['Unit','Prior Closing','This Opening','Opening Variance','Expected Closing','Reported Closing','Formula Variance','Status']
        .map(h => `<th class="p-2 text-left">${h}</th>`).join('')}</tr></thead><tbody>` +
      codes.map(code => {
        const rs = inv.filter(r => r.unitCode === code);
        const open = rs.reduce((s, r) => s + r.openingValue, 0);
        const clos = rs.reduce((s, r) => s + r.closingValue, 0);
        const exp = rs.reduce((s, r) => s + r.expClosingValue, 0);
        let pc = null;
        if (prev && prev.hasInventory) pc = prev.inventory.filter(r => r.unitCode === code).reduce((s, r) => s + r.closingValue, 0);
        const ov = pc == null ? null : open - pc, fv = exp - clos;
        const worst = Math.max(Math.abs(fv), ov == null ? 0 : Math.abs(ov));
        const st = (pc == null && Math.abs(fv) <= S.valueTolerance) ? 'Matched'
          : worst <= S.valueTolerance ? 'Matched' : worst >= S.materialVarianceValue ? 'Material Variance' : 'Minor Variance';
        return `<tr class="border-b border-slate-100"><td class="p-2 font-semibold">${rs[0].unitName}</td>
          <td class="p-2 text-right">${pc == null ? '—' : C.fmtINR(pc)}</td><td class="p-2 text-right">${C.fmtINR(open)}</td>
          <td class="p-2 text-right ${ov != null && Math.abs(ov) > S.valueTolerance ? 'text-red-600 font-bold' : ''}">${ov == null ? '—' : C.fmtINR(ov)}</td>
          <td class="p-2 text-right">${C.fmtINR(exp)}</td><td class="p-2 text-right">${C.fmtINR(clos)}</td>
          <td class="p-2 text-right ${Math.abs(fv) > S.valueTolerance ? 'text-red-600 font-bold' : ''}">${C.fmtINR(fv)}</td>
          <td class="p-2">${badge(st)}</td></tr>`;
      }).join('') + '</tbody></table>';

    // item-level variance table (only rows with variances)
    const varRows = inv.filter(r => r.reconStatus !== 'Matched').map(r => ({
      unit: r.unitName, stockId: r.stockId, item: r.itemName,
      expQ: +r.expClosingQty.toFixed(2), repQ: r.closingQty, varQ: +(r.expClosingQty - r.closingQty).toFixed(2),
      expV: Math.round(r.expClosingValue), repV: Math.round(r.closingValue), varV: Math.round(r.expClosingValue - r.closingValue),
      status: r.reconStatus
    }));
    ensureDT('dtRecon', {
      data: [], pageLength: 10, lengthMenu: [10, 25, 50], order: [[8, 'desc']], scrollX: true,
      columns: [
        { data: 'unit' }, { data: 'stockId', render: d => `<span class="font-mono text-[11px]">${d}</span>` },
        { data: 'item', render: d => `<span class="font-medium">${d}</span>` },
        { data: 'expQ', className: 'text-right' }, { data: 'repQ', className: 'text-right' },
        { data: 'varQ', className: 'text-right font-bold' },
        { data: 'expV', className: 'text-right', render: (d, t) => t === 'display' ? C.fmtINR(d) : d },
        { data: 'repV', className: 'text-right', render: (d, t) => t === 'display' ? C.fmtINR(d) : d },
        { data: 'varV', className: 'text-right font-bold', render: (d, t) => t === 'display' ? `<span class="${Math.abs(d) >= S.materialVarianceValue ? 'text-red-600' : 'text-amber-600'}">${C.fmtINR(d)}</span>` : d },
        { data: 'status', render: (d, t) => t === 'display' ? badge(d) : d }
      ]
    });
    setDT('dtRecon', varRows);
    el('reconItemNote').innerHTML = varRows.length
      ? `${varRows.length} item-level line(s) show a variance beyond tolerance.`
      : '<span class="text-emerald-700 font-semibold">✔ All item-level movement formulas reconcile within tolerance.</span>';
  }

  /* ════════════════════════════════════════════════════════════════
     MODULE 9 — SETTINGS / MASTER DATA GUIDE
  ════════════════════════════════════════════════════════════════ */
  function renderSettings() {
    const S = C.SETTINGS;
    el('setUnits').innerHTML = `<table class="w-full text-xs">
      <thead><tr class="bg-ink text-slate-200">${['Code','Display Name','Type','Parent','Order','Aliases (ERP spellings mapped here)']
        .map(h => `<th class="p-2 text-left">${h}</th>`).join('')}</tr></thead><tbody>` +
      C.UNITS.map(u => `<tr class="border-b border-slate-100 ${u.code === 'ADDITIONAL_UNIT' ? 'bg-amber-50' : ''}">
        <td class="p-2 font-mono">${u.code}</td><td class="p-2 font-semibold">${u.name}</td>
        <td class="p-2">${u.type}</td><td class="p-2 font-mono">${u.parent || '—'}</td>
        <td class="p-2">${u.order != null ? u.order : '—'}</td>
        <td class="p-2 text-slate-500">${(u.aliases || []).join(', ') || '—'}</td></tr>`).join('') + '</tbody></table>';
    const unmapped = C.unmappedUnits();
    el('setUnmapped').innerHTML = unmapped.length
      ? noticeBox('<b>Unmapped Unit — Needs Configuration:</b> ' + unmapped.map(u => u.name.replace(' — Unmapped Unit (Needs Configuration)','')).join(', ') +
        '. Add these as aliases of the correct unit (or as new units) in <b>data/unit_master.js</b>.')
      : '<p class="text-xs text-emerald-700 font-semibold">✔ Every unit name in the loaded data is mapped to the Unit Master.</p>';
    el('setTolerances').innerHTML = [
      ['Quantity tolerance', S.qtyTolerance], ['Value tolerance', C.fmtINR(S.valueTolerance)],
      ['Material variance threshold', C.fmtINR(S.materialVarianceValue)],
      ['Low-stock factor', S.lowStockFactor + '× reorder level'], ['Excess-stock threshold', S.excessStockMonths + '× monthly consumption'],
      ['High-movement turnover', '≥ ' + S.highMovementTurnover + '×'], ['Slow-movement turnover', '< ' + S.slowMovementTurnover + '×']
    ].map(([l, v]) => `<div class="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2">
        <p class="text-[10px] font-bold uppercase text-slate-500">${l}</p><p class="text-sm font-extrabold">${v}</p></div>`).join('');
  }

  /* ════════════════════════════════════════════════════════════════
     GLOBAL FILTERS + NAVIGATION + INIT
  ════════════════════════════════════════════════════════════════ */
  const MODULES = {
    overview: renderOverview, position: renderPosition, movement: renderMovement,
    transfer: renderTransfer, units: renderUnits, item: () => { renderItemSearch(); renderItemDetail(); },
    watch: renderWatchlist, recon: renderRecon, settings: renderSettings
  };
  function switchModule(name) {
    activeModule = name;
    document.querySelectorAll('.module').forEach(s => s.classList.add('hidden'));
    el('mod-' + name).classList.remove('hidden');
    document.querySelectorAll('.nav-btn').forEach(b =>
      b.classList.toggle('nav-active', b.dataset.mod === name));
    render();
    // fix DataTables column widths after un-hiding
    Object.keys(TABLES).forEach(k => { try { TABLES[k].columns.adjust(); } catch (e) {} });
  }
  function render() {
    const m = C.monthById(F.month);
    el('demoBadge').classList.toggle('hidden', !(m && m.isDemo));
    (MODULES[activeModule] || renderOverview)();
  }

  function populateUnitSelect() {
    const sel = el('fUnit'); const keep = sel.value;
    let units = C.UNITS.filter(u => u.type !== 'Group');
    if (F.level !== 'ALL') units = units.filter(u => u.type === F.level);
    if (F.unitType !== 'ALL') units = units.filter(u => u.type === F.unitType);
    sel.innerHTML = '<option value="ALL">All Locations</option>' +
      units.map(u => `<option value="${u.code}">${u.name}</option>`).join('');
    if ([...sel.options].some(o => o.value === keep)) sel.value = keep; else F.unit = 'ALL';
  }

  function initFilters() {
    const months = C.months();
    const mSel = el('fMonth');
    mSel.innerHTML = months.map(m => `<option value="${m.id}">${m.label}${m.isDemo ? ' (Demo)' : ''}</option>`).join('');
    F.month = months[months.length - 1].id;
    mSel.value = F.month;
    populateUnitSelect();

    mSel.addEventListener('change', () => { F.month = mSel.value; render(); });
    el('fLevel').addEventListener('change', e => { F.level = e.target.value; populateUnitSelect(); render(); });
    el('fType').addEventListener('change', e => { F.unitType = e.target.value; populateUnitSelect(); render(); });
    el('fUnit').addEventListener('change', e => { F.unit = e.target.value; render(); });
    el('fABC').addEventListener('change', e => { F.abc = e.target.value; render(); });
    el('fCritical').addEventListener('change', e => { F.critical = e.target.value; render(); });
    el('fMovement').addEventListener('change', e => { F.movement = e.target.value; render(); });
    let deb;
    el('fSearch').addEventListener('input', e => {
      clearTimeout(deb); deb = setTimeout(() => { F.search = e.target.value.trim(); render(); }, 300);
    });
    el('fReset').addEventListener('click', () => {
      F.level = F.unitType = F.unit = F.abc = F.movement = 'ALL'; F.critical = 'ALL'; F.search = '';
      ['fLevel','fType','fUnit','fABC','fCritical','fMovement'].forEach(id => { el(id).value = 'ALL'; });
      el('fSearch').value = '';
      populateUnitSelect(); render();
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    if (!C.months().length) {
      document.body.innerHTML = '<p style="padding:40px;font-family:sans-serif">No month data found. Check that data/months.js is loaded.</p>';
      return;
    }
    initFilters();
    document.querySelectorAll('.nav-btn').forEach(b => b.addEventListener('click', () => switchModule(b.dataset.mod)));
    el('posExport').addEventListener('click', exportPosition);
    el('trfExport').addEventListener('click', exportTransfer);
    el('tSource').addEventListener('change', renderTransfer);
    el('tDest').addEventListener('change', renderTransfer);
    el('itemQ').addEventListener('input', () => renderItemSearch());
    setInterval(() => { el('clock').textContent = new Date().toLocaleTimeString('en-IN', { hour12: false }); }, 1000);
    switchModule('overview');
  });
})();
