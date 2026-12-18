/* ===================== Shell rendering ===================== */
const TABS = [['overview', 'Overview'], ['flats', 'Flats'], ['agreements', 'Agreements'], ['clients', 'Clients'], ['buildings', 'Buildings'], ['renewals', 'Renewals'], ['checks', 'Data Check'], ['files', 'Files'], ['help', 'Help']];
function tabAvailable(t) {
  const m = S.model; if (!m) return false;
  if (t === 'flats') return m.units.length > 0;
  if (t === 'agreements' || t === 'clients') return m.agreements.length > 0;
  if (t === 'buildings') return m.buildingList.length > 0;
  return true;
}
function renderTop() {
  const m = S.model;
  const title = S.hosted && S.hosted.manifest.title ? S.hosted.manifest.title : 'Property Inventory';
  document.title = title;
  $('#brandTitle').textContent = title;
  $('#brandMeta').textContent = m ? [plural(S.sources.filter(s => s.status === 'ok').length, 'file'), m.units.length ? plural(m.units.length, 'flat') : '', m.agreements.length ? plural(m.agreements.length, 'agreement') : ''].filter(Boolean).join(' · ') : S.locked ? 'Locked' : S.hosted ? 'Encrypted data — password required' : 'No file open';
  $('#asOf').value = U.isoDN(S.asOf);
  $('#asOfWrap').classList.toggle('changed', S.asOfManual);
  $('#asOfWrap').hidden = !m;
  $('#btnRefresh').hidden = !m; $('#btnLock').hidden = !(m && hasEncrypted());
  $('#btnOpen').hidden = !!(S.hosted && !m);
  $('#tabs').hidden = !m;
  const bad = m ? m.issueCount.error : 0;
  const ren = m ? m.units.filter(u => u.status === 'Rental' && u.daysLeft != null && u.daysLeft <= 30).length + m.agreements.filter(a => a.current && a.primary && a.daysLeft <= 30).length : 0;
  setHTML($('#tabs'), html`${TABS.filter(([t]) => tabAvailable(t)).map(([t, l]) => html`<button class="tab" role="tab" data-tab="${t}" aria-selected="${S.tab === t}">${l}${t === 'flats' ? html` <span class="badge">${num(m.units.length)}</span>` : t === 'agreements' ? html` <span class="badge">${num(m.agreements.length)}</span>` : t === 'renewals' && ren ? html` <span class="badge warn" title="ending within 30 days or lapsed">${num(ren)}</span>` : t === 'checks' && bad ? html` <span class="badge crit">${num(bad)}</span>` : ''}</button>`)}`);
}
function renderAll() {
  renderTop(); renderBanner();
  if (!S.model) { setHTML($('#layer'), ''); S.drawer = []; (S.hosted || S.locked) ? renderGate() : renderWelcome(); return; }
  if (!tabAvailable(S.tab)) S.tab = 'overview';
  renderTab();
  if (S.drawer.length) renderDrawer();
}
function renderTab() {
  const t = S.tab;
  if (LISTS[t]) { renderList(t); return; }
  ({ overview: renderOverview, renewals: renderRenewals, checks: renderChecks, files: renderFiles, help: renderHelp }[t] || renderOverview)();
}
function showTab(t) { S.tab = t; $$('#tabs .tab').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === t))); setHTML($('#view'), ''); renderTab(); const v = $('#view .scroll, #view .tablewrap'); if (v) v.scrollTop = 0; }

