// The numbers and switches on the page with the settings: RUN="node settings.js" tests/run.sh
const { chromium } = require('playwright');
const home = require('./home.js');

(async () => {
  await home.setUp();
  const browser = await chromium.launch({ channel: 'chromium' });
  const context = await browser.newContext({ viewport: { width: 412, height: 860 }, hasTouch: true, storageState: home.login().page });
  const page = await context.newPage();
  const check = (name, ok, more = '') => { console.log(ok ? 'ok  ' : 'FAIL', name, more); if (!ok) process.exitCode = 1; };
  page.on('pageerror', (err) => check('no errors', false, err.message));
  const calls = [];
  page.on('websocket', (ws) => ws.on('framesent', ({ payload }) => { for (const m of [JSON.parse(payload)].flat()) if (m.type === 'call_service') calls.push(m); }));
  await page.goto(`${home.URL}/test-rooms/office`);
  await page.locator('heater-tile ha-tile-info').first().waitFor({ timeout: 15000 });
  await page.waitForTimeout(800);
  await page.locator('heater-tile .background').first().click({ position: { x: 100, y: 28 } });
  const dialog = page.locator('heater-tile-dialog');
  await dialog.getByRole('button', { name: 'Settings' }).first().click();
  await page.waitForTimeout(800);
  const row = (name) => dialog.locator('.row').filter({ hasText: name });
  const press = async (name, button, times) => {
    calls.length = 0;
    for (let i = 0; i < times; i += 1) await row(name).locator(`button.${button}`).click();
    await page.waitForTimeout(1800);
    return { sent: calls.map((c) => c.service_data.value), shown: (await row(name).locator('#input').innerText()).replace(/\s+/g, ' ').trim() };
  };
  const expect = async (name, button, times, value, shown) => { const r = await press(name, button, times); check(`${name} ${button} x${times}`, r.sent.join() === String(value) && r.shown.replace(/ /g, '') === shown.replace(/ /g, ''), JSON.stringify(r)); };
  await expect('Temperature offset', 'minus', 3, -1.5, '-1.5 °C');
  await expect('Temperature offset', 'plus', 3, 0, '0.0 °C');
  await expect('Display brightness', 'minus', 2, 80, '80%');
  await expect('Display brightness', 'plus', 2, 100, '100%');
  await expect('Display stays on', 'plus', 1, 15, '15 s');
  await expect('Display stays on', 'minus', 1, 10, '10 s');
  const lock = row('Child lock').locator('ha-control-switch');
  const look = () => lock.evaluate((s) => [s.classList.contains('on'), s.checked].join());
  check('child lock off', await look() === 'false,false');
  await lock.click(); await page.waitForTimeout(1200);
  check('child lock on', await look() === 'true,true');
  await lock.click(); await page.waitForTimeout(800);
  const tile = page.locator('heater-tile').first();
  const shows = async (value) => {
    await tile.evaluate((t, show_problems) => t.setConfig({ ...t._config, show_problems }), value);
    await page.waitForTimeout(500);
    return [await tile.locator('.badge').isVisible(), /fault/i.test(await tile.locator('.state').first().textContent())].join();
  };
  check('problems are on the tile by default', await shows(undefined) === 'true,true');
  check('without problems on the tile: no badge, usual text', await shows(false) === 'false,false', await tile.locator('.state').first().textContent());
  await page.goto(`${home.URL}/test-rooms/office`);
  await tile.locator('ha-tile-info').waitFor({ timeout: 15000 });
  await page.waitForTimeout(800);
  await shows(false);
  await tile.locator('.background').first().click({ position: { x: 100, y: 28 } });
  await row('Heater fault').waitFor({ timeout: 8000 }).catch(() => {});
  check('the pop-up still lists them', await row('Heater fault').isVisible());
  await browser.close();
})().catch((err) => { console.log(err.message); process.exit(1); });
