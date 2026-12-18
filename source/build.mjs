// Build: inlines CSS + JS into one self-contained index.html with a CSP script hash.
import fs from 'fs'; import path from 'path'; import crypto from 'crypto';
const root = path.dirname(new URL(import.meta.url).pathname), src = p => fs.readFileSync(path.join(root, 'src', p), 'utf8');
const out = process.argv[2] || path.join(root, 'dist', 'PropertyInventoryManager');
const demoDir = fs.existsSync(path.join(root, 'demo')) ? path.join(root, 'demo') : path.join(root, '..', 'demo-data');
const demo = fs.existsSync(demoDir) ? fs.readdirSync(demoDir).filter(f => f.endsWith('.xlsx')).sort().map(f => ({ name: f, b64: fs.readFileSync(path.join(demoDir, f)).toString('base64') })) : [];
const lib = ['crypto.js', 'cfb.js', 'officecrypto.js', 'xlsx.js', 'model.js', 'query.js', 'docvault.js'].map(src).join('\n');
const app = ['app-core.js', 'app-lists.js', 'app-views.js', 'app-main.js'].map(src).join('\n');
const fflate = fs.readFileSync(path.join(root, 'node_modules/fflate/umd/index.js'), 'utf8');
const script = `/*! Property Inventory Manager ${JSON.parse(fs.readFileSync(path.join(root, 'package.json'))).version} */\n` +
  `/*! fflate 0.8.4 | MIT License | (c) 2023 Arjun Barrett | https://github.com/101arrowz/fflate */\n${fflate}\n` +
  `window.PIM_DEMO = ${JSON.stringify({ files: demo })};\n${lib}\n(function () {\n'use strict';\n${app}\n})();\n`;
if (script.includes('</script')) throw new Error('script contains </script');
const hash = 'sha256-' + crypto.createHash('sha256').update(script, 'utf8').digest('base64');
const htmlOut = src('index.template.html').replace('{{SCRIPT_HASH}}', hash).replace('{{CSS}}', () => src('styles.css')).replace('{{SCRIPT}}', () => script);
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'index.html'), htmlOut);
console.log('index.html', (htmlOut.length / 1024).toFixed(0) + ' KB', hash);
