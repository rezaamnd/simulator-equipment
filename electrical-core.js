// =========================================================================
// 2. APPLICATION STATE & HISTORY
// =========================================================================
const STORAGE_KEY = 'dayone_kip_a_templates_v2';
let app = {
  mode: 'OPERATE',
  tool: 'SELECT',
  selectedType: null,
  selectedId: null,
  multiSelectedIds: [],
  snapToGrid: true,
  inspectorTab: 'operate',
  showGrid: true,
  nodes: [],
  cables: [],
  zones: [],
  castellKeys: { 'Key-101': 'BREAKER', 'Key-201': 'BREAKER', 'Key-107': 'BOX', 'Key-202': 'BOX' },
  logs: [],
  panX: 16, panY: 16, scale: 0.36,
  wireStart: null,
  armedTapType: null,
  history: [],
  histIdx: -1
};

function pushHistory() {
  const snap = JSON.stringify({ nodes: app.nodes, cables: app.cables, zones: app.zones, castellKeys: app.castellKeys });
  app.history = app.history.slice(0, app.histIdx + 1);
  app.history.push(snap);
  if (app.history.length > 35) app.history.shift();
  app.histIdx = app.history.length - 1;
}
function undo() {
  if (app.histIdx <= 0) return;
  app.histIdx--;
  const s = JSON.parse(app.history[app.histIdx]);
  app.nodes = s.nodes; app.cables = s.cables; app.zones = s.zones || []; app.castellKeys = s.castellKeys;
  toast('Undo berhasil.', 'info');
  runSimulation(); renderAll();
}
function redo() {
  if (app.histIdx >= app.history.length - 1) return;
  app.histIdx++;
  const s = JSON.parse(app.history[app.histIdx]);
  app.nodes = s.nodes; app.cables = s.cables; app.zones = s.zones || []; app.castellKeys = s.castellKeys;
  toast('Redo berhasil.', 'info');
  runSimulation(); renderAll();
}

// =========================================================================
// 3. NODE PORTS & ORTHOGONAL ROUTER
// =========================================================================
function getNodePorts(n) {
  const cx = n.x + n.w / 2;
  const ports = { in1: { x: cx, y: n.y }, out: { x: cx, y: n.y + n.h } };
  if (n.type === 'ATS_4P' || n.type === 'RMU_3WAY') {
    ports.in1 = { x: n.x + n.w * 0.28, y: n.y };
    ports.in2 = { x: n.x + n.w * 0.72, y: n.y };
  }
  if (['BUSBAR_20KV', 'BUSBAR_400V', 'HIRDS_CBSDS', 'LOADBANK_BUS', 'BUSWAY_3200A'].includes(n.type)) {
    ports.in1 = { x: n.x + n.w * 0.22, y: n.y };
    ports.in2 = { x: n.x + n.w * 0.78, y: n.y };
    ports.out = { x: cx, y: n.y + n.h };
    ports.tieL = { x: n.x, y: n.y + n.h / 2 };
    ports.tieR = { x: n.x + n.w, y: n.y + n.h / 2 };
  }
  if (n.type === 'VCB_20KV') {
    ports.tieL = { x: n.x, y: n.y + n.h / 2 };
    ports.tieR = { x: n.x + n.w, y: n.y + n.h / 2 };
  }
  return ports;
}
function getPortCoord(nodeId, portName) {
  const n = app.nodes.find(x => x.id === nodeId);
  if (!n) return { x: 0, y: 0 };
  const p = getNodePorts(n);
  return p[portName] || p.out || { x: n.x + n.w / 2, y: n.y + n.h / 2 };
}
function buildOrthogonalPath(p1, p2) {
  const midY = (p1.y + p2.y) / 2;
  return `M ${p1.x} ${p1.y} L ${p1.x} ${midY} L ${p2.x} ${midY} L ${p2.x} ${p2.y}`;
}

// =========================================================================
// 5. BIDIRECTIONAL GRAPH ELECTRICAL SIMULATION ENGINE
// =========================================================================
function calcAmps(kw, volts, pf = 0.92) {
  if (!kw || !volts) return 0;
  return (kw * 1000) / (1.732 * volts * pf);
}

function canNodeConduct(node) {
  if (!node.live.energized) return false;
  if (node.type === 'VCB_20KV' || node.type === 'ACB_400V') {
    return node.params.closed && node.params.racked === 'IN' && !node.params.tripped && !node.params.esClosed;
  }
  if (['MCCB_400V', 'MCB_RCCB', 'RMU_3WAY', 'ISO_LOADBANK'].includes(node.type)) {
    return node.params.closed && !node.params.tripped && !node.params.esClosed;
  }
  return true;
}

