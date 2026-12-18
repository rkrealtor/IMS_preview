/* PIM crypto primitives: SHA-1, SHA-256, SHA-384, SHA-512, HMAC, AES (128/192/256) ECB/CBC.
 * Pure JavaScript so behaviour is identical on file://, https, old phones and in tests.
 * All functions take and return Uint8Array.                                              */
(function (root) {
  'use strict';
  const PIM = root.PIM || (root.PIM = {});

  function concat(...parts) {
    let n = 0; for (const p of parts) n += p.length;
    const out = new Uint8Array(n); let o = 0;
    for (const p of parts) { out.set(p, o); o += p.length; }
    return out;
  }
  function u32le(n) { return new Uint8Array([n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255]); }
  function utf16le(s) { const b = new Uint8Array(s.length * 2); for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); b[2 * i] = c & 255; b[2 * i + 1] = c >>> 8; } return b; }
  function utf8(s) { return new TextEncoder().encode(s); }
  function eqConst(a, b) { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i]; return d === 0; }
  function wipe(...arrs) { for (const a of arrs) if (a && a.fill) a.fill(0); }
  function b64dec(s) { const bin = atob(String(s).replace(/\s+/g, '')); const out = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i); return out; }
  function b64enc(b) { let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(s); }
  function randomBytes(n) {
    const c = root.crypto;
    if (!c || !c.getRandomValues) throw new Error('This browser has no secure random number generator.');
    const out = new Uint8Array(n);
    for (let i = 0; i < n; i += 65536) c.getRandomValues(out.subarray(i, Math.min(n, i + 65536)));
    return out;
  }

  /* ---------- Merkle–Damgard padding helper ---------- */
  function mdPad(msg, blockLen, lenBytes) {
    const bitLenHi = Math.floor(msg.length / 0x20000000), bitLenLo = (msg.length << 3) >>> 0;
    let total = msg.length + 1 + lenBytes; total = Math.ceil(total / blockLen) * blockLen;
    const p = new Uint8Array(total); p.set(msg); p[msg.length] = 0x80;
    const e = total;
    p[e - 1] = bitLenLo & 255; p[e - 2] = (bitLenLo >>> 8) & 255; p[e - 3] = (bitLenLo >>> 16) & 255; p[e - 4] = bitLenLo >>> 24;
    p[e - 5] = bitLenHi & 255; p[e - 6] = (bitLenHi >>> 8) & 255; p[e - 7] = (bitLenHi >>> 16) & 255; p[e - 8] = bitLenHi >>> 24;
    return p;
  }

  /* ---------- SHA-1 ---------- */
  function sha1(msg) {
    const p = mdPad(msg, 64, 8), w = new Int32Array(80);
    let h0 = 0x67452301, h1 = 0xEFCDAB89 | 0, h2 = 0x98BADCFE | 0, h3 = 0x10325476, h4 = 0xC3D2E1F0 | 0;
    for (let off = 0; off < p.length; off += 64) {
      for (let i = 0; i < 16; i++) w[i] = (p[off + 4 * i] << 24) | (p[off + 4 * i + 1] << 16) | (p[off + 4 * i + 2] << 8) | p[off + 4 * i + 3];
      for (let i = 16; i < 80; i++) { const x = w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16]; w[i] = (x << 1) | (x >>> 31); }
      let a = h0, b = h1, c = h2, d = h3, e = h4;
      for (let i = 0; i < 80; i++) {
        let f, k;
        if (i < 20) { f = (b & c) | (~b & d); k = 0x5A827999; }
        else if (i < 40) { f = b ^ c ^ d; k = 0x6ED9EBA1; }
        else if (i < 60) { f = (b & c) | (b & d) | (c & d); k = 0x8F1BBCDC | 0; }
        else { f = b ^ c ^ d; k = 0xCA62C1D6 | 0; }
        const t = (((a << 5) | (a >>> 27)) + f + e + k + w[i]) | 0;
        e = d; d = c; c = (b << 30) | (b >>> 2); b = a; a = t;
      }
      h0 = (h0 + a) | 0; h1 = (h1 + b) | 0; h2 = (h2 + c) | 0; h3 = (h3 + d) | 0; h4 = (h4 + e) | 0;
    }
    const out = new Uint8Array(20), hs = [h0, h1, h2, h3, h4];
    for (let i = 0; i < 5; i++) { out[4 * i] = hs[i] >>> 24; out[4 * i + 1] = (hs[i] >>> 16) & 255; out[4 * i + 2] = (hs[i] >>> 8) & 255; out[4 * i + 3] = hs[i] & 255; }
    return out;
  }

  /* ---------- SHA-256 ---------- */
  const K256 = new Int32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
    0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
    0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
    0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2]);
  function sha256(msg) {
    const p = mdPad(msg, 64, 8), w = new Int32Array(64);
    const h = new Int32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
    for (let off = 0; off < p.length; off += 64) {
      for (let i = 0; i < 16; i++) w[i] = (p[off + 4 * i] << 24) | (p[off + 4 * i + 1] << 16) | (p[off + 4 * i + 2] << 8) | p[off + 4 * i + 3];
      for (let i = 16; i < 64; i++) {
        const x = w[i - 15], y = w[i - 2];
        const s0 = ((x >>> 7) | (x << 25)) ^ ((x >>> 18) | (x << 14)) ^ (x >>> 3);
        const s1 = ((y >>> 17) | (y << 15)) ^ ((y >>> 19) | (y << 13)) ^ (y >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
      }
      let a = h[0], b = h[1], c = h[2], d = h[3], e = h[4], f = h[5], g = h[6], hh = h[7];
      for (let i = 0; i < 64; i++) {
        const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
        const ch = (e & f) ^ (~e & g);
        const t1 = (hh + S1 + ch + K256[i] + w[i]) | 0;
        const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
        const mj = (a & b) ^ (a & c) ^ (b & c);
        const t2 = (S0 + mj) | 0;
        hh = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      h[0] += a; h[1] += b; h[2] += c; h[3] += d; h[4] += e; h[5] += f; h[6] += g; h[7] += hh;
    }
    const out = new Uint8Array(32);
    for (let i = 0; i < 8; i++) { out[4 * i] = h[i] >>> 24; out[4 * i + 1] = (h[i] >>> 16) & 255; out[4 * i + 2] = (h[i] >>> 8) & 255; out[4 * i + 3] = h[i] & 255; }
    return out;
  }

  /* ---------- SHA-512 / SHA-384 (64-bit words as hi/lo int32 pairs) ---------- */
  const K512 = new Int32Array([
    0x428a2f98, 0xd728ae22, 0x71374491, 0x23ef65cd, 0xb5c0fbcf, 0xec4d3b2f, 0xe9b5dba5, 0x8189dbbc, 0x3956c25b, 0xf348b538, 0x59f111f1, 0xb605d019,
    0x923f82a4, 0xaf194f9b, 0xab1c5ed5, 0xda6d8118, 0xd807aa98, 0xa3030242, 0x12835b01, 0x45706fbe, 0x243185be, 0x4ee4b28c, 0x550c7dc3, 0xd5ffb4e2,
    0x72be5d74, 0xf27b896f, 0x80deb1fe, 0x3b1696b1, 0x9bdc06a7, 0x25c71235, 0xc19bf174, 0xcf692694, 0xe49b69c1, 0x9ef14ad2, 0xefbe4786, 0x384f25e3,
    0x0fc19dc6, 0x8b8cd5b5, 0x240ca1cc, 0x77ac9c65, 0x2de92c6f, 0x592b0275, 0x4a7484aa, 0x6ea6e483, 0x5cb0a9dc, 0xbd41fbd4, 0x76f988da, 0x831153b5,
    0x983e5152, 0xee66dfab, 0xa831c66d, 0x2db43210, 0xb00327c8, 0x98fb213f, 0xbf597fc7, 0xbeef0ee4, 0xc6e00bf3, 0x3da88fc2, 0xd5a79147, 0x930aa725,
    0x06ca6351, 0xe003826f, 0x14292967, 0x0a0e6e70, 0x27b70a85, 0x46d22ffc, 0x2e1b2138, 0x5c26c926, 0x4d2c6dfc, 0x5ac42aed, 0x53380d13, 0x9d95b3df,
    0x650a7354, 0x8baf63de, 0x766a0abb, 0x3c77b2a8, 0x81c2c92e, 0x47edaee6, 0x92722c85, 0x1482353b, 0xa2bfe8a1, 0x4cf10364, 0xa81a664b, 0xbc423001,
    0xc24b8b70, 0xd0f89791, 0xc76c51a3, 0x0654be30, 0xd192e819, 0xd6ef5218, 0xd6990624, 0x5565a910, 0xf40e3585, 0x5771202a, 0x106aa070, 0x32bbd1b8,
    0x19a4c116, 0xb8d2d0c8, 0x1e376c08, 0x5141ab53, 0x2748774c, 0xdf8eeb99, 0x34b0bcb5, 0xe19b48a8, 0x391c0cb3, 0xc5c95a63, 0x4ed8aa4a, 0xe3418acb,
    0x5b9cca4f, 0x7763e373, 0x682e6ff3, 0xd6b2b8a3, 0x748f82ee, 0x5defb2fc, 0x78a5636f, 0x43172f60, 0x84c87814, 0xa1f0ab72, 0x8cc70208, 0x1a6439ec,
    0x90befffa, 0x23631e28, 0xa4506ceb, 0xde82bde9, 0xbef9a3f7, 0xb2c67915, 0xc67178f2, 0xe372532b, 0xca273ece, 0xea26619c, 0xd186b8c7, 0x21c0c207,
    0xeada7dd6, 0xcde0eb1e, 0xf57d4f7f, 0xee6ed178, 0x06f067aa, 0x72176fba, 0x0a637dc5, 0xa2c898a6, 0x113f9804, 0xbef90dae, 0x1b710b35, 0x131c471b,
    0x28db77f5, 0x23047d84, 0x32caab7b, 0x40c72493, 0x3c9ebe0a, 0x15c9bebc, 0x431d67c4, 0x9c100d4c, 0x4cc5d4be, 0xcb3e42b6, 0x597f299c, 0xfc657e2a,
    0x5fcb6fab, 0x3ad6faec, 0x6c44198c, 0x4a475817]);
  const IV512 = [0x6a09e667, 0xf3bcc908, 0xbb67ae85, 0x84caa73b, 0x3c6ef372, 0xfe94f82b, 0xa54ff53a, 0x5f1d36f1, 0x510e527f, 0xade682d1, 0x9b05688c, 0x2b3e6c1f, 0x1f83d9ab, 0xfb41bd6b, 0x5be0cd19, 0x137e2179];
  const IV384 = [0xcbbb9d5d, 0xc1059ed8, 0x629a292a, 0x367cd507, 0x9159015a, 0x3070dd17, 0x152fecd8, 0xf70e5939, 0x67332667, 0xffc00b31, 0x8eb44a87, 0x68581511, 0xdb0c2e0d, 0x64f98fa7, 0x47b5481d, 0xbefa4fa4];
  const W512 = new Int32Array(160);
  function sha512core(msg, iv, outLen) {
    const p = mdPad(msg, 128, 16), w = W512, h = new Int32Array(iv);
    for (let off = 0; off < p.length; off += 128) {
      for (let i = 0; i < 32; i++) w[i] = (p[off + 4 * i] << 24) | (p[off + 4 * i + 1] << 16) | (p[off + 4 * i + 2] << 8) | p[off + 4 * i + 3];
      for (let i = 16; i < 80; i++) {
        // sigma0(w[i-15])
        let xh = w[2 * (i - 15)], xl = w[2 * (i - 15) + 1];
        const s0h = ((xh >>> 1) | (xl << 31)) ^ ((xh >>> 8) | (xl << 24)) ^ (xh >>> 7);
        const s0l = ((xl >>> 1) | (xh << 31)) ^ ((xl >>> 8) | (xh << 24)) ^ ((xl >>> 7) | (xh << 25));
        // sigma1(w[i-2])
        xh = w[2 * (i - 2)]; xl = w[2 * (i - 2) + 1];
        const s1h = ((xh >>> 19) | (xl << 13)) ^ ((xl >>> 29) | (xh << 3)) ^ (xh >>> 6);
        const s1l = ((xl >>> 19) | (xh << 13)) ^ ((xh >>> 29) | (xl << 3)) ^ ((xl >>> 6) | (xh << 26));
        const a7h = w[2 * (i - 7)], a7l = w[2 * (i - 7)+ 1], a16h = w[2 * (i - 16)], a16l = w[2 * (i - 16) + 1];
        let lo = (s0l >>> 0) + (s1l >>> 0) + (a7l >>> 0) + (a16l >>> 0);
        let hi = s0h + s1h + a7h + a16h + Math.floor(lo / 0x100000000);
        w[2 * i] = hi | 0; w[2 * i + 1] = lo | 0;
      }
      let ah = h[0], al = h[1], bh = h[2], bl = h[3], ch = h[4], cl = h[5], dh = h[6], dl = h[7];
      let eh = h[8], el = h[9], fh = h[10], fl = h[11], gh = h[12], gl = h[13], hh = h[14], hl = h[15];
      for (let i = 0; i < 80; i++) {
        const S1h = ((eh >>> 14) | (el << 18)) ^ ((eh >>> 18) | (el << 14)) ^ ((el >>> 9) | (eh << 23));
        const S1l = ((el >>> 14) | (eh << 18)) ^ ((el >>> 18) | (eh << 14)) ^ ((eh >>> 9) | (el << 23));
        const chh = (eh & fh) ^ (~eh & gh), chl = (el & fl) ^ (~el & gl);
        let lo = (hl >>> 0) + (S1l >>> 0) + (chl >>> 0) + (K512[2 * i + 1] >>> 0) + (w[2 * i + 1] >>> 0);
        let hi = hh + S1h + chh + K512[2 * i] + w[2 * i] + Math.floor(lo / 0x100000000);
        const t1h = hi | 0, t1l = lo | 0;
        const S0h = ((ah >>> 28) | (al << 4)) ^ ((al >>> 2) | (ah << 30)) ^ ((al >>> 7) | (ah << 25));
        const S0l = ((al >>> 28) | (ah << 4)) ^ ((ah >>> 2) | (al << 30)) ^ ((ah >>> 7) | (al << 25));
        const mjh = (ah & bh) ^ (ah & ch) ^ (bh & ch), mjl = (al & bl) ^ (al & cl) ^ (bl & cl);
        lo = (S0l >>> 0) + (mjl >>> 0);
        const t2h = (S0h + mjh + Math.floor(lo / 0x100000000)) | 0, t2l = lo | 0;
        hh = gh; hl = gl; gh = fh; gl = fl; fh = eh; fl = el;
        lo = (dl >>> 0) + (t1l >>> 0); eh = (dh + t1h + Math.floor(lo / 0x100000000)) | 0; el = lo | 0;
        dh = ch; dl = cl; ch = bh; cl = bl; bh = ah; bl = al;
        lo = (t1l >>> 0) + (t2l >>> 0); ah = (t1h + t2h + Math.floor(lo / 0x100000000)) | 0; al = lo | 0;
      }
      const add = (k, xh, xl) => { const lo = (h[k + 1] >>> 0) + (xl >>> 0); h[k] = (h[k] + xh + Math.floor(lo / 0x100000000)) | 0; h[k + 1] = lo | 0; };
      add(0, ah, al); add(2, bh, bl); add(4, ch, cl); add(6, dh, dl); add(8, eh, el); add(10, fh, fl); add(12, gh, gl); add(14, hh, hl);
    }
    const out = new Uint8Array(outLen);
    for (let i = 0; i < outLen / 4; i++) { out[4 * i] = h[i] >>> 24; out[4 * i + 1] = (h[i] >>> 16) & 255; out[4 * i + 2] = (h[i] >>> 8) & 255; out[4 * i + 3] = h[i] & 255; }
    return out;
  }
  const sha512 = m => sha512core(m, IV512, 64);
  const sha384 = m => sha512core(m, IV384, 48);

  const HASHES = {
    SHA1: { fn: sha1, size: 20, block: 64 }, 'SHA-1': { fn: sha1, size: 20, block: 64 },
    SHA256: { fn: sha256, size: 32, block: 64 }, 'SHA-256': { fn: sha256, size: 32, block: 64 },
    SHA384: { fn: sha384, size: 48, block: 128 }, 'SHA-384': { fn: sha384, size: 48, block: 128 },
    SHA512: { fn: sha512, size: 64, block: 128 }, 'SHA-512': { fn: sha512, size: 64, block: 128 }
  };
  function hashInfo(name) {
    const h = HASHES[String(name || '').toUpperCase()];
    if (!h) throw new Error('Unsupported hash algorithm: ' + name);
    return h;
  }
  function hmac(hashName, key, msg) {
    const H = hashInfo(hashName);
    let k = key.length > H.block ? H.fn(key) : key;
    const k0 = new Uint8Array(H.block); k0.set(k);
    const ipad = new Uint8Array(H.block), opad = new Uint8Array(H.block);
    for (let i = 0; i < H.block; i++) { ipad[i] = k0[i] ^ 0x36; opad[i] = k0[i] ^ 0x5c; }
    const inner = H.fn(concat(ipad, msg));
    const out = H.fn(concat(opad, inner));
    wipe(k0, ipad, opad);
    return out;
  }
  function pbkdf2(hashName, password, salt, iterations, dkLen) {
    const H = hashInfo(hashName), blocks = Math.ceil(dkLen / H.size), out = new Uint8Array(blocks * H.size);
    for (let b = 1; b <= blocks; b++) {
      let u = hmac(hashName, password, concat(salt, new Uint8Array([b >>> 24, (b >>> 16) & 255, (b >>> 8) & 255, b & 255])));
      const t = u.slice();
      for (let i = 1; i < iterations; i++) { u = hmac(hashName, password, u); for (let j = 0; j < t.length; j++) t[j] ^= u[j]; }
      out.set(t, (b - 1) * H.size);
    }
    return out.slice(0, dkLen);
  }

  /* ---------- AES (FIPS-197, table driven) ---------- */
  const SBOX = new Uint8Array(256), INV = new Uint8Array(256);
  const TE0 = new Uint32Array(256), TE1 = new Uint32Array(256), TE2 = new Uint32Array(256), TE3 = new Uint32Array(256);
  const TD0 = new Uint32Array(256), TD1 = new Uint32Array(256), TD2 = new Uint32Array(256), TD3 = new Uint32Array(256);
  (function initAes() {
    const exp = new Uint8Array(512), log = new Uint8Array(256);
    let x = 1;
    for (let i = 0; i < 255; i++) { exp[i] = x; log[x] = i; x ^= (x << 1) ^ ((x & 0x80) ? 0x11b : 0); x &= 255; }
    for (let i = 255; i < 512; i++) exp[i] = exp[i - 255];
    const mul = (a, b) => (a && b) ? exp[log[a] + log[b]] : 0;
    for (let i = 0; i < 256; i++) {
      const inv = i ? exp[255 - log[i]] : 0;
      let s = inv, r = inv;
      for (let k = 0; k < 4; k++) { r = ((r << 1) | (r >>> 7)) & 255; s ^= r; }
      s ^= 0x63; SBOX[i] = s; INV[s] = i;
    }
    const rot = w => ((w >>> 8) | (w << 24)) >>> 0;
    for (let i = 0; i < 256; i++) {
      const s = SBOX[i];
      const te = ((mul(s, 2) << 24) | (s << 16) | (s << 8) | mul(s, 3)) >>> 0;
      TE0[i] = te; TE1[i] = rot(te); TE2[i] = rot(TE1[i]); TE3[i] = rot(TE2[i]);
      const v = INV[i];
      const td = ((mul(v, 14) << 24) | (mul(v, 9) << 16) | (mul(v, 13) << 8) | mul(v, 11)) >>> 0;
      TD0[i] = td; TD1[i] = rot(td); TD2[i] = rot(TD1[i]); TD3[i] = rot(TD2[i]);
    }
  })();
  const RCON = [0x01, 0x02, 0x04, 0x08, 0x10, 0x20, 0x40, 0x80, 0x1b, 0x36];

  function aesKey(key) {
    const nk = key.length / 4;
    if (![4, 6, 8].includes(nk)) throw new Error('AES key must be 16, 24 or 32 bytes (got ' + key.length + ')');
    const nr = nk + 6, total = 4 * (nr + 1), ek = new Uint32Array(total);
    for (let i = 0; i < nk; i++) ek[i] = ((key[4 * i] << 24) | (key[4 * i + 1] << 16) | (key[4 * i + 2] << 8) | key[4 * i + 3]) >>> 0;
    for (let i = nk; i < total; i++) {
      let t = ek[i - 1];
      if (i % nk === 0) {
        t = ((SBOX[(t >>> 16) & 255] << 24) | (SBOX[(t >>> 8) & 255] << 16) | (SBOX[t & 255] << 8) | SBOX[t >>> 24]) >>> 0;
        t = (t ^ (RCON[i / nk - 1] << 24)) >>> 0;
      } else if (nk > 6 && i % nk === 4) {
        t = ((SBOX[t >>> 24] << 24) | (SBOX[(t >>> 16) & 255] << 16) | (SBOX[(t >>> 8) & 255] << 8) | SBOX[t & 255]) >>> 0;
      }
      ek[i] = (ek[i - nk] ^ t) >>> 0;
    }
    // decryption schedule (equivalent inverse cipher)
    const dk = new Uint32Array(total);
    for (let r = 0; r <= nr; r++) {
      for (let c = 0; c < 4; c++) {
        let w = ek[4 * (nr - r) + c];
        if (r > 0 && r < nr) w = (TD0[SBOX[w >>> 24]] ^ TD1[SBOX[(w >>> 16) & 255]] ^ TD2[SBOX[(w >>> 8) & 255]] ^ TD3[SBOX[w & 255]]) >>> 0;
        dk[4 * r + c] = w;
      }
    }
    return { nr, ek, dk };
  }
  function rd(b, o) { return ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0; }
  function wr(b, o, w) { b[o] = w >>> 24; b[o + 1] = (w >>> 16) & 255; b[o + 2] = (w >>> 8) & 255; b[o + 3] = w & 255; }
  function encBlock(K, inp, io, out, oo) {
    const ek = K.ek, nr = K.nr;
    let s0 = rd(inp, io) ^ ek[0], s1 = rd(inp, io + 4) ^ ek[1], s2 = rd(inp, io + 8) ^ ek[2], s3 = rd(inp, io + 12) ^ ek[3], k = 4;
    for (let r = 1; r < nr; r++, k += 4) {
      const t0 = TE0[s0 >>> 24] ^ TE1[(s1 >>> 16) & 255] ^ TE2[(s2 >>> 8) & 255] ^ TE3[s3 & 255] ^ ek[k];
      const t1 = TE0[s1 >>> 24] ^ TE1[(s2 >>> 16) & 255] ^ TE2[(s3 >>> 8) & 255] ^ TE3[s0 & 255] ^ ek[k + 1];
      const t2 = TE0[s2 >>> 24] ^ TE1[(s3 >>> 16) & 255] ^ TE2[(s0 >>> 8) & 255] ^ TE3[s1 & 255] ^ ek[k + 2];
      const t3 = TE0[s3 >>> 24] ^ TE1[(s0 >>> 16) & 255] ^ TE2[(s1 >>> 8) & 255] ^ TE3[s2 & 255] ^ ek[k + 3];
      s0 = t0 >>> 0; s1 = t1 >>> 0; s2 = t2 >>> 0; s3 = t3 >>> 0;
    }
    const f = (a, b, c, d, kk) => (((SBOX[a >>> 24] << 24) | (SBOX[(b >>> 16) & 255] << 16) | (SBOX[(c >>> 8) & 255] << 8) | SBOX[d & 255]) ^ kk) >>> 0;
    wr(out, oo, f(s0, s1, s2, s3, ek[k])); wr(out, oo + 4, f(s1, s2, s3, s0, ek[k + 1]));
    wr(out, oo + 8, f(s2, s3, s0, s1, ek[k + 2])); wr(out, oo + 12, f(s3, s0, s1, s2, ek[k + 3]));
  }
  function decBlock(K, inp, io, out, oo) {
    const dk = K.dk, nr = K.nr;
    let s0 = rd(inp, io) ^ dk[0], s1 = rd(inp, io + 4) ^ dk[1], s2 = rd(inp, io + 8) ^ dk[2], s3 = rd(inp, io + 12) ^ dk[3], k = 4;
    for (let r = 1; r < nr; r++, k += 4) {
      const t0 = TD0[s0 >>> 24] ^ TD1[(s3 >>> 16) & 255] ^ TD2[(s2 >>> 8) & 255] ^ TD3[s1 & 255] ^ dk[k];
      const t1 = TD0[s1 >>> 24] ^ TD1[(s0 >>> 16) & 255] ^ TD2[(s3 >>> 8) & 255] ^ TD3[s2 & 255] ^ dk[k + 1];
      const t2 = TD0[s2 >>> 24] ^ TD1[(s1 >>> 16) & 255] ^ TD2[(s0 >>> 8) & 255] ^ TD3[s3 & 255] ^ dk[k + 2];
      const t3 = TD0[s3 >>> 24] ^ TD1[(s2 >>> 16) & 255] ^ TD2[(s1 >>> 8) & 255] ^ TD3[s0 & 255] ^ dk[k + 3];
      s0 = t0 >>> 0; s1 = t1 >>> 0; s2 = t2 >>> 0; s3 = t3 >>> 0;
    }
    const f = (a, b, c, d, kk) => (((INV[a >>> 24] << 24) | (INV[(b >>> 16) & 255] << 16) | (INV[(c >>> 8) & 255] << 8) | INV[d & 255]) ^ kk) >>> 0;
    wr(out, oo, f(s0, s3, s2, s1, dk[k])); wr(out, oo + 4, f(s1, s0, s3, s2, dk[k + 1]));
    wr(out, oo + 8, f(s2, s1, s0, s3, dk[k + 2])); wr(out, oo + 12, f(s3, s2, s1, s0, dk[k + 3]));
  }
  function checkLen(d) { if (d.length % 16) throw new Error('AES data length must be a multiple of 16 bytes'); }
  function aesEcbDecrypt(key, data) { checkLen(data); const K = aesKey(key), out = new Uint8Array(data.length); for (let o = 0; o < data.length; o += 16) decBlock(K, data, o, out, o); return out; }
  function aesEcbEncrypt(key, data) { checkLen(data); const K = aesKey(key), out = new Uint8Array(data.length); for (let o = 0; o < data.length; o += 16) encBlock(K, data, o, out, o); return out; }
  function aesCbcDecrypt(key, iv, data, K) {
    checkLen(data); K = K || aesKey(key);
    const out = new Uint8Array(data.length), prev = new Uint8Array(16); prev.set(iv.subarray(0, 16));
    for (let o = 0; o < data.length; o += 16) {
      decBlock(K, data, o, out, o);
      for (let i = 0; i < 16; i++) out[o + i] ^= prev[i];
      prev.set(data.subarray(o, o + 16));
    }
    return out;
  }
  function aesCbcEncrypt(key, iv, data, K) {
    checkLen(data); K = K || aesKey(key);
    const out = new Uint8Array(data.length), blk = new Uint8Array(16); let prev = iv.subarray(0, 16);
    for (let o = 0; o < data.length; o += 16) {
      for (let i = 0; i < 16; i++) blk[i] = data[o + i] ^ prev[i];
      encBlock(K, blk, 0, out, o);
      prev = out.subarray(o, o + 16);
    }
    return out;
  }
  function pkcs7Pad(d) { const n = 16 - (d.length % 16), out = new Uint8Array(d.length + n); out.set(d); out.fill(n, d.length); return out; }
  function pkcs7Unpad(d) {
    const n = d[d.length - 1];
    if (!n || n > 16 || n > d.length) throw new Error('Bad padding');
    let bad = 0; for (let i = d.length - n; i < d.length; i++) bad |= d[i] ^ n;
    if (bad) throw new Error('Bad padding');
    return d.subarray(0, d.length - n);
  }

  PIM.crypto = {
    concat, u32le, utf16le, utf8, eqConst, wipe, b64dec, b64enc, randomBytes,
    sha1, sha256, sha384, sha512, hashInfo, hmac, pbkdf2,
    aesKey, aesEcbDecrypt, aesEcbEncrypt, aesCbcDecrypt, aesCbcEncrypt, pkcs7Pad, pkcs7Unpad
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
