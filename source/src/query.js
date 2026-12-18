/* Search language shared by every list.
 *  words            all words must appear somewhere in the record
 *  "a phrase"       exact phrase
 *  field:value      field contains value (comma = OR, * = wildcard, =value exact)
 *  field>=n  field<n  field:a-b  field:a..b      numbers (k, lakh, cr) and dates
 *  end:2027-03  end:mar-2027  end<=+60d  end:thismonth  free<=today
 *  has:field  missing:field  is:flag   -term (NOT)   OR / |  between groups      */
(function (root) {
  'use strict';
  const PIM = root.PIM || (root.PIM = {});
  const U = () => PIM.model.util;

  function tokenize(q) {
    const toks = []; let i = 0; const s = String(q || '');
    while (i < s.length) {
      while (i < s.length && /\s/.test(s[i])) i++;
      if (i >= s.length) break;
      let t = '', inQ = false;
      while (i < s.length && (inQ || !/\s/.test(s[i]))) { if (s[i] === '"') inQ = !inQ; t += s[i++]; }
      toks.push(t);
    }
    return toks;
  }
  function parseNum(s) { const v = U().parseNumberText(String(s).replace(/^=/, '')); return v; }
  /* -> {from, to} day range, or null */
  function parseDateSpec(s, asOf) {
    const u = U(); s = String(s).toLowerCase().trim();
    let m;
    if (s === 'today') return { from: asOf, to: asOf };
    if (s === 'thismonth') return { from: u.monthStart(asOf), to: u.monthEnd(asOf) };
    if (s === 'nextmonth') { const d = u.addMonths(u.monthStart(asOf), 1); return { from: d, to: u.monthEnd(d) }; }
    if (s === 'lastmonth') { const d = u.addMonths(u.monthStart(asOf), -1); return { from: d, to: u.monthEnd(d) }; }
    if (s === 'thisyear') { const y = u.ymd(asOf).y; return { from: u.dnFromYMD(y, 1, 1), to: u.dnFromYMD(y, 12, 31) }; }
    if (s === 'nextyear') { const y = u.ymd(asOf).y + 1; return { from: u.dnFromYMD(y, 1, 1), to: u.dnFromYMD(y, 12, 31) }; }
    if ((m = /^([+-])(\d+)([dwmy])$/.exec(s))) { const n = (m[1] === '-' ? -1 : 1) * +m[2]; const d = m[3] === 'd' ? asOf + n : m[3] === 'w' ? asOf + 7 * n : m[3] === 'm' ? u.addMonths(asOf, n) : u.addMonths(asOf, 12 * n); return { from: d, to: d }; }
    if ((m = /^(\d{4})$/.exec(s))) return { from: u.dnFromYMD(+m[1], 1, 1), to: u.dnFromYMD(+m[1], 12, 31) };
    if ((m = /^(\d{4})-(\d{1,2})$/.exec(s)) && +m[2] >= 1 && +m[2] <= 12) { const d = u.dnFromYMD(+m[1], +m[2], 1); return { from: d, to: u.monthEnd(d) }; }
    if ((m = /^([a-z]{3,9})[-/ ]?(\d{4})$/.exec(s)) && u.MONMAP[m[1]]) { const d = u.dnFromYMD(+m[2], u.MONMAP[m[1]], 1); return { from: d, to: u.monthEnd(d) }; }
    if ((m = /^(\d{1,2})[-/](\d{4})$/.exec(s)) && +m[1] >= 1 && +m[1] <= 12) { const d = u.dnFromYMD(+m[2], +m[1], 1); return { from: d, to: u.monthEnd(d) }; }
    const dn = u.parseDateText(s); if (dn != null) return { from: dn, to: dn };
    return null;
  }
  function wildRe(v) { return new RegExp('^' + v.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$', 'i'); }
  function textMatcher(val, mode) {
    const v = val.toLowerCase();
    if (v.startsWith('=')) { const x = v.slice(1); return s => String(s).toLowerCase() === x; }
    if (v.includes('*')) { const re = wildRe(v); return s => re.test(String(s)); }
    if (mode === 'equals') return s => String(s).toLowerCase() === v;
    if (mode === 'word') { const re = new RegExp('(^|[^a-z0-9])' + v.replace(/[.+?^${}()|[\]\\]/g, '\\$&') + '($|[^a-z0-9])', 'i'); return s => re.test(String(s)); }
    return s => String(s).toLowerCase().includes(v);
  }
  const fmtN = n => n >= 1e7 ? +(n / 1e7).toFixed(2) + ' Cr' : n >= 1e5 ? +(n / 1e5).toFixed(2) + ' L' : n >= 1e3 ? +(n / 1e3).toFixed(1) + 'k' : String(n);

  /* fields: { name: { type:'text'|'enum'|'num'|'date'|'phone', get:r=>v (string|array|number), mode?, label?, aliases? } }
     flags:  { name: { test:r=>bool, label } } */
  function compile(q, spec, asOf) {
    const fields = spec.fields, flags = spec.flags || {}, hay = spec.haystack;
    const alias = {}; for (const k in fields) { alias[k] = k; for (const a of fields[k].aliases || []) alias[a] = k; }
    const groups = [[]], chips = [], warnings = [];
    let pendingChips = [];
    for (let tok of tokenize(q)) {
      if (tok === 'OR' || tok === '|') { if (groups[groups.length - 1].length) { groups.push([]); chips.push(...pendingChips, { kind: 'or', text: 'OR' }); pendingChips = []; } continue; }
      let neg = false;
      if (tok.length > 1 && tok[0] === '-' && !/^-\d/.test(tok)) { neg = true; tok = tok.slice(1); }
      const r = compileTerm(tok, fields, flags, alias, hay, asOf);
      if (!r) continue;
      if (r.error) { warnings.push(r.error); pendingChips.push({ kind: 'warn', text: r.error }); continue; }
      const test = neg ? (x => !r.test(x)) : r.test;
      groups[groups.length - 1].push(test);
      pendingChips.push({ kind: neg ? 'neg' : 'ok', text: (neg ? 'NOT ' : '') + r.label });
    }
    chips.push(...pendingChips);
    const live = groups.filter(g => g.length);
    const test = live.length ? (r => live.some(g => g.every(t => t(r)))) : null;
    return { test, chips, warnings, empty: !live.length };
  }
  function compileTerm(tok, fields, flags, alias, hay, asOf) {
    let m = /^([a-zA-Z_]+)(<=|>=|<|>|=|:)(.*)$/.exec(tok);
    if (m && m[2] === ':' && /^[a-zA-Z]{2,}$/.test(m[1]) && !alias[m[1].toLowerCase()] && !['has', 'missing', 'is', 'not'].includes(m[1].toLowerCase()) && !/^https?$/i.test(m[1]))
      return { error: 'Unknown field “' + m[1] + '”. Use one of: ' + Object.keys(fields).join(', ') };
    if (!m || (!alias[m[1].toLowerCase()] && !['has', 'missing', 'is', 'not'].includes(m[1].toLowerCase()))) {
      // plain word or phrase
      const w = tok.replace(/^"|"$/g, '').trim().toLowerCase(); if (!w) return null;
      const norm = w.replace(/\s+/g, ' ');
      const alt = /^\d+(\.\d)?bhk$/.test(norm) ? norm.replace('bhk', ' bhk') : null;
      return { label: '“' + w + '”', test: r => { const h = hay(r); return h.includes(norm) || (alt && h.includes(alt)); } };
    }
    const key = m[1].toLowerCase(), op = m[2]; let val = m[3].replace(/^"|"$/g, '');
    if (key === 'has' || key === 'missing') {
      const f = alias[val.toLowerCase()];
      if (!f) return { error: 'Unknown field “' + val + '” in ' + key + ':' };
      const F = fields[f];
      const present = r => { const v = F.get(r); return Array.isArray(v) ? v.length > 0 : v !== null && v !== undefined && v !== ''; };
      return { label: (key === 'has' ? 'has ' : 'missing ') + (F.label || f), test: key === 'has' ? present : (r => !present(r)) };
    }
    if (key === 'is' || key === 'not') {
      const fl = flags[val.toLowerCase()];
      if (!fl) return { error: 'Unknown “is:' + val + '”. Try: ' + Object.keys(flags).join(', ') };
      return { label: (key === 'not' ? 'not ' : '') + fl.label, test: key === 'not' ? (r => !fl.test(r)) : fl.test };
    }
    const fname = alias[key], F = fields[fname], label = F.label || fname;
    if (!val) return { error: 'Type a value after ' + key + op };
    if (F.type === 'num') {
      const range = /^([^-.][^]*?)(?:-|\.\.)([^]+)$/.exec(val);
      if (op === ':' && range && parseNum(range[1]) !== null && parseNum(range[2]) !== null) {
        const a = parseNum(range[1]), b = parseNum(range[2]);
        return { label: label + ' ' + fmtN(a) + '–' + fmtN(b), test: r => { const v = F.get(r); return v != null && v >= a && v <= b; } };
      }
      const vals = val.split(',').map(parseNum);
      if (vals.some(v => v === null)) return { error: '“' + val + '” is not a number for ' + label };
      const n = vals[0];
      const ops = { '<': v => v < n, '<=': v => v <= n, '>': v => v > n, '>=': v => v >= n };
      if (ops[op]) return { label: label + ' ' + op + ' ' + fmtN(n), test: r => { const v = F.get(r); return v != null && ops[op](v); } };
      return { label: label + ' = ' + vals.map(fmtN).join(' or '), test: r => { const v = F.get(r); return v != null && vals.some(x => Math.abs(v - x) < 1e-9); } };
    }
    if (F.type === 'date') {
      const u = U();
      const rm = /^(.+?)\.\.(.+)$/.exec(val);
      if (op === ':' && rm) {
        const a = parseDateSpec(rm[1], asOf), b = parseDateSpec(rm[2], asOf);
        if (!a || !b) return { error: 'Cannot read the dates in “' + val + '”' };
        return { label: label + ' ' + u.fmtDate(a.from) + ' – ' + u.fmtDate(b.to), test: r => { const v = F.get(r); return v != null && v >= a.from && v <= b.to; } };
      }
      const d = parseDateSpec(val, asOf);
      if (!d) return { error: 'Cannot read the date “' + val + '” (try 2027-03-31, mar-2027, +60d, today)' };
      const ops = { '<': v => v < d.from, '<=': v => v <= d.to, '>': v => v > d.to, '>=': v => v >= d.from, ':': v => v >= d.from && v <= d.to, '=': v => v >= d.from && v <= d.to };
      const desc = d.from === d.to ? u.fmtDate(d.from) : u.fmtDate(d.from) + ' – ' + u.fmtDate(d.to);
      return { label: label + ' ' + (op === ':' || op === '=' ? 'in ' : op + ' ') + desc, test: r => { const v = F.get(r); return v != null && ops[op](v); } };
    }
    if (F.type === 'phone') {
      const digits = val.replace(/\D/g, ''); if (!digits) return { error: 'Type digits after ' + key + ':' };
      return { label: label + ' has ' + digits, test: r => { const v = F.get(r); return (Array.isArray(v) ? v : [v]).some(x => String(x || '').replace(/\D/g, '').includes(digits)); } };
    }
    // text / enum
    const parts = val.split(',').map(s => s.trim()).filter(Boolean);
    const ms = parts.map(p => {
      if (F.match) return F.match(p);
      return textMatcher(p, F.type === 'enum' ? (F.mode || 'start') : (F.mode || 'contains'));
    });
    const test = r => { const v = F.get(r); const arr = Array.isArray(v) ? v : [v]; return arr.some(x => x != null && x !== '' && ms.some(fn => fn(x))); };
    return { label: label + ': ' + parts.join(' or '), test };
  }
  // enum mode 'start': value starts a word in the field (wing:a matches "A" and "A Wing", not "East")
  const _tm = textMatcher;
  textMatcher = function (val, mode) {
    if (mode === 'start') { const v = val.toLowerCase().replace(/[.+?^${}()|[\]\\]/g, '\\$&'); if (val.startsWith('=') || val.includes('*')) return _tm(val, 'contains'); const re = new RegExp('(^|[^a-z0-9])' + v, 'i'); return s => re.test(String(s)); }
    return _tm(val, mode);
  };
  PIM.query = { compile, tokenize, parseDateSpec };
})(typeof globalThis !== 'undefined' ? globalThis : this);
