/* ===================== Drawers (record details) ===================== */
function openRec(kind, id) { S.drawer.push({ kind, id }); renderDrawer(); }
function closeDrawer(all) { if (all) S.drawer = []; else S.drawer.pop(); renderDrawer(); }
function recLabel(r) {
  if (!r) return '';
  if (r.kind === 'unit') return [r.bname, wingLabel(r.wing), r.flat && 'Flat ' + r.flat].filter(Boolean).join(' · ');
  if (r.kind === 'agreement') return (r.tenant || 'Agreement') + ' — ' + [r.bname, r.wing, r.flat].filter(Boolean).join(' ');
  return r.name || '';
}
const kv = rows => html`<dl class="kv">${rows.filter(r => r && r[1] !== '' && r[1] !== null && r[1] !== undefined && !(r[1] instanceof Raw && !r[1].s)).map(([k, v]) => html`<dt>${k}</dt><dd>${v}</dd>`)}</dl>`;
function termBar(start, end) {
  if (start == null || end == null || end <= start) return '';
  const p = Math.max(0, Math.min(1, (S.asOf - start) / (end - start)));
  return html`<div class="bar" title="${Math.round(p * 100)}% of the term has passed"><i style="width:${(p * 100).toFixed(1)}%"></i></div><div class="small muted">${Math.round(p * 100)}% of the term has passed</div>`;
}
function issuesHTML(r) {
  if (!r.issues || !r.issues.length) return '';
  return html`<div class="dsec"><h4>Data check</h4>${r.issues.map(i => html`<div class="issue-li"><span class="sev ${i.sev}"></span><div><b>${i.title}</b>${i.msg ? html`<span class="muted"> — ${i.msg}</span>` : ''}<div class="small faint">${i.how}</div></div></div>`)}</div>`;
}
function agrButton(a, sub) {
  return html`<button data-open-agr="${a.id}"><span class="t">${a.tenant || '(tenant not stated)'}</span><span>${statHTML(a.stateLabel)}</span><span class="s">${sub || [a.bname, a.wing, a.flat].filter(Boolean).join(' · ')}</span><span class="s num">${fd(a.start)} → ${fd(a.end)}${a.rent ? ' · ' + inr(a.currentRent || a.rent) : ''}</span></button>`;
}
function renderDrawer() {
  const layer = $('#layer');
  const top = S.drawer[S.drawer.length - 1];
  if (!top || !S.model) { setHTML(layer, ''); S.drawer = []; $$('tr.sel').forEach(t => t.classList.remove('sel')); return; }
  const m = S.model;
  let r, head, body;
  if (top.kind === 'unit') { r = m.unitById.get(top.id); if (r) [head, body] = unitDrawer(r); }
  else if (top.kind === 'agr') { r = m.agrById.get(top.id); if (r) [head, body] = agrDrawer(r); }
  else if (top.kind === 'client') { r = m.clientById.get(top.id); if (r) [head, body] = clientDrawer(r); }
  else if (top.kind === 'building') { r = m.buildingById.get(top.id); if (r) [head, body] = buildingDrawer(r); }
  if (!r) { S.drawer.pop(); renderDrawer(); return; }
  setHTML(layer, html`<div class="scrim" data-act="drawer-close"></div><aside class="drawer" role="dialog" aria-modal="true" aria-label="Details">
    <header>${S.drawer.length > 1 ? html`<button class="btn ghost iconbtn" data-act="drawer-back" aria-label="Back">${ico('back')}</button>` : ''}<div style="flex:1;min-width:0">${head}</div><button class="btn ghost iconbtn" data-act="drawer-close" aria-label="Close">${ico('x')}</button></header>
    <div class="body">${body}</div></aside>`);
  $$('tr.sel').forEach(t => t.classList.remove('sel'));
  const tr = document.querySelector('tr[data-id="' + CSS.escape(top.id) + '"]'); if (tr) tr.classList.add('sel');
  setTimeout(() => { const b = $('.drawer .body'); if (b) b.scrollTop = 0; const c = $('.drawer [data-act=drawer-close]:not(.scrim)'); if (c) c.focus({ preventScroll: true }); }, 0);
}
function unitDrawer(u) {
  const head = html`<h2>${u.bname || '(no building)'} · ${u.wing ? wingLabel(u.wing) + ' · ' : ''}${u.flat || '?'}</h2><div class="sub">${statHTML(u.status)}${u.bhk ? html`<span>${u.bhk}</span>` : ''}${u.area ? html`<span>${num(u.area)} sq ft</span>` : ''}${u.bcode ? html`<span class="faint">${u.bcode}</span>` : ''}</div>`;
  const hist = u.registry || [];
  const listing = listingText(u);
  const body = html`
    ${u.lapsed ? html`<div class="callout">The agreement ended on <b>${fd(u.end)}</b> but the flat is still marked Rental. Renewed? Update the dates. Moved out? Mark it Vacant.</div>` : ''}
    ${u.status === 'Rental' ? html`<div class="dsec"><h4>Tenancy</h4>${kv([['Tenant', u.tenant || html`<span class="faint">not entered</span>`], ['Tenant phone', phonesHTML(u.tenantPhones)], ['Start', fd(u.start)], ['End', u.end != null ? html`${fd(u.end)} ${urgHTML(u.daysLeft, u.urg)}` : html`<span style="color:var(--crit)">missing</span>`], ['Available from', u.freeFrom != null ? fd(u.freeFrom) : ''], ['Rent / month', inr(u.rent)]])}${termBar(u.start, u.end)}</div>`
      : u.status === 'Vacant' ? html`<div class="dsec"><h4>Availability</h4>${kv([['Available', 'Now'], ['Asking rent', inr(u.rent)], ['Rent per sq ft', u.rentPerSqft ? '₹' + num(u.rentPerSqft, 1) : '']])}</div>` : ''}
    <div class="dsec"><h4>Owner</h4>${kv([['Owner', u.owner], ['Phone', phonesHTML(u.ownerPhones)], ['Email', u.ownerEmail ? html`<a href="mailto:${u.ownerEmail}">${u.ownerEmail}</a>` : '']])}</div>
    <div class="dsec"><h4>Registered agreements on record <span class="badge">${hist.length}</span></h4>
      ${!u.ukey ? html`<p class="muted small">Building or flat number missing, so this flat can’t be matched to the registry.</p>` : !hist.length ? html`<p class="muted small">No registered agreement for ${u.bcode || u.bname} ${u.wing ? u.wing + '-' : ''}${u.flat} in the loaded files.</p>` : html`<div class="hist">${hist.slice(0, 12).map(a => agrButton(a, a.tenantType))}</div>${hist.length > 12 ? html`<button class="link" data-goq="agreements" data-q="${'code:' + (u.bcode || '') + ' flat:' + u.flat}">Show all ${hist.length}</button>` : ''}`}
    </div>
    ${u.files.length ? html`<div class="dsec"><h4>Documents</h4>${u.files.map(f => html`<div style="display:flex;gap:8px;align-items:center;padding:4px 0">${filesHTML([f])}<button class="btn sm" data-act="doc" data-name="${f}">${ico('eye')}Open</button></div>`)}</div>` : ''}
    <div class="dsec"><h4>Details</h4>${kv([['Building', u.bname], ['Code', u.bcode], ['Wing', u.wing], ['Flat', u.flat], ['Floor', u.floor], ['BHK', u.bhk], ['Area', u.area ? num(u.area) + ' sq ft' : ''], ['Remarks', u.remarks], ['Description', u.description], ['Read from', srcText(u)]])}</div>
    ${issuesHTML(u)}
    <div class="dsec" style="display:flex;gap:8px;flex-wrap:wrap">${u.bkey ? html`<button class="btn sm" data-open-bld="${'b:' + u.bkey}">${ico('building')}Building</button>` : ''}${listing ? html`<button class="btn sm" data-act="copy" data-text="${listing}">${ico('copy')}Copy listing text</button>` : ''}<button class="btn sm" data-act="copy" data-text="${fullText(u)}">${ico('copy')}Copy all details</button></div>`;
  return [head, body];
}
function listingText(u) {
  if (!(u.status === 'Vacant' || (u.status === 'Rental' && u.daysLeft != null && u.daysLeft <= 120))) return '';
  return [u.bhk + ' for rent' + (u.area ? ', ' + num(u.area) + ' sq ft' : ''), u.bname + (u.wing ? ', Wing ' + u.wing : '') + (u.floor != null ? ', floor ' + u.floor : ''), 'Available ' + (u.status === 'Vacant' ? 'now' : 'from ' + fd(u.freeFrom)), u.rent ? 'Rent ' + inr(u.rent) + ' per month' : '', u.remarks].filter(Boolean).join('\n');
}
function fullText(r) {
  const L = r.kind === 'unit' ? LISTS.flats : LISTS.agreements;
  return L.columns.filter(c => c.label).map(c => { const v = c.get(r); const s = v == null || v === '' ? '' : c.date ? fd(v) : c.fmt ? c.fmt(v) : String(v); return s ? c.label + ': ' + s : ''; }).filter(Boolean).join('\n');
}
function escalationTable(a) {
  if (a.escalation.length < 2 || a.start == null) return '';
  return html`<table class="table-lite" style="margin-top:6px"><thead><tr><th>Period</th><th>From</th><th class="r">Rent / month</th></tr></thead><tbody>${a.escalation.map((v, i) => { const f = U.addMonths(a.start, 12 * i); const cur = a.state === 'Active' && a.rentStep === i; return html`<tr ${cur ? raw('style="font-weight:650"') : ''}><td>Year ${i + 1}${cur ? ' (now)' : ''}</td><td>${fd(f)}</td><td class="r">${inr(v)}</td></tr>`; })}</tbody></table><div class="small faint">Escalation steps assumed every 12 months from the start date.</div>`;
}
function agrDrawer(a) {
  const m = S.model, unit = a.ukey ? m.unitByKey.get(a.ukey) : null, client = m.clientById.get('c:' + a.clientKey);
  const hist = (a.ukey ? m.byUnit.get(a.ukey) || [] : []).filter(x => x !== a);
  const others = client ? client.agreements.filter(x => x !== a) : [];
  const head = html`<h2>${a.tenant || '(tenant not stated)'}</h2><div class="sub">${groupTag(a.tenantGroup)}${statHTML(a.stateLabel)}<span>${[a.bname, wingLabel(a.wing), a.flat && 'Flat ' + a.flat].filter(Boolean).join(' · ')}</span></div>`;
  const body = html`
    ${a.superseded ? html`<div class="callout">Still within its dates, but a later agreement on the same flat (<b>${a.superseded.tenant}</b>, from ${fd(a.superseded.start)}) has started. The later one is treated as the current tenancy. <button class="link" data-open-agr="${a.superseded.id}">Open it</button></div>` : ''}
    <div class="dsec"><h4>Term</h4>${kv([['Start', fd(a.start)], ['End', a.end != null ? html`${fd(a.end)} ${a.current ? urgHTML(a.daysLeft, a.urg) : ''}` : html`<span style="color:var(--crit)">not stated</span>`], ['Tenure', a.tenure ? a.tenure + ' months' : ''], ['Free from', a.current && a.freeFrom != null ? fd(a.freeFrom) : '']])}${a.state === 'Active' ? termBar(a.start, a.end) : ''}</div>
    <div class="dsec"><h4>Money</h4>${kv([['Monthly rent (start)', inr(a.rent)], ['Rent now (est.)', a.state === 'Active' && a.currentRent !== a.rent ? inr(a.currentRent) : ''], ['Security deposit', inr(a.deposit)], ['Stamp duty', inr(a.stampDuty)], ['Registration fees', inr(a.regFees)]])}${escalationTable(a)}</div>
    <div class="dsec"><h4>Property</h4>${kv([['Building', a.bname], ['Code', a.bcode], ['Wing', a.wing], ['Flat / unit', a.flat || a.flatRaw], ['Floor', a.floorText || a.floor], ['Property type', a.propType], ['Locality', a.locality], ['Owner (licensor)', a.owner]])}
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">${unit ? html`<button class="btn sm" data-open-unit="${unit.id}">Open flat in sheet</button>` : ''}${a.bkey ? html`<button class="btn sm" data-open-bld="${'b:' + a.bkey}">${ico('building')}Building</button>` : ''}</div></div>
    <div class="dsec"><h4>Parties</h4>${kv([['Client', a.tenant], ['Category', a.tenantType], ['Name as registered', a.tenantRegistered !== a.tenant ? a.tenantRegistered : ''], ['Signatories / POA', a.signatories], ['Joint licensees', a.coTenants.length ? a.coTenants.join('; ') : '']])}${client ? html`<button class="btn sm" style="margin-top:8px" data-open-client="${client.id}">Client profile · ${plural(client.stats.agr, 'agreement')}</button>` : ''}</div>
    <div class="dsec"><h4>Registration</h4>${kv([['Agreement type', a.agrType], ['Document no.', a.docNo], ['Registered on', fd(a.regDate)], ['Executed on', fd(a.execDate)], ['Sub-registrar', a.sro], ['Registration year', a.regYear]])}</div>
    ${a.description || a.notes ? html`<div class="dsec"><h4>Description &amp; notes</h4>${a.description ? html`<p style="margin:0 0 6px">${a.description}</p>` : ''}${a.notes ? html`<p class="small muted" style="margin:0">${a.notes}</p>` : ''}</div>` : ''}
    ${hist.length ? html`<div class="dsec"><h4>Other agreements on this flat <span class="badge">${hist.length}</span></h4><div class="hist">${hist.slice(0, 10).map(x => agrButton(x, x.tenantType))}</div></div>` : ''}
    ${others.length ? html`<div class="dsec"><h4>Other agreements of this client <span class="badge">${others.length}</span></h4><div class="hist">${others.slice(0, 8).map(x => agrButton(x))}</div></div>` : ''}
    ${a.files.length ? html`<div class="dsec"><h4>Documents</h4>${a.files.map(f => html`<div style="display:flex;gap:8px;align-items:center;padding:4px 0">${filesHTML([f])}<button class="btn sm" data-act="doc" data-name="${f}">${ico('eye')}Open</button></div>`)}</div>` : ''}
    <div class="dsec"><h4>Source</h4><div class="small muted">${srcText(a)}</div></div>
    ${issuesHTML(a)}
    <div class="dsec"><button class="btn sm" data-act="copy" data-text="${fullText(a)}">${ico('copy')}Copy all details</button></div>`;
  return [head, body];
}
function clientDrawer(c) {
  const ags = c.agreements.slice().sort((x, y) => (y.current - x.current) || ((y.end ?? -1e9) - (x.end ?? -1e9)));
  const cur = ags.filter(a => a.current), past = ags.filter(a => !a.current);
  const head = html`<h2>${c.name}</h2><div class="sub">${groupTag(c.group)}${c.type !== c.group ? html`<span>${c.type}</span>` : ''}</div>`;
  const s = c.stats;
  const body = html`<div class="kpis" style="margin-top:12px;grid-template-columns:repeat(2,minmax(0,1fr))">
      <div class="kpi"><div class="l">Agreements</div><div class="v">${num(s.agr)}</div><div class="s">${num(s.unitCount)} flats / units</div></div>
      <div class="kpi"><div class="l">Current</div><div class="v">${num(s.current || 0)}</div><div class="s">${s.nextEnd != null ? 'next ends ' + fd(s.nextEnd) : 'no current agreement'}</div></div>
      <div class="kpi"><div class="l">Current rent / month</div><div class="v">${inrShort(s.activeRent || 0)}</div><div class="s">${s.deposit ? inrShort(s.deposit) + ' deposits' : ''}</div></div>
      <div class="kpi"><div class="l">Relationship</div><div class="v" style="font-size:16px">${fd(s.first) || '—'}</div><div class="s">first · latest ${fd(s.last)}</div></div></div>
    <div class="dsec"><h4>Current agreements <span class="badge">${cur.length}</span></h4>${cur.length ? html`<div class="hist">${cur.map(a => agrButton(a))}</div>` : html`<p class="muted small">None as of ${fd(S.asOf)}.</p>`}</div>
    ${past.length ? html`<div class="dsec"><h4>Earlier agreements <span class="badge">${past.length}</span></h4><div class="hist">${past.slice(0, 25).map(a => agrButton(a))}</div>${past.length > 25 ? html`<p class="small muted">and ${past.length - 25} more — <button class="link" data-goq="agreements" data-q="${'client:"' + c.name + '"'}">show all</button></p>` : ''}</div>` : ''}
    <div class="dsec"><h4>Buildings</h4><p style="margin:0">${[...s.buildings].join(', ') || '—'}</p></div>
    <div class="dsec"><button class="btn sm" data-goq="agreements" data-q="${'client:"' + c.name.replace(/"/g, '') + '"'}">Show in Agreements list</button></div>`;
  return [head, body];
}
function buildingDrawer(b) {
  const s = b.stats;
  const head = html`<h2>${b.name}</h2><div class="sub">${b.code ? html`<span class="mono">${b.code}</span>` : html`<span class="faint">no building code</span>`}${b.inMaster ? html`<span class="tag">master list</span>` : ''}${b.similar ? html`<span class="tag" style="background:var(--warn-soft)">looks like ${b.similar.name}</span>` : ''}</div>`;
  // unit map: inventory + registry units
  const units = new Map();
  for (const u of b.units) units.set(u.ukey || u.id, { wing: u.wing || '—', flat: u.flat, inv: u });
  for (const a of b.agreements) if (a.ukey) { const e = units.get(a.ukey) || { wing: a.wing || '—', flat: a.flat }; (e.ags || (e.ags = [])).push(a); units.set(a.ukey, e); }
  const wings = new Map(); for (const e of units.values()) { if (!wings.has(e.wing)) wings.set(e.wing, []); wings.get(e.wing).push(e); }
  const tile = e => {
    if (e.inv) { const u = e.inv; return html`<span class="tile ${u.status}" data-open-unit="${u.id}" tabindex="0" data-tip="${u.flat + ' · ' + u.status + (u.tenant ? '\n' + u.tenant : '') + (e.ags ? '\n' + e.ags.length + ' registered agreements' : '')}">${u.flat}${u.urg && ['lapsed', 'd30', 'd60', 'd90'].includes(u.urg) ? html`<i class="u ${u.urg}"></i>` : ''}</span>`; }
    const cur = e.ags.find(a => a.current), latest = e.ags[0];
    const pick = cur || latest;
    return html`<span class="tile ${cur ? 'Reg' : 'Free'}" data-open-agr="${pick.id}" tabindex="0" data-tip="${e.flat + (cur ? '\nLet to ' + cur.tenant + ' until ' + fd(cur.end) : '\nNo current agreement · last: ' + (latest.tenant || '') + ' to ' + fd(latest.end))}">${e.flat}${cur && cur.urg && ['d30', 'd60', 'd90'].includes(cur.urg) ? html`<i class="u ${cur.urg}"></i>` : ''}</span>`;
  };
  const exp = b.agreements.filter(a => a.current && a.daysLeft <= 120).sort((x, y) => x.end - y.end);
  const body = html`<div class="kpis" style="margin-top:12px;grid-template-columns:repeat(2,minmax(0,1fr))">
      <div class="kpi"><div class="l">Flats in sheet</div><div class="v">${num(s.units)}</div><div class="s">${num(s.rental)} rental · ${num(s.vacant)} vacant · ${num(s.self)} self</div></div>
      <div class="kpi"><div class="l">Current tenancies (registry)</div><div class="v">${num(s.current || 0)}</div><div class="s">${num(s.regUnits.size)} units on record · ${num(s.agr)} agreements</div></div>
      <div class="kpi"><div class="l">Current rent / month</div><div class="v">${inrShort(s.activeRent || 0)}</div><div class="s">median flat ${s.medianRent ? inrShort(s.medianRent) : '—'}</div></div>
      <div class="kpi"><div class="l">Corporate share</div><div class="v">${s.current ? pct(s.corporate, s.current) : '—'}</div><div class="s">${num(s.expiring90 || 0)} ending within 90 days</div></div></div>
    <div class="dsec"><h4>Flats</h4><div class="legend-inline"><span><span class="sw" style="background:var(--rental)"></span>Rental (sheet)</span><span><span class="sw" style="border:2px dashed var(--vacant)"></span>Vacant</span><span><span class="sw" style="background:var(--self)"></span>Self-occupied</span><span><span class="sw" style="background:var(--reg)"></span>Let per registry</span><span><span class="sw" style="border:2px solid var(--line-2)"></span>No current agreement</span></div>
      ${[...wings.entries()].sort((x, y) => x[0].localeCompare(y[0], 'en', { numeric: true })).map(([w, es]) => html`<div class="swing"><div class="swl">${w === '—' ? '' : wingLabel(w)}</div><div class="tiles">${es.sort((x, y) => cmpVals(x.flat, y.flat)).map(tile)}</div></div>`)}
      ${b.agreements.some(a => !a.ukey) ? html`<p class="small muted">${plural(b.agreements.filter(a => !a.ukey).length, 'agreement')} without a flat number are not shown on the map.</p>` : ''}</div>
    ${exp.length ? html`<div class="dsec"><h4>Ending within 120 days <span class="badge">${exp.length}</span></h4><div class="hist">${exp.slice(0, 15).map(a => agrButton(a))}</div></div>` : ''}
    <div class="dsec" style="display:flex;gap:8px;flex-wrap:wrap">${b.units.length ? html`<button class="btn sm" data-gof="flats" data-building="${b.name}">Flats in list</button>` : ''}${b.agreements.length ? html`<button class="btn sm" data-gof="agreements" data-building="${b.name}">Agreements in list</button>` : ''}</div>`;
  return [head, body];
}

