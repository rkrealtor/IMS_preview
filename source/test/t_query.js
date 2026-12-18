const fs = require('fs'), assert = require('assert'), vm = require('vm');
vm.runInThisContext(fs.readFileSync(__dirname + '/../node_modules/fflate/umd/index.js', 'utf8'));
const P = require('./load')('crypto.js', 'model.js', 'query.js', 'docvault.js'); const U = P.model.util;
const asOf = U.dnFromYMD(2026, 12, 17);
const rows = [
  { b: 'Sunrise Heights', bhk: '2 BHK', st: 'Rental', rent: 52000, end: U.dnFromYMD(2027, 1, 31), wing: 'A', ph: ['9000673083'] },
  { b: 'Palm Grove', bhk: '3 BHK', st: 'Vacant', rent: 61000, end: null, wing: 'East', ph: [] },
  { b: 'Sunrise Heights', bhk: '1 BHK', st: 'Rental', rent: 30000, end: U.dnFromYMD(2027, 3, 15), wing: 'B', ph: [] }];
const spec = {
  haystack: r => (r.b + ' ' + r.bhk + ' ' + r.st).toLowerCase(),
  fields: { building: { type: 'text', get: r => r.b }, bhk: { type: 'enum', get: r => r.bhk }, status: { type: 'enum', get: r => r.st }, rent: { type: 'num', get: r => r.rent }, end: { type: 'date', get: r => r.end }, wing: { type: 'enum', get: r => r.wing }, phone: { type: 'phone', get: r => r.ph } },
  flags: { vacant: { label: 'vacant', test: r => r.st === 'Vacant' } }
};
const run = q => { const c = P.query.compile(q, spec, asOf); return { n: c.test ? rows.filter(c.test).length : rows.length, chips: c.chips.map(x => x.text), w: c.warnings }; };
const cases = [['sunrise 2bhk', 1], ['building:sunrise bhk:2', 1], ['status:vacant bhk:2,3', 1], ['rent:40k-60k', 1], ['rent>=50000', 2], ['end<=+60d', 1], ['end:2027-03', 1], ['end:mar-2027', 1], ['-building:palm', 2], ['building:palm OR rent<35000', 2], ['wing:a', 1], ['wing:e', 1], ['is:vacant', 1], ['missing:end', 1], ['phone:67308', 1], ['"palm grove"', 1], ['end:2027-01..2027-02', 1]];
for (const [q, n] of cases) { const r = run(q); assert.strictEqual(r.n, n, q + ' => ' + JSON.stringify(r)); }
console.log(run('end<=+60d foo:bar rent:abc'));
(async () => {
  const pt = P.crypto.randomBytes(100000);
  const env = await P.docVault.encrypt(pt, 'pässword', 20000);
  assert.ok(Buffer.from(await P.docVault.decrypt(env, 'pässword')).equals(Buffer.from(pt)));
  P.docVault.clear();
  await assert.rejects(P.docVault.decrypt(env, 'nope'), e => e.code === 'password');
  const t = env.slice(); t[200] ^= 1; P.docVault.clear(); await assert.rejects(P.docVault.decrypt(t, 'pässword'));
  // JS fallback produces identical key to WebCrypto
  const a = P.crypto.pbkdf2('SHA256', P.crypto.utf8('pässword'), new Uint8Array(16), 2000, 64);
  const b = require('crypto').pbkdf2Sync(Buffer.from('pässword'), Buffer.alloc(16), 2000, 64, 'sha256');
  assert.ok(Buffer.from(a).equals(b));
  console.log('query + docvault OK');
})();
