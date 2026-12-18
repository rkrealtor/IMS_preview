/* Encrypted document envelope for agreement scans/PDFs published next to the app.
 * Format (all big-endian):  "PIMDOC01" | iterations u32 | salt 16 | iv 16 | AES-256-CBC(PKCS7) ciphertext | HMAC-SHA256 32
 * Keys: PBKDF2-HMAC-SHA256(password, salt, iterations) -> 64 bytes = encKey(32) || macKey(32). Encrypt-then-MAC. */
(function (root) {
  'use strict';
  const PIM = root.PIM || (root.PIM = {});
  const C = PIM.crypto;
  const MAGIC = [0x50, 0x49, 0x4D, 0x44, 0x4F, 0x43, 0x30, 0x31];
  const DEFAULT_ITER = 600000;
  const keyCache = new Map();   // salt(hex)+iter -> {enc, mac}; cleared on lock

  const subtle = () => (root.crypto && root.crypto.subtle && (root.isSecureContext !== false)) ? root.crypto.subtle : null;
  async function derive(password, salt, iter) {
    const id = Array.from(salt, b => b.toString(16).padStart(2, '0')).join('') + ':' + iter;
    if (keyCache.has(id)) return keyCache.get(id);
    let bits;
    const s = subtle();
    if (s) {
      try {
        const base = await s.importKey('raw', C.utf8(password), 'PBKDF2', false, ['deriveBits']);
        bits = new Uint8Array(await s.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, base, 512));
      } catch (e) { bits = null; }
    }
    if (!bits) bits = C.pbkdf2('SHA256', C.utf8(password), salt, iter, 64);
    const k = { enc: bits.slice(0, 32), mac: bits.slice(32, 64) };
    keyCache.set(id, k);
    return k;
  }
  function isEnvelope(b) { if (!b || b.length < 8 + 4 + 32 + 16 + 32) return false; for (let i = 0; i < 8; i++) if (b[i] !== MAGIC[i]) return false; return true; }
  async function encrypt(plain, password, iter) {
    iter = iter || DEFAULT_ITER;
    const salt = C.randomBytes(16), iv = C.randomBytes(16);
    const k = await derive(password, salt, iter);
    const ct = C.aesCbcEncrypt(k.enc, iv, C.pkcs7Pad(plain));
    const head = new Uint8Array(12); head.set(MAGIC); head[8] = iter >>> 24; head[9] = (iter >>> 16) & 255; head[10] = (iter >>> 8) & 255; head[11] = iter & 255;
    const body = C.concat(head, salt, iv, ct);
    return C.concat(body, C.hmac('SHA256', k.mac, body));
  }
  async function decrypt(env, password) {
    if (!isEnvelope(env)) throw new Error('Not an encrypted document.');
    const iter = ((env[8] << 24) | (env[9] << 16) | (env[10] << 8) | env[11]) >>> 0;
    if (iter < 1000 || iter > 10000000) throw new Error('Encrypted document header is damaged.');
    const salt = env.slice(12, 28), iv = env.slice(28, 44), body = env.subarray(0, env.length - 32), tag = env.subarray(env.length - 32);
    const k = await derive(password, salt, iter);
    if (!C.eqConst(C.hmac('SHA256', k.mac, body), tag)) { const e = new Error('Wrong password, or the document is damaged.'); e.code = 'password'; throw e; }
    return C.pkcs7Unpad(C.aesCbcDecrypt(k.enc, iv, env.subarray(44, env.length - 32))).slice();
  }
  function clear() { for (const k of keyCache.values()) { C.wipe(k.enc, k.mac); } keyCache.clear(); }
  PIM.docVault = { encrypt, decrypt, isEnvelope, clear, DEFAULT_ITER };
})(typeof globalThis !== 'undefined' ? globalThis : this);