function runSimulation() {
  const nodeMap = {};
  app.nodes.forEach(n => {
    nodeMap[n.id] = n;
    n.live = { energized: false, voltage: 0, sourceOrigin: 'DEAD', kw: 0, kva: 0, amps: 0, loadingPct: 0, in1Live: false, in2Live: false, acInputLive: false, charging: false };
  });
  app.cables.forEach(c => {
    c.live = { energized: false, sourceOrigin: 'DEAD', voltage: 0, kw: 0, amps: 0, loadingPct: 0, vdropPct: 0, flowDir: 1 };
  });

  // 1. Seed active AC power sources (Utility & Running Generators)
  app.nodes.forEach(n => {
    if (n.type === 'SOURCE_20KV' && n.params.energized) {
      n.live.energized = true; n.live.voltage = n.params.voltage || 20000;
      n.live.sourceOrigin = n.id.includes('B') ? 'UTILITY-B' : 'UTILITY-A';
    }
    if (n.type === 'GEN_DIESEL' && n.params.running) {
      n.live.energized = true; n.live.voltage = 400; n.live.sourceOrigin = 'GENERATOR';
    }
  });

  // Helper: True Bidirectional Fixed-Point Voltage Propagation (order-independent, port-aware)
  const propagatePower = (maxIter = 30) => {
    for (let iter = 0; iter < maxIter; iter++) {
      let changed = false;
      app.cables.forEach(c => {
        const a = nodeMap[c.fromId], b = nodeMap[c.toId];
        if (!a || !b) return;

        const tryTransfer = (src, srcPort, dst, dstPort, dir) => {
          if (!canNodeConduct(src)) return;

          // Never backfeed into dead Utility Source or Diesel Generator
          if (dst.type === 'SOURCE_20KV' || dst.type === 'GEN_DIESEL') return;

          // Trafo direction guard: only accept MV on primary (non-out), only emit 400V on secondary (out)
          if (src.type === 'TRAFO_20_04' && srcPort !== 'out') return;
          if (dst.type === 'TRAFO_20_04' && dstPort === 'out') return;

          // UPS direction guard:
          // - UPS never backfeeds out of its rectifier input (in1/in2)
          // - Downstream bus/bypass never backfeeds into UPS output port (out)
          if (src.type === 'UPS_MODULAR' && srcPort !== 'out') return;
          if (dst.type === 'UPS_MODULAR' && dstPort === 'out') return;

          // ATS direction guard: never backfeed into ATS output port
          if (dst.type === 'ATS_4P' && dstPort === 'out') return;

          let vOut = src.live.voltage;
          if (src.type === 'TRAFO_20_04') vOut = 400;
          if (src.type === 'UPS_MODULAR') vOut = 400;

          if (dst.type === 'ATS_4P') {
            if (dstPort === 'in1' && !dst.live.in1Live) { dst.live.in1Live = true; changed = true; }
            if (dstPort === 'in2' && !dst.live.in2Live) { dst.live.in2Live = true; changed = true; }
            if (dst.params.mode === 'AUTO') {
              if (dst.params.activeSrc === 1 && !dst.live.in1Live && dst.live.in2Live) { dst.params.activeSrc = 2; changed = true; }
              else if (dst.params.activeSrc === 2 && !dst.live.in2Live && dst.live.in1Live) { dst.params.activeSrc = 1; changed = true; }
            }
            const useThis = (dst.params.activeSrc === 1 && dstPort === 'in1') || (dst.params.activeSrc === 2 && dstPort === 'in2');
            if (useThis && !dst.live.energized) {
              dst.live.energized = true; dst.live.voltage = vOut; dst.live.sourceOrigin = src.live.sourceOrigin;
              c.live.energized = true; c.live.voltage = vOut; c.live.sourceOrigin = src.live.sourceOrigin; c.live.flowDir = dir;
              changed = true;
            } else if (useThis && !c.live.energized) {
              c.live.energized = true; c.live.voltage = vOut; c.live.sourceOrigin = src.live.sourceOrigin; c.live.flowDir = dir;
              changed = true;
            }
            return;
          }

          if (dst.type === 'UPS_MODULAR') {
            // Only real AC (Utility / Generator) counts as UPS rectifier AC input
            if (src.live.sourceOrigin !== 'UPS-BATTERY') {
              if (!dst.live.acInputLive) { dst.live.acInputLive = true; changed = true; }
              if (dst.params.mode === 'MAINT BYPASS') {
                // Input cable is live up to UPS, but UPS inverter output stays off in Maint Bypass
                if (!c.live.energized) {
                  c.live.energized = true; c.live.voltage = vOut; c.live.sourceOrigin = src.live.sourceOrigin; c.live.flowDir = dir;
                  changed = true;
                }
                return;
              }
            }
          }

          if (!dst.live.energized) {
            dst.live.energized = true; dst.live.voltage = vOut; dst.live.sourceOrigin = src.live.sourceOrigin;
            c.live.energized = true; c.live.voltage = vOut; c.live.sourceOrigin = src.live.sourceOrigin; c.live.flowDir = dir;
            changed = true;
          } else if (!c.live.energized && src.live.energized && dst.live.energized) {
            c.live.energized = true; c.live.voltage = vOut; c.live.sourceOrigin = src.live.sourceOrigin; c.live.flowDir = dir;
            changed = true;
          }
        };

        // Forward A -> B
        tryTransfer(a, c.fromPort, b, c.toPort, 1);
        // Reverse B -> A (supports bidirectional Bus-Tie, RMU ring, and reversed user-drawn cables)
        if (b.type !== 'ATS_4P' || c.toPort === 'out') {
          tryTransfer(b, c.toPort, a, c.fromPort, -1);
        }
      });
      if (!changed) break;
    }
  };

  // 2A. Propagate AC power (Utility & Generator) completely FIRST, independent of cable array order
  propagatePower(30);

  // 2B. Evaluate UPS Battery Fallback ONLY AFTER full AC propagation has converged
  let anyUpsOnBattery = false;
  app.nodes.forEach(n => {
    if (n.type === 'UPS_MODULAR') {
      const soc = Number(n.params.soc) || 0;
      n.params.soc = soc;
      if (n.live.acInputLive && n.params.mode !== 'MAINT BYPASS') {
        n.params.onBattery = false;
        n.live.charging = soc < 100;
      } else if (n.params.mode === 'MAINT BYPASS') {
        n.params.onBattery = false;
        n.live.charging = false;
      } else if (soc > 0) {
        n.params.onBattery = true;
        n.live.charging = false;
        n.live.energized = true;
        n.live.voltage = 400;
        n.live.sourceOrigin = 'UPS-BATTERY';
        anyUpsOnBattery = true;
      } else {
        n.params.onBattery = false;
        n.live.charging = false;
      }
    }
  });

  // 2C. Propagate downstream from any Battery-powered UPS (cannot backfeed upstream due to port guard)
  if (anyUpsOnBattery) {
    propagatePower(20);
  }

  // 3. Auto-Crank Generators & Interlocked Transfer (IT, MECH, BS)
  app.nodes.forEach(g => {
    if (g.type === 'GEN_DIESEL' && g.params.mode === 'AUTO' && g.params.train) {
      const tr = nodeMap['TR-' + g.params.train];
      const acbU = nodeMap['ACBU-' + g.params.train];
      const acbG = nodeMap['ACBG-' + g.params.train];
      const utilHealthy = tr && tr.live.energized && acbU && !acbU.params.tripped;
      if (!utilHealthy && !g.params.running && !g.params.cranking) {
        startGenCrank(g.id);
      } else if (utilHealthy && g.params.running) {
        g.params.running = false; g.params.rpm = 0;
        if (acbG) acbG.params.closed = false;
        if (acbU && !acbU.params.loto && !acbU.params.tripped) acbU.params.closed = true;
        addLog('INFO', `[ATS] Utility pulih (${g.params.train}). ${g.label} stop & ACB-TR CLOSED.`);
      }
    }
  });

  // 4. Leaf Loads kW
  const leafTypes = ['VFD_STARTER', 'IT_RACK_ROW', 'PTU_AUX_LOAD', 'LOAD_FWU', 'LOAD_HCU', 'LOAD_PUMP', 'LOAD_MUWP_FUEL', 'PANEL_CRAC_LTG', 'PANEL_ELV_NOC'];
  app.nodes.forEach(n => {
    if (!n.live.energized) return;
    if (n.type === 'VFD_STARTER') {
      if (n.params.running) n.live.kw = +(n.params.kwCap * Math.pow((n.params.hz || 50) / 50, 3)).toFixed(1);
    } else if (leafTypes.includes(n.type)) {
      if (n.params.running !== false) n.live.kw = n.params.kw || 0;
    } else if (n.params.kw > 0) {
      n.live.kw = n.params.kw;
    }
  });

  // 5. Upstream Load Aggregation (respecting flowDir so Bus-Tie & reversed cables carry load properly)
  const upstreamCables = {};
  app.cables.forEach(c => {
    if (!c.live.energized) return;
    const dstId = c.live.flowDir === 1 ? c.toId : c.fromId;
    if (!upstreamCables[dstId]) upstreamCables[dstId] = [];
    upstreamCables[dstId].push(c);
  });

  for (let step = 0; step < 24; step++) {
    const sumMap = {};
    app.nodes.forEach(n => {
      if (!n.live.energized || n.live.kw <= 0) return;
      // If UPS is running on battery, its load comes from internal battery, not upstream AC cable
      if (n.type === 'UPS_MODULAR' && n.params.onBattery) return;
      const incs = upstreamCables[n.id] || [];
      if (!incs.length) return;
      const share = n.live.kw / incs.length;
      incs.forEach(c => {
        c.live.kw = share;
        const srcId = c.live.flowDir === 1 ? c.fromId : c.toId;
        sumMap[srcId] = (sumMap[srcId] || 0) + share;
      });
    });
    Object.keys(sumMap).forEach(nid => {
      const nd = nodeMap[nid];
      if (nd && !leafTypes.includes(nd.type)) nd.live.kw = sumMap[nid];
    });
  }

  // 6. Amps, Loading %, Voltage Drop & Micrologic Trip
  app.nodes.forEach(n => {
    const pf = n.params.pf || 0.92;
    n.live.kva = n.live.kw / pf;
    n.live.amps = calcAmps(n.live.kw, n.live.voltage, pf);
    const capA = n.params.rating || (n.params.kva ? (n.params.kva * 1000) / (1.732 * (n.live.voltage || 400)) : 0);
    n.live.loadingPct = capA > 0 ? (n.live.amps / capA) * 100 : 0;

    if (['ACB_400V', 'VCB_20KV', 'MCCB_400V'].includes(n.type) && n.params.closed && !n.params.tripped) {
      const pickup = (n.params.rating || 1000) * (n.params.ir || 1.0) * 1.15;
      if (n.live.amps > pickup) {
        n.params.tripped = true; n.params.closed = false;
        addLog('ALARM', `[MICROLOGIC TRIP] ${n.label} Overload (${n.live.amps.toFixed(0)}A > ${pickup.toFixed(0)}A)`);
        toast(`TRIP! ${n.label} Overload (${n.live.amps.toFixed(0)}A)`, 'error');
      }
    }
  });

  app.cables.forEach(c => {
    if (!c.live.energized) return;
    c.live.amps = calcAmps(c.live.kw, c.live.voltage, 0.92);
    c.live.loadingPct = c.ampacity > 0 ? (c.live.amps / c.ampacity) * 100 : 0;
    c.live.vdropPct = c.live.voltage > 0 ? +((1.732 * c.live.amps * (c.lengthM / 1000) * 0.08) / c.live.voltage * 100).toFixed(2) : 0;
  });

  // 7. KPIs
  let itKw = 0, otherKw = 0;
  app.nodes.forEach(n => {
    if (!n.live.energized) return;
    if (n.type === 'IT_RACK_ROW') itKw += n.live.kw;
    else if (leafTypes.includes(n.type)) otherKw += n.live.kw;
  });
  const okTrains = ['A', 'B', 'C', 'D'].filter(k => nodeMap['ACBO-' + k] && nodeMap['ACBO-' + k].live.energized && nodeMap['ACBO-' + k].params.closed).length;
  document.getElementById('kpi-mw').textContent = (((itKw + otherKw) * 6) / 1000).toFixed(1) + ' MW';
  document.getElementById('kpi-trains').textContent = `${okTrains}/4`;
  document.getElementById('kpi-pue').textContent = itKw > 0 ? ((itKw + otherKw) / itKw).toFixed(2) : '1.00';
}

function startGenCrank(genId) {
  const g = app.nodes.find(x => x.id === genId);
  if (!g || g.params.running || g.params.cranking) return;
  g.params.cranking = true;
  addLog('WARN', `[${g.label}] Auto-Crank dimulai (3 detik)...`);
  toast(`${g.label} Auto-Cranking...`, 'warn');
  let step = 0;
  const t = setInterval(() => {
    // [BUGFIX] Hentikan interval jika template di-reset / diganti saat gen masih cranking
    if (!app.nodes.includes(g)) {
      clearInterval(t);
      return;
    }
    step++;
    g.params.rpm = step * 500;
    if (step >= 3) {
      clearInterval(t);
      g.params.cranking = false; g.params.running = true; g.params.rpm = 1500;
      if (g.params.train) {
        const acbU = app.nodes.find(x => x.id === 'ACBU-' + g.params.train);
        const acbG = app.nodes.find(x => x.id === 'ACBG-' + g.params.train);
        if (acbU) acbU.params.closed = false;
        if (acbG && !acbG.params.loto && !acbG.params.tripped) acbG.params.closed = true;
      }
      addLog('INFO', `[${g.label}] Stabil 1500 RPM / 400V. Interlock: TR-ACB OPEN → GEN-ACB CLOSED!`);
      runSimulation(); renderAll();
    }
  }, 1000);
}

// [BUGFIX] Cegah re-render Inspector saat user sedang menggeser slider (mis. VFD Hz)
let _inspPointerActive = false;
document.addEventListener('pointerdown', e => {
  if (e.target && e.target.closest && e.target.closest('#insp-body input[type="range"]')) {
    _inspPointerActive = true;
  }
});
document.addEventListener('pointerup', () => { _inspPointerActive = false; });

let tickCounter = 0;
setInterval(() => {
  tickCounter++;
  if (tickCounter % 2 === 0) {
    app.nodes.forEach(n => {
      if (n.type === 'UPS_MODULAR') {
        const soc = Number(n.params.soc) || 0;
        if (n.params.onBattery && soc > 0) {
          n.params.soc = Math.max(0, +(soc - 0.2).toFixed(1));
        } else if (n.live && n.live.acInputLive && n.params.mode !== 'MAINT BYPASS' && soc < 100) {
          n.params.soc = Math.min(100, +(soc + 0.2).toFixed(1));
        }
      }
    });
  }
  runSimulation();
  renderCanvas();
  if (app.selectedId && app.inspectorTab === 'operate' && !_inspPointerActive) renderInspector();
}, 500);

// =========================================================================
// 6. CASTELL KEY INTERLOCK
// =========================================================================
function toggleCastellKey(keyName) {
  const k = app.castellKeys;
  const vcbId = { 'Key-101': 'VCB-101', 'Key-201': 'VCB-201', 'Key-107': 'VCB-107', 'Key-202': 'VCB-202' }[keyName];
  const vcb = app.nodes.find(x => x.id === vcbId);
  if (k[keyName] === 'BREAKER') {
    if (vcb && vcb.params.closed) {
      toast(`INTERLOCK: Buka ${vcbId} sebelum mencabut ${keyName}!`, 'error');
      return;
    }
    k[keyName] = 'BOX';
    addLog('INFO', `[KEY BOX] ${keyName} dimasukkan ke Castell Box.`);
  } else {
    if ((keyName === 'Key-107' || keyName === 'Key-202') && k['Key-101'] !== 'BOX' && k['Key-201'] !== 'BOX') {
      toast('INTERLOCK TERKUNCI: Masukkan Key-101 atau Key-201 ke Box terlebih dahulu! (Cegah Paralel Source A & B)', 'error');
      return;
    }
    if ((keyName === 'Key-101' || keyName === 'Key-201') && (k['Key-107'] !== 'BOX' || k['Key-202'] !== 'BOX')) {
      toast('INTERLOCK TERKUNCI: Kembalikan Key-107 & Key-202 ke Box terlebih dahulu!', 'error');
      return;
    }
    k[keyName] = 'BREAKER';
    addLog('INFO', `[KEY BOX] ${keyName} dipasang ke ${vcbId}.`);
  }
  pushHistory(); runSimulation(); renderAll();
}

