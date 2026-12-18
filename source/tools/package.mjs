// Assembles dist/PropertyInventoryManager: app, encrypted demo data for hosting, sources.
import fs from 'fs'; import path from 'path'; import vm from 'vm'; import { execSync } from 'child_process';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const out = path.join(root, 'dist', 'PropertyInventoryManager');
const version = JSON.parse(fs.readFileSync(path.join(root, 'package.json'))).version;
const DEMO_PASSWORD = 'demo password 2026';
execSync(`node ${root}/build.mjs ${out}`, { stdio: 'inherit' });
fs.writeFileSync(path.join(out, 'sw.js'), fs.readFileSync(path.join(root, 'src/sw.js'), 'utf8').replace('__VERSION__', version + '-' + Date.now().toString(36)));
fs.copyFileSync(path.join(root, 'src/manifest.webmanifest'), path.join(out, 'manifest.webmanifest'));
fs.writeFileSync(path.join(out, '.nojekyll'), '');
fs.copyFileSync(path.join(root, 'README.dist.md'), path.join(out, 'README.md'));
// load crypto modules
vm.runInThisContext(fs.readFileSync(path.join(root, 'node_modules/fflate/umd/index.js'), 'utf8'));
for (const f of ['crypto.js', 'cfb.js', 'officecrypto.js', 'xlsx.js', 'docvault.js']) vm.runInThisContext(fs.readFileSync(path.join(root, 'src', f), 'utf8'));
const { officeCrypto: OC, docVault: DV } = globalThis.PIM;
// encrypted demo data for hosting
fs.mkdirSync(path.join(out, 'data'), { recursive: true });
const files = fs.readdirSync(path.join(root, 'demo')).filter(f => f.endsWith('.xlsx')).sort();
for (const f of files) {
  const plain = new Uint8Array(fs.readFileSync(path.join(root, 'demo', f)));
  const enc = OC.encrypt(plain, DEMO_PASSWORD, 100000);
  if (!Buffer.from(OC.decrypt(enc, DEMO_PASSWORD).bytes).equals(Buffer.from(plain))) throw new Error('verify ' + f);
  fs.writeFileSync(path.join(out, 'data', f), enc);
}
fs.writeFileSync(path.join(out, 'data', 'manifest.json'), JSON.stringify({ title: 'Property Inventory (demo)', files, documents: { folder: 'docs/', encrypted: true }, autoLockMinutes: 15 }, null, 2) + '\n');
// encrypted demo documents for hosting
fs.mkdirSync(path.join(out, 'docs'), { recursive: true });
for (const f of fs.readdirSync(path.join(out, 'Documents'))) {
  const plain = new Uint8Array(fs.readFileSync(path.join(out, 'Documents', f)));
  fs.writeFileSync(path.join(out, 'docs', f + '.enc'), await DV.encrypt(plain, DEMO_PASSWORD, 600000));
}
DV.clear();
// plain demo copies for local use, template already made by make_assets.py
fs.mkdirSync(path.join(out, 'demo-data'), { recursive: true });
for (const f of files) fs.copyFileSync(path.join(root, 'demo', f), path.join(out, 'demo-data', f));
// sources for maintenance
const S = path.join(out, 'source'); fs.mkdirSync(path.join(S, 'src'), { recursive: true }); fs.mkdirSync(path.join(S, 'tools'), { recursive: true }); fs.mkdirSync(path.join(S, 'test'), { recursive: true });
for (const f of fs.readdirSync(path.join(root, 'src'))) fs.copyFileSync(path.join(root, 'src', f), path.join(S, 'src', f));
for (const f of ['make_demo.py', 'make_assets.py', 'package.mjs']) fs.copyFileSync(path.join(root, 'tools', f), path.join(S, 'tools', f));
for (const f of ['load.js', 't_crypto.js', 't_query.js', 'browser.mjs']) fs.copyFileSync(path.join(root, 'test', f), path.join(S, 'test', f));
fs.copyFileSync(path.join(root, 'build.mjs'), path.join(S, 'build.mjs'));
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'))); pkg.dependencies = { fflate: '0.8.4' }; pkg.devDependencies = { 'puppeteer-core': '^24.0.0' }; pkg.scripts = { build: 'node build.mjs ../', test: 'node test/t_crypto.js && node test/t_query.js' };
fs.writeFileSync(path.join(S, 'package.json'), JSON.stringify(pkg, null, 2) + '\n');
fs.copyFileSync(path.join(root, 'node_modules/fflate/LICENSE'), path.join(out, 'THIRD_PARTY_LICENSE_fflate.txt'));
console.log('packaged', files, 'docs', fs.readdirSync(path.join(out, 'docs')).length);
