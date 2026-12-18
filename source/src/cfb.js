/* Compound File Binary (OLE2) reader and a minimal writer for encrypted Office packages.
 * Reader is defensive: every chain walk is bounded so a damaged or hostile file cannot hang the app. */
(function (root) {
  'use strict';
  const PIM = root.PIM || (root.PIM = {});
  const SIG = [0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1];
  const ENDOFCHAIN = 0xFFFFFFFE, FREESECT = 0xFFFFFFFF, FATSECT = 0xFFFFFFFD, DIFSECT = 0xFFFFFFFC, NOSTREAM = 0xFFFFFFFF;

  function isCFB(b) { if (!b || b.length < 512) return false; for (let i = 0; i < 8; i++) if (b[i] !== SIG[i]) return false; return true; }
  function dv(b) { return new DataView(b.buffer, b.byteOffset, b.byteLength); }

  function read(bytes) {
    if (!isCFB(bytes)) throw new Error('Not a compound file');
    const v = dv(bytes);
    const shift = v.getUint16(0x1E, true), miniShift = v.getUint16(0x20, true);
    if (shift !== 9 && shift !== 12) throw new Error('Unsupported sector size');
    const ss = 1 << shift, mss = 1 << miniShift;
    const firstDir = v.getUint32(0x30, true), cutoff = v.getUint32(0x38, true);
    const firstMiniFat = v.getUint32(0x3C, true), nMiniFat = v.getUint32(0x40, true);
    let difatNext = v.getUint32(0x44, true); const nDifat = v.getUint32(0x48, true);
    const nSectors = Math.floor((bytes.length - ss) / ss) + 1;
    const off = n => (n + 1) * ss;
    const sect = n => {
      if (n >= nSectors || (n + 2) * ss > bytes.length + ss) throw new Error('Compound file is truncated or damaged');
      return bytes.subarray(off(n), Math.min(off(n) + ss, bytes.length));
    };
    // DIFAT -> list of FAT sectors
    const fatSecs = [];
    for (let i = 0; i < 109; i++) { const s = v.getUint32(0x4C + 4 * i, true); if (s !== FREESECT && s !== ENDOFCHAIN) fatSecs.push(s); }
    for (let k = 0; k < nDifat && difatNext !== ENDOFCHAIN && difatNext !== FREESECT; k++) {
      const d = dv(sect(difatNext)), per = ss / 4 - 1;
      for (let i = 0; i < per; i++) { const s = d.getUint32(4 * i, true); if (s !== FREESECT && s !== ENDOFCHAIN) fatSecs.push(s); }
      difatNext = d.getUint32(4 * per, true);
    }
    const fat = new Uint32Array(fatSecs.length * ss / 4);
    fatSecs.forEach((s, i) => { const d = dv(sect(s)); for (let j = 0; j < ss / 4; j++) fat[i * ss / 4 + j] = d.getUint32(4 * j, true); });
    const chain = (start, table, limit) => {
      const out = [], seen = new Set(); let s = start;
      while (s !== ENDOFCHAIN && s !== FREESECT) {
        if (s >= table.length || seen.has(s) || out.length > limit) throw new Error('Compound file has a broken sector chain');
        seen.add(s); out.push(s); s = table[s];
      }
      return out;
    };
    const readBig = (start, size) => {
      const secs = chain(start, fat, nSectors + 1), out = new Uint8Array(size === undefined ? secs.length * ss : size);
      let o = 0;
      for (const s of secs) { if (o >= out.length) break; const d = sect(s); const n = Math.min(d.length, out.length - o); out.set(d.subarray(0, n), o); o += n; }
      if (o < out.length) throw new Error('Compound file stream is shorter than declared');
      return out;
    };
    // directory
    const dirBytes = readBig(firstDir);
    const entries = [];
    for (let o = 0; o + 128 <= dirBytes.length; o += 128) {
      const e = dv(dirBytes.subarray(o, o + 128)), nl = e.getUint16(64, true);
      let name = ''; for (let i = 0; i + 2 < nl && i < 64; i += 2) name += String.fromCharCode(e.getUint16(i, true));
      entries.push({ name, type: dirBytes[o + 66], left: e.getUint32(68, true), right: e.getUint32(72, true), child: e.getUint32(76, true), start: e.getUint32(116, true), size: e.getUint32(120, true) + e.getUint32(124, true) * 0x100000000 });
    }
    if (!entries.length || entries[0].type !== 5) throw new Error('Compound file has no root entry');
    const rootE = entries[0];
    let miniStream = null, miniFat = null;
    const getMini = () => {
      if (!miniStream) {
        miniStream = rootE.start === ENDOFCHAIN ? new Uint8Array(0) : readBig(rootE.start, rootE.size);
        const mf = nMiniFat ? readBig(firstMiniFat) : new Uint8Array(0), d = dv(mf);
        miniFat = new Uint32Array(mf.length / 4); for (let i = 0; i < miniFat.length; i++) miniFat[i] = d.getUint32(4 * i, true);
      }
    };
    const readStream = e => {
      if (e.size > 512 * 1024 * 1024) throw new Error('Stream too large');
      if (e.size < cutoff) {
        getMini();
        const secs = chain(e.start, miniFat, miniFat.length + 1), out = new Uint8Array(e.size); let o = 0;
        for (const s of secs) { if (o >= e.size) break; const p = s * mss, n = Math.min(mss, e.size - o); if (p + n > miniStream.length) throw new Error('Mini stream out of range'); out.set(miniStream.subarray(p, p + n), o); o += n; }
        if (o < e.size) throw new Error('Mini stream shorter than declared');
        return out;
      }
      return readBig(e.start, e.size);
    };
    // walk tree to build paths
    const files = new Map(), visited = new Set();
    const walk = (id, prefix, depth) => {
      if (id === NOSTREAM || id >= entries.length || visited.has(id) || depth > 64) return;
      visited.add(id);
      const e = entries[id];
      walk(e.left, prefix, depth + 1); walk(e.right, prefix, depth + 1);
      const p = prefix + e.name;
      if (e.type === 2) files.set(p, { entry: e });
      else if (e.type === 1) walk(e.child, p + '/', depth + 1);
    };
    walk(rootE.child, '', 0);
    return {
      names: [...files.keys()],
      has: n => files.has(n),
      get: n => { const f = files.get(n); if (!f) return null; if (!f.data) f.data = readStream(f.entry); return f.data; }
    };
  }

  /* ---------- writer for the fixed encrypted-package layout ---------- */
  function hexBytes(h) { const o = new Uint8Array(h.length / 2); for (let i = 0; i < o.length; i++) o[i] = parseInt(h.substr(2 * i, 2), 16); return o; }
  function u16s(s) { const a = []; for (const ch of s) { const c = ch.charCodeAt(0); a.push(c & 255, c >> 8); } return a; }
  function lp(s) { const b = u16s(s), n = b.length; const out = [n & 255, (n >> 8) & 255, 0, 0, ...b]; while (out.length % 4) out.push(0); return out; }
  // DataSpaces streams (MS-OFFCRYPTO 2.2) – identical to what Excel writes.
  const DS_VERSION = new Uint8Array([...lp('Microsoft.Container.DataSpaces'), 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]);
  const DS_MAP = (() => { const ref = [1, 0, 0, 0, 0, 0, 0, 0, ...lp('EncryptedPackage')]; const ds = lp('StrongEncryptionDataSpace'); const entryBody = [...ref, ...ds]; const len = entryBody.length + 4; return new Uint8Array([8, 0, 0, 0, 1, 0, 0, 0, len & 255, len >> 8, 0, 0, ...entryBody]); })();
  const DS_STRONG = new Uint8Array([8, 0, 0, 0, 1, 0, 0, 0, ...lp('StrongEncryptionTransform')]);
  const DS_PRIMARY = (() => {
    const id = lp('{FF9A3F03-56EF-4613-BDD5-5A41C1D07246}'), nm = lp('Microsoft.Container.EncryptionTransform');
    const body = [1, 0, 0, 0, ...id, ...nm, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];
    const hlen = 8 + id.length;
    return new Uint8Array([hlen & 255, hlen >> 8, 0, 0, ...body, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 4, 0, 0, 0]);
  })();

  function writeEncrypted(encryptionInfo, encryptedPackage) {
    // entries in msoffcrypto / Excel order; tree links fixed.
    const E = (name, type, color, left, right, child, data) => ({ name, type, color, left, right, child, data: data || null, start: ENDOFCHAIN, size: 0 });
    const N = NOSTREAM;
    const dirs = [
      E('Root Entry', 5, 0, N, N, 10),
      E('EncryptedPackage', 2, 0, N, N, N, encryptedPackage),
      E('\u0006DataSpaces', 1, 0, N, N, 4),
      E('Version', 2, 1, N, N, N, DS_VERSION),
      E('DataSpaceMap', 2, 1, 3, 5, N, DS_MAP),
      E('DataSpaceInfo', 1, 1, N, 7, 6),
      E('StrongEncryptionDataSpace', 2, 1, N, N, N, DS_STRONG),
      E('TransformInfo', 1, 0, N, N, 8),
      E('StrongEncryptionTransform', 1, 1, N, N, 9),
      E('\u0006Primary', 2, 1, N, N, N, DS_PRIMARY),
      E('EncryptionInfo', 2, 1, 2, 1, N, encryptionInfo)
    ];
    const SS = 512, CUTOFF = 4096;
    // mini stream allocation
    let miniSecs = 0; const miniFat = [];
    const bigStreams = [];
    for (const d of dirs) {
      if (d.type !== 2) continue;
      d.size = d.data.length;
      if (d.size >= CUTOFF) { bigStreams.push(d); continue; }
      const n = Math.max(1, Math.ceil(d.size / 64));
      d.start = miniSecs;
      for (let i = 0; i < n; i++) miniFat.push(i === n - 1 ? ENDOFCHAIN : miniSecs + i + 1);
      miniSecs += n;
    }
    const miniStreamBytes = miniSecs * 64;
    const nDir = Math.ceil(dirs.length / 4), nMiniFat = Math.max(1, Math.ceil(miniFat.length / 128)), nMiniData = Math.ceil(miniStreamBytes / SS);
    const bigCounts = bigStreams.map(d => Math.ceil(d.size / SS));
    const content = nDir + nMiniFat + nMiniData + bigCounts.reduce((a, b) => a + b, 0);
    let nFat = 0, nDifat = 0;
    for (let it = 0; it < 50; it++) {
      const total = content + nFat + nDifat;
      const f = Math.ceil(total / 128), d = f > 109 ? Math.ceil((f - 109) / 127) : 0;
      if (f === nFat && d === nDifat) break; nFat = f; nDifat = d;
    }
    const total = content + nFat + nDifat;
    const out = new Uint8Array(SS * (total + 1)), v = new DataView(out.buffer);
    const fat = new Uint32Array(nFat * 128).fill(FREESECT);
    let pos = 0;
    const alloc = n => { const s = pos; for (let i = 0; i < n; i++) fat[s + i] = i === n - 1 ? ENDOFCHAIN : s + i + 1; pos += n; return s; };
    const fatStart = pos; for (let i = 0; i < nFat; i++) fat[pos++] = FATSECT;
    const difatStart = pos; for (let i = 0; i < nDifat; i++) fat[pos++] = DIFSECT;
    const dirStart = alloc(nDir), miniFatStart = alloc(nMiniFat), miniDataStart = nMiniData ? alloc(nMiniData) : ENDOFCHAIN;
    bigStreams.forEach((d, i) => { d.start = alloc(bigCounts[i]); });
    dirs[0].start = miniDataStart; dirs[0].size = miniStreamBytes;
    // header
    out.set(SIG, 0);
    v.setUint16(0x18, 0x3E, true); v.setUint16(0x1A, 3, true); v.setUint16(0x1C, 0xFFFE, true); v.setUint16(0x1E, 9, true); v.setUint16(0x20, 6, true);
    v.setUint32(0x2C, nFat, true); v.setUint32(0x30, dirStart, true); v.setUint32(0x38, CUTOFF, true);
    v.setUint32(0x3C, miniFatStart, true); v.setUint32(0x40, nMiniFat, true);
    v.setUint32(0x44, nDifat ? difatStart : ENDOFCHAIN, true); v.setUint32(0x48, nDifat, true);
    for (let i = 0; i < 109; i++) v.setUint32(0x4C + 4 * i, i < nFat ? fatStart + i : FREESECT, true);
    const so = n => SS * (n + 1);
    // DIFAT sectors
    for (let k = 0; k < nDifat; k++) {
      const base = so(difatStart + k);
      for (let j = 0; j < 127; j++) { const idx = 109 + k * 127 + j; v.setUint32(base + 4 * j, idx < nFat ? fatStart + idx : FREESECT, true); }
      v.setUint32(base + 508, k === nDifat - 1 ? ENDOFCHAIN : difatStart + k + 1, true);
    }
    for (let i = 0; i < fat.length; i++) v.setUint32(so(fatStart) + 4 * i, fat[i], true);
    // directory
    for (let i = 0; i < nDir * 4; i++) {
      const b = so(dirStart) + 128 * i, d = dirs[i];
      if (!d) { v.setUint32(b + 68, N, true); v.setUint32(b + 72, N, true); v.setUint32(b + 76, N, true); continue; }
      const nm = u16s(d.name); out.set(nm, b); v.setUint16(b + 64, nm.length + 2, true);
      out[b + 66] = d.type; out[b + 67] = d.color;
      v.setUint32(b + 68, d.left, true); v.setUint32(b + 72, d.right, true); v.setUint32(b + 76, d.child, true);
      v.setUint32(b + 116, d.type === 1 ? 0 : d.start, true);
      v.setUint32(b + 120, d.type === 1 ? 0 : d.size % 0x100000000, true); v.setUint32(b + 124, d.type === 1 ? 0 : Math.floor(d.size / 0x100000000), true);
    }
    // mini FAT
    for (let i = 0; i < nMiniFat * 128; i++) v.setUint32(so(miniFatStart) + 4 * i, i < miniFat.length ? miniFat[i] : FREESECT, true);
    // mini stream data (contiguous sectors)
    for (const d of dirs) if (d.type === 2 && d.size < CUTOFF) out.set(d.data, so(miniDataStart) + d.start * 64);
    for (const d of bigStreams) out.set(d.data, so(d.start));
    return out;
  }

  PIM.cfb = { isCFB, read, writeEncrypted, _ds: { DS_VERSION, DS_MAP, DS_STRONG, DS_PRIMARY }, hexBytes };
})(typeof globalThis !== 'undefined' ? globalThis : this);