/* ===================== Charts ===================== */
function stackedBars(o) {
  const W = 640, H = o.height || 220, padL = 38, padB = 34, padT = 16, cw = (W - padL - 6) / o.cats.length;
  const totals = o.cats.map((_, i) => o.series.reduce((s, se) => s + (se.vals[i] || 0), 0));
  const max = Math.max(1, ...totals); const step = niceStep(max); const top = Math.ceil(max / step) * step;
  const y = v => padT + (H - padT - padB) * (1 - v / top);
  const ticks = []; for (let v = 0; v <= top; v += step) ticks.push(v);
  const bw = Math.min(34, cw * 0.66);
  return html`<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${o.label || ''}">
    ${ticks.map(t => html`<line class="gl" x1="${padL}" x2="${W - 4}" y1="${y(t)}" y2="${y(t)}"></line><text x="${padL - 6}" y="${y(t) + 4}" text-anchor="end">${t >= 1000 ? num(t / 1000) + 'k' : num(t)}</text>`)}
    ${o.cats.map((c, i) => { let acc = 0; const x = padL + cw * i + (cw - bw) / 2; return html`<g class="bar" ${o.act ? raw(o.act(i)) : ''}><title>${c}: ${o.series.map(s => s.name + ' ' + num(s.vals[i] || 0)).join(', ')}</title>${o.series.map(s => { const v = s.vals[i] || 0; if (!v) return ''; const y1 = y(acc + v), y0 = y(acc); acc += v; return html`<rect x="${x}" y="${y1}" width="${bw}" height="${Math.max(0, y0 - y1 - 1)}" rx="2" fill="${s.color}"></rect>`; })}${totals[i] ? html`<text class="v" x="${x + bw / 2}" y="${y(totals[i]) - 4}" text-anchor="middle">${num(totals[i])}</text>` : ''}<text x="${x + bw / 2}" y="${H - padB + 15}" text-anchor="middle">${c}</text></g>`; })}
    <line class="ax" x1="${padL}" x2="${W - 4}" y1="${y(0)}" y2="${y(0)}"></line></svg>
    <div class="legend-inline" style="margin-top:4px">${o.series.filter(s => s.vals.some(Boolean)).map(s => html`<span><span class="sw" style="background:${s.color}"></span>${s.name}</span>`)}</div>`;
}
function niceStep(max) { const raw0 = max / 5, p = Math.pow(10, Math.floor(Math.log10(raw0 || 1))); for (const m of [1, 2, 2.5, 5, 10]) if (raw0 <= m * p) return m * p; return 10 * p; }
function hbars(items, valFmt) {
  const max = Math.max(1, ...items.map(i => i.total));
  return html`<div class="hbars">${items.map(i => html`<div class="hrow">${i.act ? html`<button class="nm" ${raw(i.act)} title="${i.label}">${i.label}</button>` : html`<span class="nm" title="${i.label}">${i.label}</span>`}<div class="htrack">${i.segs.map(s => s.v ? html`<span class="hseg" style="width:${(100 * s.v / max).toFixed(2)}%;background:${s.c}" title="${s.n}: ${valFmt ? valFmt(s.v) : num(s.v)}"></span>` : '')}</div><span class="val">${valFmt ? valFmt(i.total) : num(i.total)}</span></div>`)}</div>`;
}
const GROUP_COLORS = { Corporate: 'var(--corp)', 'Entity / Institution': 'var(--ent)', Individual: 'var(--ind)', Unknown: 'var(--unk)' };

