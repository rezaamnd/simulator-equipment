// =========================================================================
// ELECTRICAL KIP A — EXTENSIONS MODULE
// 1. Password-Protected Edit Default Halaman Kerja (LocalStorage + GitHub Export)
// 2. Copy & Paste Equipment (Single & Multi-Equipment + Kabel Internal + Interlock)
// 3. Multi-Select & Alignment Bar, Quick Search (Ctrl+F), Power Audit & CSV,
//    Export SLD SVG/PNG, Right-Click Context Menu, Snap-to-Grid & Arrow Nudge.
// =========================================================================

const CUSTOM_DEFAULT_KEY = 'dayone_kip_a_custom_default_v1';
const ADMIN_CFG_KEY      = 'dayone_kip_a_admin_cfg_v1';

// Session-only unlock state (selalu terkunci lagi saat halaman di-refresh)
let adminState = {
  unlocked: false
};

// In-app clipboard untuk Copy / Paste Equipment
let appClipboard = {
  nodes: [],
  cables: [],
  pasteCount: 0
};

// Context menu world position
let ctxWorldPos = { x: 200, y: 200 };
let ctxTargetNodeId = null;

// =========================================================================
// A. PURE-JS SHA-256 (100% OFFLINE — BEKERJA DI file://, ANDROID & HTTPS)
// =========================================================================
function sha256Hex(str) {
  const K = [
    0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
    0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
    0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
    0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
    0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
    0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
    0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
    0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2
  ];
  const bytes = [];
  if (typeof TextEncoder !== 'undefined') {
    const enc = new TextEncoder().encode(str);
    for (let i = 0; i < enc.length; i++) bytes.push(enc[i]);
  } else {
    const utf8 = unescape(encodeURIComponent(str));
    for (let i = 0; i < utf8.length; i++) bytes.push(utf8.charCodeAt(i));
  }
  const bitLen = bytes.length * 8;
  bytes.push(0x80);
  while ((bytes.length % 64) !== 56) bytes.push(0);
  const hi = Math.floor(bitLen / 0x100000000);
  const lo = bitLen >>> 0;
  bytes.push((hi >>> 24) & 0xff, (hi >>> 16) & 0xff, (hi >>> 8) & 0xff, hi & 0xff);
  bytes.push((lo >>> 24) & 0xff, (lo >>> 16) & 0xff, (lo >>> 8) & 0xff, lo & 0xff);

  let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
  let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;

  const rotr = (x, n) => (x >>> n) | (x << (32 - n));
  const w = new Array(64);

  for (let i = 0; i < bytes.length; i += 64) {
    for (let j = 0; j < 16; j++) {
      const idx = i + j * 4;
      w[j] = ((bytes[idx] << 24) | (bytes[idx + 1] << 16) | (bytes[idx + 2] << 8) | bytes[idx + 3]) >>> 0;
    }
    for (let j = 16; j < 64; j++) {
      const s0 = rotr(w[j - 15], 7) ^ rotr(w[j - 15], 18) ^ (w[j - 15] >>> 3);
      const s1 = rotr(w[j - 2], 17) ^ rotr(w[j - 2], 19) ^ (w[j - 2] >>> 10);
      w[j] = (w[j - 16] + s0 + w[j - 7] + s1) >>> 0;
    }
    let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
    for (let j = 0; j < 64; j++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ ((~e) & g);
      const temp1 = (h + S1 + ch + K[j] + w[j]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e;
      e = (d + temp1) >>> 0;
      d = c; c = b; b = a;
      a = (temp1 + temp2) >>> 0;
    }
    h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
  }
  return [h0, h1, h2, h3, h4, h5, h6, h7].map(v => v.toString(16).padStart(8, '0')).join('');
}

// =========================================================================
// B. PASSWORD-PROTECTED DEFAULT WORKSPACE EDITOR
// =========================================================================
function getAdminConfig() {
  const base = window.DEFAULT_WORKSPACE_CONFIG || {};
  let stored = {};
  try { stored = JSON.parse(localStorage.getItem(ADMIN_CFG_KEY) || '{}'); } catch {}
  return {
    passwordHash: stored.passwordHash || base.adminPasswordHash || '0309c665f3c4dda5ce594a054898093c20b0bb10500c1f8cef8cf4e6c69725c4',
    lockBuildForNonAdmin: (typeof stored.lockBuildForNonAdmin === 'boolean')
      ? stored.lockBuildForNonAdmin
      : !!base.lockBuildForNonAdmin
  };
}

function saveAdminConfig(cfg) {
  try { localStorage.setItem(ADMIN_CFG_KEY, JSON.stringify(cfg)); } catch {}
}

function getSavedCustomDefault() {
  try {
    const raw = localStorage.getItem(CUSTOM_DEFAULT_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.nodes) && Array.isArray(parsed.cables)) {
        return { source: 'LOCALSTORAGE', ...parsed };
      }
    }
  } catch {}
  const base = window.DEFAULT_WORKSPACE_CONFIG;
  if (base && base.customDefault && Array.isArray(base.customDefault.nodes)) {
    return {
      source: 'FILE_CONFIG',
      nodes: base.customDefault.nodes,
      cables: base.customDefault.cables || [],
      zones: base.customDefault.zones || [],
      castellKeys: base.customDefault.castellKeys,
      updatedAt: base.updatedAt || '-',
      note: base.note || 'Custom Default (electrical-default.js)'
    };
  }
  return null;
}

function loadActiveDefaultWorkspace(silent) {
  const custom = getSavedCustomDefault();
  if (custom) {
    app.castellKeys = JSON.parse(JSON.stringify(custom.castellKeys || { 'Key-101': 'BREAKER', 'Key-201': 'BREAKER', 'Key-107': 'BOX', 'Key-202': 'BOX' }));
    app.nodes = JSON.parse(JSON.stringify(custom.nodes));
    sanitizeLoadedNodes(app.nodes);
    app.cables = JSON.parse(JSON.stringify(custom.cables));
    app.zones = JSON.parse(JSON.stringify(custom.zones || []));
    app.selectedId = null; app.selectedType = null; app.multiSelectedIds = [];
    pushHistory(); runSimulation(); renderAll(); jumpToZone('all');
    if (!silent) toast(`Default Halaman Kerja aktif dimuat (${custom.source === 'LOCALSTORAGE' ? 'Custom Browser' : 'electrical-default.js'}).`, 'success');
    addLog('INFO', `[DEFAULT] Memuat Custom Default Workspace (${custom.updatedAt || 'tersimpan'}).`);
  } else {
    const d = createMasterKipAData();
    app.nodes = d.nodes; app.cables = d.cables; app.zones = d.zones; app.castellKeys = d.castellKeys;
    sanitizeLoadedNodes(app.nodes);
    app.selectedId = null; app.selectedType = null; app.multiSelectedIds = [];
    pushHistory(); runSimulation(); renderAll(); jumpToZone('all');
    if (!silent) toast('Master KIP-A Default dimuat!', 'success');
  }
}

