const { chromium } = require('/opt/node-tools/node_modules/playwright');
const assert = require('assert');
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  const p = await (await b.newContext()).newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('http://localhost:8765/'); await p.waitForSelector('#main:not([hidden])');
  // simulate old version: PIN-protected db with one record
  await p.evaluate(async () => { await Store.wipe(); await Store.setupPin('1234'); await Store.save({ id: 'x1', createdAt: Date.now(), permanent: true, a: { name: 'Old' } }); });
  await p.reload(); await p.waitForSelector('#pin1');
  await p.fill('#pin1', '1234'); await p.click('#pinForm button[type=submit]'); await p.waitForSelector('#main:not([hidden])');
  await p.reload(); await p.waitForSelector('#main:not([hidden])', { timeout: 5000 });
  assert.strictEqual(await p.evaluate(() => Store.list()[0].a.name), 'Old');
  assert.deepStrictEqual(errs, []);
  console.log('legacy PIN device: asked once, then never again, data kept');
  await b.close();
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
