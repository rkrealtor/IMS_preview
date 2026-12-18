/* Office (OOXML) password encryption – MS-OFFCRYPTO.
 * Decrypts Agile (Excel 2010+, AES-256/SHA-512) and Standard (Excel 2007, AES-128) packages,
 * verifies the password verifier and the HMAC data-integrity block, and can encrypt with Agile. */
(function (root) {
  'use strict';
  const PIM = root.PIM || (root.PIM = {});
  const C = PIM.crypto, CFB = PIM.cfb;

  class OfficeCryptoError extends Error { constructor(code, msg) { super(msg); this.code = code; } }
  const BLK = {
    verifierInput: [0xFE, 0xA7, 0xD2, 0x76, 0x3B, 0x4B, 0x9E, 0x79],
    verifierValue: [0xD7, 0xAA, 0x0F, 0x6D, 0x30, 0x61, 0x34, 0x4E],
    keyValue: [0x14, 0x6E, 0x0B, 0xE7, 0xAB, 0xAC, 0xD0, 0xD6],
    integrity1: [0x5F, 0xB2, 0xAD, 0x01, 0x0C, 0xB9, 0xE1, 0xF6],
    integrity2: [0xA0, 0x67, 0x7F, 0x02, 0xB2, 0x2C, 0x84, 0x33]
  };
  const u8 = a => new Uint8Array(a);
  function fit(b, n, padByte) { if (b.length >= n) return b.slice(0, n); const o = new Uint8Array(n).fill(padByte); o.set(b); return o; }
  function isZip(b) { return b && b.length > 4 && b[0] === 0x50 && b[1] === 0x4B && (b[2] === 3 || b[2] === 5 || b[2] === 7); }

  /* Inspect a file without a password. */
  function inspect(bytes) {
    if (isZip(bytes)) return { kind: 'zip' };
    if (!CFB.isCFB(bytes)) {
      const head = new TextDecoder().decode(bytes.subarray(0, 64)).toLowerCase();
      if (head.includes('<html') || head.includes('<!doctype')) return { kind: 'html' };
      return { kind: 'unknown' };
    }
    let cf;
    try { cf = CFB.read(bytes); } catch (e) { return { kind: 'damaged', error: e.message }; }
    if (cf.has('EncryptionInfo') && cf.has('EncryptedPackage')) {
      const info = cf.get('EncryptionInfo'); const maj = info[0] | (info[1] << 8), min = info[2] | (info[3] << 8);
      let method = 'unknown';
      if (maj === 4 && min === 4) method = 'agile'; else if ((maj === 2 || maj === 3 || maj === 4) && min === 2) method = 'standard'; else if (min === 3) method = 'extensible';
      return { kind: 'encrypted', method, cf };
    }
    if (cf.has('Workbook') || cf.has('Book')) return { kind: 'xls', cf };
    return { kind: 'cfb-other', cf };
  }

  function attr(xml, el, name) {
    const re = new RegExp('<(?:[A-Za-z0-9_]+:)?' + el + '\\b[^>]*?\\s' + name + '="([^"]*)"');
    const m = re.exec(xml); return m ? m[1] : null;
  }
  function parseAgile(info) {
    const xml = new TextDecoder('utf-8').decode(info.subarray(8));
    if (!/keyEncryptor\b[^>]*uri="http:\/\/schemas\.microsoft\.com\/office\/2006\/keyEncryptor\/password"/.test(xml))
      throw new OfficeCryptoError('certificate', 'This workbook is protected with a certificate, not a password. Open it in Excel and use “Encrypt with Password”.');
    const g = (el, n) => attr(xml, el, n);
    const kd = {
      salt: C.b64dec(g('keyData', 'saltValue') || ''), blockSize: +g('keyData', 'blockSize'), keyBits: +g('keyData', 'keyBits'),
      hash: g('keyData', 'hashAlgorithm'), cipher: g('keyData', 'cipherAlgorithm'), chaining: g('keyData', 'cipherChaining'), hashSize: +g('keyData', 'hashSize')
    };
    const ek = {
      salt: C.b64dec(g('encryptedKey', 'saltValue') || ''), spin: +g('encryptedKey', 'spinCount'), blockSize: +g('encryptedKey', 'blockSize'),
      keyBits: +g('encryptedKey', 'keyBits'), hash: g('encryptedKey', 'hashAlgorithm'), cipher: g('encryptedKey', 'cipherAlgorithm'),
      chaining: g('encryptedKey', 'cipherChaining'), hashSize: +g('encryptedKey', 'hashSize'),
      vIn: C.b64dec(g('encryptedKey', 'encryptedVerifierHashInput') || ''), vVal: C.b64dec(g('encryptedKey', 'encryptedVerifierHashValue') || ''),
      keyVal: C.b64dec(g('encryptedKey', 'encryptedKeyValue') || '')
    };
    const hmacKey = g('dataIntegrity', 'encryptedHmacKey'), hmacVal = g('dataIntegrity', 'encryptedHmacValue');
    const di = hmacKey && hmacVal ? { key: C.b64dec(hmacKey), val: C.b64dec(hmacVal) } : null;
    for (const p of [kd, ek]) {
      if (String(p.cipher).toUpperCase() !== 'AES') throw new OfficeCryptoError('unsupported', 'Unsupported cipher “' + p.cipher + '”. Re-save the workbook with a password in a current version of Excel.');
      if (p.chaining && p.chaining !== 'ChainingModeCBC') throw new OfficeCryptoError('unsupported', 'Unsupported cipher chaining “' + p.chaining + '”.');
      C.hashInfo(p.hash);
    }
    if (!(ek.spin >= 0 && ek.spin <= 10000000)) throw new OfficeCryptoError('damaged', 'Encryption header is damaged (spin count).');
    return { kd, ek, di };
  }

  // Iterated password hash (the slow part). Kept as a separate step so callers can show progress.
  function agileHash(password, ek) {
    const H = C.hashInfo(ek.hash);
    let h = H.fn(C.concat(ek.salt, C.utf16le(password)));
    const buf = new Uint8Array(4 + h.length);
    for (let i = 0; i < ek.spin; i++) { buf[0] = i & 255; buf[1] = (i >>> 8) & 255; buf[2] = (i >>> 16) & 255; buf[3] = i >>> 24; buf.set(h, 4); h = H.fn(buf); }
    return h;
  }
  function agileKey(h, blk, ek) { return fit(C.hashInfo(ek.hash).fn(C.concat(h, u8(blk))), ek.keyBits / 8, 0x36); }

  function decryptAgile(cf, password, opts) {
    const P = parseAgile(cf.get('EncryptionInfo')), { kd, ek, di } = P;
    const H = C.hashInfo(ek.hash);
    const h = agileHash(password, ek);
    const k1 = agileKey(h, BLK.verifierInput, ek), k2 = agileKey(h, BLK.verifierValue, ek), k3 = agileKey(h, BLK.keyValue, ek);
    const iv = fit(ek.salt, ek.blockSize, 0x36);
    const vin = C.aesCbcDecrypt(k1, iv, ek.vIn).slice(0, ek.salt.length);
    const expect = C.aesCbcDecrypt(k2, iv, ek.vVal).slice(0, H.size);
    const ok = C.eqConst(H.fn(vin), expect);
    C.wipe(k1, k2, h);
    if (!ok) { C.wipe(k3); throw new OfficeCryptoError('password', 'Wrong password.'); }
    const secret = C.aesCbcDecrypt(k3, iv, ek.keyVal).slice(0, kd.keyBits / 8);
    C.wipe(k3);
    const pkg = cf.get('EncryptedPackage');
    const KH = C.hashInfo(kd.hash);
    const integrity = { checked: false, ok: null };
    if (di) {
      const iv1 = fit(KH.fn(C.concat(kd.salt, u8(BLK.integrity1))), kd.blockSize, 0x36);
      const iv2 = fit(KH.fn(C.concat(kd.salt, u8(BLK.integrity2))), kd.blockSize, 0x36);
      const hk = C.aesCbcDecrypt(secret, iv1, di.key).slice(0, KH.size), hv = C.aesCbcDecrypt(secret, iv2, di.val).slice(0, KH.size);
      integrity.checked = true; integrity.ok = C.eqConst(C.hmac(kd.hash, hk, pkg), hv);
      if (!integrity.ok && !(opts && opts.ignoreIntegrity)) { C.wipe(secret); throw new OfficeCryptoError('integrity', 'The password is correct but the file failed its integrity check: it is damaged or has been altered.'); }
    }
    if (pkg.length < 8) throw new OfficeCryptoError('damaged', 'Encrypted package is empty.');
    const total = pkg[0] + pkg[1] * 256 + pkg[2] * 65536 + pkg[3] * 16777216 + (pkg[4] + pkg[5] * 256 + pkg[6] * 65536 + pkg[7] * 16777216) * 4294967296;
    if (total > pkg.length) throw new OfficeCryptoError('damaged', 'Encrypted package is truncated.');
    const out = new Uint8Array(Math.ceil(total / 16) * 16), K = C.aesKey(secret);
    for (let i = 0, o = 8; o < pkg.length && i * 4096 < out.length; i++, o += 4096) {
      let seg = pkg.subarray(o, Math.min(o + 4096, pkg.length));
      if (seg.length % 16) seg = seg.subarray(0, seg.length - (seg.length % 16));
      const segIv = fit(KH.fn(C.concat(kd.salt, C.u32le(i))), kd.blockSize, 0x36);
      const dec = C.aesCbcDecrypt(null, segIv, seg, K);
      out.set(dec.subarray(0, Math.min(dec.length, out.length - i * 4096)), i * 4096);
    }
    C.wipe(secret);
    const res = out.subarray(0, total);
    if (!isZip(res)) throw new OfficeCryptoError('damaged', 'Decryption produced invalid data. The file may be damaged.');
    return { bytes: res, method: 'Agile ' + kd.cipher + '-' + kd.keyBits + ' / ' + kd.hash + ', ' + ek.spin.toLocaleString('en-US') + ' spins', integrity };
  }

  function decryptStandard(cf, password) {
    const info = cf.get('EncryptionInfo'), v = new DataView(info.buffer, info.byteOffset, info.byteLength);
    const hdrSize = v.getUint32(8, true), h = 12;
    const algId = v.getUint32(h + 8, true), algHash = v.getUint32(h + 12, true); let keyBits = v.getUint32(h + 16, true);
    if (![0x660E, 0x660F, 0x6610].includes(algId)) throw new OfficeCryptoError('unsupported', 'This workbook uses an old, weak encryption (RC4). Open it in Excel, then save it again with a password (File › Info › Protect Workbook › Encrypt with Password).');
    if (algHash && algHash !== 0x8004) throw new OfficeCryptoError('unsupported', 'Unsupported hash in encryption header.');
    if (!keyBits) keyBits = 128;
    const vo = h + hdrSize, saltSize = v.getUint32(vo, true);
    const salt = info.slice(vo + 4, vo + 4 + saltSize), encVer = info.slice(vo + 4 + saltSize, vo + 20 + saltSize);
    const encVerHash = info.slice(vo + 24 + saltSize, vo + 24 + saltSize + 32);
    let hh = C.sha1(C.concat(salt, C.utf16le(password)));
    for (let i = 0; i < 50000; i++) hh = C.sha1(C.concat(C.u32le(i), hh));
    const hf = C.sha1(C.concat(hh, C.u32le(0)));
    const b1 = new Uint8Array(64).fill(0x36), b2 = new Uint8Array(64).fill(0x5c);
    for (let i = 0; i < 20; i++) { b1[i] ^= hf[i]; b2[i] ^= hf[i]; }
    const key = C.concat(C.sha1(b1), C.sha1(b2)).slice(0, keyBits / 8);
    const ver = C.aesEcbDecrypt(key, encVer), verHash = C.aesEcbDecrypt(key, encVerHash).slice(0, 20);
    if (!C.eqConst(C.sha1(ver), verHash)) { C.wipe(key); throw new OfficeCryptoError('password', 'Wrong password.'); }
    const pkg = cf.get('EncryptedPackage');
    const total = pkg[0] + pkg[1] * 256 + pkg[2] * 65536 + pkg[3] * 16777216;
    let body = pkg.subarray(8); body = body.subarray(0, body.length - (body.length % 16));
    const dec = C.aesEcbDecrypt(key, body); C.wipe(key);
    const res = dec.subarray(0, Math.min(total, dec.length));
    if (!isZip(res)) throw new OfficeCryptoError('damaged', 'Decryption produced invalid data. The file may be damaged.');
    return { bytes: res, method: 'Standard AES-' + keyBits + ' / SHA-1', integrity: { checked: false, ok: null } };
  }

  /* Decrypt. Returns { bytes, method, integrity }. Throws OfficeCryptoError with .code:
     password | integrity | unsupported | damaged | certificate | notencrypted */
  function decrypt(bytes, password, opts) {
    const ins = inspect(bytes);
    if (ins.kind !== 'encrypted') throw new OfficeCryptoError('notencrypted', 'File is not a password-encrypted Office file.');
    if (ins.method === 'agile') return decryptAgile(ins.cf, password, opts);
    if (ins.method === 'standard') return decryptStandard(ins.cf, password);
    throw new OfficeCryptoError('unsupported', 'Unsupported Office encryption method. Re-save the workbook with a password in a current version of Excel.');
  }

  /* Encrypt an .xlsx (zip bytes) with Agile AES-256 / SHA-512, compatible with Excel 2010+ and LibreOffice. */
  function encrypt(zipBytes, password, spinCount) {
    if (!isZip(zipBytes)) throw new Error('Only .xlsx (zip based) workbooks can be encrypted.');
    if (!password) throw new Error('A password is required.');
    const spin = spinCount || 100000;
    const ek = { salt: C.randomBytes(16), spin, blockSize: 16, keyBits: 256, hash: 'SHA512', hashSize: 64 };
    const h = agileHash(password, ek);
    const k1 = agileKey(h, BLK.verifierInput, ek), k2 = agileKey(h, BLK.verifierValue, ek), k3 = agileKey(h, BLK.keyValue, ek);
    const vin = C.randomBytes(16);
    const encVIn = C.aesCbcEncrypt(k1, ek.salt, vin);
    const encVVal = C.aesCbcEncrypt(k2, ek.salt, C.sha512(vin));
    const secret = C.randomBytes(32);
    const encKey = C.aesCbcEncrypt(k3, ek.salt, secret);
    const kdSalt = C.randomBytes(16), K = C.aesKey(secret);
    const nSeg = Math.ceil(zipBytes.length / 4096);
    const pkg = new Uint8Array(8 + nSeg * 4096);
    // size header (uint64 LE)
    let n = zipBytes.length; for (let i = 0; i < 8; i++) { pkg[i] = n % 256; n = Math.floor(n / 256); }
    let o = 8;
    for (let i = 0; i < nSeg; i++) {
      const seg = zipBytes.subarray(i * 4096, Math.min((i + 1) * 4096, zipBytes.length));
      const padded = new Uint8Array(Math.ceil(seg.length / 16) * 16); padded.set(seg);
      const iv = C.sha512(C.concat(kdSalt, C.u32le(i))).slice(0, 16);
      const enc = C.aesCbcEncrypt(null, iv, padded, K); pkg.set(enc, o); o += enc.length;
    }
    const pkgFinal = pkg.subarray(0, o);
    const hmacKey = C.randomBytes(64);
    const iv1 = C.sha512(C.concat(kdSalt, u8(BLK.integrity1))).slice(0, 16), iv2 = C.sha512(C.concat(kdSalt, u8(BLK.integrity2))).slice(0, 16);
    const encHmacKey = C.aesCbcEncrypt(secret, iv1, hmacKey);
    const encHmacVal = C.aesCbcEncrypt(secret, iv2, C.hmac('SHA512', hmacKey, pkgFinal));
    const b = C.b64enc;
    const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n' +
      '<encryption xmlns="http://schemas.microsoft.com/office/2006/encryption" xmlns:p="http://schemas.microsoft.com/office/2006/keyEncryptor/password" xmlns:c="http://schemas.microsoft.com/office/2006/keyEncryptor/certificate">' +
      '<keyData saltSize="16" blockSize="16" keyBits="256" hashSize="64" cipherAlgorithm="AES" cipherChaining="ChainingModeCBC" hashAlgorithm="SHA512" saltValue="' + b(kdSalt) + '"/>' +
      '<dataIntegrity encryptedHmacKey="' + b(encHmacKey) + '" encryptedHmacValue="' + b(encHmacVal) + '"/>' +
      '<keyEncryptors><keyEncryptor uri="http://schemas.microsoft.com/office/2006/keyEncryptor/password">' +
      '<p:encryptedKey spinCount="' + spin + '" saltSize="16" blockSize="16" keyBits="256" hashSize="64" cipherAlgorithm="AES" cipherChaining="ChainingModeCBC" hashAlgorithm="SHA512" saltValue="' + b(ek.salt) + '" encryptedVerifierHashInput="' + b(encVIn) + '" encryptedVerifierHashValue="' + b(encVVal) + '" encryptedKeyValue="' + b(encKey) + '"/>' +
      '</keyEncryptor></keyEncryptors></encryption>';
    const info = C.concat(u8([4, 0, 4, 0, 0x40, 0, 0, 0]), C.utf8(xml));
    C.wipe(h, k1, k2, k3, secret, hmacKey);
    return CFB.writeEncrypted(info, pkgFinal);
  }

  PIM.officeCrypto = { inspect, decrypt, encrypt, isZip, OfficeCryptoError };
})(typeof globalThis !== 'undefined' ? globalThis : this);