function canEnterBuildMode() {
  const cfg = getAdminConfig();
  if (cfg.lockBuildForNonAdmin && !adminState.unlocked) {
    toast('Mode BUILD/EDIT dikunci oleh Admin. Buka kunci lewat tombol 🔐 Edit Default!', 'warn');
    openAdminModal();
    return false;
  }
  return true;
}

function updateAdminUI() {
  const btn = document.getElementById('btn-admin-default');
  const bar = document.getElementById('admin-bar');
  const statusEl = document.getElementById('admin-default-status');
  const custom = getSavedCustomDefault();
  if (btn) {
    btn.classList.toggle('btn-admin-locked', !adminState.unlocked);
    btn.classList.toggle('btn-admin-unlocked', adminState.unlocked);
    btn.textContent = adminState.unlocked ? '🔓 Admin Default' : '🔐 Edit Default';
  }
  if (bar) {
    bar.classList.toggle('show', adminState.unlocked);
  }
  if (statusEl) {
    statusEl.textContent = custom
      ? `Aktif: Custom Default (${custom.updatedAt || 'Tersimpan'})`
      : 'Aktif: Master KIP-A Bawaan Pabrik';
  }
}

function openAdminModal() {
  renderAdminModalContent();
  document.getElementById('admin-modal').classList.add('open');
  setTimeout(() => {
    const pw = document.getElementById('admin-pw-input');
    if (pw) pw.focus();
  }, 50);
}
function closeAdminModal() {
  document.getElementById('admin-modal').classList.remove('open');
}

function renderAdminModalContent() {
  const body = document.getElementById('admin-modal-body');
  const cfg = getAdminConfig();
  const custom = getSavedCustomDefault();

  if (!adminState.unlocked) {
    body.innerHTML = `
      <div class="card">
        <div style="font-size:12px;font-weight:700;color:#fde68a;margin-bottom:6px;">🔐 Proteksi Edit Default Halaman Kerja</div>
        <div style="font-size:11px;color:#94a3b8;margin-bottom:10px;line-height:1.5;">
          Masukkan password Admin untuk mengedit &amp; menyimpan halaman kerja default, export konfigurasi ke GitHub, atau mengatur kunci mode BUILD.
        </div>
        <form onsubmit="submitAdminUnlock(event)">
          <label class="lbl">Password Admin</label>
          <div style="display:flex;gap:6px;margin-bottom:8px;">
            <input id="admin-pw-input" type="password" class="inp mono" placeholder="Masukkan password..." autocomplete="off" />
            <button type="button" class="btn btn-sm" onclick="togglePwVisibility('admin-pw-input')">👁</button>
          </div>
          <div id="admin-pw-err" style="color:#fca5a5;font-size:10.5px;margin-bottom:8px;display:none;"></div>
          <button type="submit" class="btn btn-active-wire" style="width:100%;justify-content:center;">🔓 Buka Kunci Admin</button>
        </form>
      </div>
      <div class="card-dark" style="font-size:10.5px;color:#94a3b8;">
        <b>Status Default Saat Ini:</b>
        <span style="color:${custom ? '#fde68a' : '#34d399'}">${custom ? 'Custom Default (' + (custom.updatedAt || '-') + ')' : 'Master KIP-A Bawaan Pabrik'}</span>
      </div>`;
    return;
  }

  body.innerHTML = `
    <div class="card" style="border-color:#f59e0b;background:rgba(120,53,15,0.22);">
      <div class="row" style="margin-bottom:4px;">
        <b style="color:#fde68a">🔓 MODE ADMIN DEFAULT AKTIF</b>
        <button class="btn btn-sm btn-danger" onclick="lockAdminMode()">🔒 Kunci Kembali</button>
      </div>
      <div style="font-size:10.5px;color:#cbd5e1;line-height:1.45;">
        Edit SLD di kanvas seperti biasa (tambah/geser/copy-paste/hapus equipment &amp; kabel), lalu simpan sebagai Default Halaman Kerja di bawah ini.
      </div>
    </div>

    <div class="card">
      <div class="mono" style="font-size:10.5px;font-weight:700;color:#22d3ee;margin-bottom:8px;">1. SIMPAN DEFAULT HALAMAN KERJA</div>
      <div style="margin-bottom:8px;">
        <label class="lbl">Catatan / Versi Default (opsional)</label>
        <input id="admin-default-note" class="inp" placeholder="Contoh: Revisi Layout PTU KIP-A Des 2026" value="${custom && custom.note ? custom.note : ''}" />
      </div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px;">
        <button class="btn btn-active-op" onclick="saveCurrentAsDefaultWorkspace()">💾 Simpan Default (Browser Ini)</button>
        <button class="btn btn-cyan" onclick="exportDefaultJsForGithub()">⬇ Export electrical-default.js (GitHub)</button>
      </div>
      <div style="font-size:10px;color:#94a3b8;line-height:1.45;">
        • <b>Simpan Default (Browser Ini)</b>: langsung berlaku setiap kali halaman ini dibuka/refresh di perangkat ini.<br>
        • <b>Export electrical-default.js</b>: unduh file <code>electrical-default.js</code> berisi layout default &amp; password terbaru untuk di-upload ke GitHub agar berlaku ke <b>semua user</b>.
      </div>
    </div>

    <div class="card">
      <div class="mono" style="font-size:10.5px;font-weight:700;color:#fbbf24;margin-bottom:8px;">2. PROTEKSI &amp; RESET DEFAULT</div>
      <label style="display:flex;align-items:center;gap:8px;cursor:pointer;margin-bottom:10px;font-size:11px;color:#e2e8f0;">
        <input id="admin-lock-build" type="checkbox" ${cfg.lockBuildForNonAdmin ? 'checked' : ''} onchange="toggleLockBuildSetting(this.checked)" />
        <span>Kunci tombol <b>BUILD / EDIT</b> untuk user biasa (hanya Admin yang bisa edit SLD)</span>
      </label>
      <div style="display:flex;gap:6px;flex-wrap:wrap;">
        <button class="btn btn-sm" onclick="loadActiveDefaultWorkspace();closeAdminModal();">↺ Muat Ulang Default Aktif</button>
        <button class="btn btn-sm btn-danger" onclick="resetDefaultToFactory()">⚠ Kembalikan Default ke Master Pabrik</button>
      </div>
    </div>

    <div class="card-dark">
      <div class="mono" style="font-size:10.5px;font-weight:700;color:#c084fc;margin-bottom:8px;">3. UBAH PASSWORD ADMIN</div>
      <form onsubmit="changeAdminPassword(event)" style="display:flex;flex-direction:column;gap:6px;">
        <input id="pw-old" type="password" class="inp mono" placeholder="Password lama" required />
        <div class="grid2">
          <input id="pw-new1" type="password" class="inp mono" placeholder="Password baru (min 4)" required />
          <input id="pw-new2" type="password" class="inp mono" placeholder="Ulangi password baru" required />
        </div>
        <button type="submit" class="btn btn-cyan" style="justify-content:center;">🔑 Simpan Password Baru</button>
      </form>
    </div>`;
}