/* ---------- Welcome ---------- */
async function renderWelcome() {
  const lastDir = FSA ? await idbGet('dataDir') : null;
  if (S.hosted || S.model || S.locked || S.booting) return;
  setHTML($('#view'), html`<div class="center"><div class="wcard">
    <div class="wmain"><h1>Open your property workbooks</h1><p>Flats, owners, tenancies, registered agreements and clients — searchable and cross-linked. Everything happens on this device; your files are only read, never changed or uploaded.</p>
      <div class="dropzone" id="dropzone"><div style="margin-bottom:8px">Drop <b>.xlsx</b> files here (several at once is fine), or</div>
        <button class="btn primary" data-act="open">${ico('open')}Choose Excel files</button>
        ${FSA ? html`<button class="btn" data-act="link-data">${ico('folder')}Link a data folder</button>` : ''}
        ${lastDir ? html`<button class="btn" data-act="reconnect">${ico('refresh')}Reopen “${lastDir.name}”</button>` : ''}
        <button class="btn" data-act="demo">Try the demo data</button></div>
      <div class="note-box">${ico('lock')} Password-protected workbooks are supported. You’ll be asked for the password, which stays in memory only.</div>
      <div id="loadError"></div></div>
    <div class="wside"><h2>How it works</h2><ol>
      <li><b>Keep your data in Excel.</b> A flats sheet (one row per flat) and/or agreement registers (one row per agreement). Column order doesn’t matter.</li>
      <li><b>Open the files here</b> — or link the folder once (Edge/Chrome) and they open automatically next time.</li>
      <li><b>Edit in Excel, then Refresh.</b> Totals, renewals and data checks are recalculated every time.</li>
      <li><b>Publish safely.</b> Encrypt the workbooks and host this app on GitHub Pages; visitors need the password.</li></ol>
      <h2 style="margin-top:18px">Works on</h2><ul><li>Windows, macOS, Linux: Edge, Chrome, Firefox, Safari — offline.</li><li>Android and iPhone/iPad: open the hosted website and “Add to Home Screen”.</li></ul></div></div></div>`);
  const dz = $('#dropzone');
  if (dz) {
    ['dragenter', 'dragover'].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.add('over'); }));
    ['dragleave', 'drop'].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.remove('over'); }));
  }
}
/* ---------- Gate (hosted or locked) ---------- */
function renderGate() {
  const hosted = !!S.hosted, title = hosted && S.hosted.manifest.title ? S.hosted.manifest.title : 'Property Inventory';
  const files = hosted ? S.hosted.manifest.files : S.sources.filter(s => s.encrypted).map(s => s.name);
  setHTML($('#view'), html`<div class="center"><form class="gate" id="gateForm" autocomplete="off">
    <div class="lockicon">${ico('lock')}</div><h1>${S.locked ? 'Locked' : title}</h1>
    <p>${S.locked ? (S.lockReason || 'The data was locked.') + ' Enter the password to continue.' : 'This data is encrypted. Enter the password to view it.'}</p>
    <input type="text" name="username" autocomplete="username" value="property-inventory" hidden aria-hidden="true">
    <div class="pwrow"><input type="password" id="gatePw" autocomplete="current-password" aria-label="Password" autofocus spellcheck="false"><button type="button" class="btn ghost sm" id="gateShow">Show</button></div>
    <div class="hintline" id="gateHint"></div>
    <button class="btn primary" style="width:100%;justify-content:center;height:40px;margin-top:6px" id="gateBtn">${ico('unlock')}Unlock</button>
    <div class="progress-line" id="gateBusy" hidden><i></i></div>
    <div class="note-box">${ico('shield')} Decrypted on this device with AES-256. The password is not stored or sent anywhere.</div>
    <details style="margin-top:12px" class="small muted"><summary>${plural(files.length, 'encrypted file')}</summary><ul style="margin:6px 0 0;padding-left:18px">${files.map(f => html`<li>${f}</li>`)}</ul></details>
    ${S.locked && !hosted ? html`<p class="small" style="margin-top:12px"><button type="button" class="link" data-act="forget">Close these files instead</button></p>` : ''}
    ${hosted ? html`<p class="small" style="margin-top:12px"><button type="button" class="link" data-act="open">Open files from this device instead</button></p>` : ''}
  </form></div>`);
  const pw = $('#gatePw'), hint = $('#gateHint');
  $('#gateShow').onclick = () => { pw.type = pw.type === 'password' ? 'text' : 'password'; $('#gateShow').textContent = pw.type === 'password' ? 'Show' : 'Hide'; };
  pw.addEventListener('keyup', e => { if (e.getModifierState && e.getModifierState('CapsLock')) { hint.textContent = 'Caps Lock is on'; hint.className = 'hintline bad'; } else if (hint.textContent === 'Caps Lock is on') hint.textContent = ''; });
  $('#gateForm').addEventListener('submit', async e => {
    e.preventDefault();
    const p = pw.value; if (!p) { hint.textContent = 'Type the password'; hint.className = 'hintline bad'; return; }
    const wait = unlockDelay(); if (wait) { hint.textContent = 'Too many attempts. Try again in ' + Math.ceil(wait / 1000) + ' s.'; hint.className = 'hintline bad'; return; }
    $('#gateBtn').disabled = true; pw.disabled = true; $('#gateBusy').hidden = false;
    const ui = { status: t => { hint.textContent = t; hint.className = 'hintline'; } };
    try {
      if (hosted && !S.sources.some(s => s.origin !== 'url' && s.status !== 'error')) await unlockHosted(p, ui);
      else {
        ui.status('Checking password…'); await tick(); await tick();
        const enc = S.sources.filter(s => s.status === 'needs-password'); let ok = 0;
        for (const s of enc) { await tick(); try { parseSource(s, p); ok++; } catch (err) { if (err.code !== 'password') { s.status = 'error'; s.error = err.message; } } }
        if (enc.length && !ok) { const er = new Error('Wrong password'); er.code = 'password'; throw er; }
        S.secret = p; S.failedUnlocks = 0; S.locked = false;
        await processAll({ noPrompt: true });
      }
      if (!S.model) { hint.textContent = 'Unlocked, but no data could be read. See Files for details.'; hint.className = 'hintline bad'; S.tab = 'files'; }
    } catch (err) {
      S.failedUnlocks++; S.lastFail = Date.now();
      hint.textContent = err.code === 'password' ? 'Wrong password. Check Caps Lock and the keyboard language.' : err.message; hint.className = 'hintline bad';
      $('#gateBtn').disabled = false; pw.disabled = false; $('#gateBusy').hidden = true; pw.select(); pw.focus();
    }
  });
}