/* ===================== Overview ===================== */
function renderOverview() {
  const m = S.model, a = S.asOf;
  const units = m.units, ags = m.agreements;
  const uc = { Rental: 0, Vacant: 0, 'Self-Occupied': 0, Unknown: 0 }; units.forEach(u => uc[u.status]++);
  const lapsed = units.filter(u => u.lapsed), invEnd60 = units.filter(u => u.status === 'Rental' && u.daysLeft != null && u.daysLeft >= 0 && u.daysLeft <= 60);
  const deeds = new Set(ags.map(x => x.dupKey)).size;
  const cur = ags.filter(x => x.current), curPrim = cur.filter(x => x.primary);
  const rentRoll = curPrim.reduce((s, x) => s + (x.currentRent || 0), 0);
  const corpRent = curPrim.filter(x => x.tenantGroup === 'Corporate').reduce((s, x) => s + (x.currentRent || 0), 0);
  const exp90 = cur.filter(x => x.daysLeft <= 90);
  const largeCur = curPrim.filter(x => x.large), largeRent = largeCur.reduce((s, x) => s + (x.currentRent || 0), 0);
  const clientsCur = m.clientList.filter(c => c.stats.current).length;
  const invRent = units.filter(u => u.status === 'Rental').reduce((s, u) => s + (u.rent || 0), 0);
  const K = (l, v, s, act) => act ? html`<button class="kpi" ${raw(act)}><div class="l">${l}</div><div class="v num">${v}</div><div class="s">${s}</div></button>` : html`<div class="kpi"><div class="l">${l}</div><div class="v num">${v}</div><div class="s">${s}</div></div>`;
  // insights
  const ins = [];
  if (lapsed.length) ins.push(['action', html`<b>${plural(lapsed.length, 'flat')}</b> still marked Rental although the agreement has ended. Renewed, or free now?`, 'flats', 'is:lapsed']);
  const mism = units.filter(u => u.issues.some(i => i.code === 'INV_VS_REG_ACTIVE'));
  if (mism.length) ins.push(['action', html`<b>${plural(mism.length, 'flat')}</b> marked Vacant or Self-Occupied, but the registry shows a current agreement.`, 'flats', 'is:mismatch']);
  if (invEnd60.length) ins.push(['watch', html`<b>${plural(invEnd60.length, 'tenancy', 'tenancies')}</b> in the flats sheet end within 60 days — start renewal talks.`, 'flats', 'status:rental end<=+60d']);
  if (exp90.length) ins.push(['watch', html`<b>${plural(exp90.length, 'registered agreement')}</b> end within 90 days (${inrShort(exp90.filter(x => x.primary).reduce((s, x) => s + (x.currentRent || 0), 0))} / month).`, 'agreements', 'is:expiring']);
  if (uc.Vacant) ins.push(['info', html`<b>${plural(uc.Vacant, 'flat')}</b> vacant now, asking ${inrShort(units.filter(u => u.status === 'Vacant').reduce((s, u) => s + (u.rent || 0), 0))} / month in total.`, 'flats', 'is:vacant']);
  const sup = ags.filter(x => x.superseded).length;
  if (sup) ins.push(['info', html`<b>${plural(sup, 'agreement')}</b> are still within their dates but were replaced by a later agreement on the same flat; only the later one is counted as current.`, 'agreements', 'is:superseded']);
  const top = m.clientList.filter(c => c.stats.activeRent).sort((x, y) => y.stats.activeRent - x.stats.activeRent);
  if (top.length && rentRoll) { const t5 = top.slice(0, 5).reduce((s, c) => s + c.stats.activeRent, 0); ins.push(['info', html`Top 5 clients pay <b>${pct(t5, rentRoll)}</b> of the current registered rent. Largest: ${top[0].name} (${inrShort(top[0].stats.activeRent)} / month).`, 'clients', 'is:current']); }
  if (largeCur.length && rentRoll) ins.push(['watch', html`<b>${plural(largeCur.length, 'current agreement')}</b> each have a monthly rent of ₹20 lakh or more and make up <b>${pct(largeRent, rentRoll)}</b> of the current rent. Check they are monthly figures for a single unit.`, 'agreements', 'is:current is:large']);
  const errs = m.issueCount.error;
  if (errs) ins.push(['action', html`<b>${plural(errs, 'data error')}</b> found (missing dates, duplicates, unreadable values). Fix them in Excel for accurate results.`, 'checks', '']);
  else ins.push(['good', html`No blocking data errors in the loaded files.`, 'checks', '']);
  // expiry chart, next 12 months
  const months = []; for (let i = 0; i < 12; i++) { const d = U.addMonths(U.monthStart(a), i); const yy = U.ymd(d); months.push({ from: d, to: U.monthEnd(d), label: U.MON[yy.m - 1] + (yy.m === 1 || i === 0 ? " '" + String(yy.y).slice(2) : ''), iso: yy.y + '-' + String(yy.m).padStart(2, '0') }); }
  const inMonth = (dn, mo) => dn != null && dn >= mo.from && dn <= mo.to;
  const expSeries = [];
  if (units.length) expSeries.push({ name: 'Flats sheet', color: 'var(--vacant)', vals: months.map(mo => units.filter(u => u.status === 'Rental' && inMonth(u.end, mo)).length) });
  if (ags.length) for (const g of ['Corporate', 'Entity / Institution', 'Individual']) expSeries.push({ name: 'Registry · ' + g, color: GROUP_COLORS[g], vals: months.map(mo => cur.filter(x => x.primary && x.tenantGroup === g && inMonth(x.end, mo)).length) });
  // starts per year
  const years = [...new Set(ags.filter(x => x.start != null).map(x => U.ymd(x.start).y))].sort().slice(-8);
  const startSeries = ['Corporate', 'Entity / Institution', 'Individual'].map(g => ({ name: g, color: GROUP_COLORS[g], vals: years.map(y => ags.filter(x => x.primary && x.tenantGroup === g && x.start != null && U.ymd(x.start).y === y).length) }));
  const topB = m.buildingList.filter(b => b.stats.current).sort((x, y) => y.stats.current - x.stats.current).slice(0, 12);
  const byGroupB = b => ['Corporate', 'Entity / Institution', 'Individual'].map(g => ({ n: g, c: GROUP_COLORS[g], v: b.agreements.filter(x => x.current && x.tenantGroup === g).length }));
  const bhkRows = (() => { const g = new Map(); for (const u of units) if (u.rent && u.bhk && (u.status === 'Rental' || u.status === 'Vacant')) { if (!g.has(u.bhk)) g.set(u.bhk, []); g.get(u.bhk).push(u); } return [...g.entries()].sort((x, y) => (U.normBhk(x[0]).n ?? 99) - (U.normBhk(y[0]).n ?? 99)); })();
  setHTML($('#view'), html`<div class="scroll"><div class="page">
    <div class="pagehead"><div><h1>Overview</h1><p>As of ${fd(a)} · ${plural(S.sources.filter(s => s.status === 'ok').length, 'file')} loaded${S.sources.some(s => s.encrypted) ? ' · encrypted data unlocked on this device' : ''}</p></div><span class="sp"></span><button class="btn sm no-print" data-act="print">${ico('print')}Print</button></div>
    ${units.length ? html`<div class="sectitle">Flats sheet</div><div class="kpis">
      ${K('Flats tracked', num(units.length), html`${num(uc.Rental)} rental · ${num(uc.Vacant)} vacant · ${num(uc['Self-Occupied'])} self`, 'data-goq="flats" data-q=""')}
      ${K('Vacant now', num(uc.Vacant), pct(uc.Vacant, units.length) + ' of flats', 'data-goq="flats" data-q="is:vacant"')}
      ${K('Ending ≤ 60 days', num(invEnd60.length), lapsed.length ? num(lapsed.length) + ' already lapsed' : 'none lapsed', 'data-goq="flats" data-q="status:rental end<=+60d"')}
      ${K('Rent roll (sheet)', inrShort(invRent), 'per month, rental flats', 'data-goq="flats" data-q="is:rental"')}</div>` : ''}
    ${ags.length ? html`<div class="sectitle">Registered agreements</div><div class="kpis">
      ${K('Agreements on record', num(deeds), num(ags.length) + ' rows · ' + num(m.clientList.length) + ' clients', 'data-goq="agreements" data-q=""')}
      ${K('Current tenancies', num(cur.length), 'in ' + num(new Set(cur.map(x => x.bkey)).size) + ' buildings', 'data-goq="agreements" data-q="is:current"')}
      ${K('Current rent / month', inrShort(rentRoll), largeCur.length ? 'incl. ' + inrShort(largeRent) + ' from ' + plural(largeCur.length, 'agreement') + ' over ₹20 L' : 'corporate ' + pct(corpRent, rentRoll) + ' · estimated with escalations', 'data-goq="agreements" data-q="is:current"')}
      ${K('Ending ≤ 90 days', num(exp90.length), inrShort(exp90.filter(x => x.primary).reduce((s, x) => s + (x.currentRent || 0), 0)) + ' / month at stake', 'data-goq="agreements" data-q="is:expiring"')}
      ${K('Clients with a current tenancy', num(clientsCur), num(m.clientList.filter(c => c.stats.current && c.group === 'Corporate').length) + ' corporate', 'data-goq="clients" data-q="is:current"')}</div>` : ''}
    <div class="sectitle">What the data suggests</div>
    <div class="insights">${ins.map(([k, t, tab, q]) => html`<div class="insight ${k}"><div class="t">${t}</div>${tab ? html`<button class="btn sm no-print" ${tab === 'checks' ? raw('data-tab="checks"') : raw('data-goq="' + tab + '" data-q="' + esc(q) + '"')}>Show</button>` : ''}</div>`)}</div>
    <div class="grid2" style="margin-top:14px">
      <div class="card"><h2>Tenancies ending, next 12 months</h2><p class="sub">Click a month to list them.</p>${stackedBars({ cats: months.map(x => x.label), series: expSeries, label: 'Tenancies ending by month', act: i => 'data-goq="' + (ags.length ? 'agreements' : 'flats') + '" data-q="' + (ags.length ? 'is:current ' : 'status:rental ') + 'end:' + months[i].iso + '"' })}</div>
      ${ags.length ? html`<div class="card"><h2>Agreements by start year</h2><p class="sub">Each registered document counted once.</p>${stackedBars({ cats: years.map(String), series: startSeries, label: 'Agreements by start year', act: i => 'data-goq="agreements" data-q="year:' + years[i] + '"' })}</div>`
      : html`<div class="card"><h2>Rent by BHK type</h2><p class="sub">Median of rental and vacant (asking) flats.</p><table class="table-lite"><thead><tr><th>BHK</th><th class="r">Flats</th><th class="r">Median rent</th><th class="r">Median ₹/sq ft</th></tr></thead><tbody>${bhkRows.map(([k, us]) => html`<tr><td>${k}</td><td class="r">${us.length}</td><td class="r">${inr(U.median(us.map(u => u.rent)))}</td><td class="r">${num(U.median(us.filter(u => u.rentPerSqft).map(u => u.rentPerSqft)) || 0, 1)}</td></tr>`)}</tbody></table></div>`}
    </div>
    ${ags.length ? html`<div class="grid2" style="margin-top:14px">
      <div class="card"><h2>Buildings by current tenancies</h2><p class="sub">Top ${topB.length}. Click a name for the building view.</p>${hbars(topB.map(b => ({ label: b.name, total: b.stats.current, segs: byGroupB(b), act: 'data-open-bld="' + esc(b.id) + '"' })))}</div>
      <div class="card"><h2>Largest clients by current rent</h2><p class="sub">Estimated monthly rent including escalations.</p>${hbars(top.slice(0, 12).map(c => ({ label: c.name, total: c.stats.activeRent, segs: [{ n: c.group, c: GROUP_COLORS[c.group], v: c.stats.activeRent }], act: 'data-open-client="' + esc(c.id) + '"' })), inrShort)}</div></div>` : ''}
    ${units.length && ags.length ? html`<div class="card" style="margin-top:14px"><h2>Rent by BHK type (flats sheet)</h2><p class="sub">Median of rental and vacant (asking) flats.</p><table class="table-lite"><thead><tr><th>BHK</th><th class="r">Flats</th><th class="r">Median rent</th><th class="r">Median ₹/sq ft</th></tr></thead><tbody>${bhkRows.map(([k, us]) => html`<tr data-open data-goq="flats" data-q="${'bhk:' + (U.normBhk(k).n ?? k)}"><td>${k}</td><td class="r">${us.length}</td><td class="r">${inr(U.median(us.map(u => u.rent)))}</td><td class="r">${num(U.median(us.filter(u => u.rentPerSqft).map(u => u.rentPerSqft)) || 0, 1)}</td></tr>`)}</tbody></table></div>` : ''}
  </div></div>`);
}