function togglePwVisibility(inputId) {
  const el = document.getElementById(inputId);
  if (el) el.type = el.type === 'password' ? 'text' : 'password';
}

function submitAdminUnlock(e) {
  e.preventDefault();
  const inp = document.getElementById('admin-pw-input');
  const errEl = document.getElementById('admin-pw-err');
  const val = (inp ? inp.value : '');
  const cfg = getAdminConfig();
  if (sha256Hex(val) === cfg.passwordHash) {
    adminState.unlocked = true;
    updateAdminUI();
    setAppMode('BUILD');
    addLog('INFO', '[ADMIN] Mode Edit Default Halaman Kerja dibuka.');
    toast('Admin berhasil dibuka! Anda sekarang dapat mengedit & menyimpan Default.', 'success');
    renderAdminModalContent();
  } else {
    if (errEl) {
      errEl.textContent = 'Password salah! Silakan coba lagi.';
      errEl.style.display = 'block';
    }
    toast('Password Admin salah!', 'error');
  }
}

function lockAdminMode() {
  adminState.unlocked = false;
  updateAdminUI();
  const cfg = getAdminConfig();
  if (cfg.lockBuildForNonAdmin && app.mode === 'BUILD') {
    setAppMode('OPERATE');
  }
  addLog('INFO', '[ADMIN] Mode Edit Default dikunci kembali.');
  toast('Admin Mode dikunci kembali.', 'info');
  closeAdminModal();
}

function saveCurrentAsDefaultWorkspace() {
  if (!adminState.unlocked) {
    toast('Akses ditolak: buka kunci Admin terlebih dahulu!', 'error');
    openAdminModal();
    return;
  }
  const noteEl = document.getElementById('admin-default-note');
  const note = noteEl ? noteEl.value.trim() : 'Custom Default Workspace';
  const cleanNodes = JSON.parse(JSON.stringify(app.nodes));
  sanitizeLoadedNodes(cleanNodes);
  const payload = {
    nodes: cleanNodes,
    cables: JSON.parse(JSON.stringify(app.cables)),
    zones: JSON.parse(JSON.stringify(app.zones)),
    castellKeys: JSON.parse(JSON.stringify(app.castellKeys)),
    updatedAt: new Date().toLocaleString(),
    note: note || 'Custom Default Workspace'
  };
  try {
    localStorage.setItem(CUSTOM_DEFAULT_KEY, JSON.stringify(payload));
    updateAdminUI();
    addLog('INFO', `[ADMIN] Default Halaman Kerja disimpan (${payload.nodes.length} eq, ${payload.cables.length} kabel).`);
    toast('Berhasil! Kanvas saat ini sekarang menjadi Default Halaman Kerja.', 'success');
    renderAdminModalContent();
  } catch (err) {
    toast('Gagal menyimpan default ke localStorage: ' + err.message, 'error');
  }
}

function resetDefaultToFactory() {
  if (!adminState.unlocked) return toast('Akses ditolak!', 'error');
  if (!confirm('Kembalikan Default Halaman Kerja ke Master KIP-A bawaan pabrik?')) return;
  localStorage.removeItem(CUSTOM_DEFAULT_KEY);
  if (window.DEFAULT_WORKSPACE_CONFIG) window.DEFAULT_WORKSPACE_CONFIG.customDefault = null;
  loadBuiltInTemplate('master');
  updateAdminUI();
  addLog('WARN', '[ADMIN] Default Halaman Kerja dikembalikan ke Master KIP-A Pabrik.');
  toast('Default dikembalikan ke Master KIP-A bawaan pabrik.', 'warn');
  renderAdminModalContent();
}

function toggleLockBuildSetting(checked) {
  if (!adminState.unlocked) return;
  const cfg = getAdminConfig();
  cfg.lockBuildForNonAdmin = !!checked;
  saveAdminConfig(cfg);
  toast(checked ? 'BUILD/EDIT sekarang terkunci untuk user biasa.' : 'BUILD/EDIT terbuka untuk semua user.', 'info');
}

function changeAdminPassword(e) {
  e.preventDefault();
  if (!adminState.unlocked) return toast('Akses ditolak!', 'error');
  const oldPw = document.getElementById('pw-old').value;
  const new1 = document.getElementById('pw-new1').value;
  const new2 = document.getElementById('pw-new2').value;
  const cfg = getAdminConfig();
  if (sha256Hex(oldPw) !== cfg.passwordHash) return toast('Password lama salah!', 'error');
  if (new1.length < 4) return toast('Password baru minimal 4 karakter!', 'warn');
  if (new1 !== new2) return toast('Konfirmasi password baru tidak cocok!', 'error');
  cfg.passwordHash = sha256Hex(new1);
  saveAdminConfig(cfg);
  addLog('INFO', '[ADMIN] Password Admin berhasil diubah.');
  toast('Password Admin berhasil diperbarui! (Export electrical-default.js jika ingin sync ke GitHub)', 'success');
  document.getElementById('pw-old').value = '';
  document.getElementById('pw-new1').value = '';
  document.getElementById('pw-new2').value = '';
}