/* ===================== Documents ===================== */
async function indexDocsFolder(dir) {
  const map = new Map();
  const walk = async (d, depth) => { for await (const [name, h] of d.entries()) { if (h.kind === 'file') { if (!map.has(name.toLowerCase())) map.set(name.toLowerCase(), h); } else if (depth < 2) await walk(h, depth + 1); } };
  await walk(dir, 0);
  S.docMap = map; S.docIndex = new Set(map.keys()); S.docDir = dir;
}
async function linkDocsFolder() {
  if (!FSA) { toast('Linking a documents folder needs Edge or Chrome on a computer.'); return; }
  let dir; try { dir = await window.showDirectoryPicker({ id: 'pimdocs', mode: 'read' }); } catch (e) { return; }
  await indexDocsFolder(dir); await idbSet('docsDir', dir);
  toast('Documents folder linked: ' + S.docIndex.size + ' files'); recompute();
}
const MIME = { pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp' };
async function openDoc(name) {
  const ext = (name.split('.').pop() || '').toLowerCase(), type = MIME[ext] || 'application/octet-stream';
  try {
    if (S.docMap && S.docMap.has(name.toLowerCase())) { const f = await S.docMap.get(name.toLowerCase()).getFile(); return previewBlob(new Blob([await f.arrayBuffer()], { type }), name); }
    if (S.hosted && S.hosted.manifest.docs) {
      const d = S.hosted.manifest.docs, url = d.folder + encodeURIComponent(name) + (d.encrypted ? '.enc' : '');
      toast('Opening ' + name + '…', 1500);
      const b = await fetchBytes(url);
      const plain = d.encrypted ? await DV.decrypt(b, S.secret || '') : b;
      return previewBlob(new Blob([plain], { type }), name);
    }
    const href = (settings.docsPath || '').replace(/\/?$/, '/') + name.split('/').map(encodeURIComponent).join('/');
    const w = window.open(href, '_blank', 'noopener'); if (!w) location.href = href;
  } catch (e) { toast('Could not open ' + name + ': ' + (e.code === 'password' ? 'wrong password or damaged file' : e.message), 5000); }
}
function previewBlob(blob, name) {
  const url = URL.createObjectURL(blob), isImg = /^image\//.test(blob.type), isPdf = blob.type === 'application/pdf';
  openModal({
    title: name, wide: true,
    body: isImg ? html`<img class="preview" src="${url}" alt="${name}">` : isPdf ? html`<iframe class="preview" src="${url}" title="${name}"></iframe><p class="small muted">If the preview is blank (some phones), use Download.</p>` : html`<p>Preview not available for this file type.</p>`,
    buttons: [{ label: 'Download', onClick: () => { const a = document.createElement('a'); a.href = url; a.download = name; a.click(); } }, { label: 'Close', primary: true, close: true }],
    onClose: () => setTimeout(() => URL.revokeObjectURL(url), 1000)
  });
}

/* ===================== Settings & tools ===================== */
function openSettings() {
  const sel = (k, opts) => html`<select data-set="${k}">${opts.map(([v, l]) => html`<option value="${v}" ${String(settings[k]) === String(v) ? raw('selected') : ''}>${l}</option>`)}</select>`;
  openModal({
    title: 'Settings', wide: false,
    body: html`<div class="formgrid">
      <label>Appearance ${sel('theme', [['auto', 'Match the system'], ['light', 'Light'], ['dark', 'Dark']])}</label>
      <label>Lock encrypted data after inactivity ${sel('autolock', [[0, 'Never'], [5, '5 minutes'], [15, '15 minutes'], [30, '30 minutes'], [60, '1 hour']])}${S.hosted && S.hosted.manifest.autolock != null ? html`<span class="small faint">This website sets ${plural(S.hosted.manifest.autolock, 'minute')}.</span>` : ''}</label>
      <label>Rows per page ${sel('pageSize', [[50, '50'], [100, '100'], [250, '250'], [500, '500'], [1000, '1000']])}</label>
      <label>Documents folder (relative to the app) <input type="text" data-set="docsPath" value="${settings.docsPath}"><span class="small faint">File names in the Excel “File Name” column open from here, e.g. Documents/SRH-A-502_Agreement_20260401.pdf</span></label>
      ${FSA ? html`<div><button class="btn sm" data-act="link-docs">${ico('link')}${S.docDir ? 'Change linked documents folder' : 'Link documents folder…'}</button>${S.docDir ? html` <span class="small muted">${S.docDir.name} · ${num(S.docIndex.size)} files</span> <button class="link" data-act="unlink-docs">Unlink</button>` : ''}<div class="small faint" style="margin-top:4px">Linked folders let the app check that every file exists and preview it here.</div></div>` : ''}
    </div>
    <div class="sectitle">Tools</div>
    <div style="display:flex;flex-wrap:wrap;gap:8px"><button class="btn sm" data-act="tool-encrypt">${ico('key')}Encrypt a workbook…</button><button class="btn sm" data-act="tool-docs">${ico('lock')}Encrypt documents…</button><button class="btn sm" data-act="tool-manifest">${ico('file')}Create manifest.json…</button><button class="btn sm" data-act="tool-template">${ico('download')}Blank template</button></div>
    <div class="sectitle">Privacy</div>
    <p class="small muted" style="margin:0 0 8px">Only preferences, saved searches and folder links are stored in this browser. Data and passwords are never stored.</p>
    <button class="btn sm danger" data-act="forget-all">Forget saved settings and folder links</button>
    <p class="small faint" style="margin-top:12px">Property Inventory Manager ${APP_VERSION} · Excel reading/writing and encryption are built in. Third-party code: fflate (MIT).</p>`,
    buttons: [{ label: 'Done', primary: true, close: true }],
    onOpen: el => el.addEventListener('change', e => {
      const k = e.target.dataset.set; if (!k) return;
      settings[k] = ['autolock', 'pageSize'].includes(k) ? +e.target.value : e.target.value; saveSettings();
      if (k === 'theme') applyTheme(); if (k === 'pageSize' && S.model && LISTS[S.tab]) updateList(S.tab);
    })
  });
}
function strength(pw) {
  if (!pw) return { score: 0, label: '' };
  let pool = 0; if (/[a-z]/.test(pw)) pool += 26; if (/[A-Z]/.test(pw)) pool += 26; if (/\d/.test(pw)) pool += 10; if (/[^A-Za-z0-9]/.test(pw)) pool += 33;
  let bits = pw.length * Math.log2(Math.max(pool, 2));
  if (/^(.)\1+$/.test(pw) || /^(password|12345|qwerty|admin|welcome)/i.test(pw)) bits = Math.min(bits, 10);
  const words = pw.trim().split(/[\s\-_.]+/).filter(w => w.length >= 3).length; if (words >= 4) bits = Math.max(bits, 52);
  const score = bits < 40 ? 1 : bits < 60 ? 2 : bits < 80 ? 3 : 4;
  return { score, bits: Math.round(bits), label: ['', 'Weak', 'Fair', 'Strong', 'Very strong'][score] };
}
function pwFields() {
  return html`<label>Password <div class="pwrow"><input type="password" id="tp1" autocomplete="new-password" spellcheck="false"><button type="button" class="btn ghost sm" data-toggle-pw>Show</button></div></label>
    <div class="meter"><i id="tpm" style="width:0"></i></div><div class="hintline" id="tph">Use a long pass-phrase, e.g. four random words. At least 12 characters.</div>
    <label>Type it again <input type="password" id="tp2" autocomplete="new-password" spellcheck="false"></label>`;
}
function bindPw(el) {
  const p1 = $('#tp1', el), p2 = $('#tp2', el), m = $('#tpm', el), h = $('#tph', el);
  $('[data-toggle-pw]', el).onclick = e => { const t = p1.type === 'password' ? 'text' : 'password'; p1.type = t; p2.type = t; e.target.textContent = t === 'password' ? 'Show' : 'Hide'; };
  p1.addEventListener('input', () => { const s = strength(p1.value); m.style.width = s.score * 25 + '%'; m.style.background = ['', 'var(--crit)', 'var(--warn)', 'var(--good)', 'var(--good)'][s.score]; h.textContent = p1.value ? s.label + (p1.value.length < 12 ? ' — at least 12 characters, please' : '') : 'Use a long pass-phrase, e.g. four random words. At least 12 characters.'; h.className = 'hintline ' + (s.score >= 3 && p1.value.length >= 12 ? 'ok' : p1.value ? 'bad' : ''); });
  return () => { if (p1.value.length < 12) return 'The password must be at least 12 characters.'; if (strength(p1.value).score < 2) return 'That password is too easy to guess.'; if (p1.value !== p2.value) return 'The two passwords are different.'; return null; };
}
function toolEncrypt() {
  const m = openModal({
    title: 'Encrypt a workbook', sticky: true,
    body: html`<p class="muted" style="margin-top:0">Creates a password-protected copy (AES-256, the same format as Excel’s “Encrypt with Password”). It opens in Excel and LibreOffice with the password, and in this app. The original file is not changed.</p>
      <div class="formgrid"><label>Workbook (.xlsx) <input type="file" id="teFile" accept=".xlsx,.xlsm"></label>${pwFields()}
      <label>Strength of key stretching <select id="teSpin"><option value="100000">Standard — 100,000 rounds (same as Excel)</option><option value="500000">Stronger — 500,000 rounds (slower to open)</option></select></label></div>
      <div class="hintline" id="teMsg"></div><div class="progress-line" id="teBusy" hidden><i></i></div>`,
    buttons: [{ label: 'Cancel', close: true }, { label: 'Encrypt and download', primary: true, onClick: () => go() }]
  });
  const el = m.el, check = bindPw(el), msg = $('#teMsg', el);
  async function go() {
    const f = $('#teFile', el).files[0]; if (!f) { msg.textContent = 'Choose a workbook first.'; msg.className = 'hintline bad'; return; }
    const err = check(); if (err) { msg.textContent = err; msg.className = 'hintline bad'; return; }
    $('#teBusy', el).hidden = false; msg.textContent = 'Encrypting…'; msg.className = 'hintline'; await tick(); await tick();
    try {
      const b = new Uint8Array(await f.arrayBuffer());
      const ins = OC.inspect(b);
      if (ins.kind === 'encrypted') throw new Error('This file is already encrypted.');
      if (ins.kind !== 'zip') throw new Error(friendlyKind(ins, f.name));
      XL.read(b); // must be a readable workbook
      const pw = $('#tp1', el).value, enc = OC.encrypt(b, pw, +$('#teSpin', el).value);
      msg.textContent = 'Verifying the encrypted copy…'; await tick();
      const back = OC.decrypt(enc, pw).bytes;
      if (back.length !== b.length || !CR.eqConst(back, b)) throw new Error('Verification failed — nothing was saved.');
      download(new Blob([enc], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), f.name);
      msg.textContent = 'Done. Saved an encrypted copy named ' + f.name + ' (check your Downloads folder). Keep the password safe: without it the file cannot be recovered.'; msg.className = 'hintline ok';
    } catch (e) { msg.textContent = e.message; msg.className = 'hintline bad'; }
    $('#teBusy', el).hidden = true;
  }
}
function toolDocs() {
  const m = openModal({
    title: 'Encrypt documents for publishing', sticky: true,
    body: html`<p class="muted" style="margin-top:0">For agreement PDFs and scans on a hosted site. Each file is encrypted (AES-256 + integrity check) and saved as <code>name.pdf.enc</code> inside one .zip. Unzip it into the <code>docs</code> folder of the website. Use the <b>same password</b> as the data so the app can open them after unlocking.</p>
      <div class="formgrid"><label>Documents <input type="file" id="tdFiles" multiple accept=".pdf,.png,.jpg,.jpeg,.gif,.webp,.bmp"></label>${pwFields()}</div>
      <div class="hintline" id="tdMsg"></div><div class="progress-line" id="tdBusy" hidden><i></i></div>`,
    buttons: [{ label: 'Cancel', close: true }, { label: 'Encrypt and download .zip', primary: true, onClick: () => go() }]
  });
  const el = m.el, check = bindPw(el), msg = $('#tdMsg', el);
  async function go() {
    const fs = [...$('#tdFiles', el).files]; if (!fs.length) { msg.textContent = 'Choose one or more files.'; msg.className = 'hintline bad'; return; }
    const err = check(); if (err) { msg.textContent = err; msg.className = 'hintline bad'; return; }
    const pw = $('#tp1', el).value; $('#tdBusy', el).hidden = false;
    try {
      const out = {}; let i = 0;
      for (const f of fs) {
        msg.textContent = 'Encrypting ' + (++i) + ' of ' + fs.length + ': ' + f.name; msg.className = 'hintline'; await tick();
        const b = new Uint8Array(await f.arrayBuffer()); const env = await DV.encrypt(b, pw);
        const back = await DV.decrypt(env, pw); if (!CR.eqConst(back, b)) throw new Error('Verification failed for ' + f.name);
        out[f.name + '.enc'] = [env, { level: 0 }];
      }
      DV.clear();
      download(new Blob([window.fflate.zipSync(out)], { type: 'application/zip' }), 'documents-encrypted.zip');
      msg.textContent = 'Done: ' + plural(fs.length, 'file') + ' encrypted and verified. Unzip into the website’s docs folder and set "documents" in manifest.json.'; msg.className = 'hintline ok';
    } catch (e) { msg.textContent = e.message; msg.className = 'hintline bad'; }
    $('#tdBusy', el).hidden = true;
  }
}
function toolManifest() {
  const names = S.hosted ? S.hosted.manifest.files : S.sources.filter(s => s.status === 'ok' || s.encrypted).map(s => s.name);
  const initial = { title: S.hosted && S.hosted.manifest.title || 'Property Inventory', files: names.length ? names : ['Property_Inventory_Data.xlsx'], documents: { folder: 'docs/', encrypted: true }, autoLockMinutes: 15 };
  const m = openModal({
    title: 'Create data/manifest.json', wide: true,
    body: html`<p class="muted" style="margin-top:0">The hosted app reads this file to know which encrypted workbooks to download from the <code>data</code> folder. File names only — no folders above <code>data</code>.</p>
      <div class="formgrid"><label>Site title <input type="text" id="tmTitle" value="${initial.title}"></label><label>Workbook files in data/ (one per line) <textarea id="tmFiles" rows="5" class="mono">${initial.files.join('\n')}</textarea></label>
      <label class="inline-check"><input type="checkbox" id="tmDocs" checked> Encrypted documents are in the <code>docs</code> folder</label>
      <label>Auto-lock after (minutes, 0 = never) <input type="number" id="tmLock" value="15" min="0" max="240"></label></div>
      <label class="small muted">Preview</label><pre class="mono" id="tmOut" style="background:var(--surface-2);padding:10px;border-radius:8px;overflow:auto;max-height:220px"></pre>`,
    buttons: [{ label: 'Copy', onClick: () => copyText($('#tmOut', m.el).textContent) }, { label: 'Download manifest.json', primary: true, onClick: () => download(new Blob([$('#tmOut', m.el).textContent], { type: 'application/json' }), 'manifest.json') }]
  });
  const upd = () => {
    const files = $('#tmFiles', m.el).value.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    const bad = files.filter(f => !safeRel(f));
    const obj = { title: $('#tmTitle', m.el).value.trim() || 'Property Inventory', files: files.filter(safeRel), autoLockMinutes: Math.max(0, +$('#tmLock', m.el).value || 0) };
    if ($('#tmDocs', m.el).checked) obj.documents = { folder: 'docs/', encrypted: true };
    $('#tmOut', m.el).textContent = JSON.stringify(obj, null, 2) + (bad.length ? '\n\n// Ignored (not allowed): ' + bad.join(', ') : '');
  };
  m.el.addEventListener('input', upd); m.el.addEventListener('change', upd); upd();
}
function downloadTemplate() {
  const cols = ['Building Name', 'Building Code', 'Wing Name', 'Flat Number', 'BHK Type', 'Area (sq ft)', 'Owner Name', 'Owner Contact Number', 'Current Status', 'Tenant Name', 'Tenant Contact Number', 'Tenancy Start Date', 'Tenancy End Date', 'Monthly Rent (INR)', 'File Name', 'Remarks'];
  const agr = ['SR. NO.', 'CORPORATE CLIENT (TENANT / LICENSEE)', 'BUILDING NAME', 'BUILDING CODE', 'WING NAME', 'FLAT / UNIT NO.', 'FLOOR', 'PROPERTY TYPE', 'OWNER NAME (LICENSOR)', 'TENANT NAME (AS REGISTERED)', 'AUTHORIZED SIGNATORIES / POA', 'MONTHLY RENT (₹)', 'SECURITY DEPOSIT (₹)', 'RENT ESCALATION (₹ / MONTH, PERIOD-WISE)', 'TENURE (MONTHS)', 'RENTAL TENURE START DATE', 'RENTAL TENURE END DATE', 'AGREEMENT TYPE', 'DOCUMENT NO.', 'REGISTRATION DATE', 'DATE OF EXECUTION', 'SUB-REGISTRAR OFFICE', 'PROPERTY DESCRIPTION', 'FILE NAME', 'REMARKS'];
  const b = XL.write([{ name: 'Inventory', rows: [cols] }, { name: 'Agreements', rows: [agr] }, { name: 'Building Codes', rows: [['BUILDING NAME', 'BUILDING CODE']] }], { title: 'Property inventory template' });
  download(new Blob([b], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), 'Property_Inventory_Template.xlsx');
}

/* ===================== Demo ===================== */
async function loadDemo() {
  const d = window.PIM_DEMO; if (!d) { toast('Demo data is not included in this build'); return; }
  for (const f of d.files) { const raw = CR.b64dec(f.b64); addSource({ key: 'demo:' + f.name, name: f.name, origin: 'demo', raw, size: raw.length, lastModified: null, fp: await fingerprint(raw) }); }
  await processAll();
  if (S.model) toast('Demo loaded. All names and numbers are fictional.', 3500);
}

/* ===================== Events ===================== */
let qTimer = null, tipEl = null;
function onClick(e) {
  const t = e.target;
  const tab = t.closest('[data-tab]'); if (tab) { closeDrawer(true); showTab(tab.dataset.tab); return; }
  const ou = t.closest('[data-open-unit]'); if (ou) { openRec('unit', ou.dataset.openUnit); return; }
  const oa = t.closest('[data-open-agr]'); if (oa) { openRec('agr', oa.dataset.openAgr); return; }
  const oc = t.closest('[data-open-client]'); if (oc) { openRec('client', oc.dataset.openClient); return; }
  const ob = t.closest('[data-open-bld]'); if (ob) { openRec('building', ob.dataset.openBld); return; }
  const gq = t.closest('[data-goq]'); if (gq) { closeDrawer(true); goList(gq.dataset.goq, gq.dataset.q || ''); return; }
  const gf = t.closest('[data-gof]'); if (gf) { closeDrawer(true); goList(gf.dataset.gof, '', { building: [gf.dataset.building] }); return; }
  const ru = t.closest('[data-ren-unit]'); if (ru && !t.closest('a,button')) { openRec('unit', ru.dataset.renUnit); return; }
  const ra = t.closest('[data-ren-agr]'); if (ra && !t.closest('a,button')) { openRec('agr', ra.dataset.renAgr); return; }
  const iss = t.closest('[data-issue]'); if (iss) { openRec(iss.dataset.kind === 'unit' ? 'unit' : 'agr', iss.dataset.issue); return; }
  const a = t.closest('[data-act]');
  const lv = t.closest('.lv'); const id = lv && lv.dataset.list;
  if (!a) {
    const tr = t.closest('.lv tr[data-id]'); if (tr && !t.closest('a,button,input')) { const r = LISTS[id].rows().find(x => x.id === tr.dataset.id); if (r) { S.drawer = []; LISTS[id].open(r); } }
    const xq = t.closest('[data-xq]'); if (xq && id) { const st = listState(id); st.extra.date = U.isoDN(U.addMonths(S.asOf, +xq.dataset.xq)); updateList(id); }
    return;
  }
  const act = a.dataset.act;
  switch (act) {
    case 'open': pickFiles(); break;
    case 'demo': loadDemo(); break;
    case 'link-data': linkDataFolder(); break;
    case 'reconnect': (async () => { const d = await idbGet('dataDir'); if (!d) return; try { if (await d.requestPermission({ mode: 'read' }) === 'granted') { S.dataDir = d; await loadDataDir(d); } } catch (err) { toast('Could not open the folder: ' + err.message); } })(); break;
    case 'refresh': refreshSources(true); break;
    case 'lock': lockNow('Locked.'); break;
    case 'forget': S.sources = []; S.locked = false; S.secret = null; renderAll(); break;
    case 'settings': openSettings(); break;
    case 'link-docs': linkDocsFolder(); break;
    case 'unlink-docs': S.docDir = null; S.docIndex = null; S.docMap = null; idbDel('docsDir'); closeAllModals(); recompute(); break;
    case 'tool-encrypt': toolEncrypt(); break;
    case 'tool-docs': toolDocs(); break;
    case 'tool-manifest': toolManifest(); break;
    case 'tool-template': downloadTemplate(); break;
    case 'forget-all': ['settings', 'cols.flats', 'cols.agreements', 'cols.clients', 'cols.buildings', 'saved.flats', 'saved.agreements', 'saved.clients', 'saved.buildings'].forEach(k => store.del(k)); idbDel('dataDir'); idbDel('docsDir'); idbDel('handles'); Object.assign(settings, DEFAULTS); applyTheme(); closeAllModals(); toast('Forgotten'); break;
    case 'drawer-close': closeDrawer(true); break;
    case 'drawer-back': closeDrawer(false); break;
    case 'copy': copyText(a.dataset.text || ''); break;
    case 'doc': openDoc(a.dataset.name); break;
    case 'print': window.print(); break;
    case 'asof-today': S.asOf = U.todayDN(); S.asOfManual = false; recompute(); break;
    case 'tab-files': showTab('files'); break;
    case 'export-issues': exportIssues(); break;
    case 'rm-src': S.sources = S.sources.filter(s => s.id !== a.dataset.id); rebuild(); if (!S.model) renderAll(); break;
    case 'ren-src': S.ren.src = a.dataset.v; renderRenewals(); break;
    // list actions
    case 'sort': { const st = listState(id), k = a.dataset.k, i = st.sort.findIndex(s => s.key === k); if (e.shiftKey) { if (i >= 0) st.sort[i].dir *= -1; else st.sort.push({ key: k, dir: 1 }); } else st.sort = [{ key: k, dir: i === 0 ? -st.sort[0].dir : 1 }]; updateList(id); break; }
    case 'page': listState(id).page = +a.dataset.p; updateList(id); $('.tablewrap', lv).scrollTop = 0; break;
    case 'quick': { const st = listState(id); st.q = a.dataset.q; st.page = 1; $('.qbox', lv).value = st.q; updateList(id); break; }
    case 'clear': { const st = listState(id); st.q = ''; st.facets = {}; if (st.extra) st.extra = LISTS[id].extraInit(); st.page = 1; st.ffilter = {}; $('.qbox', lv).value = ''; updateList(id); break; }
    case 'fclear': delete listState(id).facets[a.dataset.f]; updateList(id); break;
    case 'frm': { const s = listState(id).facets[a.dataset.f]; if (s) s.delete(a.dataset.v); updateList(id); break; }
    case 'xclear': listState(id).extra = LISTS[id].extraInit(); updateList(id); break;
    case 'view': listState(id).view = a.dataset.v; updateList(id); break;
    case 'cols': openColumns(id); break;
    case 'xlsx': exportList(id, 'xlsx'); break;
    case 'csv': exportList(id, 'csv'); break;
    case 'side-open': lv.classList.add('show-side'); break;
    case 'side-close': lv.classList.remove('show-side'); break;
    case 'save': {
      const name = prompt('Name for this search:', listState(id).q || 'My search'); if (!name) break;
      const saved = store.get('saved.' + id, []).filter(s => s.name !== name); saved.push(Object.assign({ name: name.slice(0, 60) }, snapshotList(id))); store.set('saved.' + id, saved); renderSaved(id); toast('Saved'); break;
    }
  }
}
function onChange(e) {
  const t = e.target, lv = t.closest('.lv'), id = lv && lv.dataset.list;
  if (t.id === 'asOf') { const d = U.isoToDN(t.value); if (d != null) { S.asOf = d; S.asOfManual = d !== U.todayDN(); recompute(); } return; }
  if (t.id === 'fileInput') { if (t.files.length) addFileObjects([...t.files]); return; }
  if (t.dataset.act === 'ren-days') { S.ren.days = +t.value; renderRenewals(); return; }
  if (!id) return;
  const st = listState(id);
  if (t.dataset.f !== undefined && t.type === 'checkbox') { const s = st.facets[t.dataset.f] || (st.facets[t.dataset.f] = new Set()); if (t.checked) s.add(t.dataset.v); else s.delete(t.dataset.v); st.page = 1; updateList(id); return; }
  if (t.dataset.x) { st.extra[t.dataset.x] = t.type === 'checkbox' ? t.checked : t.value; if (t.dataset.x === 'mode' && t.value === 'bydate' && !st.extra.date) st.extra.date = U.isoDN(U.addMonths(S.asOf, 1)); if (t.dataset.x === 'mode' && t.value === 'endmonth' && !st.extra.month) st.extra.month = U.isoDN(U.addMonths(U.monthStart(S.asOf), 1)).slice(0, 7); st.page = 1; updateList(id); return; }
  if (t.dataset.act === 'psize') { settings.pageSize = +t.value; saveSettings(); updateList(id); return; }
  if (t.dataset.act === 'saved') {
    const saved = store.get('saved.' + id, []);
    if (t.value === '__del') { const n = prompt('Delete which saved search? Type its name:\n' + saved.map(s => '• ' + s.name).join('\n')); if (n) { store.set('saved.' + id, saved.filter(s => s.name !== n)); renderSaved(id); } t.value = ''; return; }
    const s = saved[+t.value]; if (s) { applySnapshot(id, s); updateList(id); }
  }
}
function onInput(e) {
  const t = e.target, lv = t.closest('.lv'), id = lv && lv.dataset.list;
  if (t.classList.contains('qbox') && id) { clearTimeout(qTimer); qTimer = setTimeout(() => { const st = listState(id); st.q = t.value; st.page = 1; updateList(id); }, 140); return; }
  if (t.dataset.ff && id) { listState(id).ffilter[t.dataset.ff] = t.value; const pos = t.selectionStart; updateList(id); const n = $('[data-ff="' + t.dataset.ff + '"]', lv); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (er) { /* ignore */ } } }
}
function onKey(e) {
  if (e.key === 'Escape') { if (modalStack.length) { const m = modalStack[modalStack.length - 1]; if (!m.sticky) m.close(); return; } if (S.drawer.length) { closeDrawer(true); return; } $$('.lv.show-side').forEach(l => l.classList.remove('show-side')); }
  if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) && !modalStack.length) { const q = $('.qbox'); if (q) { e.preventDefault(); q.focus(); q.select(); } }
  if (e.key === 'Enter' && !modalStack.length) {
    const tr = document.activeElement && document.activeElement.closest && document.activeElement.closest('tr[data-id], .tile[tabindex], [data-ren-unit], [data-ren-agr]');
    if (tr && document.activeElement === tr) { tr.click(); e.preventDefault(); }
  }
}
function onOver(e) {
  const el = e.target.closest && e.target.closest('[data-tip]');
  if (!tipEl) tipEl = $('#tip');
  if (!el) { tipEl.hidden = true; return; }
  tipEl.textContent = el.dataset.tip; tipEl.hidden = false;
  const r = el.getBoundingClientRect(); const w = tipEl.offsetWidth, h = tipEl.offsetHeight;
  let x = r.left + r.width / 2 - w / 2, y = r.top - h - 8; if (y < 4) y = r.bottom + 8; x = Math.max(6, Math.min(innerWidth - w - 6, x));
  tipEl.style.left = x + 'px'; tipEl.style.top = y + 'px';
}
function bind() {
  document.addEventListener('click', onClick);
  document.addEventListener('change', onChange);
  document.addEventListener('input', onInput);
  document.addEventListener('keydown', onKey);
  document.addEventListener('mouseover', onOver);
  document.addEventListener('focusin', onOver);
  document.addEventListener('dragover', e => e.preventDefault());
  document.addEventListener('drop', e => { e.preventDefault(); const fs = [...(e.dataTransfer.files || [])].filter(f => /\.(xlsx|xlsm|csv)$/i.test(f.name)); if (fs.length) addFileObjects(fs); else if (e.dataTransfer.files.length) toast('Drop .xlsx files'); });
  if (window.matchMedia) matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);
  window.addEventListener('error', e => { console.error(e.error || e.message); showBanner('Something went wrong: ' + (e.message || 'unknown error') + '. Your files are not affected. Press Refresh or reload the page.', 'err'); });
  window.addEventListener('unhandledrejection', e => { console.error(e.reason); showBanner('Something went wrong: ' + ((e.reason && e.reason.message) || e.reason) + '.', 'err'); });
  window.addEventListener('pagehide', () => { S.secret = null; DV.clear(); });
}

/* ===================== Start ===================== */
async function init() {
  applyTheme(); bind();
  setHTML($('#btnOpen'), html`${ico('open')}<span class="lbl">Open files</span>`);
  setHTML($('#btnRefresh'), html`${ico('refresh')}<span class="lbl">Refresh</span>`);
  setHTML($('#btnLock'), html`${ico('lock')}<span class="lbl">Lock</span>`);
  setHTML($('#btnSettings'), html`${ico('gear')}<span class="lbl">Settings</span>`);
  S.booting = true;
  S.hosted = await detectHosted();
  S.booting = false;
  renderAll();
  if (!S.hosted && FSA) {
    const dir = await idbGet('dataDir');
    if (dir) { try { if (await dir.queryPermission({ mode: 'read' }) === 'granted') { S.dataDir = dir; await loadDataDir(dir); } } catch (e) { /* stale handle */ } }
  }
  if (FSA) { const dd = await idbGet('docsDir'); if (dd) { try { if (await dd.queryPermission({ mode: 'read' }) === 'granted') { await indexDocsFolder(dd); if (S.model) recompute(); } } catch (e) { /* ignore */ } } }
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(() => { /* offline support unavailable */ });
}
init();