/* ===================== Renewals ===================== */
S.ren = { days: 90, src: 'both' };
function renderRenewals() {
  const m = S.model, D = S.ren.days;
  const buckets = [['lapsed', 'Lapsed (ended, not updated)', d => d < 0], ['d30', 'Ending within 30 days', d => d >= 0 && d <= 30], ['d60', '31–60 days', d => d > 30 && d <= 60], ['d90', '61–90 days', d => d > 60 && d <= 90], ['d180', '91–180 days', d => d > 90 && d <= 180], ['ok', '181–365 days', d => d > 180 && d <= 365]].filter(b => b[0] === 'lapsed' || { d30: 30, d60: 60, d90: 90, d180: 180, ok: 365 }[b[0]] <= Math.max(D, 30) || ({ d60: 31, d90: 61, d180: 91, ok: 181 }[b[0]] || 0) <= D);
  const inv = m.units.filter(u => u.status === 'Rental' && u.daysLeft != null && u.daysLeft <= D);
  const reg = m.agreements.filter(a => a.current && a.primary && a.daysLeft <= D);
  const regTable = list => html`<div class="boxwrap"><table class="grid compact"><thead><tr><th>Client</th><th>Type</th><th>Building · flat</th><th>End</th><th class="r">Days</th><th class="r">Rent now</th><th>Owner</th><th>Doc no.</th></tr></thead><tbody>${list.sort((x, y) => x.end - y.end).map(a => html`<tr data-ren-agr="${a.id}" style="cursor:pointer"><td class="b clip">${a.tenant}</td><td>${groupTag(a.tenantGroup)}</td><td>${[a.bname, a.wing, a.flat].filter(Boolean).join(' · ')}</td><td>${fd(a.end)}</td><td class="r">${urgHTML(a.daysLeft, a.urg)}</td><td class="r num">${inr(a.currentRent)}</td><td class="clip">${a.owner}</td><td class="mono">${a.docNo}</td></tr>`)}</tbody></table></div>`;
  const invTable = list => html`<div class="boxwrap"><table class="grid compact"><thead><tr><th>Flat</th><th>Tenant</th><th>Tenant phone</th><th>Owner</th><th>Owner phone</th><th>End</th><th class="r">Days</th><th class="r">Rent</th><th>File</th></tr></thead><tbody>${list.sort((x, y) => x.end - y.end).map(u => html`<tr data-ren-unit="${u.id}" style="cursor:pointer"><td class="b">${[u.bname, u.wing, u.flat].filter(Boolean).join(' · ')}</td><td class="clip">${u.tenant}</td><td>${phonesHTML(u.tenantPhones)}</td><td class="clip">${u.owner}</td><td>${phonesHTML(u.ownerPhones)}</td><td>${fd(u.end)}</td><td class="r">${urgHTML(u.daysLeft, u.urg)}</td><td class="r num">${inr(u.rent)}</td><td>${filesHTML(u.files, true)}</td></tr>`)}</tbody></table></div>`;
  const section = (title, list, table, dayOf) => !list.length ? html`<p class="muted">Nothing ends within ${D} days.</p>` : buckets.map(([k, l, t]) => { const g = list.filter(x => t(dayOf(x))); return g.length ? html`<div class="rgroup"><h2><span class="urg ${k}">${l}</span><span class="badge">${g.length}</span></h2>${table(g)}</div>` : ''; });
  setHTML($('#view'), html`<div class="scroll"><div class="page">
    <div class="pagehead"><div><h1>Renewals</h1><p>Agreements ending soon, as of ${fd(S.asOf)}. Click a row for details and phone numbers.</p></div><span class="sp"></span>
      <label class="no-print">Window <select data-act="ren-days">${[30, 60, 90, 180, 365].map(d => html`<option value="${d}" ${d === D ? raw('selected') : ''}>${d} days</option>`)}</select></label>
      ${m.units.length && m.agreements.length ? html`<div class="seg no-print" role="group"><button data-act="ren-src" data-v="both" aria-pressed="${S.ren.src === 'both'}">Both</button><button data-act="ren-src" data-v="inv" aria-pressed="${S.ren.src === 'inv'}">Flats sheet</button><button data-act="ren-src" data-v="reg" aria-pressed="${S.ren.src === 'reg'}">Registry</button></div>` : ''}
      <button class="btn sm no-print" data-act="print">${ico('print')}Print</button></div>
    ${m.units.length && S.ren.src !== 'reg' ? html`<h2 style="font-size:16px;margin:8px 0 10px">Flats sheet <span class="badge">${inv.length}</span></h2>${section('inv', inv, invTable, u => u.daysLeft)}` : ''}
    ${m.agreements.length && S.ren.src !== 'inv' ? html`<h2 style="font-size:16px;margin:20px 0 10px">Registered agreements (current) <span class="badge">${reg.length}</span></h2>${section('reg', reg, regTable, a => a.daysLeft)}` : ''}
  </div></div>`);
}

