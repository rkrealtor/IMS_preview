import puppeteer from 'puppeteer-core';
const url = process.argv[2] || 'file:///tmp/pimtest/index.html';
const shots = process.argv[3] || '/tmp/shots';
import fs from 'fs'; fs.mkdirSync(shots, { recursive: true });
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--allow-file-access-from-files'], headless: 'new' });
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900 });
const errors = [];
page.on('console', m => { if (['error', 'warning'].includes(m.type())) errors.push(m.type() + ': ' + m.text()); });
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
await page.goto(url, { waitUntil: 'load' });
await new Promise(r => setTimeout(r, 600));
await page.screenshot({ path: shots + '/01-welcome.png' });
await page.click('[data-act=demo]');
await page.waitForFunction(() => document.querySelector('#tabs:not([hidden]) .tab'), { timeout: 15000 });
await new Promise(r => setTimeout(r, 400));
await page.screenshot({ path: shots + '/02-overview.png', fullPage: true });
for (const t of ['flats', 'agreements', 'clients', 'buildings', 'renewals', 'checks', 'files', 'help']) {
  const ok = await page.$(`[data-tab="${t}"]`); if (!ok) { errors.push('no tab ' + t); continue; }
  await page.click(`[data-tab="${t}"]`); await new Promise(r => setTimeout(r, 300));
  await page.screenshot({ path: shots + `/03-${t}.png` });
}
// search + drawer
await page.click('[data-tab="flats"]'); await new Promise(r => setTimeout(r, 200));
await page.type('.qbox', 'status:rental end<=+60d');
await new Promise(r => setTimeout(r, 400));
const cnt = await page.$eval('.count', e => e.textContent); console.log('flats query count:', cnt);
await page.screenshot({ path: shots + '/04-flats-query.png' });
await page.click('.lv tr[data-id]'); await new Promise(r => setTimeout(r, 300));
await page.screenshot({ path: shots + '/05-drawer-unit.png' });
const h = await page.$('.drawer [data-open-agr]'); if (h) { await h.click(); await new Promise(r => setTimeout(r, 300)); await page.screenshot({ path: shots + '/06-drawer-agr.png' }); }
await page.keyboard.press('Escape');
await page.click('[data-act=view][data-v=stack]'); await new Promise(r => setTimeout(r, 300)); await page.screenshot({ path: shots + '/07-stack.png' });
await page.click('[data-tab="agreements"]'); await new Promise(r => setTimeout(r, 200));
await page.click('.lv tr[data-id]'); await new Promise(r => setTimeout(r, 300));
const oc = await page.$('.drawer [data-open-client]'); if (oc) { await oc.click(); await new Promise(r => setTimeout(r, 300)); await page.screenshot({ path: shots + '/08-client.png' }); }
await page.keyboard.press('Escape');
await page.click('[data-tab="buildings"]'); await new Promise(r => setTimeout(r, 200)); await page.click('.lv tr[data-id]'); await new Promise(r => setTimeout(r, 300)); await page.screenshot({ path: shots + '/09-building.png' });
await page.keyboard.press('Escape');
// dark + mobile
await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
await page.setViewport({ width: 390, height: 844 });
await page.click('[data-tab="overview"]'); await new Promise(r => setTimeout(r, 300)); await page.screenshot({ path: shots + '/10-mobile-dark.png' });
await page.click('[data-tab="flats"]'); await new Promise(r => setTimeout(r, 300)); await page.screenshot({ path: shots + '/11-mobile-flats.png' });
console.log('ERRORS:', errors.length ? '\n' + errors.join('\n') : 'none');
await browser.close();