// =========================================================================
// 7. SVG RENDERER (WITH CLEAR IEC ACB SYMBOL & INTERLOCK BADGE)
// =========================================================================
function renderAll() {
  renderCanvas();
  renderMinimap();
  renderInspector();
  if (typeof updateAlignBar === 'function') updateAlignBar();
}

function setSvgLayerHtml(elId, html) {
  const el = document.getElementById(elId);
  if (el && el._lastHtml !== html) {
    el.innerHTML = html;
    el._lastHtml = html;
  }
}

function renderCanvas() {
  const zonesHtml = app.zones.map(z => `
    <rect x="${z.x}" y="${z.y}" width="${z.w}" height="${z.h}" rx="12" fill="rgba(15,23,42,0.42)" stroke="${z.color}" stroke-opacity="0.35" stroke-width="2" stroke-dasharray="10 6" />
    <text x="${z.x + 14}" y="${z.y + 20}" fill="${z.color}" font-size="12.5" font-weight="700" font-family="monospace">${z.title}</text>
  `).join('');
  setSvgLayerHtml('layer-zones', zonesHtml);

  const cablesHtml = app.cables.map(c => {
    const p1 = getPortCoord(c.fromId, c.fromPort);
    const p2 = getPortCoord(c.toId, c.toPort);
    const d = buildOrthogonalPath(p1, p2);
    const sel = app.selectedType === 'CABLE' && app.selectedId === c.id ? 'sld-cable-selected' : '';
    const stroke = c.live.energized ? (c.live.sourceOrigin === 'GENERATOR' ? '#f97316' : (c.live.sourceOrigin === 'UPS-BATTERY' ? '#facc15' : c.color)) : '#334155';
    const sw = c.style === 'busduct' ? 5 : 3;
    const flow = c.live.energized && c.live.kw > 0 ? (c.live.flowDir === -1 ? 'flow-rev' : 'flow-fwd') : '';
    return `
      <g onclick="selectItem('CABLE','${c.id}',event)">
        <path d="${d}" fill="none" stroke="transparent" stroke-width="14" class="sld-cable" />
        <path d="${d}" fill="none" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round" class="sld-cable ${sel} ${flow}" />
      </g>`;
  }).join('');
  setSvgLayerHtml('layer-cables', cablesHtml);

  const showPorts = app.tool === 'WIRE' || app.mode === 'BUILD';
  const multiSet = new Set(app.multiSelectedIds || []);
  const nodesHtml = app.nodes.map(n => {
    const sel = app.selectedType === 'NODE' && app.selectedId === n.id ? 'sld-selected' : '';
    const multiCls = multiSet.has(n.id) && !(app.selectedType === 'NODE' && app.selectedId === n.id) ? 'sld-multi-selected' : '';
    const flash = n.params.tripped ? 'fault-flash' : '';
    const borderCol = n.params.tripped ? '#ef4444' : (n.live.energized ? n.color : '#475569');
    const isBus = ['BUSBAR_20KV', 'BUSBAR_400V', 'LOADBANK_BUS', 'BUSWAY_3200A'].includes(n.type);
    const bg = n.params.tripped ? '#450a0a' : (isBus ? (n.live.energized ? '#1e293b' : '#0f172a') : '#111827');

    let statusText = n.live.energized ? `${n.live.amps.toFixed(0)}A • ${n.live.kw.toFixed(0)}kW` : 'DEAD';
    let statusCol = n.params.tripped ? '#fca5a5' : (n.live.energized ? '#34d399' : '#64748b');
    let acbIcon = '';
    if (['VCB_20KV', 'ACB_400V', 'MCCB_400V', 'MCB_RCCB', 'ISO_LOADBANK'].includes(n.type)) {
      statusText = n.params.tripped ? 'TRIPPED!' : (n.params.closed ? `ON • ${n.live.amps.toFixed(0)}A` : 'OPEN');
      if (n.params.loto) statusText += ' 🔒';
      if (n.params.esClosed) statusText = 'EARTHED';
      const ledCol = n.params.tripped ? '#ef4444' : (n.params.closed ? '#10b981' : '#64748b');
      const lockBadge = n.params.interlockWith ? `<text x="${n.x + n.w - 36}" y="${n.y + 15}" fill="#facc15" font-size="9" font-weight="700" font-family="monospace">🔒ILK</text>` : '';
      acbIcon = `<circle cx="${n.x + n.w - 11}" cy="${n.y + 12}" r="4.5" fill="${ledCol}" />${lockBadge}`;
    } else if (n.type === 'GEN_DIESEL') {
      statusText = n.params.cranking ? 'CRANKING...' : (n.params.running ? `RUN 50Hz • ${n.live.kw.toFixed(0)}kW` : 'STANDBY');
    } else if (n.type === 'UPS_MODULAR') {
      if (n.params.mode === 'MAINT BYPASS') {
        statusText = `BYPASS • ${n.params.soc}%`;
        statusCol = '#94a3b8';
      } else if (n.params.onBattery) {
        statusText = `⚡BAT • ${n.params.soc}%`;
        statusCol = '#facc15';
      } else if (n.live.charging) {
        statusText = `🔌CHG • ${n.params.soc}%`;
        statusCol = '#22d3ee';
      } else if (n.live.acInputLive) {
        statusText = `ONLINE • ${n.params.soc}%`;
        statusCol = '#34d399';
      } else {
        statusText = `DEAD • ${n.params.soc}%`;
        statusCol = '#64748b';
      }
    } else if (n.type === 'VFD_STARTER') {
      statusText = n.params.running && n.live.energized ? `${n.params.hz}Hz • ${n.live.kw}kW` : 'STOP';
    } else if (n.type === 'ATS_4P') {
      statusText = `SRC ${n.params.activeSrc} • ${n.live.amps.toFixed(0)}A`;
    } else if (n.type === 'CASTELL_BOX') {
      statusText = `101:${app.castellKeys['Key-101']==='BOX'?'🔑':'🔒'} 107:${app.castellKeys['Key-107']==='BOX'?'🔑':'🔒'}`;
    }

    const ports = getNodePorts(n);
    const portDots = showPorts ? Object.entries(ports).map(([pname, pt]) => `
      <circle cx="${pt.x}" cy="${pt.y}" r="5.5" fill="#06b6d4" stroke="#090d14" stroke-width="1.5" class="port-dot"
        onpointerdown="event.stopPropagation()" onclick="onPortClick('${n.id}','${pname}',event)" />
    `).join('') : '';

    return `
      <g class="sld-node ${sel} ${multiCls} ${flash}" data-id="${n.id}"
        onpointerdown="onNodePointerDown('${n.id}',event)"
        onclick="selectItem('NODE','${n.id}',event)"
        oncontextmenu="if(window.onNodeContextMenu) onNodeContextMenu('${n.id}',event)">
        <rect class="node-body" x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="7" fill="${bg}" stroke="${borderCol}" stroke-width="${n.live.energized ? 2 : 1.5}" />
        ${acbIcon}
        <text x="${n.x + 8}" y="${n.y + 17}" fill="#f8fafc" font-size="10.5" font-weight="700" font-family="monospace">${n.label}</text>
        ${n.h >= 46 ? `<text x="${n.x + 8}" y="${n.y + 31}" fill="#94a3b8" font-size="9" font-family="monospace">${n.sublabel || ''}</text>` : ''}
        ${n.h >= 54 ? `<text x="${n.x + 8}" y="${n.y + n.h - 9}" fill="${statusCol}" font-size="9.5" font-weight="700" font-family="monospace">${statusText}</text>` : ''}
        ${portDots}
      </g>`;
  }).join('');
  setSvgLayerHtml('layer-nodes', nodesHtml);
}

function renderMinimap() {
  const mm = document.getElementById('minimap-svg');
  if (!mm) return;
  mm.innerHTML = app.zones.map(z => `<rect x="${z.x}" y="${z.y}" width="${z.w}" height="${z.h}" fill="none" stroke="${z.color}" stroke-width="16" stroke-opacity="0.5"/>`).join('') +
    app.nodes.map(n => `<rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" fill="${n.live.energized ? n.color : '#475569'}" />`).join('');
}

// =========================================================================
// 8. INSPECTOR (OPERATE, EDIT DETAIL + INTERLOCK PAIR, SOE LOG)
// =========================================================================
function switchInspectorTab(tab) {
  app.inspectorTab = tab;
  ['operate', 'edit', 'soe'].forEach(t => document.getElementById('itab-' + t).classList.toggle('active', t === tab));
  renderInspector();
}
function openInspectorTab(tab) {
  document.getElementById('right-panel').classList.remove('collapsed');
  document.getElementById('pill-right').classList.remove('show');
  switchInspectorTab(tab);
}