/* ===================== Data check ===================== */
function renderChecks() {
  const m = S.model, groups = new Map();
  for (const i of m.issues) { if (!groups.has(i.code)) groups.set(i.code, []); groups.get(i.code).push(i); }
  const sevName = { error: 'Errors', warn: 'Warnings', info: 'Notes' };
  setHTML($('#view'), html`<div class="scroll"><div class="page">
    <div class="pagehead"><div><h1>Data check</h1><p>Every problem found in the loaded files, with the Excel row to fix. Fix errors first: they make results wrong.</p></div><span class="sp"></span><button class="btn sm" data-act="export-issues">${ico('download')}Excel</button></div>
    <div class="sevcards">${['error', 'warn', 'info'].map(s => html`<div class="kpi"><div class="l"><span class="sev ${s}" style="display:inline-block;margin:0 6px 0 0"></span>${sevName[s]}</div><div class="v">${num(m.issueCount[s])}</div><div class="s">${s === 'error' ? 'results may be wrong' : s === 'warn' ? 'worth checking' : 'for your information'}</div></div>`)}</div>
    ${!m.issues.length ? html`<div class="card"><b>No problems found.</b></div>` : ''}
    ${[...groups.entries()].map(([code, list]) => html`<details class="codegroup" ${list[0].sev === 'error' && groups.size < 12 ? raw('open') : ''}><summary><span class="sev ${list[0].sev}"></span><b style="flex:1">${list[0].title}</b><span class="badge ${list[0].sev === 'error' ? 'crit' : list[0].sev === 'warn' ? 'warn' : ''}">${num(list.length)}</span></summary><div class="how">${list[0].how}</div>
      <div class="boxwrap"><table class="grid compact"><thead><tr><th>Record</th><th>Detail</th><th>File › sheet</th><th class="r">Row</th></tr></thead><tbody>${list.slice(0, 500).map(i => html`<tr ${i.rec ? raw('data-issue="' + esc(i.rec.id) + '" data-kind="' + i.rec.kind + '" style="cursor:pointer"') : ''}><td class="b clip">${recLabel(i.rec)}</td><td class="wrap">${i.msg}</td><td class="dim">${i.rec ? i.rec.src.file + ' › ' + i.rec.src.sheet : ''}</td><td class="r num">${i.rec ? i.rec.src.row : ''}</td></tr>`)}</tbody></table>${list.length > 500 ? html`<div class="hint" style="padding:8px">Showing 500 of ${num(list.length)}. Use Excel export for all.</div>` : ''}</div></details>`)}
  </div></div>`);
}
function exportIssues() {
  const m = S.model;
  const rows = [['Severity', 'Problem', 'Detail', 'How to fix', 'Record', 'File', 'Sheet', 'Row']].concat(m.issues.map(i => [i.sev, i.title, i.msg, i.how, recLabel(i.rec), i.rec ? i.rec.src.file : '', i.rec ? i.rec.src.sheet : '', i.rec ? i.rec.src.row : null]));
  download(new Blob([XL.write([{ name: 'Data check', rows }])], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), 'Data check ' + U.isoDN(U.todayDN()) + '.xlsx');
}

