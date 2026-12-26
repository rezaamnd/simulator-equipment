// =========================================================================
// ELECTRICAL KIP A — DEFAULT WORKSPACE CONFIG, CATALOG & MASTER KIP-A DATA
// File ini bisa di-export ulang dari menu Admin (🔐 Edit Default) lalu di-replace
// di repository GitHub agar semua user langsung memuat default halaman kerja baru.
// =========================================================================

window.DEFAULT_WORKSPACE_CONFIG = {
  // SHA-256 hash password admin default ("kipa2026")
  adminPasswordHash: '0309c665f3c4dda5ce594a054898093c20b0bb10500c1f8cef8cf4e6c69725c4',
  // Jika true, user biasa tidak bisa masuk BUILD/EDIT tanpa password admin
  lockBuildForNonAdmin: false,
  // Jika null, memuat createMasterKipAData() bawaan pabrik.
  // Jika berisi { nodes, cables, zones, castellKeys }, memuat custom default ini.
  customDefault: null,
  updatedAt: null,
  note: 'Master KIP-A Default Bawaan'
};

// =========================================================================
// 1. CATALOG (26+ IEC BLOCKS) & CABLE PRESETS
// =========================================================================
const CABLE_PRESETS = {
  MV300:   { spec: '1 SET 3x1C 300mm² 20kV Cu XLPE/SWA', ampacity: 480, lengthM: 120, color: '#ef4444', style: 'solid' },
  MV185:   { spec: '1x3C 185mm² 20kV Cu XLPE/LSZH/SWA', ampacity: 360, lengthM: 85, color: '#22d3ee', style: 'solid' },
  LV500:   { spec: '4 SETS 4x1C 500mm² XLPE/LSZH/CU + 300 CPC', ampacity: 3200, lengthM: 40, color: '#22c55e', style: 'solid' },
  LV240:   { spec: '2 SETS 4x1C 240mm² XLPE/LSZH/CU + 120 CPC', ampacity: 800, lengthM: 35, color: '#38bdf8', style: 'solid' },
  LV185:   { spec: '2 SETS 4x1C 185mm² XLPE/LSZH/CU + 95 CPC', ampacity: 630, lengthM: 30, color: '#facc15', style: 'solid' },
  LV160:   { spec: '1x4C 70mm² XLPE/LSZH/CU + 35 CPC (160A Aux)', ampacity: 160, lengthM: 25, color: '#94a3b8', style: 'solid' },
  BUS3200: { spec: 'IP66 Al Busbar / Busway 3200A 3P+N+E', ampacity: 3200, lengthM: 25, color: '#f97316', style: 'busduct' }
};

const CATALOG = [
  // MV 20kV
  { cat: 'MV 20kV', type: 'SOURCE_20KV', name: '20kV Utility Source', w: 180, h: 62, color: '#ef4444', defaults: { voltage: 20000, energized: true } },
  { cat: 'MV 20kV', type: 'VCB_20KV', name: '20kV VCB Cubicle (1250/630A)', w: 124, h: 72, color: '#ef4444', defaults: { rating: 630, closed: true, racked: 'IN', loto: false, tripped: false, esClosed: false, ir: 1.0, keyReq: '' } },
  { cat: 'MV 20kV', type: 'BUSBAR_20KV', name: '20kV Busbar (1250A 25kA)', w: 420, h: 32, color: '#ef4444', defaults: { rating: 1250, voltage: 20000 } },
  { cat: 'MV 20kV', type: 'RMU_3WAY', name: '20kV RMU 3-Way (SF6 630A)', w: 146, h: 74, color: '#22c55e', defaults: { rating: 630, closed: true, esClosed: false, loto: false } },
  { cat: 'MV 20kV', type: 'CASTELL_BOX', name: 'Castell Key Exchange Box', w: 166, h: 120, color: '#facc15', defaults: {} },
  // Gen & Conversion
  { cat: 'Gen & Konversi', type: 'TRAFO_20_04', name: 'Trafo 20kV/400V (2500kVA)', w: 132, h: 68, color: '#22c55e', defaults: { kva: 2500, zPct: 6 } },
  { cat: 'Gen & Konversi', type: 'GEN_DIESEL', name: 'Diesel Gen 2000kVA / 1800kW', w: 142, h: 68, color: '#f97316', defaults: { kwCap: 1800, mode: 'AUTO', running: false, cranking: false, rpm: 0 } },
  { cat: 'Gen & Konversi', type: 'ISO_LOADBANK', name: 'Loadbank Isolator 4000A 4P', w: 112, h: 56, color: '#f97316', defaults: { rating: 4000, closed: false, loto: false } },
  { cat: 'Gen & Konversi', type: 'LOADBANK_BUS', name: 'IP66 3200A Loadbank Busbar', w: 500, h: 28, color: '#f97316', defaults: { rating: 3200 } },
  { cat: 'Gen & Konversi', type: 'UPS_MODULAR', name: 'Modular UPS (3x600kVA Li-Ion)', w: 158, h: 74, color: '#38bdf8', defaults: { kva: 1800, mode: 'ONLINE', soc: 98.5, onBattery: false } },
  { cat: 'Gen & Konversi', type: 'ATS_4P', name: 'ATS 4P (630A / 400A / 160A)', w: 136, h: 66, color: '#facc15', defaults: { rating: 400, mode: 'AUTO', activeSrc: 1 } },
  // LV Switchgear
  { cat: 'LV Switchgear', type: 'ACB_400V', name: '400V ACB Withdrawable (Micrologic 5.0X)', w: 124, h: 66, color: '#22c55e', defaults: { rating: 4000, closed: true, racked: 'IN', loto: false, tripped: false, ir: 1.0, interlockWith: '' } },
  { cat: 'LV Switchgear', type: 'MCCB_400V', name: '400V MCCB (Micrologic 2.2)', w: 112, h: 58, color: '#38bdf8', defaults: { rating: 160, closed: true, loto: false, tripped: false, ir: 1.0 } },
  { cat: 'LV Switchgear', type: 'MCB_RCCB', name: 'MCB + RCCB 100mA/30mA', w: 112, h: 58, color: '#a855f7', defaults: { rating: 40, closed: true, loto: false, tripped: false } },
  { cat: 'LV Switchgear', type: 'BUSBAR_400V', name: '400V Copper Busbar (4000A/3200A)', w: 300, h: 30, color: '#22c55e', defaults: { rating: 4000, voltage: 400 } },
  { cat: 'LV Switchgear', type: 'SPD_TYPE1', name: 'Surge Arrester SPD Type 1', w: 96, h: 48, color: '#10b981', defaults: { rating: 100 } },
  { cat: 'LV Switchgear', type: 'POWER_METER', name: 'Power Meter / BMS Gateway', w: 112, h: 48, color: '#06b6d4', defaults: {} },
  // IT, Cooling & BS Loads
  { cat: 'IT, Cooling & BS', type: 'HIRDS_CBSDS', name: 'HIRDS 3200A CBSDS (DR 3+1)', w: 540, h: 64, color: '#38bdf8', defaults: { rating: 3200 } },
  { cat: 'IT, Cooling & BS', type: 'BUSWAY_3200A', name: '3200A / 600A In-Row Busway', w: 240, h: 30, color: '#38bdf8', defaults: { rating: 3200 } },
  { cat: 'IT, Cooling & BS', type: 'IT_RACK_ROW', name: 'IT Rack Row (AC + LC)', w: 230, h: 72, color: '#38bdf8', defaults: { kw: 2100, pf: 0.96, running: true } },
  { cat: 'IT, Cooling & BS', type: 'PTU_AUX_LOAD', name: 'PTU Control / BMS / DDC Load', w: 132, h: 58, color: '#94a3b8', defaults: { kw: 18, pf: 0.92, running: true } },
  { cat: 'IT, Cooling & BS', type: 'VFD_STARTER', name: 'VFD Motor Starter (20-50Hz)', w: 132, h: 74, color: '#10b981', defaults: { kwCap: 37, hz: 46, running: true, pf: 0.89 } },
  { cat: 'IT, Cooling & BS', type: 'LOAD_FWU', name: 'FWU Fan Wall Unit (59kW)', w: 132, h: 64, color: '#38bdf8', defaults: { kw: 59, pf: 0.90, running: true } },
  { cat: 'IT, Cooling & BS', type: 'LOAD_HCU', name: 'HCU / CDU Cooling (30/18kW)', w: 132, h: 64, color: '#facc15', defaults: { kw: 30, pf: 0.91, running: true } },
  { cat: 'IT, Cooling & BS', type: 'LOAD_PUMP', name: 'Chiller / CT / FW Pump', w: 132, h: 64, color: '#10b981', defaults: { kw: 55, pf: 0.88, running: true } },
  { cat: 'IT, Cooling & BS', type: 'LOAD_MUWP_FUEL', name: 'MUWP / Fuel Oil Pump', w: 138, h: 64, color: '#a855f7', defaults: { kw: 15, pf: 0.86, running: true } },
  { cat: 'IT, Cooling & BS', type: 'PANEL_CRAC_LTG', name: 'CRAC / Lighting Panel', w: 146, h: 64, color: '#c084fc', defaults: { kw: 145, pf: 0.92, running: true } },
  { cat: 'IT, Cooling & BS', type: 'PANEL_ELV_NOC', name: 'ELV / NOC / SOC / MDF Panel', w: 160, h: 64, color: '#d8b4fe', defaults: { kw: 88, pf: 0.95, running: true } }
];