function renderInspector() {
  const body = document.getElementById('insp-body');
  if (app.inspectorTab === 'soe') {
    body.innerHTML = `
      <div class="row" style="margin-bottom:8px;">
        <b style="color:#cbd5e1">Sequence of Events (${app.logs.length})</b>
        <button class="btn btn-sm btn-active-op" onclick="ackAlarms()">Ack All</button>
      </div>
      <div class="mono" style="font-size:10px;display:flex;flex-direction:column;gap:4px;">
        ${app.logs.map(l => `<div style="padding:5px 7px;border-radius:6px;background:#0b1120;border:1px solid #1e293b;"><span style="color:#64748b">[${l.ts}]</span> <b style="color:${l.level==='ALARM'?'#f87171':l.level==='WARN'?'#fbbf24':'#22d3ee'}">${l.level}</b> ${l.msg}</div>`).join('')}
      </div>`;
    return;
  }

  if (!app.selectedId) {
    body.innerHTML = `<div style="text-align:center;padding:30px 10px;color:#64748b;">Klik/tap equipment atau kabel pada SLD untuk operasi & edit detail.</div>`;
    return;
  }

  if (app.selectedType === 'CABLE') {
    const c = app.cables.find(x => x.id === app.selectedId);
    if (!c) return;
    document.getElementById('insp-badge').textContent = 'CABLE / BUSDUCT';
    document.getElementById('insp-title').textContent = c.id;
    document.getElementById('insp-sub').textContent = `${c.fromId} ↔ ${c.toId}`;

    if (app.inspectorTab === 'operate') {
      body.innerHTML = `
        <div class="card mono">
          <div class="row"><span style="color:#94a3b8">Status</span><b style="color:${c.live.energized?'#34d399':'#64748b'}">${c.live.energized ? 'LIVE ('+c.live.sourceOrigin+')' : 'DEAD'}</b></div>
          <div class="row"><span style="color:#94a3b8">Arah Aliran</span><b>${c.live.flowDir === -1 ? 'REVERSE (B → A)' : 'FORWARD (A → B)'}</b></div>
          <div class="row"><span style="color:#94a3b8">Tegangan</span><b>${c.live.voltage} V</b></div>
          <div class="row"><span style="color:#94a3b8">Arus Live</span><b style="color:#22d3ee">${c.live.amps.toFixed(1)} A</b></div>
          <div class="row"><span style="color:#94a3b8">Thermal Load</span><b style="color:${c.live.loadingPct>90?'#f87171':'#fbbf24'}">${c.live.loadingPct.toFixed(1)} %</b></div>
          <div class="row"><span style="color:#94a3b8">Voltage Drop</span><b>${c.live.vdropPct} %</b></div>
          <div style="font-size:10px;color:#94a3b8;padding-top:6px;border-top:1px solid #334155;">${c.spec}</div>
        </div>
        <button class="btn btn-danger" style="width:100%;justify-content:center;" onclick="deleteSelected()">🗑 Hapus Kabel Ini</button>`;
    } else {
      body.innerHTML = `
        <form onsubmit="saveCableEdit(event,'${c.id}')" style="display:flex;flex-direction:column;gap:8px;">
          <div><label class="lbl">Spesifikasi Kabel</label><input id="ec-spec" class="inp mono" value="${c.spec}"/></div>
          <div class="grid2">
            <div><label class="lbl">Ampacity (A)</label><input id="ec-amp" type="number" class="inp mono" value="${c.ampacity}"/></div>
            <div><label class="lbl">Panjang (m)</label><input id="ec-len" type="number" class="inp mono" value="${c.lengthM}"/></div>
          </div>
          <div class="grid2">
            <div><label class="lbl">Warna</label><input id="ec-col" type="color" class="inp" style="height:32px;padding:2px;" value="${c.color}"/></div>
            <div><label class="lbl">Tipe</label><select id="ec-style" class="inp"><option value="solid" ${c.style==='solid'?'selected':''}>Kabel Solid</option><option value="busduct" ${c.style==='busduct'?'selected':''}>Busduct Tebal</option></select></div>
          </div>
          <button type="submit" class="btn btn-active-build" style="justify-content:center;">Simpan Kabel</button>
        </form>`;
    }
    return;
  }

  const n = app.nodes.find(x => x.id === app.selectedId);
  if (!n) return;
  document.getElementById('insp-badge').textContent = n.type;
  document.getElementById('insp-title').textContent = n.label;
  document.getElementById('insp-sub').textContent = `${n.id} • ${n.sublabel || ''}`;

  const copyBarHtml = (typeof renderInspectorCopyBar === 'function') ? renderInspectorCopyBar(n.id) : '';

  if (app.inspectorTab === 'edit') {
    body.innerHTML = `
      <form onsubmit="saveNodeEdit(event,'${n.id}')" style="display:flex;flex-direction:column;gap:8px;">
        <div><label class="lbl">Label Equipment</label><input id="en-label" class="inp mono" value="${n.label}"/></div>
        <div><label class="lbl">Sub-label / Spesifikasi</label><input id="en-sub" class="inp mono" value="${n.sublabel || ''}"/></div>
        <div class="grid2">
          <div><label class="lbl">Rating (A)</label><input id="en-rating" type="number" class="inp mono" value="${n.params.rating || 0}"/></div>
          <div><label class="lbl">Beban (kW)</label><input id="en-kw" type="number" step="0.5" class="inp mono" value="${n.params.kw || n.params.kwCap || 0}"/></div>
        </div>
        <div class="grid2">
          <div><label class="lbl">Pickup Ir (xIn)</label><input id="en-ir" type="number" step="0.05" class="inp mono" value="${n.params.ir || 1.0}"/></div>
          <div><label class="lbl">Interlock Pair ID</label><input id="en-ilk" class="inp mono" placeholder="Contoh: ACBG-M1" value="${n.params.interlockWith || ''}"/></div>
        </div>
        <div><label class="lbl">Warna</label><input id="en-col" type="color" class="inp" style="height:32px;padding:2px;" value="${n.color}"/></div>
        <button type="submit" class="btn btn-active-build" style="justify-content:center;">Simpan Perubahan</button>
        ${copyBarHtml}
        <button type="button" class="btn btn-danger" style="justify-content:center;" onclick="deleteSelected()">🗑 Hapus Equipment</button>
      </form>`;
    return;
  }

  let ctrl = '';
  if (n.type === 'SOURCE_20KV') {
    ctrl = `<button class="btn ${n.params.energized?'btn-danger':'btn-active-op'}" style="width:100%;justify-content:center;" onclick="opToggleSource('${n.id}')">${n.params.energized?'Simulasikan Blackout 20kV':'Pulihkan 20kV Supply'}</button>`;
  } else if (n.type === 'CASTELL_BOX') {
    ctrl = ['Key-101', 'Key-107', 'Key-202', 'Key-201'].map(kn => `
      <button class="btn mono" style="width:100%;justify-content:space-between;margin-bottom:5px;border-color:${app.castellKeys[kn]==='BOX'?'#10b981':'#f59e0b'};color:${app.castellKeys[kn]==='BOX'?'#6ee7b7':'#fde68a'}" onclick="toggleCastellKey('${kn}')">
        <span>${kn}</span><span>${app.castellKeys[kn]==='BOX'?'🔑 DI BOX (Ambil)':'🔒 DI BREAKER (Cabut)'}</span>
      </button>`).join('');
  } else if (['VCB_20KV', 'ACB_400V', 'MCCB_400V', 'MCB_RCCB', 'RMU_3WAY', 'ISO_LOADBANK'].includes(n.type)) {
    ctrl = `
      ${n.params.interlockWith ? `<div style="font-size:10px;color:#fde047;margin-bottom:6px;padding:4px 6px;border-radius:6px;background:rgba(245,158,11,0.12);border:1px solid rgba(245,158,11,0.35);">🔒 Interlocked dengan: <b>${n.params.interlockWith}</b></div>` : ''}
      <div class="grid2" style="margin-bottom:6px;">
        <button class="btn btn-active-op" style="justify-content:center;" onclick="opBreaker('${n.id}',true)">CLOSE (ON)</button>
        <button class="btn btn-danger" style="justify-content:center;" onclick="opBreaker('${n.id}',false)">OPEN (OFF)</button>
      </div>
      ${n.params.tripped ? `<button class="btn btn-active-wire" style="width:100%;justify-content:center;margin-bottom:6px;" onclick="opResetTrip('${n.id}')">RESET TRIP RELAY</button>` : ''}
      ${(n.type==='VCB_20KV'||n.type==='ACB_400V') ? `<div class="grid3" style="margin-bottom:6px;">${['IN','TEST','OUT'].map(p=>`<button class="btn btn-sm mono ${n.params.racked===p?'btn-active-build':''}" style="justify-content:center;" onclick="opRack('${n.id}','${p}')">RACK-${p}</button>`).join('')}</div>` : ''}
      ${(n.type==='VCB_20KV'||n.type==='RMU_3WAY') ? `<button class="btn" style="width:100%;justify-content:center;margin-bottom:6px;border-color:${n.params.esClosed?'#f59e0b':'#334155'}" onclick="opEarthSwitch('${n.id}')">Earth Switch: ${n.params.esClosed?'CLOSED (GROUNDED)':'OPEN'}</button>` : ''}
      <button class="btn" style="width:100%;justify-content:center;background:${n.params.loto?'#f59e0b':'#1e293b'};color:${n.params.loto?'#090d14':'#e2e8f0'}" onclick="opLoto('${n.id}')">${n.params.loto?'🔒 LOTO TERKUNCI (Buka)':'🔓 Pasang LOTO Padlock'}</button>`;
  } else if (n.type === 'GEN_DIESEL') {
    ctrl = `
      <div class="grid2" style="margin-bottom:6px;">
        <button class="btn btn-active-op" style="justify-content:center;" onclick="opGen('${n.id}',true)">START GEN</button>
        <button class="btn btn-danger" style="justify-content:center;" onclick="opGen('${n.id}',false)">STOP GEN</button>
      </div>
      <div class="grid2">
        <button class="btn btn-sm ${n.params.mode==='AUTO'?'btn-active-build':''}" style="justify-content:center;" onclick="opGenMode('${n.id}','AUTO')">AUTO</button>
        <button class="btn btn-sm ${n.params.mode==='MANUAL'?'btn-active-build':''}" style="justify-content:center;" onclick="opGenMode('${n.id}','MANUAL')">MANUAL</button>
      </div>`;
  } else if (n.type === 'VFD_STARTER') {
    ctrl = `
      <div class="grid2" style="margin-bottom:8px;">
        <button class="btn btn-active-op" style="justify-content:center;" onclick="opVfdRun('${n.id}',true)">RUN</button>
        <button class="btn btn-danger" style="justify-content:center;" onclick="opVfdRun('${n.id}',false)">STOP</button>
      </div>
      <div class="row"><span style="color:#94a3b8">Frekuensi VFD</span><b class="mono" style="color:#22d3ee">${n.params.hz} Hz</b></div>
      <input type="range" min="20" max="50" value="${n.params.hz}" oninput="opVfdHz('${n.id}',this.value)" style="width:100%;" />`;
  } else if (n.type === 'ATS_4P') {
    ctrl = `
      <div class="row" style="font-size:10px;color:#94a3b8;margin-bottom:6px;"><span>S1: ${n.live.in1Live?'LIVE':'DEAD'}</span><span>S2: ${n.live.in2Live?'LIVE':'DEAD'}</span></div>
      <button class="btn btn-active-build" style="width:100%;justify-content:center;margin-bottom:5px;" onclick="opAtsSwitch('${n.id}')">Force Transfer (Src ${n.params.activeSrc} → Src ${n.params.activeSrc===1?2:1})</button>
      <button class="btn btn-sm" style="width:100%;justify-content:center;" onclick="opAtsAuto('${n.id}')">Mode: ${n.params.mode} (Klik ganti AUTO)</button>`;
  } else if (n.type === 'UPS_MODULAR') {
    const chgText = n.params.mode === 'MAINT BYPASS' ? 'OFF (BYPASS)' : (n.params.onBattery ? 'DISCHARGING ⚡' : (n.live.charging ? 'CHARGING 🔌' : (n.live.acInputLive ? 'FLOAT 100%' : 'OFF (DEAD)')));
    const chgCol = n.params.onBattery ? '#facc15' : (n.live.charging ? '#22d3ee' : (n.live.acInputLive ? '#34d399' : '#64748b'));
    ctrl = `
      <div class="mono" style="font-size:10.5px;margin-bottom:8px;">
        <div class="row"><span style="color:#94a3b8">AC Rectifier Input</span><b style="color:${n.live.acInputLive?'#34d399':'#f87171'}">${n.live.acInputLive?'LIVE':'DEAD'}</b></div>
        <div class="row"><span style="color:#94a3b8">Charger / Battery</span><b style="color:${chgCol}">${chgText}</b></div>
        <div class="row"><span style="color:#94a3b8">Battery SOC</span><b style="color:${chgCol}">${n.params.soc}%</b></div>
        <div style="width:100%;height:7px;background:#0b1120;border:1px solid #334155;border-radius:4px;overflow:hidden;margin-top:4px;">
          <div style="width:${Math.min(100, Math.max(0, Number(n.params.soc)||0))}%;height:100%;background:${chgCol};"></div>
        </div>
      </div>
      <div class="grid2">
        <button class="btn btn-sm ${n.params.mode!=='MAINT BYPASS'?'btn-active-op':''}" style="justify-content:center;" onclick="opUpsMode('${n.id}','ONLINE')">ONLINE</button>
        <button class="btn btn-sm ${n.params.mode==='MAINT BYPASS'?'btn-active-wire':''}" style="justify-content:center;" onclick="opUpsMode('${n.id}','MAINT BYPASS')">MAINT BYPASS</button>
      </div>`;
  }

  body.innerHTML = `
    <div class="card">${ctrl || '<div style="color:#94a3b8">Equipment pasif / beban. Gunakan tab Edit Detail untuk ubah kW/rating.</div>'}</div>
    <div class="card-dark mono">
      <div style="font-size:10px;font-weight:700;color:#22d3ee;margin-bottom:6px;">LIVE TELEMETRI</div>
      <div class="row"><span style="color:#94a3b8">Status</span><b style="color:${n.live.energized?'#34d399':'#64748b'}">${n.live.sourceOrigin}</b></div>
      <div class="row"><span style="color:#94a3b8">Tegangan</span><b>${n.live.voltage} V</b></div>
      <div class="row"><span style="color:#94a3b8">Arus</span><b style="color:#34d399">${n.live.amps.toFixed(1)} A</b></div>
      <div class="row"><span style="color:#94a3b8">Daya Aktif</span><b style="color:#22d3ee">${n.live.kw.toFixed(1)} kW</b></div>
      <div class="row"><span style="color:#94a3b8">Loading</span><b style="color:${n.live.loadingPct>90?'#f87171':'#fbbf24'}">${n.live.loadingPct.toFixed(1)} %</b></div>
    </div>
    ${copyBarHtml}`;
}