function exportDefaultJsForGithub() {
  if (!adminState.unlocked) return toast('Buka kunci Admin terlebih dahulu!', 'error');
  const cfg = getAdminConfig();
  const noteEl = document.getElementById('admin-default-note');
  const note = (noteEl && noteEl.value.trim()) || 'Custom Default Workspace';
  const cleanNodes = JSON.parse(JSON.stringify(app.nodes));
  sanitizeLoadedNodes(cleanNodes);
  cleanNodes.forEach(n => { n.live = { energized: false, voltage: 0, sourceOrigin: 'DEAD', kw: 0, kva: 0, amps: 0, loadingPct: 0 }; });
  const cleanCables = JSON.parse(JSON.stringify(app.cables));
  cleanCables.forEach(c => { c.live = { energized: false, sourceOrigin: 'DEAD', voltage: 0, kw: 0, amps: 0, loadingPct: 0, vdropPct: 0, flowDir: 1 }; });

  const exportCfg = {
    adminPasswordHash: cfg.passwordHash,
    lockBuildForNonAdmin: cfg.lockBuildForNonAdmin,
    customDefault: {
      nodes: cleanNodes,
      cables: cleanCables,
      zones: JSON.parse(JSON.stringify(app.zones)),
      castellKeys: JSON.parse(JSON.stringify(app.castellKeys))
    },
    updatedAt: new Date().toLocaleString(),
    note: note
  };

  const fileText = [
    '// =========================================================================',
    '// ELECTRICAL KIP A — DEFAULT WORKSPACE CONFIG, CATALOG & MASTER KIP-A DATA',
    '// Generated by Admin Default Editor on ' + exportCfg.updatedAt,
    '// Upload/replace file ini di GitHub repo agar semua user memakai default baru.',
    '// =========================================================================',
    '',
    'window.DEFAULT_WORKSPACE_CONFIG = ' + JSON.stringify(exportCfg, null, 2) + ';',
    '',
    'const CABLE_PRESETS = ' + JSON.stringify(CABLE_PRESETS, null, 2) + ';',
    '',
    'const CATALOG = ' + JSON.stringify(CATALOG, null, 2) + ';',
    '',
    createMasterKipAData.toString(),
    ''
  ].join('\n');

  const blob = new Blob([fileText], { type: 'application/javascript;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'electrical-default.js';
  a.click();
  toast('File electrical-default.js diunduh! Replace file ini di GitHub repo Anda.', 'success');
}

// =========================================================================
// C. EQUIPMENT COPY & PASTE (SINGLE & MULTI-SELECT + INTERNAL CABLES + CASTELL)
// =========================================================================
function makeUniqueNodeId(origId, type) {
  const existing = new Set(app.nodes.map(n => n.id));
  const base = (origId || type.slice(0, 4)).replace(/-CP\d+$/, '');
  for (let i = 1; i <= 999; i++) {
    const candidate = `${base}-CP${i}`;
    if (!existing.has(candidate)) return candidate;
  }
  return type.slice(0, 4) + '-' + Math.floor(1000 + Math.random() * 8999);
}

function makeUniqueCableId(origId) {
  const existing = new Set(app.cables.map(c => c.id));
  const base = (origId || 'CBL').replace(/-CP\d+$/, '');
  for (let i = 1; i <= 999; i++) {
    const candidate = `${base}-CP${i}`;
    if (!existing.has(candidate)) return candidate;
  }
  return 'CBL-' + Math.floor(10000 + Math.random() * 89999);
}

function updatePasteButtonBadge() {
  const btn = document.getElementById('btn-paste-eq');
  if (!btn) return;
  const count = appClipboard.nodes.length;
  btn.innerHTML = count > 0
    ? `📌 Paste <span class="badge-count">${count}</span>`
    : `📌 Paste`;
  btn.style.opacity = count > 0 ? '1' : '0.6';
}

function copySelectedEquipment(explicitNodeId) {
  let targetIds = [];
  if (explicitNodeId) {
    targetIds = [explicitNodeId];
  } else if (app.multiSelectedIds && app.multiSelectedIds.length > 0) {
    targetIds = [...app.multiSelectedIds];
  } else if (app.selectedType === 'NODE' && app.selectedId) {
    targetIds = [app.selectedId];
  }

  if (!targetIds.length) {
    toast('Pilih equipment di kanvas terlebih dahulu untuk Copy!', 'warn');
    return;
  }

  const idSet = new Set(targetIds);
  const copiedNodes = app.nodes
    .filter(n => idSet.has(n.id))
    .map(n => {
      const clone = JSON.parse(JSON.stringify(n));
      if (clone.params) {
        clone.params.tripped = false;
        clone.params.cranking = false;
        if (clone.type === 'GEN_DIESEL') clone.params.rpm = clone.params.running ? 1500 : 0;
      }
      return clone;
    });

  const copiedCables = app.cables
    .filter(c => idSet.has(c.fromId) && idSet.has(c.toId))
    .map(c => JSON.parse(JSON.stringify(c)));

  appClipboard = {
    nodes: copiedNodes,
    cables: copiedCables,
    pasteCount: 0
  };
  updatePasteButtonBadge();
  const cblMsg = copiedCables.length ? ` + ${copiedCables.length} kabel internal` : '';
  toast(`📋 Disalin: ${copiedNodes.length === 1 ? copiedNodes[0].label : copiedNodes.length + ' equipment'}${cblMsg}. Tekan Ctrl+V atau klik Paste.`, 'info');
}

function pasteEquipment(targetWorldPos) {
  if (typeof canEnterBuildMode === 'function' && !canEnterBuildMode()) return;
  if (!appClipboard.nodes.length) {
    toast('Clipboard kosong! Pilih equipment lalu klik Copy (Ctrl+C) dulu.', 'warn');
    return;
  }

  appClipboard.pasteCount++;
  const step = app.snapToGrid ? 20 : 1;

  const minX = Math.min(...appClipboard.nodes.map(n => n.x));
  const minY = Math.min(...appClipboard.nodes.map(n => n.y));
  const maxX = Math.max(...appClipboard.nodes.map(n => n.x + n.w));
  const maxY = Math.max(...appClipboard.nodes.map(n => n.y + n.h));
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;

  let dx = 40 * appClipboard.pasteCount;
  let dy = 40 * appClipboard.pasteCount;
  if (targetWorldPos && Number.isFinite(targetWorldPos.x) && Number.isFinite(targetWorldPos.y)) {
    dx = Math.round((targetWorldPos.x - cx) / step) * step;
    dy = Math.round((targetWorldPos.y - cy) / step) * step;
  }

  const idMap = {};
  const newNodes = [];

  appClipboard.nodes.forEach(src => {
    const clone = JSON.parse(JSON.stringify(src));
    const newId = makeUniqueNodeId(src.id, src.type);
    idMap[src.id] = newId;
    clone.id = newId;
    const baseLabel = (src.label || src.id).replace(/\s*\(Copy(?:\s+\d+)?\)$/i, '');
    clone.label = appClipboard.pasteCount === 1 ? `${baseLabel} (Copy)` : `${baseLabel} (Copy ${appClipboard.pasteCount})`;
    clone.x = Math.round((src.x + dx) / step) * step;
    clone.y = Math.round((src.y + dy) / step) * step;
    clone.live = { energized: false, voltage: 0, sourceOrigin: 'DEAD', kw: 0, kva: 0, amps: 0, loadingPct: 0 };
    app.nodes.push(clone);
    newNodes.push(clone);
  });

  // Remap interlockWith & Castell Box key targets
  newNodes.forEach(n => {
    if (n.params && n.params.interlockWith) {
      n.params.interlockWith = idMap[n.params.interlockWith] || '';
    }
    if (n.type === 'GEN_DIESEL' && n.params && n.params.train) {
      delete n.params.train;
    }
    if (n.type === 'CASTELL_BOX' && n.params && n.params.castell && Array.isArray(n.params.castell.keys)) {
      n.params.castell.keys.forEach((k, idx) => {
        k.id = 'k-' + Date.now().toString(36) + '-' + idx + '-' + Math.floor(Math.random() * 999);
        // Jika breaker target ikut disalin dalam grup yang sama, arahkan ke breaker barunya; jika tidak, kosongkan
        k.targetId = (k.targetId && idMap[k.targetId]) ? idMap[k.targetId] : '';
      });
    }
  });

  let pastedCablesCount = 0;
  appClipboard.cables.forEach(srcC => {
    const newFrom = idMap[srcC.fromId];
    const newTo = idMap[srcC.toId];
    if (!newFrom || !newTo) return;
    const cClone = JSON.parse(JSON.stringify(srcC));
    cClone.id = makeUniqueCableId(srcC.id);
    cClone.fromId = newFrom;
    cClone.toId = newTo;
    cClone.live = { energized: false, sourceOrigin: 'DEAD', voltage: 0, kw: 0, amps: 0, loadingPct: 0, vdropPct: 0, flowDir: 1 };
    app.cables.push(cClone);
    pastedCablesCount++;
  });

  if (app.mode !== 'BUILD') setAppMode('BUILD');
  app.multiSelectedIds = newNodes.map(n => n.id);
  app.selectedType = 'NODE';
  app.selectedId = newNodes[0].id;

  pushHistory();
  runSimulation();
  renderAll();

  const cblTxt = pastedCablesCount ? ` + ${pastedCablesCount} kabel` : '';
  toast(`📌 Paste berhasil: ${newNodes.length === 1 ? newNodes[0].label : newNodes.length + ' equipment'}${cblTxt}!`, 'success');
}

function renderInspectorCopyBar(nodeId) {
  const clipCnt = appClipboard.nodes.length;
  return `
    <div class="grid2" style="margin-top:6px;">
      <button type="button" class="btn btn-cyan" style="justify-content:center;" onclick="copySelectedEquipment('${nodeId}')">📋 Copy Equipment</button>
      <button type="button" class="btn" style="justify-content:center;" onclick="pasteEquipment()">📌 Paste${clipCnt ? ' (' + clipCnt + ')' : ''}</button>
    </div>`;
}

// =========================================================================
// D. MULTI-SELECT & ALIGNMENT TOOLS
// =========================================================================
function handleMultiSelectClick(id) {
  if (!app.multiSelectedIds) app.multiSelectedIds = [];
  if (app.selectedType === 'NODE' && app.selectedId && !app.multiSelectedIds.includes(app.selectedId)) {
    app.multiSelectedIds.push(app.selectedId);
  }
  const idx = app.multiSelectedIds.indexOf(id);
  if (idx >= 0) {
    app.multiSelectedIds.splice(idx, 1);
  } else {
    app.multiSelectedIds.push(id);
  }
  app.selectedType = app.multiSelectedIds.length ? 'NODE' : null;
  app.selectedId = app.multiSelectedIds[app.multiSelectedIds.length - 1] || null;
  renderAll();
}

function updateAlignBar() {
  const bar = document.getElementById('align-bar');
  const cnt = document.getElementById('align-count');
  if (!bar) return;
  const n = (app.multiSelectedIds || []).length;
  bar.classList.toggle('show', n >= 2);
  if (cnt) cnt.textContent = `${n} dipilih`;
}

function alignSelectedNodes(mode) {
  if (!app.multiSelectedIds || app.multiSelectedIds.length < 2) return;
  const nodes = app.nodes.filter(n => app.multiSelectedIds.includes(n.id));
  if (nodes.length < 2) return;
  const step = app.snapToGrid ? 20 : 1;
  const snap = v => Math.round(v / step) * step;

  if (mode === 'left') {
    const minX = Math.min(...nodes.map(n => n.x));
    nodes.forEach(n => n.x = minX);
  } else if (mode === 'top') {
    const minY = Math.min(...nodes.map(n => n.y));
    nodes.forEach(n => n.y = minY);
  } else if (mode === 'centerX') {
    const avgCx = nodes.reduce((s, n) => s + n.x + n.w / 2, 0) / nodes.length;
    nodes.forEach(n => n.x = snap(avgCx - n.w / 2));
  } else if (mode === 'centerY') {
    const avgCy = nodes.reduce((s, n) => s + n.y + n.h / 2, 0) / nodes.length;
    nodes.forEach(n => n.y = snap(avgCy - n.h / 2));
  } else if (mode === 'distH' && nodes.length >= 3) {
    nodes.sort((a, b) => a.x - b.x);
    const first = nodes[0].x, last = nodes[nodes.length - 1].x;
    const gap = (last - first) / (nodes.length - 1);
    nodes.forEach((n, i) => n.x = snap(first + gap * i));
  } else if (mode === 'distV' && nodes.length >= 3) {
    nodes.sort((a, b) => a.y - b.y);
    const first = nodes[0].y, last = nodes[nodes.length - 1].y;
    const gap = (last - first) / (nodes.length - 1);
    nodes.forEach((n, i) => n.y = snap(first + gap * i));
  }
  pushHistory(); renderAll();
  toast('Equipment dirapikan.', 'info');
}

function clearMultiSelection() {
  app.multiSelectedIds = app.selectedType === 'NODE' && app.selectedId ? [app.selectedId] : [];
  renderAll();
}

// =========================================================================
// E. QUICK EQUIPMENT SEARCH & JUMP (Ctrl+F)
// =========================================================================
let searchFilterChip = 'ALL';

function openSearchModal() {
  document.getElementById('search-modal').classList.add('open');
  renderSearchResults();
  setTimeout(() => {
    const inp = document.getElementById('eq-search-input');
    if (inp) { inp.focus(); inp.select(); }
  }, 40);
}
function closeSearchModal() { document.getElementById('search-modal').classList.remove('open'); }

function setSearchChip(chip) {
  searchFilterChip = chip;
  document.querySelectorAll('#search-chips .chip').forEach(el => {
    el.classList.toggle('active', el.dataset.chip === chip);
  });
  renderSearchResults();
}

function renderSearchResults() {
  const q = (document.getElementById('eq-search-input').value || '').toLowerCase().trim();
  const list = app.nodes.filter(n => {
    if (searchFilterChip === 'TRIPPED' && !n.params.tripped) return false;
    if (searchFilterChip === 'OPEN' && !(['VCB_20KV','ACB_400V','MCCB_400V','MCB_RCCB','ISO_LOADBANK'].includes(n.type) && !n.params.closed)) return false;
    if (searchFilterChip === 'LOTO' && !n.params.loto) return false;
    if (searchFilterChip === 'UPS' && n.type !== 'UPS_MODULAR') return false;
    if (searchFilterChip === 'GEN' && n.type !== 'GEN_DIESEL') return false;
    if (searchFilterChip === 'BREAKER' && !['VCB_20KV','ACB_400V','MCCB_400V','MCB_RCCB'].includes(n.type)) return false;
    if (searchFilterChip === 'OVERLOAD' && !(n.live && n.live.loadingPct >= 80)) return false;
    if (!q) return true;
    return (n.id || '').toLowerCase().includes(q)
      || (n.label || '').toLowerCase().includes(q)
      || (n.sublabel || '').toLowerCase().includes(q)
      || (n.type || '').toLowerCase().includes(q);
  });

  const box = document.getElementById('eq-search-results');
  document.getElementById('eq-search-count').textContent = `${list.length} equipment ditemukan`;
  if (!list.length) {
    box.innerHTML = `<div style="text-align:center;color:#64748b;padding:24px;">Tidak ada equipment yang cocok.</div>`;
    return;
  }
  box.innerHTML = list.slice(0, 80).map(n => {
    const badgeCol = n.params.tripped ? '#ef4444' : (n.live.energized ? '#10b981' : '#64748b');
    const st = n.params.tripped ? 'TRIPPED' : (n.live.energized ? `${n.live.amps.toFixed(0)}A • ${n.live.kw.toFixed(0)}kW` : 'DEAD');
    return `
      <div class="search-result-item" onclick="focusOnNode('${n.id}');closeSearchModal();">
        <div style="min-width:0;">
          <div style="display:flex;align-items:center;gap:6px;">
            <span class="dot" style="background:${n.color}"></span>
            <b class="mono" style="color:#fff">${n.label}</b>
            <span class="mono" style="font-size:9.5px;color:#64748b">${n.id}</span>
          </div>
          <div style="font-size:10px;color:#94a3b8;margin-top:2px;">${n.type} • ${n.sublabel || '-'}</div>
        </div>
        <div class="mono" style="font-size:10px;font-weight:700;color:${badgeCol};flex-shrink:0;">${st}</div>
      </div>`;
  }).join('');
}

function focusOnNode(nodeId) {
  const n = app.nodes.find(x => x.id === nodeId);
  if (!n) return;
  const r = svgEl.getBoundingClientRect();
  app.scale = Math.max(0.85, Math.min(1.25, app.scale < 0.75 ? 0.95 : app.scale));
  app.panX = r.width / 2 - (n.x + n.w / 2) * app.scale;
  app.panY = r.height / 2 - (n.y + n.h / 2) * app.scale;
  applyCamera();
  selectItem('NODE', n.id);
  openInspectorTab('operate');
}

// =========================================================================
// F. POWER AUDIT & EQUIPMENT SUMMARY DASHBOARD (+ CSV EXPORT)
// =========================================================================
let auditTab = 'breakers';

function openAuditModal() {
  document.getElementById('audit-modal').classList.add('open');
  renderAuditModal();
}
function closeAuditModal() { document.getElementById('audit-modal').classList.remove('open'); }
function setAuditTab(t) { auditTab = t; renderAuditModal(); }

function renderAuditModal() {
  const breakers = app.nodes.filter(n => ['VCB_20KV','ACB_400V','MCCB_400V','MCB_RCCB','ISO_LOADBANK'].includes(n.type));
  const closedCnt = breakers.filter(b => b.params.closed && !b.params.tripped).length;
  const tripCnt = breakers.filter(b => b.params.tripped).length;
  const lotoCnt = breakers.filter(b => b.params.loto).length;
  const upsList = app.nodes.filter(n => n.type === 'UPS_MODULAR');
  const genList = app.nodes.filter(n => n.type === 'GEN_DIESEL');
  const hotCables = app.cables.filter(c => c.live && c.live.loadingPct >= 80);
  const hotNodes = app.nodes.filter(n => n.live && n.live.loadingPct >= 80);

  document.getElementById('audit-stats').innerHTML = `
    <div class="audit-stat-card"><div class="val" style="color:#22d3ee">${app.nodes.length}</div><div class="lbl2">Total Equipment</div></div>
    <div class="audit-stat-card"><div class="val" style="color:#38bdf8">${app.cables.length}</div><div class="lbl2">Total Kabel</div></div>
    <div class="audit-stat-card"><div class="val" style="color:#34d399">${closedCnt} / ${breakers.length}</div><div class="lbl2">Breaker ON</div></div>
    <div class="audit-stat-card"><div class="val" style="color:${tripCnt?'#f87171':'#94a3b8'}">${tripCnt}</div><div class="lbl2">Tripped</div></div>
    <div class="audit-stat-card"><div class="val" style="color:${lotoCnt?'#fbbf24':'#94a3b8'}">${lotoCnt}</div><div class="lbl2">LOTO Aktif</div></div>
    <div class="audit-stat-card"><div class="val" style="color:${(hotCables.length+hotNodes.length)?'#f87171':'#34d399'}">${hotCables.length + hotNodes.length}</div><div class="lbl2">Load &ge; 80%</div></div>`;

  document.querySelectorAll('#audit-tabs .chip').forEach(el => {
    el.classList.toggle('active', el.dataset.tab === auditTab);
  });

  let html = '';
  if (auditTab === 'breakers') {
    html = `<table class="audit-table">
      <thead><tr><th>ID</th><th>Label</th><th>Status</th><th>Arus (A)</th><th>Load %</th><th>LOTO</th><th>Aksi</th></tr></thead>
      <tbody>${breakers.map(b => {
        const st = b.params.tripped ? '<b style="color:#f87171">TRIP</b>' : (b.params.closed ? '<b style="color:#34d399">ON</b>' : '<span style="color:#94a3b8">OPEN</span>');
        return `<tr>
          <td>${b.id}</td><td>${b.label}</td><td>${st}</td>
          <td>${b.live.amps.toFixed(1)}</td>
          <td style="color:${b.live.loadingPct>=80?'#f87171':'#cbd5e1'}">${b.live.loadingPct.toFixed(1)}%</td>
          <td>${b.params.loto ? '🔒' : '-'}</td>
          <td><button class="btn btn-sm btn-cyan" onclick="focusOnNode('${b.id}');closeAuditModal();">Zoom</button></td>
        </tr>`;
      }).join('')}</tbody></table>`;
  } else if (auditTab === 'ups_gen') {
    html = `<div style="margin-bottom:8px;color:#38bdf8;font-weight:700;" class="mono">UPS MODULAR (${upsList.length})</div>
      <table class="audit-table" style="margin-bottom:12px;">
        <thead><tr><th>ID</th><th>Label</th><th>Mode</th><th>AC Input</th><th>SOC</th><th>kW</th><th>Aksi</th></tr></thead>
        <tbody>${upsList.map(u => `<tr>
          <td>${u.id}</td><td>${u.label}</td>
          <td style="color:${u.params.onBattery?'#facc15':'#34d399'}">${u.params.onBattery ? 'BATTERY' : u.params.mode}</td>
          <td>${u.live.acInputLive ? 'LIVE' : 'DEAD'}</td>
          <td>${u.params.soc}%</td><td>${u.live.kw.toFixed(1)}</td>
          <td><button class="btn btn-sm btn-cyan" onclick="focusOnNode('${u.id}');closeAuditModal();">Zoom</button></td>
        </tr>`).join('')}</tbody></table>
      <div style="margin-bottom:8px;color:#f97316;font-weight:700;" class="mono">DIESEL GENERATOR (${genList.length})</div>
      <table class="audit-table">
        <thead><tr><th>ID</th><th>Label</th><th>Mode</th><th>Status</th><th>RPM</th><th>kW</th><th>Aksi</th></tr></thead>
        <tbody>${genList.map(g => `<tr>
          <td>${g.id}</td><td>${g.label}</td><td>${g.params.mode}</td>
          <td style="color:${g.params.running?'#34d399':(g.params.cranking?'#fbbf24':'#94a3b8')}">${g.params.cranking?'CRANK':(g.params.running?'RUN':'STANDBY')}</td>
          <td>${g.params.rpm || 0}</td><td>${g.live.kw.toFixed(1)}</td>
          <td><button class="btn btn-sm btn-cyan" onclick="focusOnNode('${g.id}');closeAuditModal();">Zoom</button></td>
        </tr>`).join('')}</tbody></table>`;
  } else if (auditTab === 'cables') {
    const sorted = [...app.cables].sort((a, b) => (b.live.loadingPct || 0) - (a.live.loadingPct || 0));
    html = `<table class="audit-table">
      <thead><tr><th>ID</th><th>Dari → Ke</th><th>Ampacity</th><th>Arus (A)</th><th>Load %</th><th>V-Drop</th></tr></thead>
      <tbody>${sorted.map(c => `<tr>
        <td>${c.id}</td><td>${c.fromId} → ${c.toId}</td><td>${c.ampacity}A</td>
        <td>${c.live.amps.toFixed(1)}</td>
        <td style="color:${c.live.loadingPct>=90?'#f87171':(c.live.loadingPct>=75?'#fbbf24':'#34d399')}">${c.live.loadingPct.toFixed(1)}%</td>
        <td>${c.live.vdropPct}%</td>
      </tr>`).join('')}</tbody></table>`;
  } else {
    html = `<table class="audit-table">
      <thead><tr><th>ID</th><th>Label</th><th>Tipe</th><th>Origin</th><th>V</th><th>A</th><th>kW</th><th>Aksi</th></tr></thead>
      <tbody>${app.nodes.map(n => `<tr>
        <td>${n.id}</td><td>${n.label}</td><td>${n.type}</td>
        <td>${n.live.sourceOrigin}</td><td>${n.live.voltage}</td>
        <td>${n.live.amps.toFixed(1)}</td><td>${n.live.kw.toFixed(1)}</td>
        <td><button class="btn btn-sm btn-cyan" onclick="focusOnNode('${n.id}');closeAuditModal();">Zoom</button></td>
      </tr>`).join('')}</tbody></table>`;
  }
  document.getElementById('audit-table-wrap').innerHTML = html;
}

function exportAuditCSV() {
  const esc = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows = [['ID', 'Label', 'Sublabel', 'Type', 'SourceOrigin', 'Voltage_V', 'Amps_A', 'Power_kW', 'Loading_Pct', 'Closed', 'Tripped', 'LOTO']];
  app.nodes.forEach(n => {
    rows.push([
      n.id, n.label, n.sublabel || '', n.type, n.live.sourceOrigin,
      n.live.voltage, n.live.amps.toFixed(2), n.live.kw.toFixed(2), n.live.loadingPct.toFixed(2),
      n.params.closed ?? '', n.params.tripped ?? '', n.params.loto ?? ''
    ]);
  });
  const csv = rows.map(r => r.map(esc).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `KIP_A_Power_Audit_${new Date().toISOString().slice(0,10)}.csv`;
  a.click();
  toast('Laporan CSV Power Audit diunduh!', 'success');
}

// =========================================================================
// G. EXPORT SLD KE SVG / PNG IMAGE
// =========================================================================
function buildStandaloneSldSvgString() {
  let minX = 0, minY = 0, maxX = 4200, maxY = 2150;
  if (app.nodes.length) {
    minX = Math.min(0, ...app.nodes.map(n => n.x - 40));
    minY = Math.min(0, ...app.nodes.map(n => n.y - 40));
    maxX = Math.max(1200, ...app.nodes.map(n => n.x + n.w + 60), ...app.zones.map(z => z.x + z.w + 40));
    maxY = Math.max(800, ...app.nodes.map(n => n.y + n.h + 60), ...app.zones.map(z => z.y + z.h + 40));
  }
  const w = Math.ceil(maxX - minX);
  const h = Math.ceil(maxY - minY);
  const zonesHtml = document.getElementById('layer-zones').innerHTML;
  const cablesHtml = document.getElementById('layer-cables').innerHTML;
  const nodesHtml = document.getElementById('layer-nodes').innerHTML;
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${minX} ${minY} ${w} ${h}">
  <rect x="${minX}" y="${minY}" width="${w}" height="${h}" fill="#090d14"/>
  <g>${zonesHtml}</g>
  <g>${cablesHtml}</g>
  <g>${nodesHtml}</g>
</svg>`;
}

function exportSldAsSVG() {
  const svgStr = buildStandaloneSldSvgString();
  const blob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `KIP_A_SLD_${new Date().toISOString().slice(0,10)}.svg`;
  a.click();
  toast('Diagram SLD (.svg) berhasil diunduh!', 'success');
}

function exportSldAsPNG() {
  const svgStr = buildStandaloneSldSvgString();
  const blob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const img = new Image();
  img.onload = function () {
    const maxDim = 4096;
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#090d14';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    URL.revokeObjectURL(url);
    canvas.toBlob(pngBlob => {
      if (!pngBlob) return toast('Gagal render PNG.', 'error');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(pngBlob);
      a.download = `KIP_A_SLD_${new Date().toISOString().slice(0,10)}.png`;
      a.click();
      toast('Diagram SLD (.png) berhasil diunduh!', 'success');
    }, 'image/png');
  };
  img.onerror = () => { URL.revokeObjectURL(url); toast('Browser gagal mengonversi ke PNG. Gunakan Export SVG.', 'warn'); };
  img.src = url;
}

// =========================================================================
// H. RIGHT-CLICK CONTEXT MENU, SNAP TOGGLE & KEYBOARD SHORTCUTS
// =========================================================================
function hideContextMenu() {
  const m = document.getElementById('ctx-menu');
  if (m) m.classList.remove('open');
}

function showContextMenu(clientX, clientY, nodeId) {
  const m = document.getElementById('ctx-menu');
  if (!m) return;
  ctxTargetNodeId = nodeId || null;
  ctxWorldPos = screenToWorld(clientX, clientY);
  const clipCount = appClipboard.nodes.length;
  const multiCount = (app.multiSelectedIds || []).length;

  let items = '';
  if (nodeId) {
    const n = app.nodes.find(x => x.id === nodeId);
    const label = n ? n.label : nodeId;
    const copyLabel = multiCount > 1 && app.multiSelectedIds.includes(nodeId)
      ? `📋 Copy ${multiCount} Equipment`
      : `📋 Copy "${label}"`;
    items = `
      <button class="ctx-item" onclick="hideContextMenu();copySelectedEquipment(${multiCount > 1 && app.multiSelectedIds.includes(nodeId) ? '' : "'" + nodeId + "'"})"><span>${copyLabel}</span><span class="ctx-kbd">Ctrl+C</span></button>
      ${clipCount > 0 ? `<button class="ctx-item" onclick="hideContextMenu();pasteEquipment(ctxWorldPos)"><span>📌 Paste di Sini (${clipCount})</span><span class="ctx-kbd">Ctrl+V</span></button>` : ''}
      <button class="ctx-item" onclick="hideContextMenu();copySelectedEquipment('${nodeId}');pasteEquipment();"><span>⧉ Duplikat Cepat</span><span class="ctx-kbd">Ctrl+D</span></button>
      <div class="ctx-sep"></div>
      <button class="ctx-item" onclick="hideContextMenu();selectItem('NODE','${nodeId}');openInspectorTab('edit')"><span>✏️ Edit Detail</span></button>
      <button class="ctx-item" onclick="hideContextMenu();focusOnNode('${nodeId}')"><span>🎯 Fokus Kamera</span></button>
      <div class="ctx-sep"></div>
      <button class="ctx-item danger" onclick="hideContextMenu();selectItem('NODE','${nodeId}');deleteSelected()"><span>🗑 Hapus</span><span class="ctx-kbd">Del</span></button>`;
  } else {
    items = `
      ${clipCount > 0
        ? `<button class="ctx-item" onclick="hideContextMenu();pasteEquipment(ctxWorldPos)"><span>📌 Paste di Sini (${clipCount})</span><span class="ctx-kbd">Ctrl+V</span></button>`
        : `<div style="padding:6px 9px;font-size:10.5px;color:#64748b;">Clipboard kosong (Ctrl+C pada equipment)</div>`}
      <div class="ctx-sep"></div>
      <button class="ctx-item" onclick="hideContextMenu();openSearchModal()"><span>🔍 Cari Equipment</span><span class="ctx-kbd">Ctrl+F</span></button>
      <button class="ctx-item" onclick="hideContextMenu();jumpToZone('all')"><span>⤢ Fit All Kanvas</span></button>
      <button class="ctx-item" onclick="hideContextMenu();exportSldAsPNG()"><span>🖼 Export Gambar PNG</span></button>`;
  }

  m.innerHTML = items;
  m.classList.add('open');
  const mw = m.offsetWidth || 200;
  const mh = m.offsetHeight || 160;
  const left = Math.min(clientX, window.innerWidth - mw - 8);
  const top = Math.min(clientY, window.innerHeight - mh - 8);
  m.style.left = Math.max(8, left) + 'px';
  m.style.top = Math.max(8, top) + 'px';
}

if (typeof window !== 'undefined') {
  window.onNodeContextMenu = function (nodeId, e) {
    e.preventDefault();
    e.stopPropagation();
    if (!(app.multiSelectedIds && app.multiSelectedIds.length > 1 && app.multiSelectedIds.includes(nodeId))) {
      selectItem('NODE', nodeId);
    }
    showContextMenu(e.clientX, e.clientY, nodeId);
  };
}

function toggleSnapToGrid() {
  app.snapToGrid = !app.snapToGrid;
  const btn = document.getElementById('btn-snap-toggle');
  if (btn) {
    btn.textContent = app.snapToGrid ? 'Snap: ON' : 'Snap: OFF';
    btn.style.color = app.snapToGrid ? '#34d399' : '#94a3b8';
  }
  toast(`Snap-to-Grid (20px): ${app.snapToGrid ? 'AKTIF' : 'NONAKTIF'}`, 'info');
}

function nudgeSelectedNodes(dx, dy) {
  if (app.mode !== 'BUILD') return false;
  const ids = (app.multiSelectedIds && app.multiSelectedIds.length)
    ? app.multiSelectedIds
    : (app.selectedType === 'NODE' && app.selectedId ? [app.selectedId] : []);
  if (!ids.length) return false;
  ids.forEach(id => {
    const n = app.nodes.find(x => x.id === id);
    if (n) { n.x += dx; n.y += dy; }
  });
  renderCanvas();
  renderMinimap();
  return true;
}

function handleExtensionKeydown(e) {
  const mod = e.ctrlKey || e.metaKey;
  const key = e.key.toLowerCase();

  if (mod && key === 'c') {
    e.preventDefault();
    copySelectedEquipment();
    return true;
  }
  if (mod && key === 'v') {
    e.preventDefault();
    pasteEquipment();
    return true;
  }
  if (mod && key === 'd') {
    e.preventDefault();
    if (app.selectedType === 'NODE' && app.selectedId) {
      copySelectedEquipment();
      pasteEquipment();
    }
    return true;
  }
  if (mod && key === 'f') {
    e.preventDefault();
    openSearchModal();
    return true;
  }
  if (mod && key === 'a' && app.mode === 'BUILD') {
    e.preventDefault();
    app.multiSelectedIds = app.nodes.map(n => n.id);
    app.selectedType = app.nodes.length ? 'NODE' : null;
    app.selectedId = app.nodes.length ? app.nodes[0].id : null;
    renderAll();
    toast(`${app.multiSelectedIds.length} equipment dipilih semua.`, 'info');
    return true;
  }
  if (app.mode === 'BUILD' && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
    const step = e.shiftKey ? 5 : (app.snapToGrid ? 20 : 5);
    const dx = e.key === 'ArrowLeft' ? -step : (e.key === 'ArrowRight' ? step : 0);
    const dy = e.key === 'ArrowUp' ? -step : (e.key === 'ArrowDown' ? step : 0);
    if (nudgeSelectedNodes(dx, dy)) {
      e.preventDefault();
      return true;
    }
  }
  return false;
}

function initExtensions() {
  updateAdminUI();
  updatePasteButtonBadge();

  const svg = document.getElementById('sld-svg');
  if (svg) {
    svg.addEventListener('contextmenu', e => {
      if (e.target.closest('.sld-node')) return;
      e.preventDefault();
      showContextMenu(e.clientX, e.clientY, null);
    });
  }

  window.addEventListener('pointerdown', e => {
    if (!e.target.closest('#ctx-menu')) hideContextMenu();
  });
}