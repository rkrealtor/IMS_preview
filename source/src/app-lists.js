/* ===================== Lists: flats, agreements, clients, buildings ===================== */
function prepareModel(m) {
  const low = a => a.filter(Boolean).join(' ').toLowerCase();
  for (const u of m.units) u._hay = low([u.bname, u.building, u.bcode, u.wing && 'wing ' + u.wing, u.flat, u.bhk, u.status, u.owner, u.ownerPhoneRaw, u.tenant, u.tenantPhoneRaw, u.remarks, u.files.join(' '), u.description, u.propType, u.regActive.map(a => a.tenant).join(' ')]);
  for (const a of m.agreements) { a._hay = low([a.tenant, a.tenantType, a.bname, a.building, a.bcode, a.wing && 'wing ' + a.wing, a.flat, a.owner, a.tenantRegistered, a.signatories, a.propType, a.agrType, a.docNo, a.sro, a.description, a.notes, a.remarks, a.files.join(' ')]); a.stateLabel = a.superseded ? 'Superseded' : a.state; }
  m.clientList = [...m.clients.values()];
  for (const c of m.clientList) { c.id = 'c:' + c.key; c._hay = low([c.name, c.type, [...c.stats.buildings].join(' '), c.agreements.map(a => a.flat).join(' ')]); c.stats.unitCount = c.stats.units.size; }
  m.buildingList = [...m.buildings.values()].filter(b => b.units.length || b.agreements.length);
  for (const b of m.buildingList) { b.id = 'b:' + b.key; b._hay = low([b.name, b.code, [...b.wings].join(' ')]); }
  m.agrById = new Map(m.agreements.map(a => [a.id, a])); m.unitById = new Map(m.units.map(u => [u.id, u]));
  m.clientById = new Map(m.clientList.map(c => [c.id, c])); m.buildingById = new Map(m.buildingList.map(b => [b.id, b]));
}
const wingLabel = w => !w ? '' : w.length <= 2 ? 'Wing ' + w : w.replace(/\b([A-Z])([A-Z]+)\b/g, (m, a, b) => a + b.toLowerCase());
const blank = v => v === null || v === undefined || v === '' ? '(blank)' : v;
const statHTML = s => html`<span class="stat ${String(s).replace(/\s+/g, '-')}"><i></i>${s}</span>`;
const groupTag = g => html`<span class="tag ${g === 'Entity / Institution' ? 'Entity' : g}">${g === 'Entity / Institution' ? 'Entity' : g}</span>`;
function urgHTML(days, urg) {
  if (days === null || days === undefined || !urg) return '';
  const t = days < 0 ? 'ended ' + num(-days) + 'd ago' : days === 0 ? 'ends today' : num(days) + ' days';
  return html`<span class="urg ${urg}">${t}</span>`;
}
function flagHTML(r) {
  if (!r.issues || !r.issues.some(i => i.sev !== 'info')) return '';
  const sev = r.issues.some(i => i.sev === 'error') ? 'error' : 'warn';
  return html`<span class="flagdot ${sev}" data-tip="${r.issues.map(i => '• ' + i.title + (i.msg ? ': ' + i.msg : '')).join('\n')}"></span>`;
}
function filesHTML(files, compact) {
  if (!files || !files.length) return '';
  const show = compact ? files.slice(0, 1) : files;
  return html`${show.map(f => html`<button class="file-link ${S.docIndex && !S.docIndex.has(f.toLowerCase()) ? 'missing' : ''}" data-act="doc" data-name="${f}" title="${f}">${ico('file')}<span>${f}</span></button>`)}${compact && files.length > 1 ? html`<span class="faint small">+${files.length - 1}</span>` : ''}`;
}
const phonesHTML = ps => html`${(ps || []).map((p, i) => html`${i ? ' / ' : ''}<a href="tel:${p.digits.length === 10 ? '+91' + p.digits : p.digits}" class="${p.valid ? '' : 'muted'}">${p.raw}</a>`)}`;
const srcText = r => r.src.file + ' › ' + r.src.sheet + ' › row ' + r.src.row;