// =========================================================================
// 9. OPERATION & EDIT HANDLERS (WITH TR-ACB <-> GEN-ACB INTERLOCK)
// =========================================================================
function opToggleSource(id) {
  const n = app.nodes.find(x => x.id === id);
  n.params.energized = !n.params.energized;
  addLog(n.params.energized ? 'INFO' : 'ALARM', `[UTILITY] ${n.label} ${n.params.energized ? 'ENERGIZED' : 'BLACKOUT!'}`);
  pushHistory(); runSimulation(); renderAll();
}
function opBreaker(id, close) {
  const n = app.nodes.find(x => x.id === id);
  if (n.params.loto) return toast(`LOTO AKTIF: Lepas gembok LOTO pada ${n.label}!`, 'error');
  if (close) {
    if (n.params.tripped) return toast('Reset Trip Relay sebelum menutup breaker!', 'error');
    if (n.params.racked && n.params.racked !== 'IN') return toast('Posisikan RACK-IN sebelum menutup breaker!', 'warn');
    if (n.params.esClosed) return toast('INTERLOCK: Buka Earth Switch sebelum menutup breaker!', 'error');
    if (n.params.keyReq && app.castellKeys[n.params.keyReq] !== 'BREAKER') {
      return toast(`CASTELL INTERLOCK: Pasang ${n.params.keyReq} ke ${n.label} terlebih dahulu!`, 'error');
    }
    if (n.params.interlockWith) {
      const pair = app.nodes.find(x => x.id === n.params.interlockWith);
      if (pair && pair.params.closed) {
        addLog('WARN', `[INTERLOCK BLOCK] ${n.label} tidak bisa CLOSE karena ${pair.label} masih CLOSED.`);
        return toast(`INTERLOCK TERKUNCI: Buka ${pair.label} terlebih dahulu sebelum menutup ${n.label}!`, 'error');
      }
    }
  }
  n.params.closed = close;
  addLog('INFO', `[SWITCHING] ${n.label} → ${close ? 'CLOSED' : 'OPEN'}`);
  pushHistory(); runSimulation(); renderAll();
}
function opResetTrip(id) { app.nodes.find(x => x.id === id).params.tripped = false; runSimulation(); renderAll(); }
function opRack(id, pos) {
  const n = app.nodes.find(x => x.id === id);
  if (n.params.closed) return toast('Buka breaker terlebih dahulu sebelum Racking!', 'error');
  n.params.racked = pos; runSimulation(); renderAll();
}
function opEarthSwitch(id) {
  const n = app.nodes.find(x => x.id === id);
  if (!n.params.esClosed && n.params.closed) return toast('INTERLOCK: Buka breaker sebelum menutup Earth Switch!', 'error');
  n.params.esClosed = !n.params.esClosed;
  runSimulation(); renderAll();
}
function opLoto(id) { const n = app.nodes.find(x => x.id === id); n.params.loto = !n.params.loto; renderAll(); }
function opGen(id, start) {
  const n = app.nodes.find(x => x.id === id);
  if (start) startGenCrank(id);
  else { n.params.running = false; n.params.cranking = false; n.params.rpm = 0; runSimulation(); renderAll(); }
}
function opGenMode(id, m) { app.nodes.find(x => x.id === id).params.mode = m; renderAll(); }
function opVfdRun(id, run) { app.nodes.find(x => x.id === id).params.running = run; runSimulation(); renderAll(); }
function opVfdHz(id, val) { app.nodes.find(x => x.id === id).params.hz = parseInt(val); runSimulation(); renderAll(); }
function opAtsSwitch(id) {
  const n = app.nodes.find(x => x.id === id);
  n.params.mode = 'MANUAL'; n.params.activeSrc = n.params.activeSrc === 1 ? 2 : 1;
  runSimulation(); renderAll();
}
function opAtsAuto(id) { app.nodes.find(x => x.id === id).params.mode = 'AUTO'; runSimulation(); renderAll(); }
function opUpsMode(id, mode) { const n = app.nodes.find(x => x.id === id); if (!n) return; n.params.mode = mode; addLog('INFO', `[UPS] ${n.label} mode → ${mode}`); pushHistory(); runSimulation(); renderAll(); }

function saveNodeEdit(e, id) {
  e.preventDefault();
  const n = app.nodes.find(x => x.id === id);
  n.label = document.getElementById('en-label').value;
  n.sublabel = document.getElementById('en-sub').value;
  n.params.rating = parseFloat(document.getElementById('en-rating').value) || 0;
  const kwVal = parseFloat(document.getElementById('en-kw').value) || 0;
  if (n.type === 'VFD_STARTER') n.params.kwCap = kwVal; else n.params.kw = kwVal;
  n.params.ir = parseFloat(document.getElementById('en-ir').value) || 1.0;
  n.params.interlockWith = document.getElementById('en-ilk').value.trim();
  n.color = document.getElementById('en-col').value;
  pushHistory(); runSimulation(); renderAll();
  toast(`Equipment ${n.label} diperbarui.`, 'success');
}
function saveCableEdit(e, id) {
  e.preventDefault();
  const c = app.cables.find(x => x.id === id);
  c.spec = document.getElementById('ec-spec').value;
  c.ampacity = parseFloat(document.getElementById('ec-amp').value) || 100;
  c.lengthM = parseFloat(document.getElementById('ec-len').value) || 20;
  c.color = document.getElementById('ec-col').value;
  c.style = document.getElementById('ec-style').value;
  pushHistory(); runSimulation(); renderAll();
  toast(`Kabel ${c.id} diperbarui.`, 'success');
}

// =========================================================================
// 10. CATALOG, ANDROID TOUCH DRAG-DROP, TAP-TO-PLACE & WIRE TOOL
// =========================================================================
function renderPalette() {
  const q = document.getElementById('palette-search').value.toLowerCase();
  const cats = [...new Set(CATALOG.map(c => c.cat))];
  document.getElementById('palette-list').innerHTML = cats.map(cat => {
    const items = CATALOG.filter(i => i.cat === cat && (i.name.toLowerCase().includes(q) || i.type.toLowerCase().includes(q)));
    if (!items.length) return '';
    return `
      <div style="margin-bottom:10px;">
        <div class="mono" style="font-size:9.5px;font-weight:700;color:#64748b;margin-bottom:4px;">${cat.toUpperCase()}</div>
        ${items.map(i => `
          <div class="cat-item ${app.armedTapType===i.type?'tap-armed':''}" data-type="${i.type}" onpointerdown="onCatalogPointerDown('${i.type}',event)">
            <div style="display:flex;align-items:center;gap:6px;min-width:0;">
              <span style="width:9px;height:9px;border-radius:2px;background:${i.color};flex-shrink:0;"></span>
              <span style="font-size:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${i.name}</span>
            </div>
            <button class="cat-plus" onpointerdown="event.stopPropagation()" onclick="placeNewNodeAtCenter('${i.type}')" title="Tambah ke tengah kanvas">+</button>
          </div>
        `).join('')}
      </div>`;
  }).join('');
}

function placeNewNodeAt(type, wx, wy) {
  if (typeof canEnterBuildMode === 'function' && !canEnterBuildMode()) return;
  const cat = CATALOG.find(c => c.type === type);
  if (!cat) return;
  const id = type.slice(0, 4) + '-' + Math.floor(100 + Math.random() * 899);
  const step = app.snapToGrid ? 20 : 1;
  app.nodes.push({
    id, type, label: id, sublabel: cat.name,
    x: Math.round((wx - cat.w / 2) / step) * step,
    y: Math.round((wy - cat.h / 2) / step) * step,
    w: cat.w, h: cat.h, color: cat.color,
    params: JSON.parse(JSON.stringify(cat.defaults || {})),
    live: { energized: false, voltage: 0, sourceOrigin: 'DEAD', kw: 0, kva: 0, amps: 0, loadingPct: 0 }
  });
  setAppMode('BUILD');
  selectItem('NODE', id);
  pushHistory(); runSimulation(); renderAll();
  toast(`Ditambahkan: ${id} (${cat.name})`, 'success');
}

function placeNewNodeAtCenter(type) {
  const r = document.getElementById('sld-svg').getBoundingClientRect();
  const wx = (r.width / 2 - app.panX) / app.scale;
  const wy = (r.height / 2 - app.panY) / app.scale;
  placeNewNodeAt(type, wx, wy);
}

