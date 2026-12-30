// Quick checks that every control asks Home Assistant for the right thing, in the pretend home.
// The numbers on the page with the settings are in settings.js, the longer boosts in boost.js.
const { chromium } = require('playwright');
const home = require('./home.js');

(async () => {
  await home.setUp();
  const browser = await chromium.launch({ channel: 'chromium' });
  const context = await browser.newContext({ viewport: { width: 412, height: 860 }, hasTouch: true, storageState: home.login().page });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  let failed = 0;
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  const is = (what, got, wanted) => { if (got !== wanted) failed += 1; console.log(got === wanted ? 'ok    ' : 'FAILED', what, got === wanted ? '' : `- got ${got}, wanted ${wanted}`); };
  const step = async (what, run) => { try { await run(); } catch (err) { failed += 1; console.log('FAILED', what, err.message.split('\n').slice(0, 3).join(' ')); } };
  const expect = async (what, id, attribute, wanted) => {
    let got;
    for (let i = 0; i < 25; i += 1) {
      const st = await home.state(id);
      got = attribute ? st.attributes[attribute] : st.state;
      if (got === wanted) break;
      await page.waitForTimeout(150);
    }
    is(what, got, wanted);
  };

  const tile = page.locator('heater-tile').first();
  const dialog = page.locator('heater-tile-dialog');
  const row = (name) => dialog.locator('.row:visible').filter({ has: page.locator(`.name:text-is("${name}")`) });
  const open = (name) => row(name).locator('> .background').click({ position: { x: 90, y: 20 } });
  const back = async () => { await dialog.locator('ha-icon-button-prev:visible').click(); await page.waitForTimeout(300); };
  const visit = async (name) => {
    await page.goto(`${home.URL}/test-rooms/${name}`);
    await tile.locator('ha-tile-info').waitFor({ timeout: 40000 });
    await page.waitForTimeout(1500);
  };
  const popUp = async () => {
    await tile.locator('.row > .background').click({ position: { x: 100, y: 28 } });
    await dialog.locator('.page').first().waitFor({ timeout: 8000 });
    await page.waitForTimeout(1000);
  };
  const change = async (heater, more) => { await home.call('pretend_heater', 'change', { heater, ...more }); await page.waitForTimeout(700); };
  const text = async () => (await tile.locator('.state').first().textContent()).replace(/\u00a0/g, ' ');
  const plus = (inside) => inside.locator('ha-control-number-buttons button.plus').first().click();

  await visit('kitchen');
  await step('tile', async () => {
    is('says what it does', await text(), 'Heating · 18.5 °C');
    await plus(tile);
    await expect('target on the tile', 'climate.heater_kitchen', 'temperature', 20.5);
    await tile.locator('ha-tile-icon').click();
    await dialog.locator('.page').first().waitFor({ timeout: 8000 });
    is('the icon opens the pop-up and switches nothing', (await home.state('climate.heater_kitchen')).state, 'heat');
    await page.waitForTimeout(1000);
  });
  await step('first page', async () => {
    await plus(row('Target'));
    await expect('target in the pop-up', 'climate.heater_kitchen', 'temperature', 21);
    is('no schedule, no row', await row('Schedule').count(), 0);
    is('no schedule, no bar', await dialog.locator('.day:visible').count(), 0);
    is('no mode that does nothing', await row('Mode').getByRole('radio').count(), 2);
    await row('Mode').getByRole('radio', { name: 'Off' }).click();
    await expect('switched off', 'climate.heater_kitchen', null, 'off');
    await row('Mode').getByRole('radio', { name: 'Heat' }).click();
    await expect('switched on', 'climate.heater_kitchen', null, 'heat');
  });
  await step('short boost', async () => {
    const button = row('Boost').locator('ha-control-button');
    is('without the setup: one button', await button.count(), 1);
    await button.click();
    await expect('boosts', 'switch.heater_kitchen_boost_heating', null, 'on');
    await page.waitForTimeout(500);
    is('the tile says so', (await text()).startsWith('Boost · up to 5 min'), true);
    await button.click();
    await expect('stops', 'switch.heater_kitchen_boost_heating', null, 'off');
  });
  await step('settings', async () => {
    await open('Settings');
    await page.waitForTimeout(500);
    const pause = row('Pause heating now').locator('ha-control-switch');
    await pause.click();
    await expect('pauses', 'switch.heater_kitchen_window_detection', null, 'on');
    await page.waitForTimeout(500);
    is('the tile says that it pauses', await text(), 'Heating paused');
    await pause.click();
    await expect('goes on', 'switch.heater_kitchen_window_detection', null, 'off');
    await row('Display shows').getByRole('radio', { name: 'Room' }).click();
    await expect('display shows', 'select.heater_kitchen_displayed_temperature', null, 'measured_temperature');
    await row('Upside down').locator('ha-control-switch').click();
    await expect('upside down', 'select.heater_kitchen_display_orientation', null, 'rotated_by_180_degrees');
    await row('Upside down').locator('ha-control-switch').click();
    await expect('upright again', 'select.heater_kitchen_display_orientation', null, 'standard_arrangement');
    await back();
  });
  await step('windows', async () => {
    const badge = tile.locator('.badge').first();
    is('no problem yet', await badge.isVisible(), false);
    await home.call('pretend_heater', 'change', { window: 'kitchen_oven', open: true });
    await page.waitForTimeout(700);
    is('a door does not count', await badge.isVisible(), false);
    await home.call('pretend_heater', 'change', { window: 'kitchen_window', open: true });
    await row('Window open while heating').waitFor({ timeout: 4000 });
    is('names the window', await row('Window open while heating').locator('.state').textContent(), 'Kitchen window');
    is('the tile too', await text(), 'Window open');
    const color = () => badge.evaluate((b) => getComputedStyle(b).backgroundColor);
    is('a warning is orange', await color(), 'rgb(255, 166, 0)');
    await change('kitchen', { sensor: { error_state: 'E05' } });
    is('an error is red', await color(), 'rgb(244, 67, 54)');
    is('and comes first', await text(), 'Heater fault');
    is('the badge counts', await badge.textContent(), '2');
    await change('kitchen', { sensor: { error_state: 'ok' } });
    await home.call('switch', 'turn_on', { entity_id: 'switch.heater_kitchen_window_detection' });
    await page.waitForTimeout(700);
    is('no warning while it pauses', await badge.isVisible(), false);
    await home.call('switch', 'turn_off', { entity_id: 'switch.heater_kitchen_window_detection' });
    await home.call('pretend_heater', 'change', { window: 'kitchen_window', open: false });
    await page.waitForTimeout(700);
    is('gone with the window closed', await badge.isVisible(), false);
  });

  await step('schedules', async () => {
    await visit('bedroom');
    await page.evaluate(require('./day.js'));
    await popUp();
    is('the bar of today', await dialog.locator('.day:visible .blocks span').count() > 2, true);
    await open('Schedule');
    await page.waitForTimeout(500);
    is('three times each', await dialog.locator('.slot:visible').count(), 6);
    is('marks the current ones', await dialog.locator('.slot.current:visible').count(), 2);
    is('nothing to edit without the Scheduler card', await row('Edit schedules').count(), 0);
    await row('Weekend').locator('ha-control-switch').click();
    await expect('a schedule off', 'switch.schedule_bedroom_weekend', null, 'off');
    await back();
    is('one schedule is left in the bar', await dialog.locator('.day:visible .blocks span').count(), 3);
    await home.call('switch', 'turn_off', { entity_id: 'switch.schedule_bedroom' });
    await page.waitForTimeout(700);
    is('no active schedule, no bar', await dialog.locator('.day:visible').count(), 0);
    is('the row says off', await row('Schedule').locator('.state').textContent(), 'Off');
  });
  await step('graph', async () => {
    const plot = dialog.locator('.temperatures .plot');
    await plot.scrollIntoViewIfNeeded();
    await page.waitForTimeout(500);
    const box = await plot.boundingBox();
    const bubble = plot.locator('.bubble');
    const y = box.y + box.height / 2;
    await page.mouse.move(box.x + box.width * 0.5, y);
    is('mouse over the graph', /^\d+:\d\d.* · \d\d\.\d °C · Target \d\d\.\d °C$/.test((await bubble.textContent()).replace(/[\u00a0\u202f]/g, ' ')) || await bubble.textContent(), true);
    await page.mouse.move(5, 5);
    is('gone without it', await bubble.isVisible(), false);
    const cdp = await context.newCDPSession(page);
    const touch = (type, x) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: box.x + box.width * x, y }] });
    await touch('touchStart', 0.3);
    for (let x = 0.32; x < 0.6; x += 0.04) await touch('touchMove', x);
    is('finger over the graph', await bubble.isVisible(), true);
    await touch('touchEnd');
    await page.waitForTimeout(300);
    is('gone after lifting the finger', await bubble.isVisible(), false);
    await plot.focus();
    await page.keyboard.press('ArrowLeft');
    is('arrow keys', await bubble.isVisible(), true);
    await page.screenshot({ path: `${process.env.TEST_OUTPUT}/graph.png` });
  });

  await step('calibration', async () => {
    await visit('office');
    await popUp();
    is('all problems, most urgent first', (await dialog.locator('.row:visible .name').allTextContents()).slice(0, 3).join(), 'Heater fault,Valve needs calibration,Replace batteries');
    await open('Settings');
    await open('Device');
    await page.waitForTimeout(400);
    await row('Valve calibration').locator('ha-control-button').click();
    const ask = page.locator('dialog-box');
    await ask.getByText('Calibrate the valve now?').waitFor({ timeout: 5000 });
    is('asks first', (await home.state('sensor.heater_office_valve_adapt_status')).state, 'ready_to_calibrate');
    await page.screenshot({ path: `${process.env.TEST_OUTPUT}/ask.png` });
    await ask.locator('ha-button[slot=primaryAction]').click();
    await expect('calibrates', 'sensor.heater_office_valve_adapt_status', null, 'calibration_in_progress');
    await page.waitForTimeout(500);
    is('not twice', await row('Valve calibration').locator('ha-control-button').evaluate((b) => b.disabled), true);
  });
  await step('other heaters', async () => {
    await visit('hall');
    await popUp();
    is('Auto with a schedule in the heater', await row('Mode').getByRole('radio').count(), 3);
    await visit('plain');
    await popUp();
    is('only what there is', (await dialog.locator('.row:visible .name').allTextContents()).join(), 'Target,Mode,History');
  });
  is('page errors', errors.join(' | '), '');
  await browser.close();
  process.exit(failed ? 1 : 0);
})().catch((err) => { console.log(err); process.exit(1); });
