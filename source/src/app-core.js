/* ===================== App core: helpers, state, loading, security ===================== */
const P = window.PIM, M = P.model, U = M.util, Q = P.query, XL = P.xlsx, OC = P.officeCrypto, DV = P.docVault, CR = P.crypto;
const APP_VERSION = '2.0.0';
const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));

/* ---------- Safe HTML: every interpolated value is escaped unless wrapped in raw() ---------- */
class Raw { constructor(s) { this.s = s; } toString() { return this.s; } }
const raw = s => new Raw(String(s));
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' };
function esc(v) { return String(v).replace(/[&<>"'`]/g, c => ESC[c]); }
function hv(v) { if (v === null || v === undefined || v === false) return ''; if (v instanceof Raw) return v.s; if (Array.isArray(v)) return v.map(hv).join(''); return esc(v); }
function html(strings, ...vals) { let o = ''; for (let i = 0; i < strings.length; i++) { o += strings[i]; if (i < vals.length) o += hv(vals[i]); } return new Raw(o); }
function setHTML(el, h) { if (el) el.innerHTML = h instanceof Raw ? h.s : esc(h); }

/* ---------- Formatting ---------- */
function inr(n) { if (n === null || n === undefined || !Number.isFinite(n)) return ''; const neg = n < 0; let s = Math.round(Math.abs(n)).toString(); let last3 = s.slice(-3), rest = s.slice(0, -3); if (rest) last3 = ',' + last3; rest = rest.replace(/\B(?=(\d{2})+(?!\d))/g, ','); return (neg ? '-' : '') + '₹' + rest + last3; }
function inrShort(n) { if (n === null || n === undefined || !Number.isFinite(n)) return '—'; const a = Math.abs(n); if (a >= 1e7) return '₹' + (n / 1e7).toFixed(a >= 1e9 ? 0 : 2) + ' Cr'; if (a >= 1e5) return '₹' + (n / 1e5).toFixed(2) + ' L'; if (a >= 1e3) return '₹' + (n / 1e3).toFixed(1) + 'k'; return '₹' + Math.round(n); }
function num(n, d) { if (n === null || n === undefined || !Number.isFinite(n)) return ''; return n.toLocaleString('en-IN', { maximumFractionDigits: d === undefined ? 0 : d }); }
const fd = dn => dn == null ? '' : U.fmtDate(dn);
function plural(n, a, b) { return num(n) + ' ' + (n === 1 ? a : (b || a + 's')); }
function daysText(d) { if (d === null || d === undefined) return ''; if (d === 0) return 'today'; if (d < 0) return plural(-d, 'day') + ' ago'; return 'in ' + plural(d, 'day'); }
function bytes(n) { return n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(1) + ' KB' : (n / 1048576).toFixed(2) + ' MB'; }
function pct(a, b) { return b ? Math.round(100 * a / b) + '%' : '—'; }
function hex(b) { return Array.from(b, x => x.toString(16).padStart(2, '0')).join(''); }

/* ---------- Icons ---------- */
const ICONS = {
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>', open: '<path d="M3 7v11a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-7l-2-3H5a2 2 0 0 0-2 2z"/>',
  refresh: '<path d="M21 12a9 9 0 1 1-2.6-6.4"/><path d="M21 4v5h-5"/>', lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  unlock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.7-1.5"/>', gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  download: '<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/>', file: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>', back: '<path d="M15 18l-6-6 6-6"/>', filter: '<path d="M3 5h18l-7 8v6l-4 2v-8z"/>', copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>',
  print: '<path d="M6 9V3h12v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M6 14h12v7H6z"/>', key: '<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9M17 6l3 3"/>',
  folder: '<path d="M3 7v11a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-7l-2-3H5a2 2 0 0 0-2 2z"/>', link: '<path d="M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1"/><path d="M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>', shield: '<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/><path d="m9 12 2 2 4-4"/>',
  phone: '<path d="M5 3h4l2 5-3 2a12 12 0 0 0 6 6l2-3 5 2v4a2 2 0 0 1-2 2A17 17 0 0 1 3 5a2 2 0 0 1 2-2"/>', building: '<rect x="5" y="3" width="14" height="18" rx="1"/><path d="M9 7h2M13 7h2M9 11h2M13 11h2M9 15h2M13 15h2"/>'
};
function ico(n, cls) { return raw('<svg class="' + (cls || 'ico') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[n] || '') + '</svg>'); }

/* ---------- Toast / modal ---------- */
let toastTimer = null;
function toast(msg, ms) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, ms || 2800); }
async function copyText(t) { try { await navigator.clipboard.writeText(t); toast('Copied'); } catch (e) { const ta = document.createElement('textarea'); ta.value = t; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); toast('Copied'); } catch (e2) { toast('Copy failed'); } ta.remove(); } }
let modalStack = [];
function openModal(o) {
  const el = document.createElement('div'); el.className = 'modal'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
  setHTML(el, html`<div class="mcard ${o.wide ? 'wide' : ''}"><header><h2>${o.title}</h2><button class="btn ghost iconbtn" data-close aria-label="Close">${ico('x')}</button></header><div class="mbody">${o.body}</div>${o.footer !== false ? html`<footer>${(o.buttons || [{ label: 'Close', close: true }]).map((b, i) => html`<button class="btn ${b.primary ? 'primary' : ''} ${b.danger ? 'danger' : ''}" data-mb="${i}" ${b.disabled ? raw('disabled') : ''}>${b.label}</button>`)}</footer>` : ''}</div>`);
  document.body.appendChild(el);
  const prevFocus = document.activeElement;
  const close = () => { if (!el.isConnected) return; el.remove(); modalStack = modalStack.filter(m => m.el !== el); if (o.onClose) o.onClose(); if (prevFocus && prevFocus.focus) try { prevFocus.focus(); } catch (e) { /* ignore */ } };
  el.addEventListener('click', e => {
    if (e.target === el && !o.sticky) close();
    if (e.target.closest('[data-close]')) close();
    const b = e.target.closest('[data-mb]'); if (b) { const def = (o.buttons || [{ close: true }])[+b.dataset.mb]; if (def.close) close(); else if (def.onClick) def.onClick(close, el); }
  });
  modalStack.push({ el, close, sticky: o.sticky });
  setTimeout(() => { const f = el.querySelector('[autofocus], input, select, textarea, button.primary'); if (f) f.focus(); }, 30);
  if (o.onOpen) o.onOpen(el, close);
  return { el, close };
}
function closeAllModals() { [...modalStack].forEach(m => m.close()); }
function confirmBox(title, body, okLabel) { return new Promise(res => { openModal({ title, body, buttons: [{ label: 'Cancel', close: true }, { label: okLabel || 'OK', primary: true, onClick: c => { res(true); c(); } }], onClose: () => res(false) }); }); }