// Unified Pointer Drag from Catalog (Works on Android Acode/Spck + PC)
let catDrag = null;
const ghostEl = document.getElementById('drag-ghost');

function onCatalogPointerDown(type, e) {
  if (e.button && e.button !== 0) return;
  const cat = CATALOG.find(c => c.type === type);
  catDrag = { type, name: cat.name, startX: e.clientX, startY: e.clientY, moved: false };
}

function onPortClick(nodeId, portName, e) {
  e.stopPropagation();
  if (app.tool !== 'WIRE') setTool('WIRE');
  const pt = getPortCoord(nodeId, portName);
  if (!app.wireStart) {
    app.wireStart = { nodeId, portName, x: pt.x, y: pt.y };
    toast(`Tarik kabel dari ${nodeId} → Klik port tujuan!`, 'info');
  } else {
    if (app.wireStart.nodeId === nodeId) { app.wireStart = null; clearWirePreview(); return; }
    const pr = CABLE_PRESETS[document.getElementById('cable-preset').value] || CABLE_PRESETS.LV160;
    const cid = 'CBL-' + Math.floor(1000 + Math.random() * 8999);
    app.cables.push({
      id: cid, fromId: app.wireStart.nodeId, fromPort: app.wireStart.portName,
      toId: nodeId, toPort: portName,
      spec: pr.spec, ampacity: pr.ampacity, lengthM: pr.lengthM, color: pr.color, style: pr.style,
      live: { energized: false, sourceOrigin: 'DEAD', voltage: 0, kw: 0, amps: 0, loadingPct: 0, vdropPct: 0, flowDir: 1 }
    });
    app.wireStart = null; clearWirePreview();
    pushHistory(); runSimulation(); renderAll();
    toast(`Kabel ${cid} terhubung!`, 'success');
  }
}
function clearWirePreview() { document.getElementById('layer-wire-preview').innerHTML = ''; }

function cloneSelected() {
  if (app.selectedType !== 'NODE' || !app.selectedId) return;
  const orig = app.nodes.find(x => x.id === app.selectedId);
  if (!orig) return;
  const copy = JSON.parse(JSON.stringify(orig));
  copy.id = orig.type.slice(0, 4) + '-' + Math.floor(100 + Math.random() * 899);
  copy.label = copy.id;
  copy.x += 40; copy.y += 40;
  app.nodes.push(copy);
  selectItem('NODE', copy.id);
  pushHistory(); runSimulation(); renderAll();
  toast(`Duplikat: ${copy.id}`, 'success');
}

function deleteSelected() {
  if (app.multiSelectedIds && app.multiSelectedIds.length > 1) {
    const delSet = new Set(app.multiSelectedIds);
    app.nodes = app.nodes.filter(n => !delSet.has(n.id));
    app.cables = app.cables.filter(c => !delSet.has(c.fromId) && !delSet.has(c.toId));
    const cnt = delSet.size;
    app.multiSelectedIds = [];
    app.selectedId = null; app.selectedType = null;
    pushHistory(); runSimulation(); renderAll();
    toast(`${cnt} equipment dihapus.`, 'warn');
    return;
  }
  if (!app.selectedId) return;
  if (app.selectedType === 'NODE') {
    app.nodes = app.nodes.filter(n => n.id !== app.selectedId);
    app.cables = app.cables.filter(c => c.fromId !== app.selectedId && c.toId !== app.selectedId);
  } else if (app.selectedType === 'CABLE') {
    app.cables = app.cables.filter(c => c.id !== app.selectedId);
  }
  app.multiSelectedIds = [];
  app.selectedId = null; app.selectedType = null;
  pushHistory(); runSimulation(); renderAll();
  toast('Item dihapus.', 'warn');
}

// =========================================================================
// 11. TEMPLATE MANAGER CRUD (LOCALSTORAGE + BUILT-IN + JSON)
// =========================================================================
function getUserTemplates() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]'); } catch { return []; }
}
function saveUserTemplates(list) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(list)); } catch { toast('Gagal simpan ke localStorage.', 'error'); }
}

function openTemplateModal() {
  renderTemplateLists();
  document.getElementById('tpl-modal').classList.add('open');
}
function closeTemplateModal() { document.getElementById('tpl-modal').classList.remove('open'); }

function renderTemplateLists() {
  const builtins = [
    { id: 'active_default', name: '⭐ Default Halaman Kerja Aktif', desc: 'Muat halaman kerja default aktif (Custom Admin Default jika sudah disimpan, atau Master KIP-A).' },
    { id: 'master', name: 'Master KIP-A Full (6 Zona + Full ACB)', desc: 'Lengkap 20kV MVSB, Castell Box, 4x IT PTU, Mech PTU 1&2 + ACB, BS PTU + ACB.' },
    { id: 'focus_mech', name: 'Fokus PTU Mechanical (SL-301..312)', desc: 'Muat Master KIP-A lalu zoom langsung ke Zone 5 PTU Mechanical.' },
    { id: 'focus_bs', name: 'Fokus PTU Building Services (SL-401..402)', desc: 'Muat Master KIP-A lalu zoom langsung ke Zone 6 PTU Building Services.' },
    { id: 'blank', name: 'Kanvas Kosong (Buat Ulang dari Awal)', desc: 'Mulai desain SLD kosong menggunakan Katalog Equipment & Wire Tool.' }
  ];
  document.getElementById('tpl-builtin-list').innerHTML = builtins.map(b => `
    <div class="card" style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 10px;margin-bottom:6px;">
      <div><b style="color:#fff">${b.name}</b><div style="font-size:10px;color:#94a3b8">${b.desc}</div></div>
      <button class="btn btn-sm btn-cyan" onclick="loadBuiltInTemplate('${b.id}')">Muat</button>
    </div>`).join('');

  const users = getUserTemplates();
  document.getElementById('tpl-user-list').innerHTML = users.length ? users.map(u => `
    <div class="card" style="padding:8px 10px;margin-bottom:6px;">
      <div class="row" style="margin-bottom:4px;">
        <div><b style="color:#fde68a">${u.name}</b> <span class="mono" style="font-size:9.5px;color:#64748b">(${u.updatedAt})</span><div style="font-size:10px;color:#94a3b8">${u.desc || '-'}</div></div>
      </div>
      <div style="display:flex;gap:5px;flex-wrap:wrap;">
        <button class="btn btn-sm btn-active-op" onclick="loadUserTemplate('${u.id}')">Muat</button>
        <button class="btn btn-sm btn-cyan" onclick="overwriteUserTemplate('${u.id}')">Update Isi</button>
        <button class="btn btn-sm" onclick="duplicateUserTemplate('${u.id}')">Duplikat</button>
        <button class="btn btn-sm btn-danger" onclick="deleteUserTemplate('${u.id}')">Hapus</button>
      </div>
    </div>`).join('') : `<div style="color:#64748b;font-size:11px;padding:6px;">Belum ada template tersimpan.</div>`;
}

function createTemplate() {
  const name = document.getElementById('tpl-name').value.trim() || ('SLD Custom ' + new Date().toLocaleTimeString());
  const desc = document.getElementById('tpl-desc').value.trim();
  const list = getUserTemplates();
  list.unshift({
    id: 'tpl-' + Date.now(), name, desc, updatedAt: new Date().toLocaleString(),
    data: { nodes: app.nodes, cables: app.cables, zones: app.zones, castellKeys: app.castellKeys }
  });
  saveUserTemplates(list);
  document.getElementById('tpl-name').value = '';
  document.getElementById('tpl-desc').value = '';
  renderTemplateLists();
  toast(`Template "${name}" berhasil disimpan!`, 'success');
}

function loadBuiltInTemplate(id) {
  if (id === 'active_default' && typeof loadActiveDefaultWorkspace === 'function') {
    loadActiveDefaultWorkspace();
    closeTemplateModal();
    return;
  }
  if (id === 'blank') {
    app.nodes = []; app.cables = []; app.zones = []; app.selectedId = null; app.multiSelectedIds = [];
    setAppMode('BUILD'); pushHistory(); runSimulation(); renderAll();
    closeTemplateModal(); toast('Kanvas dikosongkan.', 'info'); return;
  }
  const d = createMasterKipAData();
  app.nodes = d.nodes; app.cables = d.cables; app.zones = d.zones; app.castellKeys = d.castellKeys; app.selectedId = null; app.multiSelectedIds = [];
  pushHistory(); runSimulation(); renderAll();
  if (id === 'focus_mech') jumpToZone('z5');
  else if (id === 'focus_bs') jumpToZone('z6');
  else jumpToZone('all');
  closeTemplateModal();
  toast('Template bawaan dimuat!', 'success');
}

function sanitizeLoadedNodes(nodes) {
  (nodes || []).forEach(n => {
    if (!n.params) n.params = {};
    if (n.type === 'GEN_DIESEL') n.params.cranking = false;
    if (n.type === 'UPS_MODULAR') {
      const s = Number(n.params.soc);
      n.params.soc = Number.isFinite(s) ? Math.min(100, Math.max(0, s)) : 98.5;
    }
  });
}

function loadUserTemplate(id) {
  const t = getUserTemplates().find(x => x.id === id);
  if (!t) return;
  app.nodes = JSON.parse(JSON.stringify(t.data.nodes || []));
  sanitizeLoadedNodes(app.nodes);
  app.cables = JSON.parse(JSON.stringify(t.data.cables || []));
  app.zones = JSON.parse(JSON.stringify(t.data.zones || []));
  app.castellKeys = JSON.parse(JSON.stringify(t.data.castellKeys || { 'Key-101': 'BREAKER', 'Key-201': 'BREAKER', 'Key-107': 'BOX', 'Key-202': 'BOX' }));
  app.selectedId = null; app.multiSelectedIds = [];
  pushHistory(); runSimulation(); renderAll(); jumpToZone('all');
  closeTemplateModal();
  toast(`Template "${t.name}" dimuat!`, 'success');
}

function overwriteUserTemplate(id) {
  const list = getUserTemplates();
  const t = list.find(x => x.id === id);
  if (!t) return;
  t.data = { nodes: app.nodes, cables: app.cables, zones: app.zones, castellKeys: app.castellKeys };
  t.updatedAt = new Date().toLocaleString();
  saveUserTemplates(list);
  renderTemplateLists();
  toast(`Template "${t.name}" diperbarui!`, 'success');
}

function duplicateUserTemplate(id) {
  const list = getUserTemplates();
  const t = list.find(x => x.id === id);
  if (!t) return;
  const copy = JSON.parse(JSON.stringify(t));
  copy.id = 'tpl-' + Date.now(); copy.name += ' (Copy)'; copy.updatedAt = new Date().toLocaleString();
  list.unshift(copy);
  saveUserTemplates(list); renderTemplateLists();
  toast(`Duplikat "${copy.name}" dibuat.`, 'info');
}