// =========================================================================
// 4. MASTER KIP-A BUILDER (WITH COMPLETE ACB CHAINS FOR IT, MECH & BS)
// =========================================================================
function createMasterKipAData() {
  const nodes = [], cables = [];
  const addN = (id, type, label, sublabel, x, y, w, h, color, params = {}) => {
    const cat = CATALOG.find(c => c.type === type) || {};
    nodes.push({
      id, type, label, sublabel, x, y, w: w || cat.w || 124, h: h || cat.h || 64,
      color: color || cat.color || '#38bdf8',
      params: Object.assign({}, JSON.parse(JSON.stringify(cat.defaults || {})), params),
      live: { energized: false, voltage: 0, sourceOrigin: 'DEAD', kw: 0, kva: 0, amps: 0, loadingPct: 0 }
    });
  };
  const addC = (id, fromId, fromPort, toId, toPort, presetKey, colorOverride) => {
    const pr = CABLE_PRESETS[presetKey] || CABLE_PRESETS.LV160;
    cables.push({
      id, fromId, fromPort, toId, toPort,
      spec: pr.spec, ampacity: pr.ampacity, lengthM: pr.lengthM,
      color: colorOverride || pr.color, style: pr.style,
      live: { energized: false, sourceOrigin: 'DEAD', voltage: 0, kw: 0, amps: 0, loadingPct: 0, vdropPct: 0, flowDir: 1 }
    });
  };

  const zones = [
    { id: 'z1', title: 'ZONE 1: 20kV UTILITY, MVSB-A1/B1, CASTELL KEY BOX & BIDIRECTIONAL BUS-TIE (SL-001..006)', x: 30, y: 20, w: 4100, h: 400, color: '#ef4444' },
    { id: 'z2', title: 'ZONE 2: 20kV SF6 RMU RINGS (IT RING + MECH RING + BS RING)', x: 30, y: 440, w: 4100, h: 165, color: '#22d3ee' },
    { id: 'z3', title: 'ZONE 3: 4x IT PTU (TR-ACB + GEN-MOD ACB + GEN-ACB + UPS ACBs + DUAL-SOURCE AUX ATS • SL-201..224)', x: 30, y: 625, w: 1720, h: 1080, color: '#22c55e' },
    { id: 'z4', title: 'ZONE 4: DATA HALL A-DH-1SGA — DR 3+1 DISTRIBUTION (AC + LC RACKS)', x: 30, y: 1725, w: 1720, h: 370, color: '#38bdf8' },
    { id: 'z5', title: 'ZONE 5: PTU MECHANICAL 1 & 2 (FULL TR-ACB, GEN-ACB, UPS ACBs, AUX ATS, SLP, FWU, HCU, CHWP VFD • SL-301..312)', x: 1780, y: 625, w: 1360, h: 1470, color: '#facc15' },
    { id: 'z6', title: 'ZONE 6: PTU BUILDING SERVICES (FULL TR-ACB, GEN-ACB, AUX ATS, A-SLP-1-BS1 UPS ACBs, MUWP, CRAC, ELV • SL-401..402)', x: 3170, y: 625, w: 960, h: 1470, color: '#c084fc' }
  ];

  // --- ZONE 1: 20kV MVSB-A1 & MVSB-B1 + CASTELL KEY BOX ---
  addN('SRC-A', 'SOURCE_20KV', '20kV SOURCE A', 'PLN / Sub B (120MW)', 520, 52, 200, 58, '#ef4444', { voltage: 20000, energized: true });
  addN('SRC-B', 'SOURCE_20KV', '20kV SOURCE B', 'CLS / Sub A (120MW)', 2660, 52, 200, 58, '#e2e8f0', { voltage: 20000, energized: true });

  addN('VCB-101', 'VCB_20KV', 'VCB 101 (IN-A)', '1250A • Key-101', 558, 134, 124, 68, '#ef4444', { rating: 1250, closed: true, keyReq: 'Key-101' });
  addN('VCB-201', 'VCB_20KV', 'VCB 201 (IN-B)', '1250A • Key-201', 2698, 134, 124, 68, '#e2e8f0', { rating: 1250, closed: true, keyReq: 'Key-201' });

  addN('MVSB-A1', 'BUSBAR_20KV', 'A-MVP-A1 (20kV MVSB-A2 • 1250A 25kA/1s)', '', 80, 228, 1360, 32, '#ef4444', { rating: 1250 });
  addN('MVSB-B1', 'BUSBAR_20KV', 'A-MVP-B1 (20kV MVSB-B2 • 1250A 25kA/1s)', '', 1920, 228, 2080, 32, '#e2e8f0', { rating: 1250 });

  addN('VCB-107', 'VCB_20KV', 'VCB 107 (TIE-A)', '1250A • Key-107', 1320, 304, 124, 68, '#facc15', { rating: 1250, closed: false, keyReq: 'Key-107' });
  addN('KEY-BOX', 'CASTELL_BOX', 'KEY EXCHANGE BOX', 'Castell A2 ↔ B2', 1600, 272, 166, 120, '#facc15');
  addN('VCB-202', 'VCB_20KV', 'VCB 202 (TIE-B)', '1250A • Key-202', 1920, 304, 124, 68, '#facc15', { rating: 1250, closed: false, keyReq: 'Key-202' });

  // Outgoing MV VCBs
  addN('VCB-102', 'VCB_20KV', 'VCB 102', '630A → RMU-A1', 180, 304, 118, 68, '#22c55e', { rating: 630, closed: true });
  addN('VCB-103', 'VCB_20KV', 'VCB 103', '630A → RMU-B1', 600, 304, 118, 68, '#e879f9', { rating: 630, closed: true });
  addN('VCB-104', 'VCB_20KV', 'VCB 104', '630A → MECH1', 1020, 304, 118, 68, '#22c55e', { rating: 630, closed: true });

  addN('VCB-203', 'VCB_20KV', 'VCB 203', '630A → RMU-C1', 2140, 304, 118, 68, '#facc15', { rating: 630, closed: true });
  addN('VCB-204', 'VCB_20KV', 'VCB 204', '630A → RMU-D1', 2400, 304, 118, 68, '#22d3ee', { rating: 630, closed: true });
  addN('VCB-205', 'VCB_20KV', 'VCB 205', '630A → MECH2', 2740, 304, 118, 68, '#e879f9', { rating: 630, closed: true });
  addN('VCB-206', 'VCB_20KV', 'VCB 206', '630A → BS1', 3500, 304, 118, 68, '#c084fc', { rating: 630, closed: true });

  addC('C-SA', 'SRC-A', 'out', 'VCB-101', 'in1', 'MV300', '#ef4444');
  addC('C-101', 'VCB-101', 'out', 'MVSB-A1', 'in1', 'MV300', '#ef4444');
  addC('C-SB', 'SRC-B', 'out', 'VCB-201', 'in1', 'MV300', '#e2e8f0');
  addC('C-201', 'VCB-201', 'out', 'MVSB-B1', 'in1', 'MV300', '#e2e8f0');
  addC('C-107', 'MVSB-A1', 'out', 'VCB-107', 'in1', 'MV300', '#facc15');
  addC('C-202', 'MVSB-B1', 'out', 'VCB-202', 'in1', 'MV300', '#facc15');
  addC('C-TIE', 'VCB-107', 'tieR', 'VCB-202', 'tieL', 'MV300', '#facc15');

  addC('C-102', 'MVSB-A1', 'out', 'VCB-102', 'in1', 'MV185', '#22c55e');
  addC('C-103', 'MVSB-A1', 'out', 'VCB-103', 'in1', 'MV185', '#e879f9');
  addC('C-104', 'MVSB-A1', 'out', 'VCB-104', 'in1', 'MV185', '#22c55e');
  addC('C-203', 'MVSB-B1', 'out', 'VCB-203', 'in1', 'MV185', '#facc15');
  addC('C-204', 'MVSB-B1', 'out', 'VCB-204', 'in1', 'MV185', '#22d3ee');
  addC('C-205', 'MVSB-B1', 'out', 'VCB-205', 'in1', 'MV185', '#e879f9');
  addC('C-206', 'MVSB-B1', 'out', 'VCB-206', 'in1', 'MV185', '#c084fc');

  // --- ZONE 2: 20kV RMU RINGS ---
  addN('RMU-A1', 'RMU_3WAY', 'A-RMU-2-A1', '630A SF6 • Train A', 160, 495, 146, 72, '#22c55e');
  addN('RMU-B1', 'RMU_3WAY', 'A-RMU-2-B1', '630A SF6 • Train B', 580, 495, 146, 72, '#e879f9');
  addN('RMU-C1', 'RMU_3WAY', 'A-RMU-2-C1', '630A SF6 • Train C', 1000, 495, 146, 72, '#facc15');
  addN('RMU-D1', 'RMU_3WAY', 'A-RMU-2-D1', '630A SF6 • Train D', 1420, 495, 146, 72, '#22d3ee');

  addN('RMU-MECH1', 'RMU_3WAY', 'A-RMU-1-MECH1', '630A SF6 • Mech 1', 2020, 495, 152, 72, '#22c55e');
  addN('RMU-MECH2', 'RMU_3WAY', 'A-RMU-1-MECH2', '630A SF6 • Mech 2', 2700, 495, 152, 72, '#e879f9');
  addN('RMU-BS1', 'RMU_3WAY', 'A-RMU-1-BS1', '630A SF6 • Bldg Svc', 3480, 495, 152, 72, '#c084fc');

  addC('C-RMU-A', 'VCB-102', 'out', 'RMU-A1', 'in1', 'MV185', '#22c55e');
  addC('C-RMU-B', 'VCB-103', 'out', 'RMU-B1', 'in1', 'MV185', '#e879f9');
  addC('C-RMU-C', 'VCB-203', 'out', 'RMU-C1', 'in1', 'MV185', '#facc15');
  addC('C-RMU-D', 'VCB-204', 'out', 'RMU-D1', 'in1', 'MV185', '#22d3ee');
  addC('C-RMU-M1', 'VCB-104', 'out', 'RMU-MECH1', 'in1', 'MV185', '#22c55e');
  addC('C-RMU-M2', 'VCB-205', 'out', 'RMU-MECH2', 'in1', 'MV185', '#e879f9');
  addC('C-RMU-BS', 'VCB-206', 'out', 'RMU-BS1', 'in1', 'MV185', '#c084fc');

  // --- ZONE 3: 4x IT POWER TRAIN UNITS (FULL ACB + DUAL-SOURCE AUX) ---
  addN('LB-BUS', 'LOADBANK_BUS', 'IP66 ALUMINIUM BUSBAR (3200A 3P+N+E) — GENERATOR LOAD TESTING', '', 60, 660, 1660, 26, '#f97316');

  const itTrains = [
    { k: 'A', x: 60,  col: '#22c55e', rmu: 'RMU-A1' },
    { k: 'B', x: 480, col: '#e879f9', rmu: 'RMU-B1' },
    { k: 'C', x: 900, col: '#facc15', rmu: 'RMU-C1' },
    { k: 'D', x: 1320,col: '#22d3ee', rmu: 'RMU-D1' }
  ];

  itTrains.forEach(tr => {
    addN(`TR-${tr.k}`, 'TRAFO_20_04', `TR-${tr.k}1 2500kVA`, '20kV/400V Z=6%', tr.x + 10, 710, 130, 64, tr.col, { kva: 2500 });
    addN(`GEN-${tr.k}`, 'GEN_DIESEL', `A-GEN-2-${tr.k}1`, '1800kW / 2000kVA', tr.x + 170, 710, 136, 64, '#f97316', { kwCap: 1800, mode: 'AUTO', train: tr.k });
    addN(`ISOLB-${tr.k}`, 'ISO_LOADBANK', `ISO-LB-${tr.k}`, '4000A 4P Loadbank', tr.x + 314, 714, 86, 56, '#f97316', { rating: 4000, closed: false });
    addN(`GMOD-${tr.k}`, 'ACB_400V', `G-MOD ACB ${tr.k}`, '4000A 4P Gen Mod', tr.x + 176, 800, 124, 60, '#f97316', { rating: 4000, closed: true });

    addN(`ACBU-${tr.k}`, 'ACB_400V', `ACB-TR-${tr.k}`, '4000A 4P Micro 5.0X', tr.x + 14, 886, 124, 62, tr.col, { rating: 4000, closed: true, interlockWith: `ACBG-${tr.k}` });
    addN(`ACBG-${tr.k}`, 'ACB_400V', `ACB-GEN-${tr.k}`, '4000A 4P Interlock', tr.x + 176, 886, 124, 62, '#f97316', { rating: 4000, closed: false, interlockWith: `ACBU-${tr.k}` });

    addN(`BUS-${tr.k}`, 'BUSBAR_400V', `A-PTU-2-${tr.k}1 MAIN BUS (4000A 50kA)`, '', tr.x + 10, 976, 380, 28, tr.col, { rating: 4000 });

    // UPS Stage + Bypass ACB
    addN(`UPSIN-${tr.k}`, 'ACB_400V', `UPS-IN ACB`, '3x1250A 4P', tr.x + 14, 1030, 114, 58, tr.col, { rating: 3200, closed: true });
    addN(`BYP-${tr.k}`, 'ACB_400V', `BYP ACB ${tr.k}`, '3200A Maint Byp', tr.x + 146, 1030, 114, 58, '#94a3b8', { rating: 3200, closed: false, interlockWith: `UPSOUT-${tr.k}` });
    addN(`UPS-${tr.k}`, 'UPS_MODULAR', `UPS-${tr.k}1 (3x600kVA)`, '1800kVA Li-Ion', tr.x + 10, 1114, 152, 70, tr.col, { kva: 1800, soc: 98.5, mode: 'ONLINE' });
    addN(`UPSOUT-${tr.k}`, 'ACB_400V', `UPS-OUT ACB`, '3200A 4P', tr.x + 24, 1210, 124, 58, tr.col, { rating: 3200, closed: true, interlockWith: `BYP-${tr.k}` });

    // Dual-Source PTU Aux (Pre-UPS & Post-UPS -> ATS-AUX -> CTRL/BMS)
    addN(`PREAUX-${tr.k}`, 'MCCB_400V', `PRE-AUX ${tr.k}`, '160A (Main Bus)', tr.x + 280, 1030, 106, 54, '#94a3b8', { rating: 160, closed: true });
    addN(`POSTAUX-${tr.k}`, 'MCCB_400V', `POST-AUX ${tr.k}`, '160A (UPS Bus)', tr.x + 280, 1210, 106, 54, '#38bdf8', { rating: 160, closed: true });
    addN(`ATSAUX-${tr.k}`, 'ATS_4P', `AUX ATS ${tr.k}`, '160A S1:Pre|S2:Post', tr.x + 266, 1300, 126, 62, '#facc15', { rating: 160, mode: 'AUTO', activeSrc: 1 });
    addN(`CTRL-${tr.k}`, 'PTU_AUX_LOAD', `CTRL/BMS ${tr.k}`, 'DDC • Fan • Ltg', tr.x + 266, 1392, 126, 56, '#94a3b8', { kw: 18, pf: 0.92, running: true });

    // 3200A UPS Bus & Outgoing ACB
    addN(`UBUS-${tr.k}`, 'BUSBAR_400V', `UPS OUT BUS 3200A (${tr.k})`, '', tr.x + 10, 1300, 236, 28, tr.col, { rating: 3200 });
    addN(`ACBO-${tr.k}`, 'ACB_400V', `OUT-ACB ${tr.k}`, '3200A → HIRDS', tr.x + 66, 1360, 124, 62, tr.col, { rating: 3200, closed: true });

    // Cables for IT Train
    addC(`C-TR-${tr.k}`, tr.rmu, 'out', `TR-${tr.k}`, 'in1', 'MV185', tr.col);
    addC(`C-TU-${tr.k}`, `TR-${tr.k}`, 'out', `ACBU-${tr.k}`, 'in1', 'LV500', tr.col);
    addC(`C-GM-${tr.k}`, `GEN-${tr.k}`, 'out', `GMOD-${tr.k}`, 'in1', 'LV500', '#f97316');
    addC(`C-LB-${tr.k}`, `GEN-${tr.k}`, 'out', `ISOLB-${tr.k}`, 'in1', 'BUS3200', '#f97316');
    addC(`C-LBB-${tr.k}`, `ISOLB-${tr.k}`, 'in1', 'LB-BUS', 'out', 'BUS3200', '#f97316');
    addC(`C-GG-${tr.k}`, `GMOD-${tr.k}`, 'out', `ACBG-${tr.k}`, 'in1', 'LV500', '#f97316');
    addC(`C-UB-${tr.k}`, `ACBU-${tr.k}`, 'out', `BUS-${tr.k}`, 'in1', 'LV500', tr.col);
    addC(`C-GB-${tr.k}`, `ACBG-${tr.k}`, 'out', `BUS-${tr.k}`, 'in2', 'LV500', '#f97316');
    addC(`C-BUI-${tr.k}`, `BUS-${tr.k}`, 'out', `UPSIN-${tr.k}`, 'in1', 'LV500', tr.col);
    addC(`C-BBY-${tr.k}`, `BUS-${tr.k}`, 'out', `BYP-${tr.k}`, 'in1', 'LV500', '#94a3b8');
    addC(`C-UIU-${tr.k}`, `UPSIN-${tr.k}`, 'out', `UPS-${tr.k}`, 'in1', 'LV500', tr.col);
    addC(`C-UUO-${tr.k}`, `UPS-${tr.k}`, 'out', `UPSOUT-${tr.k}`, 'in1', 'LV500', tr.col);
    addC(`C-UOB-${tr.k}`, `UPSOUT-${tr.k}`, 'out', `UBUS-${tr.k}`, 'in1', 'LV500', tr.col);
    addC(`C-BYB-${tr.k}`, `BYP-${tr.k}`, 'out', `UBUS-${tr.k}`, 'in2', 'LV500', '#94a3b8');
    addC(`C-UBO-${tr.k}`, `UBUS-${tr.k}`, 'out', `ACBO-${tr.k}`, 'in1', 'LV500', tr.col);
    addC(`C-OH-${tr.k}`, `ACBO-${tr.k}`, 'out', 'HIRDS-1SGA', 'in1', 'LV500', tr.col);

    // Dual-source Aux cables
    addC(`C-PA1-${tr.k}`, `BUS-${tr.k}`, 'out', `PREAUX-${tr.k}`, 'in1', 'LV160', '#94a3b8');
    addC(`C-PA2-${tr.k}`, `UBUS-${tr.k}`, 'out', `POSTAUX-${tr.k}`, 'in1', 'LV160', '#38bdf8');
    addC(`C-AA1-${tr.k}`, `PREAUX-${tr.k}`, 'out', `ATSAUX-${tr.k}`, 'in1', 'LV160', '#94a3b8');
    addC(`C-AA2-${tr.k}`, `POSTAUX-${tr.k}`, 'out', `ATSAUX-${tr.k}`, 'in2', 'LV160', '#38bdf8');
    addC(`C-AC-${tr.k}`, `ATSAUX-${tr.k}`, 'out', `CTRL-${tr.k}`, 'in1', 'LV160', '#facc15');
  });

  // --- ZONE 4: DATA HALL A-DH-1SGA (DR 3+1) ---
  addN('HIRDS-1SGA', 'HIRDS_CBSDS', 'HIRDS 3200A CBSDS / CABLE TRANSFER BOX (A-DH-1SGA)', 'Demarcation: BY KIP / BY OTHERS • DR 3+1 Auto-Share', 240, 1765, 1260, 64, '#38bdf8', { rating: 3200 });
  addN('BUSWAY-AC', 'BUSWAY_3200A', '3200A BUSWAY → 600A IN-ROW (AC)', '', 280, 1865, 440, 30, '#22c55e', { rating: 3200 });
  addN('BUSWAY-LC', 'BUSWAY_3200A', '3200A BUSWAY → 600A IN-ROW (LC)', '', 1020, 1865, 440, 30, '#22d3ee', { rating: 3200 });
  addN('RACK-AC', 'IT_RACK_ROW', 'ROW-1 / ROW-2 (AC RACKS)', 'Air-Cooled IT Load (DR 3+1)', 370, 1935, 260, 72, '#22c55e', { kw: 2200, pf: 0.96 });
  addN('RACK-LC', 'IT_RACK_ROW', 'ROW-3 / ROW-4 (LC RACKS)', 'Liquid-Cooled AI Racks (DR 3+1)', 1110, 1935, 260, 72, '#22d3ee', { kw: 2400, pf: 0.96 });

  addC('C-HAC', 'HIRDS-1SGA', 'out', 'BUSWAY-AC', 'in1', 'BUS3200', '#22c55e');
  addC('C-HLC', 'HIRDS-1SGA', 'out', 'BUSWAY-LC', 'in1', 'BUS3200', '#22d3ee');
  addC('C-RAC', 'BUSWAY-AC', 'out', 'RACK-AC', 'in1', 'BUS3200', '#22c55e');
  addC('C-RLC', 'BUSWAY-LC', 'out', 'RACK-LC', 'in1', 'BUS3200', '#22d3ee');

  // --- ZONE 5: PTU MECHANICAL 1 & 2 (FULL TR-ACB, GEN-MOD ACB, GEN-ACB, UPS ACBs, DUAL AUX ATS) ---
  const mechs = [
    { k: 'M1', num: '1', x: 1810, col: '#22c55e', rmu: 'RMU-MECH1' },
    { k: 'M2', num: '2', x: 2490, col: '#e879f9', rmu: 'RMU-MECH2' }
  ];
  mechs.forEach(m => {
    addN(`TR-${m.k}`, 'TRAFO_20_04', `TR-MECH${m.num} 2500kVA`, '20kV/400V Z=6%', m.x + 20, 675, 138, 64, m.col, { kva: 2500 });
    addN(`GEN-${m.k}`, 'GEN_DIESEL', `A-GEN-1-MECH${m.num}`, '1800kW / 2000kVA', m.x + 210, 675, 146, 64, '#f97316', { kwCap: 1800, mode: 'AUTO', train: m.k });
    addN(`ISOLB-${m.k}`, 'ISO_LOADBANK', `ISO-LB-M${m.num}`, '4000A 4P LB', m.x + 372, 678, 102, 56, '#f97316', { rating: 4000, closed: false });

    // Generator Module ACB (4000A 4P)
    addN(`GMOD-${m.k}`, 'ACB_400V', `ACB-GMOD-M${m.num}`, '4000A 4P Gen Mod', m.x + 218, 765, 132, 60, '#f97316', { rating: 4000, closed: true });

    // Incoming TR ACB & Incoming GEN ACB (4000A 4P Withdrawable, Micrologic 5.0X, CT 4000/5A, PM, INTERLOCKED)
    addN(`ACBU-${m.k}`, 'ACB_400V', `ACB-TR-MECH${m.num}`, '4000A 4P Micro 5.0X', m.x + 22, 855, 136, 64, m.col, { rating: 4000, closed: true, interlockWith: `ACBG-${m.k}` });
    addN(`ACBG-${m.k}`, 'ACB_400V', `ACB-GEN-MECH${m.num}`, '4000A 4P Interlock', m.x + 216, 855, 136, 64, '#f97316', { rating: 4000, closed: false, interlockWith: `ACBU-${m.k}` });

    // 4000A Main LV Busbar
    addN(`BUS-${m.k}`, 'BUSBAR_400V', `A-PTU-1-MECH${m.num} MAIN BUS (4000A 50kA 1s)`, '', m.x + 15, 950, 560, 28, m.col, { rating: 4000 });

    // UPS Stage inside PTU MECH (UPS IN ACB -> 3x600kVA UPS -> UPS OUT ACB + BYP ACB)
    addN(`UPSIN-${m.k}`, 'ACB_400V', `ACB-UPS-IN-M${m.num}`, '3x1250A 4P', m.x + 20, 1008, 126, 60, m.col, { rating: 3200, closed: true });
    addN(`BYP-${m.k}`, 'ACB_400V', `ACB-BYP-M${m.num}`, '3200A Maint Byp', m.x + 170, 1008, 126, 60, '#94a3b8', { rating: 3200, closed: false, interlockWith: `UPSOUT-${m.k}` });
    addN(`UPS-${m.k}`, 'UPS_MODULAR', `UPS-MECH${m.num} (3x600kVA)`, '1800kVA Parallel', m.x + 15, 1094, 158, 70, m.col, { kva: 1800, soc: 98.5, mode: 'ONLINE' });
    addN(`UPSOUT-${m.k}`, 'ACB_400V', `ACB-UPS-OUT-M${m.num}`, '3200A 4P', m.x + 26, 1190, 132, 60, m.col, { rating: 3200, closed: true, interlockWith: `BYP-${m.k}` });

    // Dual-Source PTU MECH Aux (Pre-UPS + Post-UPS -> ATS-AUX-MECH -> CTRL/DDC/BMS)
    addN(`PREAUX-${m.k}`, 'MCCB_400V', `PRE-AUX M${m.num}`, '160A TPN (Main)', m.x + 340, 1008, 114, 56, '#94a3b8', { rating: 160, closed: true });
    addN(`POSTAUX-${m.k}`, 'MCCB_400V', `POST-AUX M${m.num}`, '160A TPN (UPS)', m.x + 470, 1008, 114, 56, '#38bdf8', { rating: 160, closed: true });
    addN(`ATSAUX-${m.k}`, 'ATS_4P', `ATS-AUX-MECH${m.num}`, '160A S1:Pre|S2:Post', m.x + 390, 1100, 142, 64, '#facc15', { rating: 160, mode: 'AUTO', activeSrc: 1 });
    addN(`CTRL-${m.k}`, 'PTU_AUX_LOAD', `CTRL/DDC/BMS M${m.num}`, 'Control Power', m.x + 390, 1192, 142, 56, '#94a3b8', { kw: 16, pf: 0.92, running: true });

    // 3200A UPS Bus -> Outgoing ACB -> A-SLP-1-MECH
    addN(`UBUS-${m.k}`, 'BUSBAR_400V', `BUS-3200A-MECH${m.num} (UPS OUT)`, '', m.x + 15, 1280, 290, 28, m.col, { rating: 3200 });
    addN(`ACBO-${m.k}`, 'ACB_400V', `ACB-OUT-M${m.num}`, '3200A → A-SLP', m.x + 95, 1335, 130, 60, m.col, { rating: 3200, closed: true });
    addN(`SLP-${m.k}`, 'BUSBAR_400V', `A-SLP-1-MECH${m.num} (3200A SUB-LV)`, '', m.x + 15, 1425, 360, 30, m.col, { rating: 3200 });

    // Cables for PTU MECH
    addC(`C-TR-${m.k}`, m.rmu, 'out', `TR-${m.k}`, 'in1', 'MV185', m.col);
    addC(`C-TU-${m.k}`, `TR-${m.k}`, 'out', `ACBU-${m.k}`, 'in1', 'LV500', m.col);
    addC(`C-GM-${m.k}`, `GEN-${m.k}`, 'out', `GMOD-${m.k}`, 'in1', 'LV500', '#f97316');
    addC(`C-LB-${m.k}`, `GEN-${m.k}`, 'out', `ISOLB-${m.k}`, 'in1', 'BUS3200', '#f97316');
    addC(`C-GG-${m.k}`, `GMOD-${m.k}`, 'out', `ACBG-${m.k}`, 'in1', 'LV500', '#f97316');
    addC(`C-UB-${m.k}`, `ACBU-${m.k}`, 'out', `BUS-${m.k}`, 'in1', 'LV500', m.col);
    addC(`C-GB-${m.k}`, `ACBG-${m.k}`, 'out', `BUS-${m.k}`, 'in2', 'LV500', '#f97316');
    addC(`C-BUI-${m.k}`, `BUS-${m.k}`, 'out', `UPSIN-${m.k}`, 'in1', 'LV500', m.col);
    addC(`C-BBY-${m.k}`, `BUS-${m.k}`, 'out', `BYP-${m.k}`, 'in1', 'LV500', '#94a3b8');
    addC(`C-UIU-${m.k}`, `UPSIN-${m.k}`, 'out', `UPS-${m.k}`, 'in1', 'LV500', m.col);
    addC(`C-UUO-${m.k}`, `UPS-${m.k}`, 'out', `UPSOUT-${m.k}`, 'in1', 'LV500', m.col);
    addC(`C-UOB-${m.k}`, `UPSOUT-${m.k}`, 'out', `UBUS-${m.k}`, 'in1', 'LV500', m.col);
    addC(`C-BYB-${m.k}`, `BYP-${m.k}`, 'out', `UBUS-${m.k}`, 'in2', 'LV500', '#94a3b8');
    addC(`C-UBO-${m.k}`, `UBUS-${m.k}`, 'out', `ACBO-${m.k}`, 'in1', 'LV500', m.col);
    addC(`C-OSLP-${m.k}`, `ACBO-${m.k}`, 'out', `SLP-${m.k}`, 'in1', 'LV500', m.col);

    // Aux Dual-Source Cables
    addC(`C-PA1-${m.k}`, `BUS-${m.k}`, 'out', `PREAUX-${m.k}`, 'in1', 'LV160', '#94a3b8');
    addC(`C-PA2-${m.k}`, `UBUS-${m.k}`, 'out', `POSTAUX-${m.k}`, 'in1', 'LV160', '#38bdf8');
    addC(`C-AA1-${m.k}`, `PREAUX-${m.k}`, 'out', `ATSAUX-${m.k}`, 'in1', 'LV160', '#94a3b8');
    addC(`C-AA2-${m.k}`, `POSTAUX-${m.k}`, 'out', `ATSAUX-${m.k}`, 'in2', 'LV160', '#38bdf8');
    addC(`C-AC-${m.k}`, `ATSAUX-${m.k}`, 'out', `CTRL-${m.k}`, 'in1', 'LV160', '#facc15');
  });

  // Downstream Mechanical Distribution (FWU, HCU, CHWP ATS + VFDs)
  addN('UDB-FWU', 'MCCB_400V', 'A-UDB-FWU-1SGA', '800A • ZCT 100mA', 1840, 1520, 146, 62, '#38bdf8', { rating: 800, closed: true });
  addN('ATS-HCU', 'ATS_4P', 'A-UDB-HCU ATS', '630A 4P Dual-Feed', 2160, 1520, 148, 64, '#facc15', { rating: 630, mode: 'AUTO', activeSrc: 1 });
  addN('ATS-CHWP', 'ATS_4P', 'A-MCC-CHWP ATS', '400A 4P Dual-Feed', 2620, 1520, 152, 64, '#10b981', { rating: 400, mode: 'AUTO', activeSrc: 1 });

  addN('FWU-1', 'LOAD_FWU', 'FWU-1..4 Bank', '4x59kW (125AT)', 1840, 1650, 142, 64, '#38bdf8', { kw: 236, pf: 0.90, running: true });
  addN('HCU-1', 'LOAD_HCU', 'HCU/CDU Bank', '4x18kW (40AT)', 2160, 1650, 142, 64, '#facc15', { kw: 72, pf: 0.91, running: true });
  addN('VFD-CT', 'VFD_STARTER', 'VFD-CT PUMP', '37kW • 80AT', 2460, 1650, 134, 74, '#10b981', { kwCap: 37, hz: 46, running: true, pf: 0.88 });
  addN('VFD-LCT', 'VFD_STARTER', 'VFD-LCT TOWER', '37kW • 80AT', 2625, 1650, 134, 74, '#10b981', { kwCap: 37, hz: 42, running: true, pf: 0.88 });
  addN('VFD-FW', 'VFD_STARTER', 'VFD-FW PUMP', '55kW • 125AT', 2790, 1650, 134, 74, '#10b981', { kwCap: 55, hz: 48, running: true, pf: 0.89 });

  addC('C-UFWU', 'SLP-M1', 'out', 'UDB-FWU', 'in1', 'LV240', '#38bdf8');
  addC('C-AHCU1', 'SLP-M1', 'out', 'ATS-HCU', 'in1', 'LV185', '#22c55e');
  addC('C-AHCU2', 'SLP-M2', 'out', 'ATS-HCU', 'in2', 'LV185', '#e879f9');
  addC('C-ACHW1', 'SLP-M1', 'out', 'ATS-CHWP', 'in1', 'LV185', '#22c55e');
  addC('C-ACHW2', 'SLP-M2', 'out', 'ATS-CHWP', 'in2', 'LV185', '#e879f9');
  addC('C-FWU1', 'UDB-FWU', 'out', 'FWU-1', 'in1', 'LV160', '#38bdf8');
  addC('C-HCU1', 'ATS-HCU', 'out', 'HCU-1', 'in1', 'LV160', '#facc15');
  addC('C-VCT', 'ATS-CHWP', 'out', 'VFD-CT', 'in1', 'LV160', '#10b981');
  addC('C-VLCT', 'ATS-CHWP', 'out', 'VFD-LCT', 'in1', 'LV160', '#10b981');
  addC('C-VFW', 'ATS-CHWP', 'out', 'VFD-FW', 'in1', 'LV160', '#10b981');

  // --- ZONE 6: PTU BUILDING SERVICES (SL-401 & SL-402 FULL ACB CHAIN) ---
  const bx = 3200;
  addN('TR-BS1', 'TRAFO_20_04', 'TR-BS1 2500kVA', '20kV/400V Z=6%', bx + 40, 675, 140, 64, '#c084fc', { kva: 2500 });
  addN('GEN-BS1', 'GEN_DIESEL', 'A-GEN-1-BS1', '1800kW / 2000kVA', bx + 260, 675, 146, 64, '#f97316', { kwCap: 1800, mode: 'AUTO', train: 'BS1' });
  addN('ISOLB-BS1', 'ISO_LOADBANK', 'ISO-LB-BS1', '4000A 4P LB', bx + 430, 678, 108, 56, '#f97316', { rating: 4000, closed: false });

  // Generator Module ACB (4000A 4P)
  addN('GMOD-BS1', 'ACB_400V', 'ACB-GMOD-BS1', '4000A 4P Gen Mod', bx + 266, 765, 134, 60, '#f97316', { rating: 4000, closed: true });

  // Incoming TR ACB & Incoming GEN ACB (4000A 4P Withdrawable, Micrologic 5.0X, INTERLOCKED)
  addN('ACBU-BS1', 'ACB_400V', 'ACB-TR-BS1', '4000A 4P Micro 5.0X', bx + 42, 855, 136, 64, '#c084fc', { rating: 4000, closed: true, interlockWith: 'ACBG-BS1' });
  addN('ACBG-BS1', 'ACB_400V', 'ACB-GEN-BS1', '4000A 4P Interlock', bx + 266, 855, 136, 64, '#f97316', { rating: 4000, closed: false, interlockWith: 'ACBU-BS1' });

  // Main LV Busbar A-PTU-1-BS1 (4000A 50kA 1s)
  addN('BUS-BS1', 'BUSBAR_400V', 'A-PTU-1-BS1 MAIN BUS (4000A 50kA 1s)', '', bx + 20, 950, 860, 30, '#c084fc', { rating: 4000 });

  // Non-UPS Essential Feeders from BUS-BS1
  addN('EMDB-MUWP', 'LOAD_MUWP_FUEL', 'A-EMDB-MUWP', '160AT • Make-Up Water', bx + 20, 1060, 156, 64, '#a855f7', { kw: 30, pf: 0.86, running: true });
  addN('EMDB-CRAC', 'PANEL_CRAC_LTG', 'A-EMDB-CRAC', '630AT • CRAC & Ltg', bx + 195, 1060, 156, 64, '#c084fc', { kw: 145, pf: 0.92, running: true });

  // Feeder ACB 1250A -> A-SLP-1-BS1 (UPS Stage + Bypass ACB -> BUS-UPS-BS1 -> A-UMDB-ELV)
  addN('ACB-SLP-BS1', 'ACB_400V', 'ACB-FEED-SLP-BS1', '1250A 4P → A-SLP', bx + 410, 1020, 146, 60, '#c084fc', { rating: 1250, closed: true });
  addN('BUS-1250-BS1', 'BUSBAR_400V', 'A-SLP-1-BS1 (1250A BUS)', '', bx + 380, 1110, 260, 28, '#c084fc', { rating: 1250 });
  addN('UPSIN-BS1', 'ACB_400V', 'ACB-UPS-IN-BS1', '1000A 4P', bx + 380, 1168, 124, 58, '#c084fc', { rating: 1000, closed: true });
  addN('BYP-BS1', 'ACB_400V', 'ACB-BYP-BS1', '1000A Maint Byp', bx + 520, 1168, 124, 58, '#94a3b8', { rating: 1000, closed: false, interlockWith: 'UPSOUT-BS1' });
  addN('UPS-BS1', 'UPS_MODULAR', 'UPS-BS1 (600kVA)', 'Essential ELV UPS', bx + 370, 1256, 154, 70, '#c084fc', { kva: 600, soc: 99.0, mode: 'ONLINE' });
  addN('UPSOUT-BS1', 'ACB_400V', 'ACB-UPS-OUT-BS1', '1000A 4P', bx + 380, 1354, 128, 58, '#c084fc', { rating: 1000, closed: true, interlockWith: 'BYP-BS1' });
  addN('BUS-UPS-BS1', 'BUSBAR_400V', 'BUS-UPS-BS1 (ESSENTIAL UPS)', '', bx + 380, 1442, 270, 28, '#d8b4fe', { rating: 1000 });
  addN('UMDB-ELV', 'PANEL_ELV_NOC', 'A-UMDB-ELV / NOC', 'FCC•SOC•MDF•RPP•PLC', bx + 430, 1510, 180, 68, '#d8b4fe', { kw: 88, pf: 0.95, running: true });

  // PTU BS1 Dual-Source Aux (Pre-UPS + Post-UPS -> ATS-AUX-BS1 -> CTRL/EXH/DEHUM)
  addN('PREAUX-BS1', 'MCCB_400V', 'PRE-AUX BS1', '160A (Main Bus)', bx + 680, 1020, 114, 56, '#94a3b8', { rating: 160, closed: true });
  addN('POSTAUX-BS1', 'MCCB_400V', 'POST-AUX BS1', '160A (UPS Bus)', bx + 680, 1430, 114, 56, '#d8b4fe', { rating: 160, closed: true });
  addN('ATSAUX-BS1', 'ATS_4P', 'ATS-AUX-BS1', '160A S1:Pre|S2:Post', bx + 730, 1230, 142, 64, '#facc15', { rating: 160, mode: 'AUTO', activeSrc: 1 });
  addN('CTRL-BS1', 'PTU_AUX_LOAD', 'CTRL/EXH/DEHUM', 'BS1 Control Power', bx + 730, 1325, 142, 56, '#94a3b8', { kw: 14, pf: 0.92, running: true });

  // Cables for PTU BS1
  addC('C-TR-BS1', 'RMU-BS1', 'out', 'TR-BS1', 'in1', 'MV185', '#c084fc');
  addC('C-TU-BS1', 'TR-BS1', 'out', 'ACBU-BS1', 'in1', 'LV500', '#c084fc');
  addC('C-GM-BS1', 'GEN-BS1', 'out', 'GMOD-BS1', 'in1', 'LV500', '#f97316');
  addC('C-LB-BS1', 'GEN-BS1', 'out', 'ISOLB-BS1', 'in1', 'BUS3200', '#f97316');
  addC('C-GG-BS1', 'GMOD-BS1', 'out', 'ACBG-BS1', 'in1', 'LV500', '#f97316');
  addC('C-UB-BS1', 'ACBU-BS1', 'out', 'BUS-BS1', 'in1', 'LV500', '#c084fc');
  addC('C-GB-BS1', 'ACBG-BS1', 'out', 'BUS-BS1', 'in2', 'LV500', '#f97316');
  addC('C-BMUWP', 'BUS-BS1', 'out', 'EMDB-MUWP', 'in1', 'LV160', '#a855f7');
  addC('C-BCRAC', 'BUS-BS1', 'out', 'EMDB-CRAC', 'in1', 'LV240', '#c084fc');
  addC('C-BSLP', 'BUS-BS1', 'out', 'ACB-SLP-BS1', 'in1', 'LV240', '#c084fc');
  addC('C-SLPB', 'ACB-SLP-BS1', 'out', 'BUS-1250-BS1', 'in1', 'LV240', '#c084fc');
  addC('C-BSUI', 'BUS-1250-BS1', 'out', 'UPSIN-BS1', 'in1', 'LV240', '#c084fc');
  addC('C-BSBY', 'BUS-1250-BS1', 'out', 'BYP-BS1', 'in1', 'LV240', '#94a3b8');
  addC('C-BSUU', 'UPSIN-BS1', 'out', 'UPS-BS1', 'in1', 'LV240', '#c084fc');
  addC('C-BSUO', 'UPS-BS1', 'out', 'UPSOUT-BS1', 'in1', 'LV240', '#c084fc');
  addC('C-BSOB', 'UPSOUT-BS1', 'out', 'BUS-UPS-BS1', 'in1', 'LV240', '#d8b4fe');
  addC('C-BSBB', 'BYP-BS1', 'out', 'BUS-UPS-BS1', 'in2', 'LV240', '#94a3b8');
  addC('C-BELV', 'BUS-UPS-BS1', 'out', 'UMDB-ELV', 'in1', 'LV240', '#d8b4fe');

  // BS1 Dual-Source Aux Cables
  addC('C-PA1-BS1', 'BUS-BS1', 'out', 'PREAUX-BS1', 'in1', 'LV160', '#94a3b8');
  addC('C-PA2-BS1', 'BUS-UPS-BS1', 'out', 'POSTAUX-BS1', 'in1', 'LV160', '#d8b4fe');
  addC('C-AA1-BS1', 'PREAUX-BS1', 'out', 'ATSAUX-BS1', 'in1', 'LV160', '#94a3b8');
  addC('C-AA2-BS1', 'POSTAUX-BS1', 'out', 'ATSAUX-BS1', 'in2', 'LV160', '#d8b4fe');
  addC('C-AC-BS1', 'ATSAUX-BS1', 'out', 'CTRL-BS1', 'in1', 'LV160', '#facc15');

  return {
    nodes, cables, zones,
    castellKeys: { 'Key-101': 'BREAKER', 'Key-201': 'BREAKER', 'Key-107': 'BOX', 'Key-202': 'BOX' }
  };
}
