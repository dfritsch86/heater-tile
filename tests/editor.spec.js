// The switches in the settings. The boost has a file of its own.
const { test, expect, still } = require('./test.js');

test.use({ viewport: { width: 1200, height: 1700 }, hasTouch: false });

test('switches leave nothing behind', async ({ page, card }) => {
  await card.edit('bedroom');
  const config = (key) => expect.poll(() => page.locator('heater-tile-editor').evaluate((editor, name) => editor._config[name], key));
  const open = async (title) => { await card.section(title).locator('#summary').click(); await still(card.section(title)); return card.section(title).locator('ha-switch'); };
  const popUp = await open('Pop-up');
  await expect(popUp).toHaveCount(2);
  expect(await popUp.evaluateAll((all) => all.every((one) => one.checked))).toBe(true);
  await popUp.nth(1).click();
  await config('temperature_graph').toBe(false);
  await config('schedule_bar').toBeUndefined();
  await popUp.nth(1).click();
  await config('temperature_graph').toBeUndefined();
  const problems = (await open('Content')).last();
  await expect.poll(() => problems.evaluate((one) => one.checked)).toBe(true);
  await problems.click();
  await config('show_problems').toBe(false);
  await problems.click();
  await config('show_problems').toBeUndefined();
  await open('Windows');
  await expect(card.section('Windows').locator('ha-selector, ha-form').first()).toBeVisible();
});