/* ---------- Persistent settings (never data) ---------- */
const store = {
  get(k, d) { try { const v = localStorage.getItem('pim2.' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('pim2.' + k, JSON.stringify(v)); } catch (e) { /* private mode */ } },
  del(k) { try { localStorage.removeItem('pim2.' + k); } catch (e) { /* ignore */ } }
};
const DEFAULTS = { theme: 'auto', autolock: 15, pageSize: 100, docsPath: 'Documents/', rememberFolder: true };
const settings = Object.assign({}, DEFAULTS, store.get('settings', {}));
function saveSettings() { store.set('settings', settings); }
function applyTheme() {
  const t = settings.theme === 'auto' ? (window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : settings.theme;
  document.documentElement.dataset.theme = t;
  const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = t === 'dark' ? '#17191c' : '#ffffff';
}
/* IndexedDB for file-system handles only */
function idb() { return new Promise((res, rej) => { const q = indexedDB.open('pim2', 1); q.onupgradeneeded = () => q.result.createObjectStore('kv'); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); }); }
async function idbGet(k) { try { const db = await idb(); return await new Promise((res, rej) => { const r = db.transaction('kv').objectStore('kv').get(k); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); } catch (e) { return null; } }
async function idbSet(k, v) { try { const db = await idb(); await new Promise((res, rej) => { const tx = db.transaction('kv', 'readwrite'); tx.objectStore('kv').put(v, k); tx.oncomplete = res; tx.onerror = () => rej(tx.error); }); } catch (e) { /* ignore */ } }
async function idbDel(k) { try { const db = await idb(); await new Promise((res, rej) => { const tx = db.transaction('kv', 'readwrite'); tx.objectStore('kv').delete(k); tx.oncomplete = res; tx.onerror = () => rej(tx.error); }); } catch (e) { /* ignore */ } }
const FSA = typeof window.showOpenFilePicker === 'function' && typeof window.showDirectoryPicker === 'function' && window.self === window.top;

/* ---------- State ---------- */
const S = {
  hosted: null,            // { manifest } when served with data/manifest.json
  sources: [],             // loaded files
  model: null,
  asOf: U.todayDN(), asOfManual: false,
  secret: null,            // password, memory only, cleared on lock
  locked: false, busy: false,
  tab: 'overview', lists: {}, drawer: [],
  docIndex: null, docDir: null, dataDir: null,
  lastActivity: Date.now(), failedUnlocks: 0, banner: null
};
let srcSeq = 0;

/* ---------- CSV ---------- */
function parseCSV(text) {
  const rows = []; let row = [], cur = '', q = false, i = 0;
  if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);
  const delim = (text.split('\n')[0].match(/;/g) || []).length > (text.split('\n')[0].match(/,/g) || []).length ? ';' : ',';
  for (; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; continue; }
    if (c === '"') q = true; else if (c === delim) { row.push(cur); cur = ''; } else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; } else cur += c;
  }
  if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
  return rows.map(r => r.map(v => { const t = v.trim(); if (t === '') return null; if (/^-?\d+(\.\d+)?$/.test(t) && !/^0\d/.test(t)) return { t: 'n', v: +t }; return { t: 's', v: t }; }));
}

