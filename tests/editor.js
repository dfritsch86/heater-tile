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
  await page.locator('heater-tile-editor .setup ha-button').first().click();
  await page.waitForTimeout(3000);
  await open('Content');
  await open('Windows');
  await page.waitForTimeout(700);
  await shot('editor-2');
  await browser.close();
})().catch((err) => { console.log(err.message); process.exit(1); });
