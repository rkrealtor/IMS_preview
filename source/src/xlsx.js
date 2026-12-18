/* Minimal, strict .xlsx reader and writer (Office Open XML SpreadsheetML).
 * Reads cell values exactly as Excel stores them (cached values for formulas), with date
 * detection from number formats and the 1904 date system. Requires fflate (zip).          */
(function (root) {
  'use strict';
  const PIM = root.PIM || (root.PIM = {});
  const MAX_UNZIPPED = 400 * 1024 * 1024;   // zip-bomb guard
  const MAX_CELLS = 5e6;

  /* ---------- tiny XML scanner ---------- */
  const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
  function decodeEnt(s) {
    if (s.indexOf('&') < 0) return s;
    return s.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[a-zA-Z]+);/g, (m, e) => {
      if (e[0] === '#') { const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ''; }
      return ENT[e] !== undefined ? ENT[e] : m;
    });
  }
  // OOXML escapes control chars as _xHHHH_
  function decodeOx(s) { return s.indexOf('_x') < 0 ? s : s.replace(/_x([0-9A-Fa-f]{4})_/g, (m, h) => String.fromCharCode(parseInt(h, 16))); }
  function local(n) { const i = n.indexOf(':'); return i < 0 ? n : n.slice(i + 1); }
  /* scan(xml, onOpen(name, attrs, selfClosing), onClose(name), onText(text)) */
  function scan(xml, onOpen, onClose, onText) {
    let i = 0; const n = xml.length;
    while (i < n) {
      const lt = xml.indexOf('<', i);
      if (lt < 0) { if (onText) onText(xml.slice(i)); break; }
      if (lt > i && onText) onText(xml.slice(i, lt));
      const c = xml.charCodeAt(lt + 1);
      if (c === 63 /* ? */) { const e = xml.indexOf('?>', lt); i = e < 0 ? n : e + 2; continue; }
      if (c === 33 /* ! */) {
        if (xml.startsWith('<!--', lt)) { const e = xml.indexOf('-->', lt); i = e < 0 ? n : e + 3; continue; }
        if (xml.startsWith('<![CDATA[', lt)) { const e = xml.indexOf(']]>', lt); if (onText) onText({ cdata: xml.slice(lt + 9, e < 0 ? n : e) }); i = e < 0 ? n : e + 3; continue; }
        const e = xml.indexOf('>', lt); i = e < 0 ? n : e + 1; continue;
      }
      // find end of tag respecting quotes
      let j = lt + 1, q = 0;
      for (; j < n; j++) { const ch = xml.charCodeAt(j); if (q) { if (ch === q) q = 0; } else if (ch === 34 || ch === 39) q = ch; else if (ch === 62) break; }
      const body = xml.slice(lt + 1, j); i = j + 1;
      if (body[0] === '/') { if (onClose) onClose(local(body.slice(1).trim())); continue; }
      const self = body.endsWith('/');
      const b = self ? body.slice(0, -1) : body;
      const sp = b.search(/\s/);
      const name = local(sp < 0 ? b : b.slice(0, sp));
      const attrs = {};
      if (sp >= 0) { const re = /([^\s=]+)\s*=\s*("([^"]*)"|'([^']*)')/g; let m; const rest = b.slice(sp); while ((m = re.exec(rest))) attrs[local(m[1])] = decodeEnt(m[3] !== undefined ? m[3] : m[4]); }
      if (onOpen) onOpen(name, attrs, self);
      if (self && onClose) onClose(name);
    }
  }

  function colIndex(ref) { let c = 0, i = 0; for (; i < ref.length; i++) { const k = ref.charCodeAt(i); if (k >= 65 && k <= 90) c = c * 26 + (k - 64); else if (k >= 97 && k <= 122) c = c * 26 + (k - 96); else break; } return { c: c - 1, r: parseInt(ref.slice(i), 10) - 1 }; }
  function colName(c) { let s = ''; c++; while (c > 0) { const m = (c - 1) % 26; s = String.fromCharCode(65 + m) + s; c = Math.floor((c - 1) / 26); } return s; }

  /* ---------- date-format detection ---------- */
  const BUILTIN_FMT = { 0: 'General', 1: '0', 2: '0.00', 3: '#,##0', 4: '#,##0.00', 9: '0%', 10: '0.00%', 11: '0.00E+00', 12: '# ?/?', 13: '# ??/??', 14: 'm/d/yyyy', 15: 'd-mmm-yy', 16: 'd-mmm', 17: 'mmm-yy', 18: 'h:mm AM/PM', 19: 'h:mm:ss AM/PM', 20: 'h:mm', 21: 'h:mm:ss', 22: 'm/d/yyyy h:mm', 37: '#,##0 ;(#,##0)', 38: '#,##0 ;[Red](#,##0)', 39: '#,##0.00;(#,##0.00)', 40: '#,##0.00;[Red](#,##0.00)', 45: 'mm:ss', 46: '[h]:mm:ss', 47: 'mmss.0', 48: '##0.0E+0', 49: '@' };
  const DATE_IDS = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 45, 46, 47, 50, 51, 52, 53, 54, 55, 56, 57, 58, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81]);
  function fmtIsDate(fmt) {
    if (!fmt || fmt === 'General') return false;
    const s = fmt.split(';')[0].replace(/"[^"]*"/g, '').replace(/\\./g, '').replace(/\[(?!h\]|hh\]|m\]|mm\]|s\]|ss\])[^\]]*\]/gi, '').replace(/_.|\*./g, '');
    return /[dmyhs]/i.test(s) && !/^[#0.,%E+\-\s?/]*$/.test(s);
  }

  function readZip(bytes) {
    const fflate = root.fflate;
    if (!fflate) throw new Error('Zip library missing');
    let total = 0, tooBig = false;
    const files = fflate.unzipSync(bytes, {
      filter: f => {
        const nm = f.name;
        const want = /^(\[Content_Types\]\.xml|_rels\/\.rels|xl\/|docProps\/)/i.test(nm) && !/\.(bin|png|jpe?g|gif|emf|wmf|vml)$/i.test(nm) && !/^xl\/(media|printerSettings|embeddings|activeX)\//i.test(nm);
        if (want) { total += f.originalSize; if (total > MAX_UNZIPPED) tooBig = true; }
        return want && !tooBig;
      }
    });
    if (tooBig) throw new Error('Workbook is too large to open safely (over 400 MB uncompressed).');
    const dec = new TextDecoder('utf-8');
    const lower = {}; for (const k of Object.keys(files)) lower[k.toLowerCase()] = k;
    return { text: p => { const k = lower[p.replace(/^\//, '').toLowerCase()]; return k ? dec.decode(files[k]) : null; }, names: Object.keys(files) };
  }
  function resolve(base, target) {
    if (target[0] === '/') return target.slice(1);
    const parts = base.split('/'); parts.pop();
    for (const seg of target.split('/')) { if (seg === '..') parts.pop(); else if (seg !== '.') parts.push(seg); }
    return parts.join('/');
  }
  function rels(z, partPath) {
    const i = partPath.lastIndexOf('/'); const relPath = partPath.slice(0, i + 1) + '_rels/' + partPath.slice(i + 1) + '.rels';
    const x = z.text(relPath); const out = {};
    if (x) scan(x, (n, a) => { if (n === 'Relationship') out[a.Id] = { target: a.TargetMode === 'External' ? null : resolve(partPath, a.Target), type: a.Type || '' }; });
    return out;
  }

  /* Read workbook. opts.sheets: optional filter fn(name) -> bool */
  function read(bytes, opts) {
    opts = opts || {};
    const z = readZip(bytes);
    let wbPath = 'xl/workbook.xml';
    const rootRels = rels(z, '');
    for (const id in rootRels) if (/officeDocument$/.test(rootRels[id].type) && rootRels[id].target) wbPath = rootRels[id].target;
    const wbXml = z.text(wbPath);
    if (!wbXml) throw new Error('This file is not an Excel workbook (no workbook part found).');
    const sheetsMeta = []; let date1904 = false;
    scan(wbXml, (n, a) => {
      if (n === 'sheet') sheetsMeta.push({ name: a.name, rid: a.id, state: a.state || 'visible' });
      else if (n === 'workbookPr' && (a.date1904 === '1' || a.date1904 === 'true')) date1904 = true;
    });
    const wrels = rels(z, wbPath);
    // shared strings
    const sst = [];
    let sstPath = null, stylesPath = null;
    for (const id in wrels) { const t = wrels[id].type; if (/sharedStrings$/.test(t)) sstPath = wrels[id].target; if (/\/styles$/.test(t)) stylesPath = wrels[id].target; }
    const sstXml = z.text(sstPath || 'xl/sharedStrings.xml');
    if (sstXml) {
      let cur = null, inT = false, skip = 0;
      scan(sstXml, (n) => { if (n === 'si') cur = ''; else if (n === 'rPh' || n === 'phoneticPr') skip++; else if (n === 't' && !skip) inT = true; },
        (n) => { if (n === 'si') { sst.push(decodeOx(cur || '')); cur = null; } else if (n === 'rPh') skip--; else if (n === 't') inT = false; },
        (t) => { if (inT && cur !== null) cur += typeof t === 'string' ? decodeEnt(t) : t.cdata; });
    }
    // styles
    const numFmts = Object.assign({}, BUILTIN_FMT), xfFmt = [];
    const stXml = z.text(stylesPath || 'xl/styles.xml');
    if (stXml) {
      let inXfs = false;
      scan(stXml, (n, a) => {
        if (n === 'numFmt') numFmts[+a.numFmtId] = a.formatCode;
        else if (n === 'cellXfs') inXfs = true;
        else if (n === 'xf' && inXfs) xfFmt.push(+(a.numFmtId || 0));
      }, (n) => { if (n === 'cellXfs') inXfs = false; });
    }
    const styleIsDate = xfFmt.map(id => DATE_IDS.has(id) || fmtIsDate(numFmts[id]));
    const sheets = [];
    let cells = 0;
    for (const sm of sheetsMeta) {
      if (opts.sheets && !opts.sheets(sm.name)) continue;
      const rel = wrels[sm.rid];
      if (!rel || !rel.target) continue;
      const xml = z.text(rel.target);
      if (xml === null) continue;
      if (!/worksheet/.test(rel.type)) { sheets.push({ name: sm.name, state: sm.state, rows: [], kind: 'chartsheet' }); continue; }
      const rows = [];
      let row = null, rIdx = -1, cIdx = -1, cell = null, inV = false, inF = false, inIs = false, inT = false, vText = '', fText = '', hasF = false, nextR = 0, merges = [];
      scan(xml, (n, a, self) => {
        if (n === 'row') { rIdx = a.r ? +a.r - 1 : nextR; nextR = rIdx + 1; row = rows[rIdx] = rows[rIdx] || []; cIdx = -1; }
        else if (n === 'c') {
          cIdx = a.r ? colIndex(a.r).c : cIdx + 1;
          cell = { t: a.t || 'n', s: a.s ? +a.s : 0 }; vText = ''; fText = ''; hasF = false;
          if (self) cell = null;
        }
        else if (n === 'v' && cell) { inV = true; vText = ''; }
        else if (n === 'f' && cell) { inF = true; hasF = true; }
        else if (n === 'is' && cell) inIs = true;
        else if (n === 't' && inIs) inT = true;
        else if (n === 'rPh' && inIs) inT = false;
        else if (n === 'mergeCell' && a.ref) merges.push(a.ref);
      }, (n) => {
        if (n === 'v') inV = false; else if (n === 'f') inF = false; else if (n === 't') inT = false; else if (n === 'is') inIs = false;
        else if (n === 'c' && cell) {
          let out = null; const t = cell.t;
          if (t === 's') { const k = parseInt(vText, 10); if (vText !== '' && k >= 0 && k < sst.length) out = { t: 's', v: sst[k] }; }
          else if (t === 'inlineStr' || t === 'str') { if (vText !== '' || t === 'inlineStr') out = { t: 's', v: decodeOx(vText) }; }
          else if (t === 'b') { if (vText !== '') out = { t: 'b', v: vText === '1' || vText === 'true' }; }
          else if (t === 'e') { if (vText !== '') out = { t: 'e', v: vText }; }
          else if (t === 'd') { if (vText !== '') out = { t: 'd', v: vText }; }
          else if (vText !== '') {
            const num = Number(vText);
            if (Number.isFinite(num)) out = { t: 'n', v: num, date: !!styleIsDate[cell.s], fmt: numFmts[xfFmt[cell.s]] || 'General' };
          }
          if (out && hasF) out.f = fText || true;
          if (!out && hasF) out = { t: 'z', f: fText || true };   // formula with no cached value
          if (out && cIdx >= 0 && cIdx < 16384) { row[cIdx] = out; if (++cells > MAX_CELLS) throw new Error('Workbook has too many cells to open safely.'); }
          cell = null;
        }
      }, (t) => {
        if (!cell) return;
        const s = typeof t === 'string' ? decodeEnt(t) : t.cdata;
        if (inV) vText += s; else if (inF) fText += s; else if (inIs && inT) vText += s;
      });
      sheets.push({ name: sm.name, state: sm.state, rows, merges, kind: 'worksheet' });
    }
    return { sheets, date1904 };
  }

  /* ---------- writer ---------- */
  function esc(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, c => '_x' + c.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0') + '_'); }
  /* sheets: [{ name, rows: [[value]], widths?: [n], header?: true }]
     value: string | number | boolean | null | {date: serial} | {num: n, fmt:'money'} */
  function write(sheets, meta) {
    const fflate = root.fflate, enc = s => fflate.strToU8(s);
    const files = {};
    const used = new Set();
    const safeName = (n, i) => {
      let s = String(n || 'Sheet' + (i + 1)).replace(/[\\/?*\[\]:]/g, ' ').trim().slice(0, 31) || 'Sheet' + (i + 1);
      let k = 2; const b = s; while (used.has(s.toLowerCase())) s = (b.slice(0, 28) + ' ' + k++).slice(0, 31);
      used.add(s.toLowerCase()); return s;
    };
    const names = sheets.map((s, i) => safeName(s.name, i));
    files['[Content_Types].xml'] = enc('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
      names.map((_, i) => '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('') +
      '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>');
    files['_rels/.rels'] = enc('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>');
    const now = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
    files['docProps/core.xml'] = enc('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>' + esc((meta && meta.title) || 'Export') + '</dc:title><dc:creator>Property Inventory Manager</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">' + now + '</dcterms:created></cp:coreProperties>');
    files['xl/workbook.xml'] = enc('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView/></bookViews><sheets>' +
      names.map((n, i) => '<sheet name="' + esc(n) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>').join('') + '</sheets>' +
      names.map((n, i) => sheets[i].header !== false && sheets[i].rows.length > 1 ? '' : '').join('') +
      '<definedNames>' + names.map((n, i) => (sheets[i].header !== false && sheets[i].rows.length > 1 && (sheets[i].rows[0] || []).length) ? '<definedName name="_xlnm._FilterDatabase" localSheetId="' + i + '" hidden="1">\'' + esc(n.replace(/'/g, "''")) + '\'!$A$1:$' + colName(sheets[i].rows[0].length - 1) + '$' + sheets[i].rows.length + '</definedName>' : '').join('') + '</definedNames></workbook>');
    files['xl/_rels/workbook.xml.rels'] = enc('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      names.map((_, i) => '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>').join('') +
      '<Relationship Id="rId' + (names.length + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>');
    // styles: 0 default, 1 header bold+fill, 2 date dd-mmm-yyyy, 3 integer #,##0, 4 wrap text
    files['xl/styles.xml'] = enc('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="dd\\-mmm\\-yyyy"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE7EEFA"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="5"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="3" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>');
    sheets.forEach((sh, si) => {
      const hdr = sh.header !== false;
      const parts = [];
      const ncols = sh.rows.reduce((m, r) => Math.max(m, r.length), 0);
      parts.push('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">');
      if (hdr && sh.rows.length > 1) parts.push('<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>');
      if (ncols) {
        parts.push('<cols>');
        for (let c = 0; c < ncols; c++) {
          let w = sh.widths && sh.widths[c];
          if (!w) { w = 8; for (let r = 0; r < Math.min(sh.rows.length, 300); r++) { const v = sh.rows[r][c]; const l = v == null ? 0 : (typeof v === 'object' ? (v.date != null ? 11 : String(v.num).length + 2) : String(v).length); if (l > w) w = l; } w = Math.min(60, w + 2); }
          parts.push('<col min="' + (c + 1) + '" max="' + (c + 1) + '" width="' + w + '" customWidth="1"/>');
        }
        parts.push('</cols>');
      }
      parts.push('<sheetData>');
      sh.rows.forEach((row, ri) => {
        parts.push('<row r="' + (ri + 1) + '">');
        row.forEach((v, ci) => {
          if (v === null || v === undefined || v === '') return;
          const ref = colName(ci) + (ri + 1);
          if (hdr && ri === 0) { parts.push('<c r="' + ref + '" s="1" t="inlineStr"><is><t xml:space="preserve">' + esc(v) + '</t></is></c>'); return; }
          if (typeof v === 'number' && Number.isFinite(v)) parts.push('<c r="' + ref + '"><v>' + v + '</v></c>');
          else if (typeof v === 'boolean') parts.push('<c r="' + ref + '" t="b"><v>' + (v ? 1 : 0) + '</v></c>');
          else if (typeof v === 'object' && v.date != null) parts.push('<c r="' + ref + '" s="2"><v>' + v.date + '</v></c>');
          else if (typeof v === 'object' && v.num != null) parts.push('<c r="' + ref + '" s="3"><v>' + v.num + '</v></c>');
          else { const s = String(v); parts.push('<c r="' + ref + '"' + (s.includes('\n') ? ' s="4"' : '') + ' t="inlineStr"><is><t xml:space="preserve">' + esc(s.slice(0, 32767)) + '</t></is></c>'); }
        });
        parts.push('</row>');
      });
      parts.push('</sheetData>');
      if (hdr && sh.rows.length > 1 && ncols) parts.push('<autoFilter ref="A1:' + colName(ncols - 1) + sh.rows.length + '"/>');
      parts.push('</worksheet>');
      files['xl/worksheets/sheet' + (si + 1) + '.xml'] = enc(parts.join(''));
    });
    return fflate.zipSync(files, { level: 6 });
  }

  PIM.xlsx = { read, write, scan, colIndex, colName, fmtIsDate, decodeEnt };
})(typeof globalThis !== 'undefined' ? globalThis : this);
