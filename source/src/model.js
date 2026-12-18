/* Data model: turns workbook sheets into flats (inventory), agreements (registry), buildings,
 * clients and data-quality issues. Pure functions, no DOM. Dates are integer day numbers. */
(function (root) {
  'use strict';
  const PIM = root.PIM || (root.PIM = {});

  /* ================= Dates (integer day numbers since 1970-01-01, timezone free) ================= */
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const MONMAP = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12, january: 1, february: 2, march: 3, april: 4, june: 6, july: 7, august: 8, september: 9, october: 10, november: 11, december: 12 };
  function validYMD(y, m, d) { if (!(y >= 1900 && y <= 2200 && m >= 1 && m <= 12 && d >= 1)) return false; return d <= new Date(Date.UTC(y, m, 0)).getUTCDate(); }
  function dnFromYMD(y, m, d) { return Math.round(Date.UTC(y, m - 1, d) / 86400000); }
  function ymd(dn) { const t = new Date(dn * 86400000); return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() }; }
  function todayDN() { const t = new Date(); return dnFromYMD(t.getFullYear(), t.getMonth() + 1, t.getDate()); }
  function isoDN(dn) { if (dn == null) return ''; const a = ymd(dn); return a.y + '-' + String(a.m).padStart(2, '0') + '-' + String(a.d).padStart(2, '0'); }
  function isoToDN(s) { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); return m && validYMD(+m[1], +m[2], +m[3]) ? dnFromYMD(+m[1], +m[2], +m[3]) : null; }
  function fmtDate(dn) { if (dn == null) return ''; const a = ymd(dn); return String(a.d).padStart(2, '0') + '-' + MON[a.m - 1] + '-' + a.y; }
  function fmtMonth(y, m) { return MON[m - 1] + ' ' + y; }
  function addMonths(dn, k) { const a = ymd(dn); let m = a.m - 1 + k, y = a.y + Math.floor(m / 12); m = ((m % 12) + 12) % 12; const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate(); return dnFromYMD(y, m + 1, Math.min(a.d, last)); }
  function monthStart(dn) { const a = ymd(dn); return dnFromYMD(a.y, a.m, 1); }
  function monthEndSafe(dn) { const a = ymd(dn); return a.m === 12 ? dnFromYMD(a.y + 1, 1, 1) - 1 : dnFromYMD(a.y, a.m + 1, 1) - 1; }
  function serialToDN(v, date1904) { if (!Number.isFinite(v)) return null; let s = Math.floor(v + 1e-9); if (date1904) s += 1462; if (!date1904 && s < 61) s += 1; const dn = s - 25569; return dn > -25000 && dn < 100000 ? dn : null; }
  function dnToSerial(dn) { return dn + 25569; }
  function monthsBetween(a, b) { const A = ymd(a), B = ymd(b + 1); return (B.y - A.y) * 12 + (B.m - A.m) + (B.d - A.d) / 30; }
  /* Text date -> { dn, ambiguous } ; Indian convention DD/MM/YYYY */
  function parseDateText(raw) {
    const s = String(raw).trim().replace(/\s+/g, ' ').replace(/(\d)(st|nd|rd|th)\b/gi, '$1');
    if (!s) return null;
    let m, y, mo, d;
    if ((m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[ T].*)?$/.exec(s))) { y = +m[1]; mo = +m[2]; d = +m[3]; }
    else if ((m = /^(\d{1,2})[-/. ](\d{1,2})[-/. ](\d{2}|\d{4})$/.exec(s))) { d = +m[1]; mo = +m[2]; y = +m[3]; }
    else if ((m = /^(\d{1,2})[-/. ]?([A-Za-z]{3,9})[-/., ]+(\d{2}|\d{4})$/.exec(s))) { d = +m[1]; mo = MONMAP[m[2].toLowerCase()]; y = +m[3]; }
    else if ((m = /^([A-Za-z]{3,9})[-/. ](\d{1,2}),?[-/. ](\d{2}|\d{4})$/.exec(s))) { mo = MONMAP[m[1].toLowerCase()]; d = +m[2]; y = +m[3]; }
    else return null;
    if (y < 100) y += y < 70 ? 2000 : 1900;
    if (!mo || !validYMD(y, mo, d)) return null;
    return dnFromYMD(y, mo, d);
  }

  /* ================= Value helpers ================= */
  const DASHES = /^[\s\-–—_.]*$|^(n\/?a|nil|none|null|not stated|unknown|na)$/i;
  function clean(s) { return s == null ? '' : String(s).replace(/[\u00A0\u2007\u202F]/g, ' ').replace(/[\u200B-\u200D\uFEFF]/g, '').replace(/\s+/g, ' ').trim(); }
  function isBlankish(s) { return s === '' || DASHES.test(s); }
  /* {"Rath Mrs Sonali",GovindarajanRamachandran} -> Rath Mrs Sonali; GovindarajanRamachandran */
  function cleanList(s) {
    s = clean(s);
    const m = /^\{(.*)\}$/.exec(s);
    if (!m) return s;
    const items = []; const re = /"((?:[^"\\]|\\.)*)"|([^,]+)/g; let x;
    while ((x = re.exec(m[1]))) { const v = clean((x[1] !== undefined ? x[1].replace(/\\(.)/g, '$1') : x[2])).replace(/[-–\s]+$/, ''); if (v) items.push(v); }
    return items.join('; ');
  }
  function cellText(c) {
    if (!c) return '';
    if (c.t === 's') return clean(c.v);
    if (c.t === 'n') return c.date ? '' : (Number.isInteger(c.v) ? String(c.v) : String(+c.v.toFixed(10)));
    if (c.t === 'b') return c.v ? 'TRUE' : 'FALSE';
    return '';
  }
  /* Number from cell. flags collects data-quality notes. */
  function parseNumberText(t) {
    let s = String(t).toLowerCase().replace(/₹|rs\.?|inr|\/-|per month|p\.?m\.?|sq\.? ?ft\.?|sqft|sft/g, '').replace(/,/g, '').trim();
    if (!s) return null;
    const m = /^(-?\d+(?:\.\d+)?)\s*(k|thousand|l|lac|lacs|lakh|lakhs|cr|crore|crores)?$/.exec(s);
    if (!m) return null;
    let v = parseFloat(m[1]); const u = m[2];
    if (u) v *= u[0] === 'k' || u[0] === 't' ? 1e3 : u[0] === 'l' ? 1e5 : 1e7;
    return v;
  }
  function readNum(c, flags) {
    if (!c || c.t === 'z') return null;
    if (c.t === 'n') return c.v;
    if (c.t === 's') { const s = clean(c.v); if (isBlankish(s)) return null; const v = parseNumberText(s); if (v === null) { flags && flags.push('badnum'); return null; } flags && flags.push('textnum'); return v; }
    if (c.t === 'e') { flags && flags.push('excelerr'); }
    return null;
  }
  function readDate(c, date1904, flags) {
    if (!c || c.t === 'z') return null;
    if (c.t === 'n') { const dn = serialToDN(c.v, date1904); if (dn === null || !c.date && (c.v < 20000 || c.v > 80000)) { flags && flags.push('baddate'); return null; } if (!c.date) flags && flags.push('numdate'); return dn; }
    if (c.t === 'd') { const dn = isoToDN(String(c.v).slice(0, 10)); if (dn === null) flags && flags.push('baddate'); return dn; }
    if (c.t === 's') { const s = clean(c.v); if (isBlankish(s)) return null; const dn = parseDateText(s); flags && flags.push(dn === null ? 'baddate' : 'textdate'); return dn; }
    if (c.t === 'e') flags && flags.push('excelerr');
    return null;
  }
  function phoneParts(raw) {
    const s = clean(raw); if (!s) return [];
    return s.split(/\s*(?:\/|,|;|\||\bor\b|&)\s*/i).map(p => {
      const digits = p.replace(/\D/g, '');
      let core = digits;
      if (core.length === 12 && core.startsWith('91')) core = core.slice(2); else if (core.length === 11 && core.startsWith('0')) core = core.slice(1);
      return { raw: p.trim(), digits: core, valid: /^[6-9]\d{9}$/.test(core) || /^\d{10,11}$/.test(core) && !/^[6-9]/.test(core) && core.length >= 10, mobile: /^[6-9]\d{9}$/.test(core) };
    }).filter(p => p.raw);
  }
  function normStatus(s) {
    const k = clean(s).toLowerCase().replace(/[^a-z]/g, '');
    if (!k) return { v: 'Unknown', raw: '' };
    if (/^(rental|rented|rent|let|leased|tenanted|occupiedbytenant|onrent|lease|leaveandlicense|ll)$/.test(k)) return { v: 'Rental', exact: k === 'rental' };
    if (/^(vacant|empty|available|free|unoccupied|tolet)$/.test(k)) return { v: 'Vacant', exact: k === 'vacant' };
    if (/^(selfoccupied|self|owneroccupied|occupiedbyowner|owner|selfuse|so)$/.test(k)) return { v: 'Self-Occupied', exact: k === 'selfoccupied' };
    return { v: 'Unknown', raw: clean(s) };
  }
  function normBhk(raw) {
    const s = clean(raw).toLowerCase(); if (!s) return { label: '', n: null };
    if (/studio/.test(s)) return { label: 'Studio', n: 0.5 };
    if (/pent/.test(s)) return { label: 'Penthouse', n: 9 };
    let m = /(\d+(?:\.\d)?)\s*-?\s*rk/.exec(s); if (m) return { label: m[1] + ' RK', n: +m[1] * 0.75 };
    m = /(\d+(?:\.\d)?)\s*-?\s*(?:bhk|bed|br|b\.h\.k)/.exec(s) || /^(\d+(?:\.\d)?)$/.exec(s);
    if (m) return { label: m[1] + ' BHK', n: +m[1] };
    return { label: clean(raw), n: null, odd: true };
  }
  function normWing(w) {
    let s = clean(w).toUpperCase();
    if (isBlankish(s)) return '';
    s = s.replace(/\bWING\b/g, '').replace(/[-–—]/g, ' ').trim();
    return s.replace(/\s+/g, ' ');
  }
  function normFlat(f, wing) {
    let s = clean(f).toUpperCase();
    if (isBlankish(s)) return '';
    s = s.replace(/^(FLAT|UNIT|OFFICE|SHOP|APARTMENT)\s*(NO\.?|NUMBER|#)?\s*[:.\-]?\s*/, '').replace(/\s+/g, '');
    if (wing && wing.length <= 2) { const re = new RegExp('^' + wing.replace(/[^A-Z0-9]/g, '') + '[-/]?(?=\\d)'); if (re.test(s)) s = s.replace(re, ''); }
    return s;
  }
  function floorFromFlat(flat) { const m = /^0*(\d{3,4})(?:\D|$)/.exec(flat || ''); if (!m) return null; const n = +m[1]; return Math.floor(n / 100); }
  function floorFromText(t) { const s = clean(t).toLowerCase(); if (!s || isBlankish(s)) return null; if (/ground|^g$|^gf$/.test(s)) return 0; const m = /(-?\d+)/.exec(s); return m ? +m[1] : null; }
  function normName(s) { return clean(s).toLowerCase().replace(/\b(co-?op(erative)?|chs|ltd|limited|housing|society|soc|bldg|building|tower|apartments?|the)\b\.?/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim(); }
  function normPerson(s) { return clean(s).toLowerCase().replace(/\b(mr|mrs|ms|miss|dr|shri|smt|m\/s)\b\.?/g, ' ').replace(/[^a-z0-9& ]+/g, ' ').replace(/\s+/g, ' ').trim(); }
  function splitFiles(raw) { return clean(raw).split(/\s*[;\n|]\s*/).map(s => s.replace(/^["']|["']$/g, '').trim()).filter(s => s && !isBlankish(s)); }
  function parseEscalation(t) {
    const s = clean(t); if (!s || isBlankish(s)) return [];
    return s.split(/\s*(?:→|->|>|;|\|)\s*/).map(p => parseNumberText(p)).filter(v => v !== null && v > 0);
  }
  /* Extract flat / floor / wing from a registry-style property description */
  function fromDescription(desc) {
    const s = clean(desc); const out = {};
    if (!s) return out;
    let m = /(?:Apartment\/Flat No|Flat No|Office No|Shop No|Unit No)\s*[:.-]\s*(?:Flat No[-.: ]*)?([A-Z]?-?\d{1,4}[A-Z]?(?:\s*[-/]\s*[A-Z])?)/i.exec(s);
    if (m) out.flat = m[1].replace(/\s+/g, '');
    m = /Floor No\s*[:.-]?\s*(\d{1,2}|ground)/i.exec(s); if (m) out.floor = /ground/i.test(m[1]) ? 0 : +m[1];
    m = /\b([A-H])[- ]?Wing\b/i.exec(s) || /\bWing[- ]?([A-H])\b/i.exec(s); if (m) out.wing = m[1].toUpperCase();
    m = /Building(?:'s)? Name\s*:\s*([^,]+)/i.exec(s); if (m) out.building = clean(m[1]).replace(/\b(chs|co-?op.*|ltd|building)\b.*$/i, '').trim();
    return out;
  }

  /* ================= Column mapping ================= */
  function hkey(h) { return clean(h).toLowerCase().replace(/₹|\binr\b|\brs\.?/g, '').replace(/[^a-z0-9]+/g, ''); }
  const INV_ALIASES = {
    building: ['buildingname', 'building', 'society', 'societyname', 'project', 'projectname', 'property', 'propertyname', 'bldg', 'bldgname', 'complex'],
    code: ['buildingcode', 'code', 'bldgcode', 'societycode'],
    wing: ['wingname', 'wing', 'tower', 'block', 'wingtower'],
    flat: ['flatnumber', 'flatno', 'flat', 'unitno', 'unitnumber', 'unit', 'apartmentno', 'flatunitno', 'officeno', 'shopno'],
    floor: ['floor', 'floorno', 'floornumber'],
    bhk: ['bhktype', 'bhk', 'configuration', 'config', 'type', 'flattype', 'unittype'],
    propType: ['propertytype', 'usetype'],
    area: ['areasqft', 'area', 'carpetarea', 'carpetareasqft', 'sqft', 'areasft', 'builtuparea', 'builtupareasqft', 'size'],
    owner: ['ownername', 'owner', 'owners', 'landlord', 'licensor', 'ownernamelicensor'],
    ownerPhone: ['ownercontactnumber', 'ownercontact', 'ownerphone', 'ownermobile', 'ownercontactno', 'ownermobileno', 'contactnumber', 'mobile', 'phone'],
    ownerEmail: ['owneremail', 'email'],
    status: ['currentstatus', 'status', 'occupancy', 'occupancystatus', 'flatstatus'],
    tenant: ['tenantname', 'tenant', 'licensee', 'currenttenant', 'tenantnames'],
    tenantPhone: ['tenantcontactnumber', 'tenantcontact', 'tenantphone', 'tenantmobile', 'tenantcontactno'],
    start: ['tenancystartdate', 'startdate', 'leasestart', 'agreementstart', 'agreementstartdate', 'tenancystart', 'rentaltenurestartdate', 'from'],
    end: ['tenancyenddate', 'enddate', 'leaseend', 'agreementend', 'agreementenddate', 'tenancyend', 'expirydate', 'expiry', 'rentaltenureenddate', 'to'],
    rent: ['monthlyrent', 'rent', 'monthlyrentinr', 'rentpermonth', 'askingrent', 'licensefee', 'monthlylicensefee'],
    deposit: ['securitydeposit', 'deposit', 'depositinr'],
    files: ['filename', 'filenames', 'file', 'agreementfile', 'document', 'documents', 'agreementfilename', 'documentfile'],
    description: ['propertydescription', 'description', 'address'],
    remarks: ['remarks', 'remark', 'notes', 'note', 'comments', 'comment']
  };
  const AGR_ALIASES = {
    srNo: ['srno', 'sr', 'sno', 'serialno'],
    tenant: ['corporateclienttenantlicensee', 'tenantentityinstitution', 'tenantnamesindividual', 'tenantnameindividual', 'client', 'clientname', 'tenant', 'licensee', 'tenantlicensee', 'corporateclient', 'tenantname'],
    category: ['entitycategory', 'tenantcategory', 'clientcategory', 'tenanttype', 'clienttype', 'category'],
    building: ['buildingname', 'building', 'society', 'project'],
    code: ['buildingcode', 'code'],
    wing: ['wingname', 'wing'],
    flat: ['flatunitno', 'flatno', 'flatnumber', 'unitno', 'unit', 'flat'],
    floor: ['floor', 'floorno'],
    propType: ['propertytype', 'unittype', 'type'],
    owner: ['ownernamelicensor', 'ownername', 'owner', 'licensor', 'landlord'],
    tenantRegistered: ['tenantnameasregistered', 'registeredtenantname'],
    signatories: ['authorizedsignatoriespoa', 'authorisedsignatories', 'signatories', 'poa'],
    rent: ['monthlyrent', 'rent', 'monthlylicensefee', 'licensefee', 'startingmonthlyrent'],
    deposit: ['securitydeposit', 'deposit'],
    escalation: ['rentescalationmonthperiodwise', 'rentescalation', 'escalation'],
    tenure: ['tenuremonths', 'tenure', 'periodmonths'],
    start: ['rentaltenurestartdate', 'startdate', 'tenancystartdate', 'licensestartdate', 'from'],
    end: ['rentaltenureenddate', 'enddate', 'tenancyenddate', 'licenseenddate', 'expirydate', 'to'],
    statusText: ['agreementstatus'],
    agrType: ['agreementtype', 'documenttype', 'deedtype'],
    docNo: ['documentno', 'documentnumber', 'docno', 'registrationno'],
    regDate: ['registrationdate', 'regdate', 'dateofregistration'],
    execDate: ['dateofexecution', 'executiondate'],
    sro: ['subregistraroffice', 'sro', 'subregistrar'],
    stampDuty: ['stampdutypaid', 'stampduty'],
    regFees: ['registrationfees', 'registrationfee'],
    description: ['propertydescription', 'description'],
    notes: ['datanotes'],
    regYear: ['registrationyear', 'year'],
    sroCode: ['srocode'],
    internalDoc: ['internaldocumentno'],
    micr: ['micrno'],
    bankType: ['banktype'],
    partyCode: ['partycode'],
    locality: ['area', 'locality', 'location', 'village'],
    consideration: ['considerationamount'],
    marketValue: ['marketvalue'],
    recStatus: ['status'],
    files: ['filename', 'file', 'agreementfile', 'document', 'documents'],
    remarks: ['remarks', 'remark', 'notes']
  };
  const MASTER_ALIASES = { building: ['buildingname', 'building', 'society'], code: ['buildingcode', 'code'] };
  function buildLookup(al) { const m = {}; for (const f in al) for (const k of al[f]) if (!(k in m)) m[k] = f; return m; }
  const LK = { inv: buildLookup(INV_ALIASES), agr: buildLookup(AGR_ALIASES), master: buildLookup(MASTER_ALIASES) };

  function mapHeader(row, kind) {
    const lk = LK[kind], map = {}, unknown = [], dup = [];
    (row || []).forEach((c, i) => {
      const t = cellText(c); if (!t) return;
      const k = hkey(t); let f = lk[k];
      if (!f && kind === 'agr' && /tenant|licensee|client/.test(k) && !/contact|phone|registered|signator/.test(k)) f = 'tenant';
      if (!f) { unknown.push({ col: i, label: t }); return; }
      if (map[f] !== undefined) { dup.push({ col: i, label: t, field: f }); return; }
      map[f] = i; map['_label_' + f] = t;
    });
    return { map, unknown, dup };
  }
  /* Find header row and classify the sheet */
  function classifySheet(sheet) {
    const rows = sheet.rows; let best = null;
    const nonEmpty = rows.reduce((n, r) => n + (r && r.some(c => c && (c.t !== 's' || clean(c.v))) ? 1 : 0), 0);
    for (let r = 0; r < Math.min(rows.length, 20); r++) {
      const row = rows[r]; if (!row) continue;
      const texts = row.map(cellText).filter(Boolean); if (texts.length < 2) continue;
      const joined = texts.map(hkey).join('|');
      if (/noofagreements|noofentities|activeagreementstoday|totalstartingmonthlyrent/.test(joined) && !/rentaltenurestartdate|tenancystartdate/.test(joined)) { best = { kind: 'summary', headerRow: r, score: 99 }; break; }
      const inv = mapHeader(row, 'inv'), agr = mapHeader(row, 'agr'), mas = mapHeader(row, 'master');
      const im = inv.map, am = agr.map;
      const invScore = (im.building !== undefined ? 2 : 0) + (im.flat !== undefined ? 2 : 0) + (im.status !== undefined ? 3 : 0) + (im.owner !== undefined ? 1 : 0) + (im.bhk !== undefined ? 1 : 0) + (im.rent !== undefined ? 1 : 0);
      const agrScore = (am.tenant !== undefined ? 3 : 0) + (am.start !== undefined || am.end !== undefined ? 2 : 0) + (am.docNo !== undefined || am.regDate !== undefined ? 2 : 0) + (am.building !== undefined || am.description !== undefined ? 1 : 0) + (am.rent !== undefined ? 1 : 0) - (am.statusText === undefined && im.status !== undefined ? 3 : 0);
      const regSignals = am.tenant !== undefined && (am.docNo !== undefined || am.regDate !== undefined || am.statusText !== undefined || am.agrType !== undefined);
      const invScoreAdj = regSignals ? invScore - 6 : invScore;
      const masScore = mas.map.building !== undefined && mas.map.code !== undefined && im.flat === undefined && am.tenant === undefined && texts.length <= 8 ? 4 : 0;
      const cands = [
        { kind: 'inventory', score: im.status !== undefined && (im.flat !== undefined || im.building !== undefined) ? invScoreAdj : 0, mapping: inv },
        { kind: 'agreements', score: am.tenant !== undefined && (am.start !== undefined || am.end !== undefined || am.regDate !== undefined) ? agrScore : 0, mapping: agr },
        { kind: 'buildings', score: masScore, mapping: mas }
      ].sort((a, b) => b.score - a.score);
      if (cands[0].score >= 4 && (!best || cands[0].score > best.score)) best = Object.assign({ headerRow: r }, cands[0]);
    }
    if (!best) return { kind: nonEmpty ? 'other' : 'empty', rows: nonEmpty };
    best.rows = nonEmpty;
    return best;
  }

  /* ================= Building registry ================= */
  function validCode(c) { return /^[A-Z][A-Z0-9]{1,5}$/.test(c); }

  /* ================= Build the model ================= */
  /* inputs: [{ fileId, fileName, wb: {sheets, date1904} }] ; opts: { asOf, docIndex (Set of lowercased names) | null } */
  function build(inputs, opts) {
    opts = opts || {};
    const asOf = opts.asOf != null ? opts.asOf : todayDN();
    const sheetsInfo = [], units = [], agreements = [], masters = [], issues = [];
    let uid = 0, aid = 0;

    for (const inp of inputs) {
      for (const sh of inp.wb.sheets) {
        const cls = sh.kind === 'worksheet' ? classifySheet(sh) : { kind: 'other', rows: 0 };
        const info = { fileId: inp.fileId, file: inp.fileName, sheet: sh.name, hidden: sh.state !== 'visible', kind: cls.kind, headerRow: cls.headerRow, records: 0, unknownCols: [], dupCols: [], mapping: null };
        sheetsInfo.push(info);
        if (!['inventory', 'agreements', 'buildings'].includes(cls.kind)) continue;
        const { map, unknown, dup } = cls.mapping; info.unknownCols = unknown.map(u => u.label); info.dupCols = dup.map(d => d.label); info.mapping = map;
        const hdr = sh.rows[cls.headerRow] || [];
        const tenantLabel = hkey(map._label_tenant || '');
        const sheetTenantType = /corporate/.test(tenantLabel) || /corporate/.test(hkey(sh.name)) ? 'Corporate' : /individual/.test(tenantLabel) || /individual/.test(hkey(sh.name)) ? 'Individual' : /entity|institution/.test(tenantLabel) ? 'Entity' : null;
        for (let r = cls.headerRow + 1; r < sh.rows.length; r++) {
          const row = sh.rows[r]; if (!row) continue;
          const get = f => map[f] === undefined ? null : row[map[f]] || null;
          const txt = f => cellText(get(f));
          const anyVal = Object.keys(map).some(k => !k.startsWith('_') && get(k) && (get(k).t !== 's' || clean(get(k).v)));
          if (!anyVal) continue;
          const src = { fileId: inp.fileId, file: inp.fileName, sheet: sh.name, row: r + 1 };
          if (cls.kind === 'buildings') {
            const name = txt('building'), code = txt('code').toUpperCase();
            if (name) masters.push({ name, code: validCode(code) ? code : '', src });
            info.records++; continue;
          }
          const flags = {};
          const fl = k => (flags[k] || (flags[k] = []));
          const rec = { src, issues: [] };
          rec.buildingRaw = txt('building'); rec.building = cleanList(rec.buildingRaw); if (isBlankish(rec.building)) rec.building = '';
          rec.codeRaw = txt('code'); rec.code = rec.codeRaw.toUpperCase().replace(/\s+/g, '');
          if (!validCode(rec.code)) rec.code = '';
          rec.wingRaw = txt('wing'); rec.wing = normWing(rec.wingRaw);
          rec.flatRaw = txt('flat'); rec.flat = normFlat(rec.flatRaw, rec.wing);
          rec.description = clean(txt('description'));
          rec.floorText = txt('floor');
          rec.owner = cleanList(txt('owner'));
          rec.remarks = clean(txt('remarks'));
          rec.rent = readNum(get('rent'), fl('rent'));
          rec.deposit = readNum(get('deposit'), fl('deposit'));
          rec.start = readDate(get('start'), inp.wb.date1904, fl('start'));
          rec.end = readDate(get('end'), inp.wb.date1904, fl('end'));
          rec.files = splitFiles(txt('files'));
          rec.propType = clean(txt('propType'));
          // fill gaps from a registry-style description
          if (rec.description && (!rec.flat || !rec.building || !rec.wing)) {
            const d = fromDescription(rec.description); rec.inferred = [];
            if (!rec.flat && d.flat) { rec.flat = normFlat(d.flat, rec.wing || d.wing); rec.inferred.push('flat'); }
            if (!rec.wing && d.wing) { rec.wing = d.wing; rec.inferred.push('wing'); rec.flat = normFlat(rec.flat, rec.wing); }
            if (!rec.building && d.building) { rec.building = d.building.replace(/\b\w/g, c => c.toUpperCase()); rec.inferred.push('building'); }
            if (rec.floorText === '' && d.floor != null) { rec.floor = d.floor; rec.inferred.push('floor'); }
          }
          if (rec.floor == null) rec.floor = floorFromText(rec.floorText);
          if (rec.floor == null) rec.floor = floorFromFlat(rec.flat);
          rec.flags = flags;
          if (cls.kind === 'inventory') {
            rec.id = 'u' + (++uid); rec.kind = 'unit';
            const bhk = normBhk(txt('bhk')); rec.bhk = bhk.label; rec.bhkN = bhk.n; rec.bhkOdd = bhk.odd;
            rec.area = readNum(get('area'), fl('area'));
            rec.ownerPhoneRaw = txt('ownerPhone'); rec.ownerPhones = phoneParts(rec.ownerPhoneRaw);
            rec.ownerEmail = clean(txt('ownerEmail'));
            const st = normStatus(txt('status')); rec.status = st.v; rec.statusRaw = txt('status'); rec.statusExact = !!st.exact;
            rec.tenant = cleanList(txt('tenant'));
            rec.tenantPhoneRaw = txt('tenantPhone'); rec.tenantPhones = phoneParts(rec.tenantPhoneRaw);
            units.push(rec);
          } else {
            rec.id = 'a' + (++aid); rec.kind = 'agreement';
            rec.tenant = cleanList(txt('tenant'));
            rec.category = clean(txt('category'));
            rec.tenantType = rec.category && sheetTenantType !== 'Corporate' ? rec.category : (sheetTenantType === 'Entity' ? 'Entity (uncategorised)' : sheetTenantType) || inferTenantType(rec.tenant);
            rec.tenantGroup = groupOf(rec.tenantType);
            rec.tenantRegistered = cleanList(txt('tenantRegistered'));
            rec.signatories = clean(txt('signatories'));
            rec.escalationRaw = txt('escalation'); rec.escalation = parseEscalation(rec.escalationRaw);
            rec.tenure = readNum(get('tenure'), fl('tenure'));
            rec.statusText = clean(txt('statusText'));
            rec.agrType = clean(txt('agrType'));
            rec.docNo = txt('docNo');
            rec.regDate = readDate(get('regDate'), inp.wb.date1904, fl('regDate'));
            rec.execDate = readDate(get('execDate'), inp.wb.date1904, fl('execDate'));
            rec.sro = clean(txt('sro'));
            rec.stampDuty = readNum(get('stampDuty'), fl('stampDuty'));
            rec.regFees = readNum(get('regFees'), fl('regFees'));
            rec.notes = clean(txt('notes'));
            const ry = readNum(get('regYear')); rec.regYear = ry || (rec.regDate != null ? ymd(rec.regDate).y : null);
            rec.locality = clean(txt('locality'));
            rec.consideration = readNum(get('consideration')); rec.marketValue = readNum(get('marketValue'));
            rec.srNo = txt('srNo');
            agreements.push(rec);
          }
          info.records++;
        }
      }
    }

    /* ---------- buildings ---------- */
    const byName = new Map(), byCode = new Map();
    const note = (name, code, w) => {
      const n = normName(name);
      if (n) { const e = byName.get(n) || { names: new Map(), codes: new Map() }; e.names.set(name, (e.names.get(name) || 0) + w); if (code) e.codes.set(code, (e.codes.get(code) || 0) + w); byName.set(n, e); }
      if (code) { const e = byCode.get(code) || { names: new Map() }; if (name) e.names.set(name, (e.names.get(name) || 0) + w); byCode.set(code, e); }
    };
    for (const m of masters) note(m.name, m.code, 1000);
    for (const r of units) note(r.building, r.code, 1);
    for (const r of agreements) note(r.building, r.code, 1);
    const top = m => { let b = null, bv = -1; for (const [k, v] of m) if (v > bv) { b = k; bv = v; } return b; };
    const buildings = new Map();
    const resolveKey = (name, code) => {
      let c = code;
      if (!c && name) { const e = byName.get(normName(name)); if (e && e.codes.size) c = top(e.codes); }
      const key = c ? c : (normName(name) ? 'N:' + normName(name) : '');
      if (!key) return null;
      let b = buildings.get(key);
      if (!b) {
        const disp = c && byCode.get(c) && byCode.get(c).names.size ? top(byCode.get(c).names) : (name && byName.get(normName(name)) ? top(byName.get(normName(name)).names) : name);
        b = { key, code: c || '', name: disp || c, units: [], agreements: [], wings: new Set(), inMaster: masters.some(m => m.code && m.code === c || normName(m.name) === normName(name)) };
        buildings.set(key, b);
      }
      return b;
    };
    for (const r of units) { const b = resolveKey(r.building, r.code); r.bkey = b ? b.key : ''; r.bname = b ? b.name : r.building; r.bcode = b ? b.code : ''; if (b) { b.units.push(r); if (r.wing) b.wings.add(r.wing); } r.ukey = r.bkey && r.flat ? r.bkey + '|' + r.wing + '|' + r.flat : ''; }
    for (const r of agreements) { const b = resolveKey(r.building, r.code); r.bkey = b ? b.key : ''; r.bname = b ? b.name : r.building; r.bcode = b ? b.code : ''; if (b) { b.agreements.push(r); if (r.wing) b.wings.add(r.wing); } r.ukey = r.bkey && r.flat ? r.bkey + '|' + r.wing + '|' + r.flat : ''; }
    for (const m of masters) resolveKey(m.name, m.code);

    /* ---------- de-duplicate agreements (joint licensees appear once per company) ---------- */
    const dedup = new Map();
    for (const r of agreements) {
      r.dupKey = r.docNo && !isBlankish(r.docNo) ? [r.sro.toLowerCase(), r.regYear || '', String(r.docNo).trim()].join('|') : 'row:' + r.id;
      const g = dedup.get(r.dupKey); if (g) { g.push(r); } else dedup.set(r.dupKey, [r]);
    }
    for (const g of dedup.values()) { g.forEach((r, i) => { r.primary = i === 0; r.coTenants = g.length > 1 ? g.filter(x => x !== r).map(x => x.tenant) : []; }); }

    const model = { asOf, units, agreements, buildings, masters, sheets: sheetsInfo, issues, byUnit: new Map(), clients: new Map() };
    for (const r of agreements) if (r.ukey) { const a = model.byUnit.get(r.ukey) || []; a.push(r); model.byUnit.set(r.ukey, a); }
    for (const [, a] of model.byUnit) a.sort((x, y) => (y.start ?? y.regDate ?? -1e9) - (x.start ?? x.regDate ?? -1e9));
    const unitByKey = new Map(); for (const u of units) if (u.ukey) { if (!unitByKey.has(u.ukey)) unitByKey.set(u.ukey, u); }
    model.unitByKey = unitByKey;
    // clients
    for (const r of agreements) {
      const name = r.tenant || '(tenant not stated)';
      const key = normPerson(name) || name;
      let c = model.clients.get(key);
      if (!c) { c = { key, name, types: new Map(), agreements: [] }; model.clients.set(key, c); }
      c.agreements.push(r); c.types.set(r.tenantType, (c.types.get(r.tenantType) || 0) + 1); r.clientKey = key;
    }
    for (const c of model.clients.values()) { c.type = top(c.types) || 'Unknown'; c.group = groupOf(c.type); }
    recompute(model, asOf, opts);
    return model;
  }
  function inferTenantType(name) {
    const s = String(name || '').toLowerCase();
    if (/\b(pvt|private|limited|ltd|llp|inc|corporation|corp|plc|gmbh|s\.?a\.?|b\.?v\.?|company|co\.)\b/.test(s)) return 'Corporate';
    if (/\b(university|institute|college|school|iit|bits)\b/.test(s)) return 'Educational Institution';
    if (/\b(trust|society|foundation)\b/.test(s)) return 'Trust / Society / Non-Profit';
    return s ? 'Individual' : 'Unknown';
  }
  function groupOf(t) { if (!t) return 'Unknown'; if (/^corporate/i.test(t)) return 'Corporate'; if (/^individual/i.test(t)) return 'Individual'; if (/unknown/i.test(t)) return 'Unknown'; return 'Entity / Institution'; }

  /* Everything that depends on the "as of" date or on the documents folder. Cheap; re-run on change. */
  function recompute(model, asOf, opts) {
    opts = opts || {};
    model.asOf = asOf;
    const docIndex = opts.docIndex || null;
    // reset issues
    model.issues.length = 0;
    for (const r of model.units) r.issues = [];
    for (const r of model.agreements) r.issues = [];
    const issue = (sev, code, msg, rec, extra) => { const it = Object.assign({ sev, code, msg, rec: rec || null }, extra || {}); model.issues.push(it); if (rec) rec.issues.push(it); return it; };

    for (const a of model.agreements) {
      if (a.end == null) a.state = 'Not stated';
      else if (a.start != null && a.start > asOf) a.state = 'Upcoming';
      else if (a.end >= asOf) a.state = 'Active';
      else a.state = 'Expired';
      a.daysLeft = a.end != null ? a.end - asOf : null;
      a.freeFrom = a.end != null ? a.end + 1 : null;
      // current rent from escalation schedule (12-month steps), only meaningful when active
      a.currentRent = a.rent;
      a.rentStep = null;
      if (a.escalation.length > 1 && a.start != null) {
        const months = Math.max(0, monthsBetween(a.start, Math.min(asOf, a.end != null ? a.end : asOf)));
        const step = Math.min(a.escalation.length - 1, Math.floor(months / 12 + 1e-9));
        a.currentRent = a.escalation[step]; a.rentStep = step;
      }
      a.months = a.start != null && a.end != null ? monthsBetween(a.start, a.end) : null;
      a.urg = urgency(a.daysLeft, a.state === 'Active' || a.state === 'Upcoming');
      a.large = (a.rent || 0) >= 2000000;
    }
    // A later agreement that has already started on the same flat supersedes an older one that is still "active" by its dates.
    for (const a of model.agreements) { a.superseded = null; }
    for (const [, list] of model.byUnit) {
      const act = list.filter(a => a.state === 'Active' && a.start != null).sort((x, y) => y.start - x.start || (y.regDate || 0) - (x.regDate || 0));
      if (act.length < 2) continue;
      const latest = act[0];
      for (const a of act.slice(1)) if (a.dupKey !== latest.dupKey) a.superseded = latest;
    }
    for (const a of model.agreements) a.current = a.state === 'Active' && !a.superseded;
    for (const u of model.units) {
      u.daysLeft = u.status === 'Rental' && u.end != null ? u.end - asOf : null;
      u.lapsed = u.status === 'Rental' && u.end != null && u.end < asOf;
      u.freeFrom = u.status === 'Vacant' ? asOf : (u.status === 'Rental' && u.end != null ? Math.max(u.end + 1, asOf) : null);
      u.urg = u.status === 'Rental' ? urgency(u.daysLeft, true) : null;
      const hist = u.ukey ? model.byUnit.get(u.ukey) || [] : [];
      u.registry = hist;
      u.regActive = hist.filter(a => a.current);
      u.rentPerSqft = u.rent && u.area ? u.rent / u.area : null;
    }
    // building stats
    for (const b of model.buildings.values()) {
      const s = { units: b.units.length, rental: 0, vacant: 0, self: 0, unknown: 0, agr: b.agreements.length, active: 0, activeRent: 0, expiring90: 0, corporate: 0, regUnits: new Set(), activeUnits: new Set() };
      for (const u of b.units) { if (u.status === 'Rental') s.rental++; else if (u.status === 'Vacant') s.vacant++; else if (u.status === 'Self-Occupied') s.self++; else s.unknown++; }
      for (const a of b.agreements) {
        if (a.ukey) s.regUnits.add(a.ukey);
        if (a.state === 'Active') s.active++;
        if (a.current) { if (a.primary) s.activeRent += a.currentRent || 0; if (a.ukey) s.activeUnits.add(a.ukey); if (a.daysLeft <= 90) s.expiring90++; if (a.tenantGroup === 'Corporate') s.corporate++; s.current = (s.current || 0) + 1; }
      }
      const rents = b.agreements.filter(a => a.current && a.primary && a.currentRent > 0 && /flat/i.test(a.propType || 'flat')).map(a => a.currentRent);
      s.medianRent = median(rents);
      b.stats = s;
    }
    // client stats
    for (const c of model.clients.values()) {
      const s = { agr: c.agreements.length, active: 0, activeRent: 0, deposit: 0, units: new Set(), buildings: new Set(), first: null, last: null, nextEnd: null };
      for (const a of c.agreements) {
        if (a.ukey) s.units.add(a.ukey); else s.units.add(a.id);
        if (a.bname) s.buildings.add(a.bname);
        const d = a.regDate != null ? a.regDate : a.start;
        if (d != null) { if (s.first == null || d < s.first) s.first = d; if (s.last == null || d > s.last) s.last = d; }
        if (a.state === 'Active') s.active++;
        if (a.current) { s.current = (s.current || 0) + 1; s.activeRent += a.currentRent || 0; s.deposit += a.deposit || 0; if (s.nextEnd == null || a.end < s.nextEnd) s.nextEnd = a.end; }
      }
      c.stats = s;
    }
    runChecks(model, docIndex);
    return model;
  }
  function lev(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const cur = [i]; let rowMin = i;
      for (let j = 1; j <= b.length; j++) { cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (cur[j] < rowMin) rowMin = cur[j]; }
      if (rowMin > max) return max + 1; prev = cur;
    }
    return prev[b.length];
  }
  function urgency(days, applies) {
    if (!applies || days == null) return null;
    if (days < 0) return 'lapsed'; if (days <= 30) return 'd30'; if (days <= 60) return 'd60'; if (days <= 90) return 'd90'; if (days <= 180) return 'd180'; return 'ok';
  }
  function median(a) { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; }

  /* ================= Data checks ================= */
  const CHECKS = {
    // inventory
    INV_NO_BUILDING: { sev: 'error', title: 'Building name missing', how: 'Type the building name exactly as on other rows.' },
    INV_NO_FLAT: { sev: 'error', title: 'Flat number missing', how: 'Type the flat number as on the door. Format the column as Text to keep leading zeros.' },
    INV_STATUS_UNKNOWN: { sev: 'error', title: 'Status missing or not recognised', how: 'Use the drop-down: Self-Occupied, Rental or Vacant.' },
    INV_STATUS_SPELLING: { sev: 'info', title: 'Status understood but spelled differently', how: 'Pick the value from the drop-down so every row uses the same word.' },
    INV_DUP: { sev: 'error', title: 'Same flat listed twice', how: 'Building + Wing + Flat must be unique. Delete or merge the extra row.' },
    INV_RENT_NO_END: { sev: 'error', title: 'Rental flat without an end date', how: 'Enter the Tenancy End Date (last day of the agreement). Without it the flat cannot be scheduled.' },
    INV_RENT_NO_TENANT: { sev: 'warn', title: 'Rental flat without a tenant name', how: 'Enter the tenant’s name, or change the status.' },
    INV_RENT_NO_START: { sev: 'warn', title: 'Rental flat without a start date', how: 'Enter the Tenancy Start Date.' },
    INV_END_BEFORE_START: { sev: 'error', title: 'End date is before start date', how: 'Check both dates; one of them is mistyped.' },
    INV_LAPSED: { sev: 'warn', title: 'Agreement ended but flat still marked Rental', how: 'Renewed? Update the dates. Moved out? Change the status to Vacant.' },
    INV_NONRENT_TENANT: { sev: 'warn', title: 'Tenant details on a flat that is not Rental', how: 'Clear the tenant columns, or set the status to Rental.' },
    INV_RENT_MISSING: { sev: 'info', title: 'Rent missing', how: 'Rental: rent paid. Vacant: asking rent.' },
    INV_BAD_PHONE: { sev: 'warn', title: 'Phone number does not look valid', how: 'Use a 10-digit mobile; separate several numbers with  / .' },
    INV_NO_FILE: { sev: 'info', title: 'Rental flat with no agreement file name', how: 'Type the agreement file name in the File Name column.' },
    INV_FILE_MISSING: { sev: 'warn', title: 'Agreement file not found in the documents folder', how: 'Check the spelling or copy the file into the documents folder.' },
    INV_FILE_TYPE: { sev: 'info', title: 'Unusual document type', how: 'Use pdf, png, jpg or jpeg.' },
    INV_BHK_ODD: { sev: 'info', title: 'BHK type not in the standard list', how: 'Write e.g. 1 RK, 2 BHK, 2.5 BHK, Studio, Penthouse.' },
    INV_CODE_CONFLICT: { sev: 'warn', title: 'Building name and code do not match other rows', how: 'Use one code per building and the same spelling everywhere.' },
    INV_INFERRED: { sev: 'info', title: 'Values read from Property Description', how: 'Building, wing or flat were empty and were taken from the description. Type them in their own columns to confirm.' },
    INV_VS_REG_ACTIVE: { sev: 'warn', title: 'Registry shows an active agreement but the flat is not Rental', how: 'Confirm with the owner and update the status, or note why in Remarks.' },
    INV_VS_REG_END: { sev: 'info', title: 'End date differs from the registered agreement', how: 'Compare the dates with the registered document.' },
    // shared
    TEXT_DATE: { sev: 'info', title: 'Date typed as text', how: 'Re-type it as a real Excel date. Text dates are read as DD/MM/YYYY.' },
    BAD_DATE: { sev: 'error', title: 'Date cannot be read', how: 'Use a real Excel date, e.g. 31-Mar-2027.' },
    TEXT_NUM: { sev: 'info', title: 'Number typed as text', how: 'Type digits only (no Rs., commas or words).' },
    BAD_NUM: { sev: 'warn', title: 'Number cannot be read', how: 'Type digits only.' },
    // registry
    AGR_NO_END: { sev: 'warn', title: 'Agreement without an end date', how: 'Fill RENTAL TENURE END DATE so the agreement can be tracked.' },
    AGR_END_BEFORE_START: { sev: 'error', title: 'Agreement ends before it starts', how: 'Check start and end dates.' },
    AGR_NO_TENANT: { sev: 'error', title: 'Agreement without a tenant name', how: 'Fill the client / tenant column.' },
    AGR_NO_RENT: { sev: 'info', title: 'Agreement without a monthly rent', how: 'Fill MONTHLY RENT.' },
    AGR_TENURE_MISMATCH: { sev: 'info', title: 'Tenure does not match the dates', how: 'Tenure (months) differs from the start–end period by more than a month.' },
    AGR_NO_UNIT: { sev: 'info', title: 'Agreement not linked to a flat', how: 'Building code or flat number is missing (—), so this agreement cannot be matched to a flat.' },
    AGR_DUP_ROW: { sev: 'warn', title: 'Same registered document listed twice for the same tenant', how: 'Delete the repeated row.' },
    AGR_OVERLAP: { sev: 'info', title: 'Still active by its dates, but a later agreement on the same flat has started', how: 'Usually a re-let or renewal before the old term ended. The app treats the later agreement as the current one for occupancy and rent roll.' },
    BLDG_SIMILAR: { sev: 'info', title: 'Building name looks like a misspelling', how: 'If it is the same building, use the master spelling (or fill the Building Code) so the rows are grouped together.' },
    AGR_RENT_HIGH: { sev: 'warn', title: 'Very large monthly rent (₹20 lakh or more)', how: 'Check that this is a monthly figure for this unit and not a total, a whole-building lease or a value copied from the registry consideration. It is counted in rent totals.' },
    AGR_BAD_ESCALATION: { sev: 'info', title: 'Escalation schedule does not start at the monthly rent', how: 'The first value of RENT ESCALATION is expected to equal MONTHLY RENT.' }
  };
  function runChecks(model, docIndex) {
    const add = (code, rec, msg, extra) => { const d = CHECKS[code]; const it = Object.assign({ code, sev: d.sev, title: d.title, how: d.how, msg: msg || '', rec }, extra || {}); model.issues.push(it); if (rec) rec.issues.push(it); };
    const flagChecks = (r, labels) => {
      for (const f in r.flags) for (const v of r.flags[f]) {
        const lab = labels[f] || f;
        if (v === 'textdate') add('TEXT_DATE', r, lab); else if (v === 'baddate' || v === 'numdate') add('BAD_DATE', r, lab);
        else if (v === 'textnum') add('TEXT_NUM', r, lab); else if (v === 'badnum') add('BAD_NUM', r, lab);
      }
    };
    const invLabels = { rent: 'Monthly Rent', area: 'Area', start: 'Tenancy Start Date', end: 'Tenancy End Date', deposit: 'Deposit' };
    const seen = new Map();
    const codeNames = new Map();
    for (const u of model.units) {
      if (!u.building) add('INV_NO_BUILDING', u);
      if (!u.flat) add('INV_NO_FLAT', u);
      if (u.status === 'Unknown') add('INV_STATUS_UNKNOWN', u, u.statusRaw ? '“' + u.statusRaw + '”' : 'blank');
      else if (!u.statusExact) add('INV_STATUS_SPELLING', u, '“' + u.statusRaw + '” read as ' + u.status);
      if (u.ukey) { if (seen.has(u.ukey)) { add('INV_DUP', u, 'Also on row ' + seen.get(u.ukey).src.row); u.dup = true; seen.get(u.ukey).dup = true; } else seen.set(u.ukey, u); }
      if (u.status === 'Rental') {
        if (u.end == null) add('INV_RENT_NO_END', u);
        if (!u.tenant) add('INV_RENT_NO_TENANT', u);
        if (u.start == null) add('INV_RENT_NO_START', u);
        if (u.lapsed) add('INV_LAPSED', u, 'Ended ' + fmtDate(u.end));
        if (!u.files.length) add('INV_NO_FILE', u);
      } else if (u.tenant || u.tenantPhoneRaw) add('INV_NONRENT_TENANT', u, u.status);
      if (u.start != null && u.end != null && u.end < u.start) add('INV_END_BEFORE_START', u, fmtDate(u.start) + ' → ' + fmtDate(u.end));
      if (u.rent == null && (u.status === 'Rental' || u.status === 'Vacant')) add('INV_RENT_MISSING', u);
      for (const p of u.ownerPhones.concat(u.tenantPhones)) if (!p.valid) { add('INV_BAD_PHONE', u, p.raw); break; }
      if (u.bhkOdd) add('INV_BHK_ODD', u, '“' + u.bhk + '”');
      if (u.inferred && u.inferred.length) add('INV_INFERRED', u, u.inferred.join(', '));
      for (const f of u.files) {
        if (!/\.(pdf|png|jpe?g|gif|bmp|webp)$/i.test(f)) add('INV_FILE_TYPE', u, f);
        if (docIndex && !docIndex.has(f.toLowerCase())) add('INV_FILE_MISSING', u, f);
      }
      if (u.building && u.code) { const k = u.code; const m = codeNames.get(k) || new Map(); m.set(normName(u.building), u.building); codeNames.set(k, m); }
      flagChecks(u, invLabels);
      // inventory vs registry
      if (u.regActive && u.regActive.length) {
        if (u.status === 'Vacant' || u.status === 'Self-Occupied') add('INV_VS_REG_ACTIVE', u, u.regActive[0].tenant + ' until ' + fmtDate(u.regActive[0].end));
        else if (u.status === 'Rental' && u.end != null && !u.regActive.some(a => a.end === u.end)) add('INV_VS_REG_END', u, 'Sheet ' + fmtDate(u.end) + ', registry ' + u.regActive.map(a => fmtDate(a.end)).join(' / '));
      }
    }
    for (const [code, m] of codeNames) if (m.size > 1) {
      const cnt = new Map(); for (const u of model.units) if (u.code === code) { const k = normName(u.building); cnt.set(k, (cnt.get(k) || 0) + 1); }
      const major = [...cnt.entries()].sort((a, b) => b[1] - a[1])[0][0];
      for (const u of model.units) if (u.code === code && normName(u.building) !== major) add('INV_CODE_CONFLICT', u, '“' + u.building + '” — other rows with ' + code + ' say “' + m.get(major) + '”');
    }
    const agrLabels = { rent: 'Monthly rent', deposit: 'Deposit', start: 'Start date', end: 'End date', regDate: 'Registration date', execDate: 'Execution date', tenure: 'Tenure', stampDuty: 'Stamp duty', regFees: 'Registration fees' };
    const seenDoc = new Map();
    for (const a of model.agreements) {
      if (!a.tenant) add('AGR_NO_TENANT', a);
      if (a.end == null) add('AGR_NO_END', a);
      if (a.start != null && a.end != null && a.end < a.start) add('AGR_END_BEFORE_START', a, fmtDate(a.start) + ' → ' + fmtDate(a.end));
      if (a.rent == null) add('AGR_NO_RENT', a);
      if (a.large) add('AGR_RENT_HIGH', a, '₹' + Math.round(a.rent).toLocaleString('en-IN') + (a.propType ? ' · ' + a.propType : '') + (/consideration/i.test(a.notes) ? ' · notes say it was taken from the registry consideration' : ''));
      if (a.tenure && a.months != null && Math.abs(a.tenure - a.months) > 1.05) add('AGR_TENURE_MISMATCH', a, a.tenure + ' months stated, dates give ' + a.months.toFixed(1));
      if (!a.ukey) add('AGR_NO_UNIT', a, !a.bkey ? 'building not identified' : 'flat number missing');
      if (a.escalation.length > 1 && a.rent && Math.abs(a.escalation[0] - a.rent) > Math.max(2, a.rent * 0.02)) add('AGR_BAD_ESCALATION', a, a.escalationRaw);
      const k = a.dupKey + '|' + a.clientKey + '|' + (a.ukey || a.flatRaw || a.description);
      if (!a.dupKey.startsWith('row:')) { if (seenDoc.has(k)) add('AGR_DUP_ROW', a, 'Same as ' + seenDoc.get(k).src.sheet + ' row ' + seenDoc.get(k).src.row); else seenDoc.set(k, a); }
      flagChecks(a, agrLabels);
    }
    for (const a of model.agreements) if (a.superseded) add('AGR_OVERLAP', a, 'Later agreement: ' + a.superseded.tenant + ' from ' + fmtDate(a.superseded.start));
    // building names that are probably misspellings of a known building
    const known = [...model.buildings.values()].filter(b => b.code && (b.inMaster || b.agreements.length + b.units.length >= 10));
    for (const b of model.buildings.values()) {
      if (b.code || !b.name) continue;
      const n = normName(b.name); if (n.length < 4) continue;
      let best = null, bd = 99;
      for (const k of known) { const kn = normName(k.name); const d = lev(n, kn, 3); if (d < bd && d <= (kn.length >= 8 ? 2 : 1)) { bd = d; best = k; } }
      if (best) { b.similar = best; for (const r of b.units.concat(b.agreements)) add('BLDG_SIMILAR', r, '“' + b.name + '” ≈ ' + best.name + ' (' + best.code + ')'); }
    }
    const sevRank = { error: 0, warn: 1, info: 2 };
    model.issues.sort((x, y) => sevRank[x.sev] - sevRank[y.sev]);
    model.issueCount = { error: 0, warn: 0, info: 0 };
    for (const i of model.issues) model.issueCount[i.sev]++;
  }

  PIM.model = {
    build, recompute, classifySheet, mapHeader, CHECKS, INV_ALIASES, AGR_ALIASES,
    util: { validYMD, dnFromYMD, ymd, todayDN, isoDN, isoToDN, fmtDate, fmtMonth, addMonths, monthStart, monthEnd: monthEndSafe, serialToDN, dnToSerial, monthsBetween, parseDateText, clean, cleanList, phoneParts, normStatus, normBhk, normWing, normFlat, normName, normPerson, parseNumberText, parseEscalation, fromDescription, median, MON, MONMAP, groupOf }
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