/* ---------- list definitions ---------- */
const LISTS = {
  flats: {
    title: 'Flats', noun: ['flat', 'flats'], rows: () => S.model.units,
    open: r => openRec('unit', r.id),
    defaultSort: [{ key: 'building', dir: 1 }, { key: 'wing', dir: 1 }, { key: 'flat', dir: 1 }],
    columns: [
      { key: 'flag', label: '', get: r => r.issues.length, html: flagHTML, w: 26, noexp: true },
      { key: 'building', label: 'Building', get: r => r.bname },
      { key: 'code', label: 'Code', get: r => r.bcode, def: false },
      { key: 'wing', label: 'Wing', get: r => r.wing },
      { key: 'flat', label: 'Flat', get: r => r.flat, cls: 'b' },
      { key: 'floor', label: 'Floor', get: r => r.floor, r: true, def: false },
      { key: 'bhk', label: 'BHK', get: r => r.bhk, sv: r => r.bhkN },
      { key: 'area', label: 'Area (sq ft)', get: r => r.area, r: true, fmt: num },
      { key: 'status', label: 'Status', get: r => r.status, html: r => statHTML(r.status) },
      { key: 'owner', label: 'Owner', get: r => r.owner, cls: 'clip' },
      { key: 'ownerPhone', label: 'Owner phone', get: r => r.ownerPhoneRaw, html: r => phonesHTML(r.ownerPhones), def: false },
      { key: 'tenant', label: 'Tenant', get: r => r.tenant, cls: 'clip' },
      { key: 'tenantPhone', label: 'Tenant phone', get: r => r.tenantPhoneRaw, html: r => phonesHTML(r.tenantPhones), def: false },
      { key: 'start', label: 'Start', get: r => r.start, fmt: fd, date: true, def: false },
      { key: 'end', label: 'End', get: r => r.end, fmt: fd, date: true },
      { key: 'days', label: 'Days left', get: r => r.daysLeft, r: true, html: r => urgHTML(r.daysLeft, r.urg) },
      { key: 'free', label: 'Available from', get: r => r.freeFrom, date: true, html: r => r.freeFrom == null ? '' : r.freeFrom <= S.asOf ? html`<b>Now</b>` : fd(r.freeFrom) },
      { key: 'rent', label: 'Rent / month', get: r => r.rent, r: true, fmt: inr },
      { key: 'psf', label: '₹ / sq ft', get: r => r.rentPerSqft, r: true, fmt: v => v == null ? '' : num(v, 1), def: false },
      { key: 'reg', label: 'Registered tenant', get: r => r.regActive.map(a => a.tenant).join('; '), cls: 'clip', def: false },
      { key: 'files', label: 'Agreement file', get: r => r.files.join('; '), html: r => filesHTML(r.files, true) },
      { key: 'remarks', label: 'Remarks', get: r => r.remarks, cls: 'clip dim' },
      { key: 'src', label: 'Source', get: r => srcText(r), cls: 'dim', def: false }
    ],
    facets: [
      { key: 'building', label: 'Building', get: r => r.bname || '(blank)', search: true },
      { key: 'wing', label: 'Wing', get: r => r.wing || '(blank)' },
      { key: 'bhk', label: 'BHK type', get: r => r.bhk || '(blank)', order: (a, b) => (U.normBhk(a).n ?? 99) - (U.normBhk(b).n ?? 99) },
      { key: 'status', label: 'Current status', get: r => r.status, order: (a, b) => ['Rental', 'Vacant', 'Self-Occupied', 'Unknown'].indexOf(a) - ['Rental', 'Vacant', 'Self-Occupied', 'Unknown'].indexOf(b) },
      { key: 'registry', label: 'Registered agreement', get: r => !r.ukey ? 'Not matchable' : r.regActive.length ? 'Current agreement on record' : r.registry.length ? 'Past agreements only' : 'None on record' }
    ],
    spec: () => ({
      haystack: r => r._hay,
      fields: {
        building: { type: 'text', get: r => [r.bname, r.building, r.bcode], aliases: ['b', 'bldg', 'society'] }, code: { type: 'enum', mode: 'equals', get: r => r.bcode },
        wing: { type: 'enum', get: r => r.wing }, flat: { type: 'enum', mode: 'equals', get: r => r.flat, aliases: ['unit'] }, floor: { type: 'num', get: r => r.floor },
        bhk: { type: 'enum', get: r => r.bhk, match: v => { const n = parseFloat(v); if (/^\d+(\.\d)?$/.test(v)) return s => U.normBhk(s).n === n; const t = v.toLowerCase(); return s => String(s).toLowerCase().replace(/\s/g, '').includes(t.replace(/\s/g, '')); } },
        status: { type: 'enum', get: r => r.status, match: v => { const t = U.normStatus(v).v; return s => t !== 'Unknown' ? s === t : String(s).toLowerCase().startsWith(v.toLowerCase()); } },
        owner: { type: 'text', get: r => r.owner }, tenant: { type: 'text', get: r => [r.tenant, ...r.regActive.map(a => a.tenant)] },
        phone: { type: 'phone', get: r => [r.ownerPhoneRaw, r.tenantPhoneRaw] }, file: { type: 'text', get: r => r.files, aliases: ['files', 'doc'] },
        remarks: { type: 'text', get: r => r.remarks, aliases: ['remark', 'note'] },
        rent: { type: 'num', get: r => r.rent }, area: { type: 'num', get: r => r.area, aliases: ['sqft'] }, psf: { type: 'num', get: r => r.rentPerSqft },
        start: { type: 'date', get: r => r.start }, end: { type: 'date', get: r => r.end, aliases: ['expiry', 'ends'] }, free: { type: 'date', get: r => r.freeFrom, aliases: ['available'] },
        days: { type: 'num', get: r => r.daysLeft }
      },
      flags: {
        vacant: { label: 'vacant', test: r => r.status === 'Vacant' }, rental: { label: 'rental', test: r => r.status === 'Rental' }, self: { label: 'self-occupied', test: r => r.status === 'Self-Occupied' },
        lapsed: { label: 'lapsed (ended, still Rental)', test: r => r.lapsed }, expiring: { label: 'ending within 90 days', test: r => r.daysLeft != null && r.daysLeft >= 0 && r.daysLeft <= 90 },
        duplicate: { label: 'duplicate flat', test: r => !!r.dup }, flagged: { label: 'has a data issue', test: r => r.issues.some(i => i.sev !== 'info') },
        registered: { label: 'has a current registered agreement', test: r => r.regActive.length > 0 }, mismatch: { label: 'sheet differs from registry', test: r => r.issues.some(i => /^INV_VS_REG/.test(i.code)) }
      }
    }),
    quick: [['Vacant now', 'is:vacant'], ['Ending in 60 days', 'status:rental end<=+60d'], ['Lapsed', 'is:lapsed'], ['Sheet vs registry', 'is:mismatch'], ['No agreement file', 'status:rental missing:file']],
    mix: rows => { const c = { Rental: 0, Vacant: 0, 'Self-Occupied': 0, Unknown: 0 }; rows.forEach(r => c[r.status]++); return html`<span><i style="background:var(--rental)"></i>${num(c.Rental)} rental</span><span><i style="background:var(--vacant)"></i>${num(c.Vacant)} vacant</span><span><i style="background:var(--self)"></i>${num(c['Self-Occupied'])} self-occupied</span>${c.Unknown ? html`<span><i style="background:var(--crit)"></i>${num(c.Unknown)} unknown</span>` : ''}<span>${inrShort(rows.reduce((s, r) => s + (r.status === 'Rental' ? r.rent || 0 : 0), 0))} rent / month</span>`; },
    extraInit: () => ({ mode: 'any', date: '', vac: true, month: '', days: 60, from: '', to: '' }),
    extraTest: x => availTest(x),
    extraHTML: x => availHTML(x),
    hasStack: true
  },
  agreements: {
    title: 'Agreements', noun: ['agreement', 'agreements'], rows: () => S.model.agreements,
    open: r => openRec('agr', r.id),
    defaultSort: [{ key: 'end', dir: -1 }],
    columns: [
      { key: 'flag', label: '', get: r => r.issues.length, html: flagHTML, w: 26, noexp: true },
      { key: 'tenant', label: 'Client / tenant', get: r => r.tenant, cls: 'b clip' },
      { key: 'group', label: 'Type', get: r => r.tenantGroup, html: r => groupTag(r.tenantGroup) },
      { key: 'category', label: 'Category', get: r => r.tenantType, def: false },
      { key: 'building', label: 'Building', get: r => r.bname },
      { key: 'wing', label: 'Wing', get: r => r.wing },
      { key: 'flat', label: 'Flat / unit', get: r => r.flat || r.flatRaw },
      { key: 'floor', label: 'Floor', get: r => r.floor, r: true, def: false },
      { key: 'ptype', label: 'Property', get: r => r.propType, def: false },
      { key: 'owner', label: 'Owner (licensor)', get: r => r.owner, cls: 'clip', def: false },
      { key: 'rent', label: 'Rent (start)', get: r => r.rent, r: true, fmt: inr },
      { key: 'current', label: 'Rent now (est.)', get: r => r.state === 'Active' ? r.currentRent : null, r: true, fmt: inr },
      { key: 'deposit', label: 'Deposit', get: r => r.deposit, r: true, fmt: inr, def: false },
      { key: 'start', label: 'Start', get: r => r.start, fmt: fd, date: true },
      { key: 'end', label: 'End', get: r => r.end, fmt: fd, date: true },
      { key: 'days', label: 'Days left', get: r => r.state === 'Active' ? r.daysLeft : null, r: true, html: r => r.state === 'Active' && !r.superseded ? urgHTML(r.daysLeft, r.urg) : '' },
      { key: 'state', label: 'Status', get: r => r.stateLabel, html: r => statHTML(r.stateLabel) },
      { key: 'tenure', label: 'Tenure (m)', get: r => r.tenure, r: true, def: false },
      { key: 'atype', label: 'Agreement type', get: r => r.agrType, def: false },
      { key: 'doc', label: 'Document no.', get: r => r.docNo, def: false },
      { key: 'reg', label: 'Registered', get: r => r.regDate, fmt: fd, date: true, def: false },
      { key: 'sro', label: 'Sub-registrar', get: r => r.sro, def: false },
      { key: 'esc', label: 'Escalation', get: r => r.escalationRaw, def: false },
      { key: 'sign', label: 'Signatories / POA', get: r => r.signatories, cls: 'clip', def: false },
      { key: 'files', label: 'File', get: r => r.files.join('; '), html: r => filesHTML(r.files, true), def: false },
      { key: 'src', label: 'Source', get: r => srcText(r), cls: 'dim', def: false }
    ],
    facets: [
      { key: 'group', label: 'Client type', get: r => r.tenantGroup },
      { key: 'category', label: 'Category', get: r => r.tenantType || '(blank)' },
      { key: 'state', label: 'Status', get: r => r.stateLabel, order: (a, b) => ['Active', 'Upcoming', 'Superseded', 'Expired', 'Not stated'].indexOf(a) - ['Active', 'Upcoming', 'Superseded', 'Expired', 'Not stated'].indexOf(b) },
      { key: 'building', label: 'Building', get: r => r.bname || '(blank)', search: true },
      { key: 'ptype', label: 'Property type', get: r => r.propType || '(blank)' },
      { key: 'atype', label: 'Agreement type', get: r => r.agrType || '(blank)' },
      { key: 'year', label: 'Start year', get: r => r.start != null ? String(U.ymd(r.start).y) : '(blank)', order: (a, b) => b.localeCompare(a) }
    ],
    spec: () => ({
      haystack: r => r._hay,
      fields: {
        tenant: { type: 'text', get: r => [r.tenant, r.tenantRegistered], aliases: ['client', 'company', 'licensee'] }, type: { type: 'text', get: r => [r.tenantType, r.tenantGroup], aliases: ['category', 'group'] },
        building: { type: 'text', get: r => [r.bname, r.building, r.bcode], aliases: ['b', 'bldg'] }, code: { type: 'enum', mode: 'equals', get: r => r.bcode },
        wing: { type: 'enum', get: r => r.wing }, flat: { type: 'enum', mode: 'equals', get: r => r.flat, aliases: ['unit'] }, floor: { type: 'num', get: r => r.floor },
        owner: { type: 'text', get: r => r.owner, aliases: ['licensor'] }, signatory: { type: 'text', get: r => r.signatories, aliases: ['poa'] },
        rent: { type: 'num', get: r => r.rent }, current: { type: 'num', get: r => r.currentRent, aliases: ['now'] }, deposit: { type: 'num', get: r => r.deposit },
        start: { type: 'date', get: r => r.start }, end: { type: 'date', get: r => r.end, aliases: ['expiry'] }, reg: { type: 'date', get: r => r.regDate, aliases: ['registered'] },
        doc: { type: 'enum', mode: 'equals', get: r => r.docNo, aliases: ['docno'] }, sro: { type: 'text', get: r => r.sro },
        status: { type: 'enum', get: r => r.stateLabel, aliases: ['state'] }, agreement: { type: 'text', get: r => r.agrType, aliases: ['atype'] }, property: { type: 'text', get: r => r.propType, aliases: ['ptype'] },
        tenure: { type: 'num', get: r => r.tenure }, days: { type: 'num', get: r => r.daysLeft }, year: { type: 'num', get: r => r.start != null ? U.ymd(r.start).y : null }
      },
      flags: {
        active: { label: 'active', test: r => r.state === 'Active' }, current: { label: 'current tenancy', test: r => r.current }, expired: { label: 'expired', test: r => r.state === 'Expired' },
        upcoming: { label: 'upcoming', test: r => r.state === 'Upcoming' }, superseded: { label: 'superseded', test: r => !!r.superseded },
        expiring: { label: 'ending within 90 days', test: r => r.current && r.daysLeft <= 90 },
        corporate: { label: 'corporate', test: r => r.tenantGroup === 'Corporate' }, individual: { label: 'individual', test: r => r.tenantGroup === 'Individual' }, entity: { label: 'entity / institution', test: r => r.tenantGroup === 'Entity / Institution' },
        linked: { label: 'matches a flat in the inventory', test: r => !!(r.ukey && S.model.unitByKey.has(r.ukey)) }, unlinked: { label: 'no flat number / building', test: r => !r.ukey },
        duplicate: { label: 'duplicate row', test: r => r.issues.some(i => i.code === 'AGR_DUP_ROW') }, large: { label: 'rent ₹20 lakh+ / month', test: r => r.large }, flagged: { label: 'has a data issue', test: r => r.issues.some(i => i.sev !== 'info') }
      }
    }),
    quick: [['Current', 'is:current'], ['Ending in 90 days', 'is:expiring'], ['Corporate, current', 'is:corporate is:current'], ['Registered this year', 'reg:thisyear'], ['Superseded', 'is:superseded']],
    mix: rows => { const c = {}; let rent = 0; const seen = new Set(); rows.forEach(r => { c[r.stateLabel] = (c[r.stateLabel] || 0) + 1; if (r.current && r.primary && !seen.has(r.dupKey)) { seen.add(r.dupKey); rent += r.currentRent || 0; } }); return html`${['Active', 'Superseded', 'Upcoming', 'Expired', 'Not stated'].filter(k => c[k]).map(k => html`<span>${statHTML(k)} ${num(c[k])}</span>`)}<span>${inrShort(rent)} / month current</span>`; }
  },
  clients: {
    title: 'Clients', noun: ['client', 'clients'], rows: () => S.model.clientList,
    open: r => openRec('client', r.id),
    defaultSort: [{ key: 'rent', dir: -1 }, { key: 'agr', dir: -1 }],
    columns: [
      { key: 'name', label: 'Client', get: r => r.name, cls: 'b clip' },
      { key: 'group', label: 'Type', get: r => r.group, html: r => groupTag(r.group) },
      { key: 'category', label: 'Category', get: r => r.type, def: false },
      { key: 'agr', label: 'Agreements', get: r => r.stats.agr, r: true },
      { key: 'units', label: 'Flats / units', get: r => r.stats.unitCount, r: true },
      { key: 'current', label: 'Current', get: r => r.stats.current || 0, r: true },
      { key: 'rent', label: 'Current rent / month', get: r => r.stats.activeRent || null, r: true, fmt: inr },
      { key: 'deposit', label: 'Deposits (current)', get: r => r.stats.deposit || null, r: true, fmt: inr, def: false },
      { key: 'buildings', label: 'Buildings', get: r => [...r.stats.buildings].join(', '), cls: 'clip' },
      { key: 'first', label: 'First registered', get: r => r.stats.first, fmt: fd, date: true, def: false },
      { key: 'last', label: 'Latest', get: r => r.stats.last, fmt: fd, date: true },
      { key: 'next', label: 'Next expiry', get: r => r.stats.nextEnd, fmt: fd, date: true }
    ],
    facets: [
      { key: 'group', label: 'Client type', get: r => r.group },
      { key: 'category', label: 'Category', get: r => r.type },
      { key: 'cur', label: 'Relationship', get: r => r.stats.current ? 'Current tenant' : 'Past only' },
      { key: 'building', label: 'Building', get: r => [...r.stats.buildings], search: true }
    ],
    spec: () => ({
      haystack: r => r._hay,
      fields: {
        name: { type: 'text', get: r => r.name, aliases: ['client', 'company'] }, type: { type: 'text', get: r => [r.type, r.group], aliases: ['category'] },
        building: { type: 'text', get: r => [...r.stats.buildings] }, agreements: { type: 'num', get: r => r.stats.agr, aliases: ['agr'] }, units: { type: 'num', get: r => r.stats.unitCount },
        current: { type: 'num', get: r => r.stats.current || 0 }, rent: { type: 'num', get: r => r.stats.activeRent }, first: { type: 'date', get: r => r.stats.first }, last: { type: 'date', get: r => r.stats.last }, next: { type: 'date', get: r => r.stats.nextEnd }
      },
      flags: { current: { label: 'current tenant', test: r => r.stats.current > 0 }, past: { label: 'past only', test: r => !r.stats.current }, corporate: { label: 'corporate', test: r => r.group === 'Corporate' }, individual: { label: 'individual', test: r => r.group === 'Individual' }, entity: { label: 'entity / institution', test: r => r.group === 'Entity / Institution' }, multi: { label: 'more than one flat', test: r => r.stats.unitCount > 1 } }
    }),
    quick: [['Current corporate', 'is:corporate is:current'], ['3+ flats', 'units>=3'], ['Expiring in 90 days', 'next<=+90d']],
    mix: rows => html`<span>${num(rows.filter(r => r.stats.current).length)} current</span><span>${inrShort(rows.reduce((s, r) => s + (r.stats.activeRent || 0), 0))} / month</span>`
  },
  buildings: {
    title: 'Buildings', noun: ['building', 'buildings'], rows: () => S.model.buildingList,
    open: r => openRec('building', r.id),
    defaultSort: [{ key: 'current', dir: -1 }, { key: 'name', dir: 1 }],
    columns: [
      { key: 'name', label: 'Building', get: r => r.name, cls: 'b' },
      { key: 'code', label: 'Code', get: r => r.code },
      { key: 'units', label: 'Flats in sheet', get: r => r.stats.units, r: true },
      { key: 'rental', label: 'Rental', get: r => r.stats.rental, r: true, def: false },
      { key: 'vacant', label: 'Vacant', get: r => r.stats.vacant, r: true },
      { key: 'mix', label: 'Sheet mix', get: r => r.stats.units, html: r => r.stats.units ? minibar([[r.stats.rental, 'var(--rental)'], [r.stats.vacant, 'var(--vacant)'], [r.stats.self, 'var(--self)'], [r.stats.unknown, 'var(--crit)']]) : '', noexp: true },
      { key: 'agr', label: 'Agreements', get: r => r.stats.agr, r: true },
      { key: 'regunits', label: 'Units on record', get: r => r.stats.regUnits.size, r: true },
      { key: 'current', label: 'Current tenancies', get: r => r.stats.current || 0, r: true },
      { key: 'rent', label: 'Current rent / month', get: r => r.stats.activeRent || null, r: true, fmt: inr },
      { key: 'median', label: 'Median flat rent', get: r => r.stats.medianRent, r: true, fmt: inr },
      { key: 'exp', label: 'Ending ≤ 90 d', get: r => r.stats.expiring90 || 0, r: true },
      { key: 'corp', label: 'Corporate share', get: r => r.stats.current ? r.stats.corporate / r.stats.current : null, r: true, fmt: v => v == null ? '' : Math.round(v * 100) + '%' }
    ],
    facets: [
      { key: 'inv', label: 'In the flats sheet', get: r => r.units.length ? 'Yes' : 'No' },
      { key: 'master', label: 'In building master list', get: r => r.inMaster ? 'Yes' : 'No' },
      { key: 'code', label: 'Has a building code', get: r => r.code ? 'Yes' : 'No' }
    ],
    spec: () => ({
      haystack: r => r._hay,
      fields: { name: { type: 'text', get: r => r.name, aliases: ['building'] }, code: { type: 'enum', mode: 'equals', get: r => r.code }, units: { type: 'num', get: r => r.stats.units }, vacant: { type: 'num', get: r => r.stats.vacant }, current: { type: 'num', get: r => r.stats.current || 0 }, rent: { type: 'num', get: r => r.stats.activeRent }, agreements: { type: 'num', get: r => r.stats.agr } },
      flags: { inventory: { label: 'in the flats sheet', test: r => r.units.length > 0 }, vacant: { label: 'has vacant flats', test: r => r.stats.vacant > 0 }, master: { label: 'in master list', test: r => r.inMaster } }
    }),
    quick: [['With vacant flats', 'is:vacant'], ['10+ current tenancies', 'current>=10']],
    mix: rows => html`<span>${num(rows.reduce((s, r) => s + (r.stats.current || 0), 0))} current tenancies</span><span>${inrShort(rows.reduce((s, r) => s + (r.stats.activeRent || 0), 0))} / month</span>`
  }
};
function minibar(parts) { const t = parts.reduce((s, p) => s + p[0], 0) || 1; return html`<span class="minibar">${parts.filter(p => p[0]).map(p => html`<i style="width:${(100 * p[0] / t).toFixed(1)}%;background:${p[1]}"></i>`)}</span>`; }