/* ===================== Files ===================== */
function renderFiles() {
  const m = S.model;
  const kindLabel = { inventory: 'Flats (inventory)', agreements: 'Agreements (registry)', buildings: 'Building master list', summary: 'Summary — skipped (recomputed here)', other: 'Not data — skipped', empty: 'Empty', chartsheet: 'Chart — skipped' };
  setHTML($('#view'), html`<div class="scroll"><div class="page">
    <div class="pagehead"><div><h1>Files &amp; security</h1><p>What was loaded, how each sheet was understood, and how it is protected.</p></div><span class="sp"></span><button class="btn sm" data-act="open">${ico('open')}Add files</button>${FSA ? html`<button class="btn sm" data-act="link-data">${ico('folder')}Link data folder</button>` : ''}${hasEncrypted() ? html`<button class="btn sm" data-act="lock">${ico('lock')}Lock now</button>` : ''}</div>
    <div class="card"><h2>Security status</h2>${kv([
      ['Mode', S.hosted ? 'Hosted website — data downloaded encrypted and decrypted in this browser' : location.protocol === 'file:' ? 'Local file on this computer (offline)' : 'Web page'],
      ['Encrypted files', S.sources.filter(s => s.encrypted).length ? S.sources.filter(s => s.encrypted).map(s => s.name + ' (' + (s.method || s.encMethod) + (s.integrity && s.integrity.checked ? ', integrity verified' : '') + ')').join('; ') : 'none'],
      ['Unencrypted files', S.sources.filter(s => s.status === 'ok' && !s.encrypted).map(s => s.name).join(', ') || 'none'],
      ['Password', S.secret ? 'held in memory for this session only — never stored or sent' : 'not entered'],
      ['Auto-lock', autolockMinutes() ? 'after ' + plural(autolockMinutes(), 'minute') + ' without activity' : 'off'],
      ['Network', 'This app sends no data anywhere. A content-security policy blocks connections to other sites.']
    ])}</div>
    <div class="card" style="margin-top:14px"><h2>Loaded files <span class="badge">${S.sources.length}</span></h2>
    ${S.sources.length ? html`<div class="boxwrap" style="margin-top:8px"><table class="grid compact"><thead><tr><th>File</th><th>Status</th><th>Protection</th><th class="r">Size</th><th>Modified</th><th>SHA-256 fingerprint</th><th></th></tr></thead><tbody>${S.sources.map(s => html`<tr><td class="b">${s.name}</td><td>${s.status === 'ok' ? html`<span class="stat Active"><i></i>Loaded</span>` : s.status === 'needs-password' ? html`<span class="stat Upcoming"><i></i>Locked</span>` : html`<span class="stat Unknown"><i></i>Error</span><div class="small" style="white-space:normal;max-width:380px">${s.error}</div>`}</td><td>${s.encrypted ? html`${ico('lock')} ${s.method || (s.encMethod === 'standard' ? 'Excel 2007 AES-128' : 'AES-256')}` : html`<span class="faint">none</span>`}</td><td class="r num">${s.size ? bytes(s.size) : ''}</td><td class="dim">${s.lastModified ? new Date(s.lastModified).toLocaleString('en-IN') : ''}</td><td class="mono dim" title="${s.fp || ''}">${s.fp ? s.fp.slice(0, 16) + '…' : ''}</td><td><button class="btn sm ghost" data-act="rm-src" data-id="${s.id}">Remove</button></td></tr>`)}</tbody></table></div>` : html`<p class="muted">No files loaded.</p>`}</div>
    ${m ? html`<div class="card" style="margin-top:14px"><h2>Sheets</h2><p class="sub">Sheets are recognised by their column headings, not by their names. Built in ${num(S.buildMs || 0)} ms.</p><div class="boxwrap"><table class="grid compact"><thead><tr><th>File</th><th>Sheet</th><th>Understood as</th><th class="r">Header row</th><th class="r">Records</th><th>Columns not used</th></tr></thead><tbody>${m.sheets.map(s => html`<tr><td>${s.file}</td><td class="b">${s.sheet}${s.hidden ? html` <span class="tag">hidden</span>` : ''}</td><td>${kindLabel[s.kind] || s.kind}</td><td class="r num">${s.headerRow != null ? s.headerRow + 1 : ''}</td><td class="r num">${s.records ? num(s.records) : ''}</td><td class="wrap dim small">${s.unknownCols.join(', ')}${s.dupCols.length ? html`<div style="color:var(--crit)">Repeated headings ignored: ${s.dupCols.join(', ')}</div>` : ''}</td></tr>`)}</tbody></table></div></div>` : ''}
  </div></div>`);
}