function deleteUserTemplate(id) {
  const list = getUserTemplates().filter(x => x.id !== id);
  saveUserTemplates(list); renderTemplateLists();
  toast('Template dihapus.', 'warn');
}

function exportCurrentJSON(copyOnly) {
  const txt = JSON.stringify({ nodes: app.nodes, cables: app.cables, zones: app.zones, castellKeys: app.castellKeys }, null, 2);
  if (copyOnly) {
    const ta = document.createElement('textarea');
    ta.value = txt; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
    toast('JSON SLD disalin ke Clipboard!', 'success');
  } else {
    const blob = new Blob([txt], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'dayone_kip_a_sld.json'; a.click();
    toast('File JSON diunduh.', 'success');
  }
}

function importJSONFile(e) {
  const f = e.target.files[0]; if (!f) return;
  const r = new FileReader();
  r.onload = () => { document.getElementById('tpl-import-text').value = r.result; applyImportJSONText(); };
  r.readAsText(f);
  // [BUGFIX] Reset input file agar file yang sama dapat di-upload ulang
  e.target.value = '';
}

function applyImportJSONText() {
  try {
    const d = JSON.parse(document.getElementById('tpl-import-text').value);
    if (!d.nodes || !d.cables) throw new Error('Format JSON harus memiliki nodes & cables');
    app.nodes = d.nodes; sanitizeLoadedNodes(app.nodes); app.cables = d.cables; app.zones = d.zones || [];
    if (d.castellKeys) app.castellKeys = d.castellKeys;
    app.selectedId = null; app.multiSelectedIds = [];
    pushHistory(); runSimulation(); renderAll(); closeTemplateModal();
    toast('Import JSON berhasil!', 'success');
  } catch (err) { toast('JSON tidak valid: ' + err.message, 'error'); }
}

// =========================================================================
// 12. FAULT INJECTION, LOGS, UI & RESIZABLE/MINIMIZABLE PANELS
// =========================================================================
function injectFault(kind) {
  toggleDropdown('fault-menu');
  const find = id => app.nodes.find(x => x.id === id);
  if (kind === 'loss_src_a') {
    if (find('SRC-A')) find('SRC-A').params.energized = false;
    addLog('ALARM', '[FAULT] Blackout 20kV Source A! Buka VCB-101, tukar Key-101→Key-107 & Key-202, lalu tutup Bus-Tie.');
    toast('Blackout 20kV Source A! Uji Bus-Tie B→A via Castell Box.', 'error');
  } else if (kind === 'loss_src_b') {
    if (find('SRC-B')) find('SRC-B').params.energized = false;
    addLog('ALARM', '[FAULT] Blackout 20kV Source B! Buka VCB-201, tukar Key-201→Key-107 & Key-202, lalu tutup Bus-Tie.');
    toast('Blackout 20kV Source B! Uji Bus-Tie A→B via Castell Box.', 'error');
  } else if (kind === 'blackout_ab') {
    if (find('SRC-A')) find('SRC-A').params.energized = false;
    if (find('SRC-B')) find('SRC-B').params.energized = false;
    addLog('ALARM', '[FAULT] TOTAL UTILITY BLACKOUT (A+B)! Semua Gen Auto-Crank & Aux ATS pindah ke Post-UPS.');
    toast('TOTAL BLACKOUT (A+B)!', 'error');
  } else if (kind === 'trip_mech1_tr') {
    const v = find('ACBU-M1');
    if (v) { v.params.tripped = true; v.params.closed = false; }
    addLog('ALARM', '[FAULT] ACB-TR-MECH1 TRIP! Gen MECH1 Auto-Crank & ATS CHWP/HCU siap transfer.');
    toast('ACB-TR-MECH1 TRIP! Gen MECH1 Auto-Crank.', 'warn');
  } else if (kind === 'trip_bs1_tr') {
    const v = find('ACBU-BS1');
    if (v) { v.params.tripped = true; v.params.closed = false; }
    addLog('ALARM', '[FAULT] ACB-TR-BS1 TRIP! Gen BS1 Auto-Crank & ATS-AUX-BS1 pindah ke Post-UPS.');
    toast('ACB-TR-BS1 TRIP! Gen BS1 Auto-Crank.', 'warn');
  } else if (kind === 'hall_overload') {
    const r = find('RACK-LC'); if (r) r.params.kw = 8500;
    addLog('ALARM', '[FAULT] Data Hall Surge Overload!');
    toast('Data Hall Surge Overload!', 'error');
  } else if (kind === 'reset_normal') {
    if (typeof loadActiveDefaultWorkspace === 'function') loadActiveDefaultWorkspace();
    else loadBuiltInTemplate('master');
    return;
  }
  pushHistory(); runSimulation(); renderAll();
}

function addLog(level, msg) {
  const ts = new Date().toTimeString().split(' ')[0];
  app.logs.unshift({ ts, level, msg, ack: level === 'INFO' });
  if (app.logs.length > 100) app.logs.pop();
  const unack = app.logs.filter(l => !l.ack).length;
  document.getElementById('kpi-alarm-count').textContent = unack;
  document.getElementById('kpi-alarm-dot').style.background = unack > 0 ? '#ef4444' : '#10b981';
}
function ackAlarms() { app.logs.forEach(l => l.ack = true); document.getElementById('kpi-alarm-count').textContent = '0'; document.getElementById('kpi-alarm-dot').style.background = '#10b981'; renderInspector(); }

function toast(msg, type = 'info') {
  const box = document.getElementById('toast-box');
  const el = document.createElement('div');
  el.className = `toast toast-${type}`; el.textContent = msg;
  box.appendChild(el);
  setTimeout(() => el.remove(), 3600);
}
function toggleDropdown(id) { document.getElementById(id).classList.toggle('open'); }
function toggleGrid() { app.showGrid = !app.showGrid; document.getElementById('canvas-wrap').classList.toggle('cad-grid', app.showGrid); }

// Panel Minimize & Resize
function toggleLeftPanel() {
  const p = document.getElementById('left-panel');
  const collapsed = p.classList.toggle('collapsed');
  document.getElementById('pill-left').classList.toggle('show', collapsed);
}
function toggleRightPanel() {
  const p = document.getElementById('right-panel');
  const collapsed = p.classList.toggle('collapsed');
  document.getElementById('pill-right').classList.toggle('show', collapsed);
}
function setRightWidth(px) {
  const p = document.getElementById('right-panel');
  p.classList.remove('collapsed'); document.getElementById('pill-right').classList.remove('show');
  p.style.width = px + 'px';
}
function toggleMinimap() {
  const m = document.getElementById('minimap-box');
  const collapsed = m.classList.toggle('collapsed');
  document.getElementById('pill-minimap').classList.toggle('show', collapsed);
}
let mmSizeIdx = 0;
function cycleMinimapSize() {
  const sizes = [[200, 122], [290, 175], [380, 230]];
  mmSizeIdx = (mmSizeIdx + 1) % sizes.length;
  const m = document.getElementById('minimap-box');
  m.style.width = sizes[mmSizeIdx][0] + 'px';
  m.style.height = sizes[mmSizeIdx][1] + 'px';
}

function initPanelResizers() {
  // Right panel left-edge resize
  const rHandle = document.getElementById('resize-right');
  rHandle.addEventListener('pointerdown', e => {
    e.preventDefault(); rHandle.setPointerCapture(e.pointerId); rHandle.classList.add('active');
    const panel = document.getElementById('right-panel');
    const startX = e.clientX, startW = panel.getBoundingClientRect().width;
    const onMove = ev => { panel.style.width = Math.min(600, Math.max(240, startW + (startX - ev.clientX))) + 'px'; };
    const onUp = () => { rHandle.classList.remove('active'); rHandle.removeEventListener('pointermove', onMove); rHandle.removeEventListener('pointerup', onUp); };
    rHandle.addEventListener('pointermove', onMove); rHandle.addEventListener('pointerup', onUp);
  });

  // Left panel right-edge resize
  const lHandle = document.getElementById('resize-left');
  lHandle.addEventListener('pointerdown', e => {
    e.preventDefault(); lHandle.setPointerCapture(e.pointerId); lHandle.classList.add('active');
    const panel = document.getElementById('left-panel');
    const startX = e.clientX, startW = panel.getBoundingClientRect().width;
    const onMove = ev => { panel.style.width = Math.min(420, Math.max(180, startW + (ev.clientX - startX))) + 'px'; };
    const onUp = () => { lHandle.classList.remove('active'); lHandle.removeEventListener('pointermove', onMove); lHandle.removeEventListener('pointerup', onUp); };
    lHandle.addEventListener('pointermove', onMove); lHandle.addEventListener('pointerup', onUp);
  });

  // Minimap top-left corner resize
  const mHandle = document.getElementById('resize-minimap');
  mHandle.addEventListener('pointerdown', e => {
    e.preventDefault(); e.stopPropagation(); mHandle.setPointerCapture(e.pointerId);
    const box = document.getElementById('minimap-box');
    const startX = e.clientX, startY = e.clientY, startW = box.offsetWidth, startH = box.offsetHeight;
    const onMove = ev => {
      box.style.width = Math.min(420, Math.max(140, startW + (startX - ev.clientX))) + 'px';
      box.style.height = Math.min(280, Math.max(90, startH + (startY - ev.clientY))) + 'px';
    };
    const onUp = () => { mHandle.removeEventListener('pointermove', onMove); mHandle.removeEventListener('pointerup', onUp); };
    mHandle.addEventListener('pointermove', onMove); mHandle.addEventListener('pointerup', onUp);
  });
}

function setAppMode(m) {
  if (m === 'BUILD' && typeof canEnterBuildMode === 'function' && !canEnterBuildMode()) return;
  app.mode = m;
  document.getElementById('btn-mode-op').classList.toggle('btn-active-op', m === 'OPERATE');
  document.getElementById('btn-mode-build').classList.toggle('btn-active-build', m === 'BUILD');
  document.getElementById('mode-banner').innerHTML = m === 'OPERATE'
    ? 'MODE: <b style="color:#34d399">OPERATE SCADA</b> — Tap/klik equipment atau kabel • 1 jari = Pan • 2 jari / Scroll = Zoom'
    : 'MODE: <b style="color:#22d3ee">BUILD / EDIT SLD</b> — Drag equipment • Shift+Klik/Drag = Multi-Select • Ctrl+C/V = Copy/Paste • <b style="color:#fbbf24">[W]</b> Kabel';
  renderCanvas();
}
function setTool(t) {
  app.tool = t; app.wireStart = null; clearWirePreview();
  document.getElementById('tool-SELECT').classList.toggle('btn-active-build', t === 'SELECT');
  document.getElementById('tool-WIRE').classList.toggle('btn-active-wire', t === 'WIRE');
  renderCanvas();
}
function selectItem(type, id, e) {
  if (e) e.stopPropagation();
  if (app.tool === 'WIRE' && type === 'NODE') return;
  if (type === 'NODE' && e && e.shiftKey && typeof handleMultiSelectClick === 'function') {
    handleMultiSelectClick(id);
    return;
  }
  app.selectedType = type; app.selectedId = id;
  app.multiSelectedIds = (type === 'NODE' && id) ? [id] : [];
  renderAll();
}

// =========================================================================
// 13. CAMERA, PAN, PINCH-TO-ZOOM & UNIFIED POINTER EVENTS
// =========================================================================
const svgEl = document.getElementById('sld-svg');
function applyCamera() {
  document.getElementById('viewport').setAttribute('transform', `translate(${app.panX}, ${app.panY}) scale(${app.scale})`);
  document.getElementById('zoom-label').textContent = Math.round(app.scale * 100) + '%';
}
function zoomBy(f) { app.scale = Math.min(2.2, Math.max(0.16, app.scale * f)); applyCamera(); }
function screenToWorld(cx, cy) {
  const r = svgEl.getBoundingClientRect();
  return { x: (cx - r.left - app.panX) / app.scale, y: (cy - r.top - app.panY) / app.scale };
}
function jumpToZone(zid) {
  const r = svgEl.getBoundingClientRect();
  if (zid === 'all') {
    app.scale = Math.min(r.width / 4200, r.height / 2160) * 0.96;
    app.panX = 12; app.panY = 12;
  } else {
    const z = app.zones.find(x => x.id === zid);
    if (!z) return;
    app.scale = Math.min(r.width / (z.w + 80), r.height / (z.h + 80), 0.95);
    app.panX = r.width / 2 - (z.x + z.w / 2) * app.scale;
    app.panY = r.height / 2 - (z.y + z.h / 2) * app.scale;
  }
  applyCamera();
}

// Minimap click/pan
document.getElementById('minimap-svg').addEventListener('pointerdown', e => {
  const r = e.currentTarget.getBoundingClientRect();
  const wx = ((e.clientX - r.left) / r.width) * 4200;
  const wy = ((e.clientY - r.top) / r.height) * 2200;
  const sr = svgEl.getBoundingClientRect();
  app.panX = sr.width / 2 - wx * app.scale;
  app.panY = sr.height / 2 - wy * app.scale;
  applyCamera();
});

// Unified Pointer Events for Pan, Pinch-to-Zoom, Node Drag, Multi-Drag & Catalog Drag
let activePointers = new Map();
let pinchDist0 = 0, pinchScale0 = 1;
let draggingNode = null, dragOff = { x: 0, y: 0 }, dragGroupOrigins = null, dragMoved = false;
let isPan = false, panStart = { x: 0, y: 0 };
let marqueeStart = null;

function onNodePointerDown(id, e) {
  if (e.button && e.button !== 0) return;
  if (app.mode !== 'BUILD' || app.tool !== 'SELECT') return;
  e.stopPropagation();
  const n = app.nodes.find(x => x.id === id);
  if (!n) return;
  const w = screenToWorld(e.clientX, e.clientY);
  draggingNode = n;
  dragMoved = false;
  dragOff = { x: w.x - n.x, y: w.y - n.y };
  if (app.multiSelectedIds && app.multiSelectedIds.length > 1 && app.multiSelectedIds.includes(id)) {
    dragGroupOrigins = {};
    app.multiSelectedIds.forEach(nid => {
      const nd = app.nodes.find(x => x.id === nid);
      if (nd) dragGroupOrigins[nid] = { x: nd.x, y: nd.y };
    });
  } else {
    dragGroupOrigins = null;
  }
}

svgEl.addEventListener('pointerdown', e => {
  if (e.button && e.button !== 0) return;
  activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (activePointers.size === 2) {
    isPan = false; draggingNode = null; marqueeStart = null;
    const pts = [...activePointers.values()];
    pinchDist0 = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    pinchScale0 = app.scale;
    return;
  }
  if (app.armedTapType) {
    const w = screenToWorld(e.clientX, e.clientY);
    placeNewNodeAt(app.armedTapType, w.x, w.y);
    app.armedTapType = null; renderPalette();
    return;
  }
  if (e.target.closest('.sld-node') || e.target.closest('.sld-cable') || e.target.closest('.port-dot')) return;
  if (e.shiftKey && app.mode === 'BUILD') {
    marqueeStart = screenToWorld(e.clientX, e.clientY);
    return;
  }
  isPan = true; panStart = { x: e.clientX - app.panX, y: e.clientY - app.panY };
});

window.addEventListener('pointermove', e => {
  if (activePointers.has(e.pointerId)) activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (activePointers.size === 2 && pinchDist0 > 0) {
    const pts = [...activePointers.values()];
    const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    app.scale = Math.min(2.2, Math.max(0.16, pinchScale0 * (d / pinchDist0)));
    applyCamera(); return;
  }
  if (catDrag) {
    if (Math.hypot(e.clientX - catDrag.startX, e.clientY - catDrag.startY) > 6) {
      catDrag.moved = true;
      ghostEl.style.display = 'block';
      ghostEl.textContent = '+ ' + catDrag.name;
      ghostEl.style.left = e.clientX + 'px';
      ghostEl.style.top = e.clientY + 'px';
    }
    return;
  }
  const w = screenToWorld(e.clientX, e.clientY);
  if (marqueeStart) {
    const x = Math.min(marqueeStart.x, w.x), y = Math.min(marqueeStart.y, w.y);
    const mw = Math.abs(w.x - marqueeStart.x), mh = Math.abs(w.y - marqueeStart.y);
    document.getElementById('layer-wire-preview').innerHTML =
      `<rect x="${x}" y="${y}" width="${mw}" height="${mh}" fill="rgba(56,189,248,0.14)" stroke="#38bdf8" stroke-width="2" stroke-dasharray="6 4"/>`;
    return;
  }
  if (draggingNode) {
    const step = app.snapToGrid ? 20 : 1;
    const newX = Math.round((w.x - dragOff.x) / step) * step;
    const newY = Math.round((w.y - dragOff.y) / step) * step;
    if (newX !== draggingNode.x || newY !== draggingNode.y) dragMoved = true;
    if (dragGroupOrigins && dragGroupOrigins[draggingNode.id]) {
      const dx = newX - dragGroupOrigins[draggingNode.id].x;
      const dy = newY - dragGroupOrigins[draggingNode.id].y;
      Object.keys(dragGroupOrigins).forEach(nid => {
        const nd = app.nodes.find(x => x.id === nid);
        if (nd) {
          nd.x = dragGroupOrigins[nid].x + dx;
          nd.y = dragGroupOrigins[nid].y + dy;
        }
      });
    } else {
      draggingNode.x = newX;
      draggingNode.y = newY;
    }
    renderCanvas();
  } else if (isPan) {
    app.panX = e.clientX - panStart.x; app.panY = e.clientY - panStart.y;
    applyCamera();
  } else if (app.wireStart) {
    const d = buildOrthogonalPath(app.wireStart, w);
    document.getElementById('layer-wire-preview').innerHTML = `<path d="${d}" fill="none" stroke="#facc15" stroke-width="3" stroke-dasharray="6 4"/>`;
  }
});

window.addEventListener('pointerup', e => {
  activePointers.delete(e.pointerId);
  if (marqueeStart) {
    const w = screenToWorld(e.clientX, e.clientY);
    const x1 = Math.min(marqueeStart.x, w.x), x2 = Math.max(marqueeStart.x, w.x);
    const y1 = Math.min(marqueeStart.y, w.y), y2 = Math.max(marqueeStart.y, w.y);
    clearWirePreview();
    if (Math.hypot(x2 - x1, y2 - y1) > 10) {
      const hits = app.nodes.filter(n => n.x + n.w >= x1 && n.x <= x2 && n.y + n.h >= y1 && n.y <= y2).map(n => n.id);
      app.multiSelectedIds = hits;
      app.selectedType = hits.length ? 'NODE' : null;
      app.selectedId = hits.length ? hits[0] : null;
      if (hits.length) toast(`${hits.length} equipment terpilih (Shift+Drag).`, 'info');
      renderAll();
    }
    marqueeStart = null;
  }
  if (catDrag) {
    ghostEl.style.display = 'none';
    const r = svgEl.getBoundingClientRect();
    if (catDrag.moved && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) {
      const w = screenToWorld(e.clientX, e.clientY);
      placeNewNodeAt(catDrag.type, w.x, w.y);
    } else if (!catDrag.moved) {
      app.armedTapType = app.armedTapType === catDrag.type ? null : catDrag.type;
      renderPalette();
      if (app.armedTapType) toast(`Tap area kosong di kanvas untuk menaruh ${catDrag.name}.`, 'info');
    }
    catDrag = null;
  }
  if (draggingNode) {
    if (dragMoved) pushHistory();
    draggingNode = null;
    dragGroupOrigins = null;
    dragMoved = false;
    renderMinimap();
  }
  isPan = false;
});

svgEl.addEventListener('wheel', e => { e.preventDefault(); zoomBy(e.deltaY < 0 ? 1.1 : 0.91); }, { passive: false });

window.addEventListener('keydown', e => {
  // [BUGFIX] Abaikan shortcut saat fokus di INPUT, TEXTAREA, atau SELECT
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
  if (typeof handleExtensionKeydown === 'function' && handleExtensionKeydown(e)) return;
  if (e.key.toLowerCase() === 'w' && !e.ctrlKey && !e.metaKey) setTool('WIRE');
  if (e.key.toLowerCase() === 'v' && !e.ctrlKey && !e.metaKey) setTool('SELECT');
  if (e.key === 'Escape') { app.wireStart = null; app.armedTapType = null; app.multiSelectedIds = []; clearWirePreview(); setTool('SELECT'); renderPalette(); renderAll(); }
  if (e.key === 'Delete') deleteSelected();
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); }
});

// Boot
window.onload = function () {
  initPanelResizers();
  renderPalette();
  if (typeof loadActiveDefaultWorkspace === 'function') {
    loadActiveDefaultWorkspace(true);
  } else {
    loadBuiltInTemplate('master');
  }
  if (typeof initExtensions === 'function') initExtensions();
  addLog('INFO', 'KIP A SLD (Full ACB pada IT, MECH & BS) siap.');
};