/* ---------- availability panel (flats) ---------- */
function availTest(x) {
  const a = S.asOf;
  switch (x.mode) {
    case 'now': return r => r.status === 'Vacant';
    case 'bydate': { const d = U.isoToDN(x.date); if (d == null) return null; return r => (x.vac && r.status === 'Vacant') || (r.status === 'Rental' && r.end != null && r.end + 1 <= d); }
    case 'endmonth': { const m = /^(\d{4})-(\d{2})$/.exec(x.month || ''); if (!m) return null; const f = U.dnFromYMD(+m[1], +m[2], 1), t = U.monthEnd(f); return r => r.status === 'Rental' && r.end != null && r.end >= f && r.end <= t; }
    case 'nextdays': return r => r.status === 'Rental' && r.end != null && r.end >= a && r.end <= a + (+x.days || 60);
    case 'lapsed': return r => r.lapsed;
    case 'custom': { const f = U.isoToDN(x.from), t = U.isoToDN(x.to); if (f == null && t == null) return null; return r => r.status === 'Rental' && r.end != null && (f == null || r.end >= f) && (t == null || r.end <= t); }
    default: return null;
  }
}
function availHTML(x) {
  const opt = (v, l) => html`<option value="${v}" ${x.mode === v ? raw('selected') : ''}>${l}</option>`;
  const q = [[1, '1 month'], [2, '2 months'], [3, '3 months'], [6, '6 months']];
  return html`<div class="sec"><div class="sec-head"><h3>Availability &amp; tenancy</h3></div>
    <select data-x="mode" aria-label="Availability">${opt('any', 'Any')}${opt('now', 'Vacant now')}${opt('bydate', 'Free for move-in by a date')}${opt('endmonth', 'Tenancy ending in a month')}${opt('nextdays', 'Tenancy ending in the next N days')}${opt('lapsed', 'Lapsed: ended, still Rental')}${opt('custom', 'Tenancy end date between…')}</select>
    ${x.mode === 'bydate' ? html`<label class="l">Free for move-in on or before</label><input type="date" data-x="date" value="${x.date}"><div class="chip-btns">${q.map(([m, l]) => html`<button class="btn" data-xq="${m}">${l}</button>`)}</div><label class="inline-check"><input type="checkbox" data-x="vac" ${x.vac ? raw('checked') : ''}>Include vacant flats</label><div class="hint">A tenancy ending 31-Mar is free from 01-Apr.</div>` : ''}
    ${x.mode === 'endmonth' ? html`<label class="l">Tenancy ends during</label><input type="month" data-x="month" value="${x.month}">` : ''}
    ${x.mode === 'nextdays' ? html`<label class="l">Ends within the next</label><select data-x="days">${[30, 60, 90, 120, 180, 365].map(d => html`<option value="${d}" ${+x.days === d ? raw('selected') : ''}>${d} days</option>`)}</select>` : ''}
    ${x.mode === 'custom' ? html`<div class="field-row"><div><label class="l">From</label><input type="date" data-x="from" value="${x.from}"></div><div><label class="l">To</label><input type="date" data-x="to" value="${x.to}"></div></div>` : ''}
  </div>`;
}