/* ---------- Loading pipeline ---------- */
function friendlyKind(ins, name) {
  if (ins.kind === 'html') return 'This is a web page, not an Excel file (often a failed download or a GitHub page instead of the raw file).';
  if (ins.kind === 'xls') return 'This is an old Excel 97-2003 (.xls) file. Open it in Excel and use File › Save As › Excel Workbook (.xlsx).';
  if (ins.kind === 'damaged') return 'The file is damaged: ' + ins.error;
  if (ins.kind === 'cfb-other') return 'This is not an Excel workbook.';
  return 'Not an Excel workbook (.xlsx). ' + (/\.(xlsb|ods|numbers)$/i.test(name) ? 'Save it as .xlsx first.' : '');
}
function addSource(src) {
  const i = S.sources.findIndex(s => s.key === src.key);
  src.id = 's' + (++srcSeq);
  if (i >= 0) S.sources[i] = src; else S.sources.push(src);
  return src;
}
async function readFileObj(file) { if (file.size > 200 * 1024 * 1024) throw new Error('File is larger than 200 MB.'); return new Uint8Array(await file.arrayBuffer()); }
async function fingerprint(b) { try { if (crypto.subtle) return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', b))); } catch (e) { /* fall back */ } return hex(CR.sha256(b)); }

/* Parse one source whose raw bytes are present. Needs S.secret for encrypted ones. */
function parseSource(s, password) {
  s.error = null; s.wb = null;
  const name = s.name;
  if (/\.(csv|txt)$/i.test(name) && !OC.isZip(s.raw) && !P.cfb.isCFB(s.raw)) {
    const text = new TextDecoder('utf-8').decode(s.raw);
    s.wb = { sheets: [{ name: name.replace(/\.[^.]+$/, ''), state: 'visible', kind: 'worksheet', rows: parseCSV(text) }], date1904: false };
    s.encrypted = false; s.status = 'ok'; return;
  }
  const ins = OC.inspect(s.raw);
  let zip;
  if (ins.kind === 'zip') { s.encrypted = false; zip = s.raw; }
  else if (ins.kind === 'encrypted') {
    s.encrypted = true; s.encMethod = ins.method;
    if (!password) { s.status = 'needs-password'; return; }
    const r = OC.decrypt(s.raw, password);   // throws OfficeCryptoError
    s.method = r.method; s.integrity = r.integrity; zip = r.bytes;
  } else { s.status = 'error'; s.error = friendlyKind(ins, name); return; }
  if (S.hosted && s.origin === 'url' && !s.encrypted && !S.hosted.manifest.allowUnencrypted) {
    s.status = 'error'; s.error = 'Refused: this file is published without encryption, so anyone with the link can download it. Encrypt it (Settings › Encrypt a workbook) and upload the encrypted copy.'; return;
  }
  try { s.wb = XL.read(zip); s.status = 'ok'; }
  catch (e) { s.status = 'error'; s.error = 'Could not read the workbook: ' + e.message; }
  finally { if (s.encrypted && zip) zip.fill(0); }
}
const tick = () => new Promise(r => setTimeout(r, 16));

/* Decrypt + parse everything that is not parsed yet. Prompts once for a password if needed. */
async function processAll(opts) {
  opts = opts || {};
  S.busy = true; renderBusy(true);
  try {
    for (const s of S.sources) if (!s.wb && s.status !== 'error' && s.raw) {
      await tick();
      try { parseSource(s, S.secret); }
      catch (e) { if (e.code === 'password') { s.status = 'needs-password'; } else { s.status = 'error'; s.error = e.message; } }
    }
  } finally { S.busy = false; renderBusy(false); }
  const pending = S.sources.filter(s => s.status === 'needs-password');
  if (pending.length && !opts.noPrompt) { await askPassword(pending); }
  rebuild();
}
function askPassword(pending, title) {
  return new Promise(resolve => {
    let done = false;
    const m = openModal({
      title: title || 'Password needed', sticky: true,
      body: html`<p class="muted" style="margin-top:0">${pending.length === 1 ? 'This workbook is' : 'These workbooks are'} protected with a password. It is used only on this device and never stored or sent anywhere.</p>
        <ul class="small" style="margin:0 0 12px;padding-left:18px">${pending.map(s => html`<li><b>${s.name}</b> <span class="faint">${s.encMethod === 'standard' ? 'Excel 2007 encryption' : 'AES-256'}</span></li>`)}</ul>
        <form id="pwForm" autocomplete="off"><div class="pwrow"><input type="password" id="pwIn" autocomplete="current-password" autofocus aria-label="Password" spellcheck="false"><button type="button" class="btn ghost sm" id="pwShow">Show</button></div>
        <div class="hintline" id="pwHint"></div><div class="progress-line" id="pwBusy" hidden><i></i></div></form>`,
      buttons: [{ label: 'Skip these files', onClick: c => { done = true; pending.forEach(s => { if (s.status === 'needs-password') { s.status = 'error'; s.error = 'Skipped: no password entered.'; } }); c(); } }, { label: 'Unlock', primary: true, onClick: () => submit() }],
      onClose: () => resolve(done)
    });
    const el = m.el, input = $('#pwIn', el), hint = $('#pwHint', el);
    $('#pwShow', el).onclick = () => { input.type = input.type === 'password' ? 'text' : 'password'; $('#pwShow', el).textContent = input.type === 'password' ? 'Show' : 'Hide'; };
    input.addEventListener('keyup', e => { if (e.getModifierState && e.getModifierState('CapsLock')) { hint.textContent = 'Caps Lock is on'; hint.className = 'hintline bad'; } else if (hint.textContent === 'Caps Lock is on') hint.textContent = ''; });
    $('#pwForm', el).addEventListener('submit', e => { e.preventDefault(); submit(); });
    async function submit() {
      const pw = input.value; if (!pw) { hint.textContent = 'Type the password'; hint.className = 'hintline bad'; return; }
      const wait = unlockDelay(); if (wait) { hint.textContent = 'Too many attempts. Wait ' + Math.ceil(wait / 1000) + ' s.'; hint.className = 'hintline bad'; return; }
      $('#pwBusy', el).hidden = false; hint.textContent = 'Checking…'; hint.className = 'hintline'; input.disabled = true; await tick(); await tick();
      let ok = 0, wrong = 0;
      for (const s of pending) {
        if (s.status !== 'needs-password') continue;
        await tick();
        try { parseSource(s, pw); ok++; } catch (e) { if (e.code === 'password') wrong++; else { s.status = 'error'; s.error = e.message; } }
      }
      $('#pwBusy', el).hidden = true; input.disabled = false;
      if (ok) { S.secret = pw; S.failedUnlocks = 0; }
      const left = pending.filter(s => s.status === 'needs-password');
      if (!left.length) { done = true; m.close(); return; }
      S.failedUnlocks++; S.lastFail = Date.now();
      hint.className = 'hintline bad';
      hint.textContent = ok ? (ok + ' file(s) unlocked. ' + left.length + ' file(s) need a different password: ' + left.map(s => s.name).join(', ')) : 'Wrong password. Check Caps Lock and the keyboard language.';
      input.value = ''; input.focus();
    }
  });
}
function unlockDelay() { if (S.failedUnlocks < 3) return 0; const need = Math.min(60000, 1000 * Math.pow(2, S.failedUnlocks - 3)); const since = Date.now() - (S.lastFail || 0); if (since < need) return need - since; return 0; }

function rebuild() {
  const ok = S.sources.filter(s => s.status === 'ok' && s.wb);
  if (!ok.length) { S.model = null; renderAll(); return; }
  const t0 = performance.now();
  try {
    S.model = M.build(ok.map(s => ({ fileId: s.id, fileName: s.name, wb: s.wb })), { asOf: S.asOf, docIndex: S.docIndex });
    prepareModel(S.model);
  } catch (e) { console.error(e); S.model = null; showBanner('Could not build the data model: ' + e.message, 'err'); }
  S.buildMs = Math.round(performance.now() - t0);
  S.locked = false;
  renderAll();
}
function recompute() { if (!S.model) return; M.recompute(S.model, S.asOf, { docIndex: S.docIndex }); renderAll(); }

/* ---------- File pickers ---------- */
const ACCEPT = '.xlsx,.xlsm,.csv';
async function pickFiles() {
  if (FSA) {
    try {
      const hs = await window.showOpenFilePicker({ multiple: true, types: [{ description: 'Excel workbooks', accept: { 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx', '.xlsm'], 'text/csv': ['.csv'] } }] });
      await addHandles(hs); return;
    } catch (e) { if (e && e.name === 'AbortError') return; }
  }
  const inp = $('#fileInput'); inp.value = ''; inp.click();
}
async function addFileObjects(files) {
  for (const f of files) {
    if (/^~\$/.test(f.name)) continue;
    try { const raw = await readFileObj(f); addSource({ key: 'file:' + f.name, name: f.name, origin: 'file', raw, size: f.size, lastModified: f.lastModified, fp: await fingerprint(raw) }); }
    catch (e) { addSource({ key: 'file:' + f.name, name: f.name, origin: 'file', status: 'error', error: e.message }); }
  }
  await processAll();
}
async function addHandles(hs) {
  for (const h of hs) {
    try { const f = await h.getFile(); if (/^~\$/.test(f.name)) continue; const raw = await readFileObj(f); addSource({ key: 'handle:' + f.name, name: f.name, origin: 'handle', handle: h, raw, size: f.size, lastModified: f.lastModified, fp: await fingerprint(raw) }); }
    catch (e) { addSource({ key: 'handle:' + h.name, name: h.name, origin: 'handle', handle: h, status: 'error', error: e.message }); }
  }
  await idbSet('handles', S.sources.filter(s => s.origin === 'handle').map(s => s.handle));
  await processAll();
}
async function linkDataFolder() {
  if (!FSA) { toast('Linking a folder needs Edge or Chrome on a computer.'); return; }
  let dir; try { dir = await window.showDirectoryPicker({ id: 'pimdata', mode: 'read' }); } catch (e) { return; }
  S.dataDir = dir; if (settings.rememberFolder) await idbSet('dataDir', dir);
  await loadDataDir(dir);
}
async function loadDataDir(dir) {
  const hs = [];
  for await (const [name, h] of dir.entries()) if (h.kind === 'file' && /\.(xlsx|xlsm|csv)$/i.test(name) && !/^~\$/.test(name)) hs.push(h);
  if (!hs.length) { toast('No .xlsx files in that folder'); return; }
  S.sources = S.sources.filter(s => s.origin !== 'dir');
  for (const h of hs) { try { const f = await h.getFile(); const raw = await readFileObj(f); addSource({ key: 'dir:' + f.name, name: f.name, origin: 'dir', handle: h, raw, size: f.size, lastModified: f.lastModified, fp: await fingerprint(raw) }); } catch (e) { addSource({ key: 'dir:' + h.name, name: h.name, origin: 'dir', status: 'error', error: e.message }); } }
  await processAll();
}
/* Re-read changed files (handles) or re-download (hosted). Silent when nothing changed. */
async function refreshSources(manual) {
  if (S.busy || S.locked) return;
  let changed = 0;
  if (S.dataDir && manual) {
    try { const names = new Set(); for await (const [name, h] of S.dataDir.entries()) if (h.kind === 'file' && /\.(xlsx|xlsm|csv)$/i.test(name) && !/^~\$/.test(name)) { names.add(name); if (!S.sources.some(s => s.key === 'dir:' + name)) { const f = await h.getFile(); const raw = await readFileObj(f); addSource({ key: 'dir:' + name, name, origin: 'dir', handle: h, raw, size: f.size, lastModified: f.lastModified, fp: await fingerprint(raw) }); changed++; } } S.sources = S.sources.filter(s => s.origin !== 'dir' || names.has(s.name)); } catch (e) { /* permission lost */ }
  }
  for (const s of S.sources) {
    try {
      if (s.handle) {
        const f = await s.handle.getFile();
        if (f.lastModified !== s.lastModified || f.size !== s.size || manual) {
          const raw = await readFileObj(f); const fp = await fingerprint(raw);
          if (fp !== s.fp) { Object.assign(s, { raw, size: f.size, lastModified: f.lastModified, fp, wb: null, status: null, error: null }); changed++; }
          else s.lastModified = f.lastModified;
        }
      } else if (s.origin === 'url' && manual) {
        const raw = await fetchBytes(s.url); const fp = await fingerprint(raw);
        if (fp !== s.fp) { Object.assign(s, { raw, size: raw.length, fp, wb: null, status: null, error: null, lastModified: Date.now() }); changed++; }
      }
    } catch (e) { if (manual) { s.status = 'error'; s.error = 'Could not re-read: ' + e.message; changed++; } }
  }
  if (changed) { await processAll(); toast(changed === 1 ? '1 file updated' : changed + ' files updated'); }
  else if (manual) { if (S.sources.some(s => s.origin === 'file')) toast('Up to date. Files opened with the file chooser can’t be re-read: open them again to refresh.', 4200); else toast('Already up to date'); }
}
async function fetchBytes(url) {
  const r = await fetch(url, { cache: 'no-cache', credentials: 'same-origin', redirect: 'error' });
  if (!r.ok) throw new Error('HTTP ' + r.status + ' for ' + url);
  const b = new Uint8Array(await r.arrayBuffer());
  if (b.length > 200 * 1024 * 1024) throw new Error('File too large');
  return b;
}

/* ---------- Hosted mode (GitHub Pages etc.) ---------- */
function safeRel(p) { return typeof p === 'string' && p.length < 200 && !/^[a-z]+:|^\/|\\|(^|\/)\.\.(\/|$)/i.test(p) && /^[\w\-. /()&]+$/.test(p); }
async function detectHosted() {
  if (!/^https?:$/.test(location.protocol)) return null;
  try {
    const r = await fetch('data/manifest.json', { cache: 'no-cache', credentials: 'same-origin', redirect: 'error' });
    if (!r.ok) return null;
    const m = await r.json();
    if (!m || !Array.isArray(m.files) || !m.files.length) return null;
    const files = m.files.map(f => typeof f === 'string' ? f : f && f.file).filter(safeRel);
    const docs = m.documents && safeRel(m.documents.folder || '') ? { folder: (m.documents.folder || '').replace(/\/?$/, '/'), encrypted: m.documents.encrypted !== false } : null;
    return { manifest: { title: typeof m.title === 'string' ? m.title.slice(0, 80) : '', files, allowUnencrypted: m.allowUnencrypted === true, docs, autolock: Number.isFinite(m.autoLockMinutes) ? m.autoLockMinutes : null } };
  } catch (e) { return null; }
}
async function unlockHosted(pw, ui) {
  const files = S.hosted.manifest.files;
  ui.status('Downloading ' + plural(files.length, 'file') + '…');
  const fetched = [];
  for (const f of files) {
    const url = 'data/' + f.split('/').map(encodeURIComponent).join('/');
    try { const raw = await fetchBytes(url); fetched.push({ key: 'url:' + f, name: f.split('/').pop(), origin: 'url', url, raw, size: raw.length, lastModified: null, fp: await fingerprint(raw) }); }
    catch (e) { fetched.push({ key: 'url:' + f, name: f.split('/').pop(), origin: 'url', url, status: 'error', error: 'Download failed: ' + e.message }); }
  }
  // verify password on the first encrypted file before doing the rest
  ui.status('Checking password…'); await tick();
  const firstEnc = fetched.find(s => s.raw && OC.inspect(s.raw).kind === 'encrypted');
  if (firstEnc) {
    try { parseSource(firstEnc, pw); }
    catch (e) { if (e.code === 'password') { fetched.forEach(s => { if (s.raw) s.raw.fill(0); }); throw e; } firstEnc.status = 'error'; firstEnc.error = e.message; }
  }
  S.secret = pw; S.failedUnlocks = 0;
  S.sources = S.sources.filter(s => s.origin !== 'url');
  fetched.forEach(addSource);
  ui.status('Decrypting and reading…'); await tick();
  await processAll({ noPrompt: true });
  const bad = S.sources.filter(s => s.status === 'needs-password');
  bad.forEach(s => { s.status = 'error'; s.error = 'This file uses a different password.'; });
  if (bad.length) rebuild();
}

/* ---------- Lock / auto-lock ---------- */
function hasEncrypted() { return S.hosted || S.sources.some(s => s.encrypted); }
function lockNow(reason) {
  if (!hasEncrypted() || S.locked) return;
  closeAllModals(); closeDrawer(true);
  S.model = null; S.secret = null; DV.clear();
  for (const s of S.sources) { s.wb = null; if (s.encrypted && s.status !== 'error') s.status = 'needs-password'; }
  if (S.hosted) S.sources = S.sources.filter(s => s.origin !== 'url');
  S.locked = true; S.lockReason = reason || '';
  renderAll();
}
function autolockMinutes() { const m = S.hosted && S.hosted.manifest.autolock != null ? S.hosted.manifest.autolock : settings.autolock; return +m || 0; }
function bumpActivity() { S.lastActivity = Date.now(); }
setInterval(() => {
  const m = autolockMinutes();
  if (m > 0 && !S.locked && hasEncrypted() && S.model && Date.now() - S.lastActivity > m * 60000) lockNow('Locked after ' + plural(m, 'minute') + ' without activity.');
}, 15000);
['pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll'].forEach(ev => window.addEventListener(ev, bumpActivity, { passive: true, capture: true }));
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { hiddenAt = Date.now(); return; }
  const m = autolockMinutes();
  if (m > 0 && hiddenAt && Date.now() - hiddenAt > m * 60000) lockNow('Locked while the app was in the background.');
  else if (!S.locked) refreshSources(false);
});
window.addEventListener('focus', () => { if (!S.locked) refreshSources(false); });

/* ---------- Busy / banner ---------- */
function renderBusy(on) { const b = $('#busy'); if (b) b.hidden = !on; }
function showBanner(text, kind) { S.banner = text ? { text, kind } : null; renderBanner(); }
function renderBanner() {
  const el = $('#banner'); if (!el) return;
  const items = [];
  if (S.banner) items.push(S.banner);
  if (S.model && S.asOfManual) items.push({ text: 'Showing the portfolio as of ' + fd(S.asOf) + ', not today. Days left, status and availability use this date.', kind: '', act: 'asof-today', actLabel: 'Back to today' });
  const errs = S.sources.filter(s => s.status === 'error');
  if (S.model && errs.length) items.push({ text: plural(errs.length, 'file') + ' could not be loaded: ' + errs.map(s => s.name).join(', '), kind: 'err', act: 'tab-files', actLabel: 'Details' });
  setHTML(el, html`${items.map(i => html`<div class="banner ${i.kind || ''}"><span style="flex:1">${i.text}</span>${i.act ? html`<button class="btn sm" data-act="${i.act}">${i.actLabel}</button>` : ''}</div>`)}`);
}
