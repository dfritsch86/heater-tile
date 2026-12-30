// Pictures of the editor in Home Assistant's own dialog, before and after the boost is set up.
const { chromium } = require('playwright');
const home = require('./home.js');

(async () => {
  await home.setUp();
  const browser = await chromium.launch({ channel: 'chromium' });
  const context = await browser.newContext({ viewport: { width: 1200, height: 1700 }, storageState: home.login().page });
  const page = await context.newPage();
  page.on('pageerror', (err) => console.log('PAGE', err.message));
  await page.goto(`${home.URL}/test-rooms/bedroom?edit=1`);
  await page.locator('heater-tile ha-tile-info').first().waitFor({ timeout: 15000 });
  await page.waitForTimeout(1500);
  await page.locator('hui-card-edit-mode').first().hover();
  await page.mouse.click(500, 372);
  await page.locator('heater-tile-editor').waitFor({ state: 'attached', timeout: 10000 });
  await page.waitForTimeout(1500);
  const shot = (name) => page.screenshot({ path: `${process.env.TEST_OUTPUT}/${name}.png` });
  const open = (text) => page.locator('heater-tile-editor ha-expansion-panel').filter({ hasText: text }).first().locator('#summary').click();
  await open('Boost');
  await page.waitForTimeout(700);
  await shot('editor-1');
  const check = (name, ok) => { console.log(ok ? 'ok  ' : 'FAIL', name); if (!ok) process.exitCode = 1; };
  const saveOff = () => page.locator('hui-dialog-edit-card ha-dialog-footer ha-button[slot="primaryAction"]').evaluate((b) => b.disabled);
  const setting = () => page.locator('heater-tile-editor').evaluate((e) => JSON.stringify(e._config.boost_minutes));
  const press = async () => { await page.locator('heater-tile-editor .setup ha-button').first().click(); await page.waitForTimeout(3000); };
  check('nothing to save at first', await saveOff());
  const help = () => page.locator('heater-tile-editor .setup a').evaluate((a) => [a.href, a.target, a.offsetHeight > 0].join());
  const HELP = 'https://github.com/dfritsch86/heater-tile#how-the-boost-works,_blank,true';
  check('the explanation is linked before', await help() === HELP);
  await press();
  check('setting up can be saved', !(await saveOff()) && await setting() === '[60,120]');
  check('the explanation is linked after', await help() === HELP);
  await shot('editor-ready');
  await press(); // asks
  await press();
  check('removing takes the times away', await saveOff() && await setting() === undefined);
  await press();
  check('setting up again can be saved', !(await saveOff()));
  await open('Content');
  await open('Windows');
  await page.waitForTimeout(700);
  await shot('editor-2');
  await browser.close();
})().catch((err) => { console.log(err.message); process.exit(1); });