/* ---------- generic list engine ---------- */
function listState(id) {
  if (!S.lists[id]) {
    const L = LISTS[id];
    const saved = store.get('cols.' + id, null);
    S.lists[id] = { q: '', facets: {}, sort: L.defaultSort.slice(), page: 1, cols: new Set(saved || L.columns.filter(c => c.def !== false).map(c => c.key)), view: 'table', extra: L.extraInit ? L.extraInit() : null, ffilter: {} };
  }
  return S.lists[id];
}
function cmpVals(a, b) {
  const an = a === null || a === undefined || a === '', bn = b === null || b === undefined || b === '';
  if (an || bn) return an && bn ? 0 : an ? 1 : -1;
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return String(a).localeCompare(String(b), 'en', { numeric: true, sensitivity: 'base' });
}
function computeList(id) {
  const L = LISTS[id], st = listState(id), all = L.rows();
  const cq = Q.compile(st.q, L._spec || (L._spec = L.spec()), S.asOf);
  const ex = L.extraTest ? L.extraTest(st.extra) : null;
  const base = all.filter(r => (!cq.test || cq.test(r)) && (!ex || ex(r)));
  const ft = {};
  for (const f of L.facets) { const sel = st.facets[f.key]; if (sel && sel.size) ft[f.key] = r => { const v = f.get(r); return Array.isArray(v) ? v.some(x => sel.has(x)) : sel.has(blank(v)); }; }
  const pass = (r, skip) => { for (const k in ft) if (k !== skip && !ft[k](r)) return false; return true; };
  const rows = base.filter(r => pass(r));
  const counts = {};
  for (const f of L.facets) {
    const c = new Map();
    for (const r of all) { const v = f.get(r); for (const x of Array.isArray(v) ? v : [blank(v)]) if (!c.has(x)) c.set(x, 0); }
    for (const r of base) if (pass(r, f.key)) { const v = f.get(r); for (const x of Array.isArray(v) ? v : [blank(v)]) c.set(x, (c.get(x) || 0) + 1); }
    counts[f.key] = c;
  }
  const cols = L.columns;
  const keys = st.sort.map(s => ({ c: cols.find(c => c.key === s.key), dir: s.dir })).filter(k => k.c);
  rows.sort((x, y) => { for (const k of keys) { const g = k.c.sv || k.c.get; const d = cmpVals(g(x), g(y)); if (d) { const bothPresent = g(x) != null && g(x) !== '' && g(y) != null && g(y) !== ''; return bothPresent ? d * k.dir : d; } } return 0; });
  return { rows, counts, cq, total: all.length, filtered: !!(cq.test || ex || Object.keys(ft).length) };
}
function renderList(id) {
  const view = $('#view'), L = LISTS[id], st = listState(id);
  if (!view.querySelector('.lv[data-list="' + id + '"]')) {
    setHTML(view, html`<section class="view lv" data-list="${id}">
      <aside class="side" aria-label="Filters"><div class="sec-head"><h3>Filters</h3><span><button class="link" data-act="clear">Clear all</button> <button class="link only-narrow" data-act="side-close">Close</button></span></div>
        <div class="sec" style="padding-top:4px"><div class="sec-head"><h3>Saved searches</h3></div><div style="display:flex;gap:6px"><select data-act="saved" style="flex:1" aria-label="Saved searches"></select><button class="btn sm" data-act="save">Save</button></div></div>
        <div class="side-extra"></div><div class="side-facets"></div></aside>
      <div class="lmain">
        <div class="querybar"><div class="q-input">${ico('search')}<input type="search" class="qbox" autocomplete="off" spellcheck="false" aria-label="Search" placeholder="${{ flats: 'Search anything, or combine: building:sunrise bhk:2 status:rental end<=+60d', agreements: 'Search, or: client:infosys is:current end<=+90d rent>=1L', clients: 'Search clients, or: is:corporate units>=3', buildings: 'Search buildings' }[id]}"></div>
          <div class="q-interp"></div><div class="quick"><span class="lead">Quick:</span>${L.quick.map(([l, q]) => html`<button class="pill" data-act="quick" data-q="${q}">${l}</button>`)}</div></div>
        <div class="activebar"></div>
        <div class="resultbar"><span class="count num"></span><span class="mix"></span><div class="rb-right">
          <button class="btn sm only-narrow" data-act="side-open">${ico('filter')}Filters</button>
          ${L.hasStack ? html`<div class="seg" role="group" aria-label="View"><button data-act="view" data-v="table">Table</button><button data-act="view" data-v="stack" title="Every flat as a tile, by building and wing">Stack map</button></div>` : ''}
          <button class="btn sm" data-act="cols">Columns</button><button class="btn sm" data-act="xlsx" title="Save the rows now showing as an Excel file">${ico('download')}Excel</button><button class="btn sm" data-act="csv">CSV</button><button class="btn sm" data-act="print">${ico('print')}Print</button></div></div>
        <div class="tablewrap"></div><div class="stackwrap" hidden></div><div class="pager"></div>
      </div></section>`);
    $('.qbox', view).value = st.q;
    renderSaved(id);
  }
  updateList(id);
}
let lastComputed = {};
function updateList(id) {
  const root = $('.lv[data-list="' + id + '"]'); if (!root) return;
  const L = LISTS[id], st = listState(id), res = computeList(id); lastComputed[id] = res;
  // interpretation chips
  setHTML($('.q-interp', root), html`${res.cq.chips.map(c => html`<span class="qchip ${c.kind}">${c.text}</span>`)}`);
  // extra + facets
  if (L.extraHTML) setHTML($('.side-extra', root), L.extraHTML(st.extra));
  setHTML($('.side-facets', root), html`${L.facets.map(f => {
    const c = res.counts[f.key], sel = st.facets[f.key] || new Set();
    let entries = [...c.entries()];
    entries.sort(f.order ? ((a, b) => f.order(a[0], b[0])) : ((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]), 'en', { numeric: true })));
    const flt = (st.ffilter[f.key] || '').toLowerCase();
    if (flt) entries = entries.filter(([v]) => String(v).toLowerCase().includes(flt));
    if (entries.length <= 1 && !sel.size && !flt) return '';
    return html`<div class="sec"><div class="sec-head"><h3>${f.label}</h3>${sel.size ? html`<button class="link" data-act="fclear" data-f="${f.key}">Clear</button>` : ''}</div>
      ${f.search && c.size > 8 ? html`<input type="search" class="facet-filter" data-ff="${f.key}" placeholder="Filter ${f.label.toLowerCase()}…" value="${st.ffilter[f.key] || ''}">` : ''}
      <div class="facet-list">${entries.slice(0, 300).map(([v, n]) => html`<label class="facet-row ${n ? '' : 'zero'}"><input type="checkbox" data-f="${f.key}" data-v="${v}" ${sel.has(v) ? raw('checked') : ''}><span class="lbl" title="${v}">${v}</span><span class="cnt">${num(n)}</span></label>`)}</div></div>`;
  })}`);
  // active chips
  const chips = [];
  for (const f of L.facets) { const sel = st.facets[f.key]; if (sel) for (const v of sel) chips.push(html`<span class="fchip">${f.label}: ${v}<button data-act="frm" data-f="${f.key}" data-v="${v}" aria-label="Remove">×</button></span>`); }
  if (st.extra && st.extra.mode && st.extra.mode !== 'any') chips.push(html`<span class="fchip">Availability: ${$('select[data-x=mode] option:checked', root) ? $('select[data-x=mode] option:checked', root).textContent : st.extra.mode}<button data-act="xclear" aria-label="Remove">×</button></span>`);
  setHTML($('.activebar', root), html`${chips}`); $('.activebar', root).hidden = !chips.length;
  // result bar
  setHTML($('.count', root), html`${num(res.rows.length)} ${res.rows.length === 1 ? L.noun[0] : L.noun[1]}${res.filtered ? html` <span class="faint" style="font-weight:400">of ${num(res.total)}</span>` : ''}`);
  setHTML($('.mix', root), L.mix(res.rows));
  $$('[data-act=view]', root).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === st.view)));
  // body
  const showStack = L.hasStack && st.view === 'stack';
  $('.tablewrap', root).hidden = showStack; $('.stackwrap', root).hidden = !showStack; $('.pager', root).hidden = showStack;
  if (showStack) { renderStack(root, res); return; }
  const ps = settings.pageSize || 100, pages = Math.max(1, Math.ceil(res.rows.length / ps));
  if (st.page > pages) st.page = pages;
  const slice = res.rows.slice((st.page - 1) * ps, st.page * ps);
  const cols = L.columns.filter(c => st.cols.has(c.key) || c.key === 'flag');
  const sortIdx = k => st.sort.findIndex(s => s.key === k);
  if (!res.rows.length) setHTML($('.tablewrap', root), html`<div class="empty"><b>Nothing matches</b>${res.filtered ? html`Try removing a filter. <button class="link" data-act="clear">Clear all filters</button>` : 'No rows in the loaded files.'}</div>`);
  else setHTML($('.tablewrap', root), html`<table class="grid"><thead><tr>${cols.map(c => { const i = sortIdx(c.key); return html`<th class="${c.r ? 'r' : ''}" ${c.w ? raw('style="width:' + c.w + 'px"') : ''} aria-sort="${i === 0 ? (st.sort[0].dir > 0 ? 'ascending' : 'descending') : 'none'}">${c.label ? html`<button data-act="sort" data-k="${c.key}" title="Click to sort. Shift+click to add a second sort.">${c.label}${i >= 0 ? html`<span class="sorted">${st.sort[i].dir > 0 ? '▲' : '▼'}</span>${st.sort.length > 1 ? html`<span class="prio">${i + 1}</span>` : ''}` : ''}</button>` : ''}</th>`; })}</tr></thead>
    <tbody>${slice.map(r => html`<tr data-id="${r.id}" tabindex="0">${cols.map(c => { let v; if (c.html) v = c.html(r); else { const g = c.get(r); v = c.fmt ? c.fmt(g) : g; } return html`<td class="${c.r ? 'r num' : ''} ${c.cls || ''}">${v}</td>`; })}</tr>`)}</tbody></table>`);
  setHTML($('.pager', root), html`<span>Rows ${num((st.page - 1) * ps + (slice.length ? 1 : 0))}–${num((st.page - 1) * ps + slice.length)} of ${num(res.rows.length)}</span><span class="sp"></span>
    <label>Per page <select data-act="psize">${[50, 100, 250, 500, 1000].map(n => html`<option ${n === ps ? raw('selected') : ''}>${n}</option>`)}</select></label>
    <button class="btn sm" data-act="page" data-p="${st.page - 1}" ${st.page <= 1 ? raw('disabled') : ''}>‹ Prev</button><span>Page ${st.page} / ${pages}</span><button class="btn sm" data-act="page" data-p="${st.page + 1}" ${st.page >= pages ? raw('disabled') : ''}>Next ›</button>`);
}
function renderStack(root, res) {
  const match = new Set(res.rows.map(r => r.id));
  const all = S.model.units, byB = new Map();
  for (const u of all) { const k = u.bname || '(no building)'; if (!byB.has(k)) byB.set(k, new Map()); const w = byB.get(k); const wk = u.wing || '—'; if (!w.has(wk)) w.set(wk, []); w.get(wk).push(u); }
  const blds = [...byB.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  setHTML($('.stackwrap', root), html`<div class="legend"><span class="k"><span class="sw" style="background:var(--rental)"></span>Rental</span><span class="k"><span class="sw" style="border:2px dashed var(--vacant)"></span>Vacant</span><span class="k"><span class="sw" style="background:var(--self)"></span>Self-occupied</span><span class="k"><span class="sw" style="border:2px solid var(--crit)"></span>Unknown</span><span class="k">Dot: ends ≤30 d (orange), ≤90 d (yellow), lapsed (red)</span>${res.filtered ? html`<span class="k faint">Faded tiles don’t match the filters.</span>` : ''}</div>
    ${blds.map(([bn, wings]) => { const units = [...wings.values()].flat(); const hit = units.filter(u => match.has(u.id)).length; if (res.filtered && !hit) return ''; return html`<div class="sbld"><header><b>${bn}</b><span>${num(units.length)} flats${res.filtered ? ' · ' + num(hit) + ' match' : ''}</span></header>
      ${[...wings.entries()].sort((a, b) => a[0].localeCompare(b[0], 'en', { numeric: true })).map(([w, us]) => html`<div class="swing"><div class="swl">${w === '—' ? '' : wingLabel(w)}</div><div class="tiles">${us.slice().sort((a, b) => cmpVals(a.flat, b.flat)).map(u => html`<span class="tile ${u.status} ${res.filtered && !match.has(u.id) ? 'dim' : ''}" data-open-unit="${u.id}" tabindex="0" data-tip="${(u.wing ? u.wing + '-' : '') + u.flat + ' · ' + (u.bhk || '') + ' · ' + u.status + (u.tenant ? '\n' + u.tenant : '') + (u.end != null && u.status === 'Rental' ? '\nEnds ' + fd(u.end) : '') + (u.rent ? '\n' + inr(u.rent) : '')}">${u.flat || '?'}${u.urg && ['lapsed', 'd30', 'd60', 'd90'].includes(u.urg) ? html`<i class="u ${u.urg}"></i>` : ''}</span>`)}</div></div>`)}</div>`; })}`);
}
function renderSaved(id) {
  const sel = $('.lv[data-list="' + id + '"] select[data-act=saved]'); if (!sel) return;
  const saved = store.get('saved.' + id, []);
  setHTML(sel, html`<option value="">${saved.length ? 'Choose…' : 'None saved yet'}</option>${saved.map((s, i) => html`<option value="${i}">${s.name}</option>`)}${saved.length ? html`<option value="__del">Delete a saved search…</option>` : ''}`);
}
function snapshotList(id) { const st = listState(id); const f = {}; for (const k in st.facets) f[k] = [...st.facets[k]]; return { q: st.q, facets: f, extra: st.extra ? Object.assign({}, st.extra) : null, sort: st.sort }; }
function applySnapshot(id, snap) { const st = listState(id); st.q = snap.q || ''; st.facets = {}; for (const k in snap.facets || {}) st.facets[k] = new Set(snap.facets[k]); if (snap.extra && st.extra) st.extra = Object.assign({}, st.extra, snap.extra); if (snap.sort) st.sort = snap.sort; st.page = 1; const qb = $('.lv[data-list="' + id + '"] .qbox'); if (qb) qb.value = st.q; }
/* Navigate to a list with a prepared filter. */
function goList(id, q, facets, extra) {
  const st = listState(id);
  st.q = q || ''; st.facets = {}; for (const k in facets || {}) st.facets[k] = new Set(facets[k]); if (st.extra) st.extra = Object.assign(LISTS[id].extraInit(), extra || {}); st.page = 1; st.view = 'table';
  showTab(id);
  const qb = $('.qbox'); if (qb) qb.value = st.q;
}

/* ---------- export ---------- */
function exportList(id, fmt) {
  const L = LISTS[id], st = listState(id), res = lastComputed[id] || computeList(id);
  const cols = L.columns.filter(c => (st.cols.has(c.key)) && !c.noexp);
  const head = cols.map(c => c.label);
  const val = (c, r) => { const v = c.get(r); if (v === null || v === undefined) return null; if (c.date && typeof v === 'number') return fmt === 'csv' ? U.isoDN(v) : { date: U.dnToSerial(v) }; if (typeof v === 'number') return v; return String(v); };
  const rows = res.rows.map(r => cols.map(c => val(c, r)));
  const stamp = U.isoDN(U.todayDN());
  const base = (S.hosted && S.hosted.manifest.title ? S.hosted.manifest.title : 'Property') + ' - ' + L.title + ' ' + stamp;
  if (fmt === 'csv') {
    const cell = v => { if (v === null || v === undefined) return ''; let s = String(v); if (/^[=+\-@\t\r]/.test(s) && typeof v !== 'number') s = "'" + s; return /[",\n\r;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const text = '\uFEFF' + [head, ...rows].map(r => r.map(cell).join(',')).join('\r\n');
    download(new Blob([text], { type: 'text/csv;charset=utf-8' }), base + '.csv');
  } else {
    const filt = res.cq.chips.map(c => c.text).join('  ·  ');
    const sheets = [{ name: L.title, rows: [head, ...rows] }, { name: 'About this export', header: false, rows: [['Exported', new Date().toLocaleString('en-IN')], ['As of date', fd(S.asOf)], ['Search', st.q || '(none)'], ['Interpreted as', filt || '(none)'], ['Filters', Object.entries(st.facets).filter(([, s]) => s.size).map(([k, s]) => k + ': ' + [...s].join(', ')).join(' | ') || '(none)'], ['Rows', res.rows.length], ['Source files', S.sources.filter(s => s.status === 'ok').map(s => s.name).join(', ')]] }];
    download(new Blob([XL.write(sheets, { title: base })], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), base + '.xlsx');
  }
  toast('Saved ' + plural(res.rows.length, 'row'));
}
function download(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name.replace(/[\\/:*?"<>|]+/g, ' '); document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }
function openColumns(id) {
  const L = LISTS[id], st = listState(id);
  openModal({
    title: 'Columns', body: html`<div class="colchooser">${L.columns.filter(c => c.label).map(c => html`<label><input type="checkbox" data-col="${c.key}" ${st.cols.has(c.key) ? raw('checked') : ''}>${c.label}</label>`)}</div><p class="hint">Exports include the same columns.</p>`,
    buttons: [{ label: 'Reset', onClick: (c) => { st.cols = new Set(L.columns.filter(x => x.def !== false).map(x => x.key)); store.del('cols.' + id); c(); updateList(id); } }, { label: 'Done', primary: true, close: true }],
    onOpen: el => el.addEventListener('change', e => { const k = e.target.dataset.col; if (!k) return; if (e.target.checked) st.cols.add(k); else st.cols.delete(k); store.set('cols.' + id, [...st.cols]); updateList(id); })
  });
}