/* ===================== Help ===================== */
function renderHelp() {
  const ex = (q, t, list) => html`<tr><td><button class="ex" data-goq="${list || 'flats'}" data-q="${q}">${q}</button></td><td>${t}</td></tr>`;
  setHTML($('#view'), html`<div class="scroll"><div class="page help">
    <div class="pagehead"><div><h1>Help</h1><p>How to use the app, keep the Excel files clean, and publish safely.</p></div></div>
    <div class="grid2"><div class="card"><h2>Daily use</h2><ol>
      <li>Open the app (double-click <code>index.html</code>, or your website address) and open or unlock your Excel files.</li>
      <li>Search and filter on <b>Flats</b>, <b>Agreements</b>, <b>Clients</b> or <b>Buildings</b>. Click any row for every detail, the linked records and documents.</li>
      <li>Check <b>Renewals</b> every week and <b>Data Check</b> after every edit.</li>
      <li>Edit in Excel, save, then press <b>Refresh</b>. In Edge or Chrome, linked files refresh by themselves when you come back to the window.</li></ol></div>
    <div class="card"><h2>What the app reads</h2><ul>
      <li><b>Flats sheet</b>: one row per flat with <code>Building Name</code>, <code>Flat Number</code> and <code>Current Status</code> (the template’s 16 columns).</li>
      <li><b>Agreement registers</b>: one row per agreement with a client/tenant column and start or end dates (e.g. <i>Corporate Rentals</i>, <i>Entities &amp; Institutions</i>, <i>Individual Tenants</i>).</li>
      <li><b>Building master list</b>: building names and codes — used to match spellings.</li>
      <li>Summary sheets with formulas are skipped; every total is recalculated here from the detail rows.</li>
      <li>Headings may sit in any of the first 20 rows, columns in any order. Password-protected workbooks are supported.</li></ul></div></div>
    <div class="card"><h2>Search box — combine anything</h2><p class="muted">Words are joined with AND and looked for in every column. Click an example.</p><table><tr><th style="width:38%">Type</th><th>Finds</th></tr>
      ${ex('sunrise 2bhk', 'Rows containing both words.')}${ex('building:sunrise bhk:2 status:rental', 'Rented 2 BHK flats in Sunrise (name or code).')}${ex('bhk:1,2 status:vacant', 'Comma = OR inside a field.')}
      ${ex('building:sunrise OR building:palm', 'OR (capitals) or | joins whole searches.')}${ex('status:rental -building:lotus', 'A leading minus means NOT.')}
      ${ex('rent:40k-60k', 'Numbers: rent<50000, rent>=1.5L, area>900. k = thousand, L = lakh, cr = crore.')}${ex('end<=+60d status:rental', 'Dates relative to the “As of” date: +30d, +2m, -1w, today, thismonth, nextmonth, thisyear.')}
      ${ex('end:2027-03', 'Ends in March 2027. Also end:mar-2027, end:2027, end:2027-01..2027-03, end<15/03/2027.')}${ex('free<=2027-04-01 bhk:2', '“Available from”: vacant flats are free now, rented flats the day after the tenancy ends.')}
      ${ex('is:current is:corporate end<=+90d', 'Current corporate agreements ending within 90 days.', 'agreements')}${ex('client:infosys', 'Every agreement of a client (part of the name).', 'agreements')}
      ${ex('is:superseded', 'Agreements replaced early by a later agreement on the same flat.', 'agreements')}${ex('status:rental missing:file', 'has: / missing: any field.')}${ex('is:mismatch', 'Flats where the sheet and the registry disagree.')}
    </table><p class="muted">Flats fields: building code wing flat floor bhk status owner tenant phone file remarks rent area psf start end free days · flags: is:vacant rental self lapsed expiring duplicate flagged registered mismatch.<br>Agreement fields: client type building code wing flat floor owner signatory rent current deposit start end reg doc sro status agreement property tenure days year · flags: is:active current expired upcoming superseded expiring corporate individual entity linked unlinked duplicate flagged.</p></div>
    <div class="grid2" style="margin-top:14px"><div class="card"><h2>How status is worked out</h2><ul>
      <li><b>Active</b>: today (the “As of” date) is between start and end. <b>Expired</b>: the end date has passed. <b>Upcoming</b>: starts later. <b>Not stated</b>: no end date.</li>
      <li><b>Superseded</b>: still within its dates, but a later agreement on the same flat has already started. The later one is the <b>current</b> tenancy.</li>
      <li><b>Rent now (est.)</b>: when the register lists an escalation (e.g. 57,000 → 61,560 → 66,485), each step is applied every 12 months from the start date.</li>
      <li>Joint licensees appear once per company in the register; totals count each registered document once.</li>
      <li>Flats and agreements are matched on building code (or name) + wing + flat number. “B-1602” with wing B matches “1602”.</li></ul></div>
    <div class="card"><h2>Security</h2><ul>
      <li>Password-protected workbooks (Excel <i>File › Info › Protect Workbook › Encrypt with Password</i>) are decrypted inside this browser with AES-256. The password is never stored, logged or sent.</li>
      <li>The file’s integrity code is checked: a tampered or damaged file is refused.</li>
      <li>The app locks itself after a period without activity and forgets the decrypted data.</li>
      <li>“Protect Sheet” and “Protect Workbook structure” in Excel are <b>not</b> encryption. Only “Encrypt with Password” protects the content.</li>
      <li>Use a long pass-phrase (4+ random words). Anyone can download a file from a public website and try passwords offline; length is what stops them.</li></ul></div></div>
    <div class="card" style="margin-top:14px"><h2>Publishing on GitHub Pages</h2><ol>
      <li>Encrypt each workbook: <b>Settings › Encrypt a workbook</b> (or in Excel: Encrypt with Password). Never upload an unencrypted copy — the repository history keeps every version forever.</li>
      <li>Put the encrypted files in the <code>data</code> folder and list them in <code>data/manifest.json</code> (Settings › Create manifest.json).</li>
      <li>Optional: encrypt agreement PDFs with <b>Settings › Encrypt documents</b> and put the <code>.enc</code> files in <code>docs</code>.</li>
      <li>Upload the whole folder to a GitHub repository, then <i>Settings › Pages › Deploy from branch › main / root</i>. Visitors see a password screen; the hosted app refuses any data file that is not encrypted.</li></ol>
      <p class="muted">The README in the download has the same steps with screenshots-free detail, plus how to run the app offline on Windows, macOS, Linux, Android and iOS.</p></div>
    <div class="card" style="margin-top:14px"><h2>Keyboard</h2><p><code>/</code> search · <code>Esc</code> close panel · <code>Enter</code> open the focused row · <code>Shift</code>+click a heading to add a second sort.</p><p class="faint small">Version ${APP_VERSION}</p></div>
  </div></div>`);
}
