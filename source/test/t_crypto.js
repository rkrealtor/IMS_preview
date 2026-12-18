const nc = require('crypto'); const assert = require('assert');
const P = require('./load')('crypto.js'); const C = P.crypto;
const hex = b => Buffer.from(b).toString('hex');
for (let len of [0, 1, 55, 56, 63, 64, 65, 111, 112, 127, 128, 129, 1000, 5000]) {
  const m = nc.randomBytes(len);
  for (const [a, f] of [['sha1', C.sha1], ['sha256', C.sha256], ['sha384', C.sha384], ['sha512', C.sha512]])
    assert.strictEqual(hex(f(new Uint8Array(m))), nc.createHash(a).update(m).digest('hex'), a + ' len ' + len);
  const k = nc.randomBytes(len % 200);
  assert.strictEqual(hex(C.hmac('SHA512', new Uint8Array(k), new Uint8Array(m))), nc.createHmac('sha512', k).update(m).digest('hex'), 'hmac');
}
assert.strictEqual(hex(C.pbkdf2('SHA256', C.utf8('pw'), C.utf8('salt'), 1000, 32)), nc.pbkdf2Sync('pw', 'salt', 1000, 32, 'sha256').toString('hex'));
for (const ks of [16, 24, 32]) for (let t = 0; t < 20; t++) {
  const key = nc.randomBytes(ks), iv = nc.randomBytes(16), data = nc.randomBytes(16 * (1 + t * 7));
  const alg = 'aes-' + ks * 8;
  const ref = nc.createCipheriv(alg + '-cbc', key, iv).setAutoPadding(false); const refEnc = Buffer.concat([ref.update(data), ref.final()]);
  const mine = C.aesCbcEncrypt(new Uint8Array(key), new Uint8Array(iv), new Uint8Array(data));
  assert.strictEqual(hex(mine), refEnc.toString('hex'), 'cbc enc ' + ks);
  assert.strictEqual(hex(C.aesCbcDecrypt(new Uint8Array(key), new Uint8Array(iv), mine)), data.toString('hex'), 'cbc dec');
  const e2 = nc.createCipheriv(alg + '-ecb', key, null).setAutoPadding(false); const r2 = Buffer.concat([e2.update(data), e2.final()]);
  assert.strictEqual(hex(C.aesEcbEncrypt(new Uint8Array(key), new Uint8Array(data))), r2.toString('hex'), 'ecb');
  assert.strictEqual(hex(C.aesEcbDecrypt(new Uint8Array(key), new Uint8Array(r2))), data.toString('hex'), 'ecb dec');
}
// speed: 100k SHA-512 spins
let h = C.sha512(new Uint8Array(80)); const t0 = Date.now();
for (let i = 0; i < 100000; i++) h = C.sha512(C.concat(C.u32le(i), h));
console.log('100k sha512 spins ms', Date.now() - t0);
let h2 = nc.createHash('sha512').update(Buffer.alloc(80)).digest(); for (let i = 0; i < 100000; i++) { const b = Buffer.alloc(4); b.writeUInt32LE(i); h2 = nc.createHash('sha512').update(Buffer.concat([b, h2])).digest(); }
assert.strictEqual(hex(h), h2.toString('hex'));
console.log('crypto OK');
