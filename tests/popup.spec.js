// Every control of the pop-up asks Home Assistant for the right thing.
const { test, cutOff, expect, expectState, plain, NAME, home } = require('./test.js');

const plus = (inside) => inside.locator('ha-control-number-buttons button.plus').first().click();
const lever = (card, name) => card.row(name).locator('ha-control-switch');
const text = (card) => expect.poll(async () => plain(await card.state().textContent()));

// One after the other, because they change the same heater.
test.describe('Heater', () => {
  test.describe.configure({ mode: 'default' });
  test.beforeEach(async ({ card }) => {
    await home.reset('attic');
    await card.open('attic');
  });

  test('header power switches the device independently of the slider or target', async ({ card }) => {
    await card.popUp();
    const button = card.dialog.locator('.header-power');
    await button.click();
    await expectState('climate.heater_attic').toBe('off');
    await expect(card.dialog.locator('.power-heading h2')).toHaveText('Off');
    await button.click();
    await expectState('climate.heater_attic').not.toBe('off');
  });

  test('header power can be hidden without changing the mode or target', async ({ card }) => {
    await card.tile().evaluate(tile => tile.setConfig({ ...tile._config, show_power_button: false }));
    await card.popUp();
    const header = card.dialog.locator('.heater-heading');
    await expect(header.locator('.header-power')).toBeHidden();
    await expect(header.locator('strong:visible')).toHaveText(['18.5 °C', '65%']);
    await expect(card.row('Mode')).toBeVisible();
    await expect(card.row('Target').locator('ha-control-number-buttons')).toBeVisible();
    expect(await home.value('climate.heater_attic')).toBe('heat');
  });

  test('is set on the tile', async ({ card }) => {
    await text(card).toBe('Heating · 18.5 °C');
    await plus(card.tile());
    await expectState('climate.heater_attic', 'temperature').toBe(20.5);
    // The icon opens the pop-up and switches nothing.
    await card.tile().locator('ha-tile-icon').click();
    await expect(card.names.first()).toBeVisible();
    expect(await home.value('climate.heater_attic')).toBe('heat');
  });

  test('warns at 10% battery or below even when the heater disagrees', async ({ card }) => {
    await card.popUp();
    for (const battery of [25, 10, 0, 11]) {
      await home.change('attic', { sensor: { battery }, binary_sensor: { battery_low: battery > 10 } });
      await expect.poll(async () => plain(await card.row('Device').locator('.state').textContent())).toBe(`Battery ${battery}%`);
      await text(card).toBe(battery <= 10 ? 'Battery low' : 'Heating · 18.5 °C');
      await expect(card.row('Replace batteries')).toHaveCount(battery <= 10 ? 1 : 0);
    }
    await home.change('attic', { sensor: { battery: null } });
    await text(card).toBe('Battery low');
    await expect(card.row('Replace batteries')).toBeVisible();
  });

  test('heater heading keeps the readings separate from the target', async ({ card, page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await card.popUp();
    const header = card.dialog.locator('.heater-heading');
    await expect(header.locator('h2')).toHaveText('Heating');
    await expect(header.locator('p')).toHaveText('Manual mode');
    await expect(header.locator('strong:visible')).toHaveText(['18.5 °C', '65%']);
    await expect(card.row('Target').locator('ha-control-number-buttons')).toBeVisible();
    await home.change('attic', { climate: { mode: 'auto', action: 'idle' }, sensor: { pi_heating_demand: 0 } });
    await expect(header.locator('h2')).toHaveText('Idle');
    await expect(header.locator('p')).toHaveText('Auto');
    await expect(header.locator('strong:visible').last()).toHaveText('0%');
    await home.change('attic', { sensor: { pi_heating_demand: null } });
    await expect(header.locator('strong:visible').last()).toHaveText('—');
    await home.change('attic', { switch: { window_detection: true } });
    await expect(header.locator('h2')).toHaveText('Heating paused');
    expect(await header.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
  });

  // The dashboard replaces or hides a tile while its pop-up is open, for example after a lost connection.
  test('stays up to date in the pop-up without its tile', async ({ card }) => {
    await card.popUp();
    await expect(card.dialog.locator('.heater-heading h2')).toHaveText(/^Heating/);
    await cutOff(card.tile());
    await home.call('climate', 'set_hvac_mode', { entity_id: 'climate.heater_attic', hvac_mode: 'off' });
    await expect(card.dialog.locator('.heater-heading h2')).toHaveText(/^Off/);
    await card.row('Mode').getByRole('radio', { name: 'Heat' }).click();
    await expectState('climate.heater_attic').toBe('heat');
    await expect(card.dialog.locator('.heater-heading h2')).not.toHaveText(/^Off/);
    // Everything else follows too, on each page.
    const shows = (name, part) => expect.poll(async () => plain(await card.row(name).locator(part).textContent()));
    await home.change('attic', { climate: { room: 19.3 }, sensor: { battery: 40, pi_heating_demand: 30 } });
    await expect(card.dialog.locator('.heater-estimate strong')).toHaveText(['19.3 °C', '30%']);
    await shows('Device', '.state').toBe('Battery 40%');
    await card.enter('Device');
    await shows('Battery', '.state').toBe('40%');
    await shows('Valve open', '.state').toBe('30%');
    await home.change('attic', { sensor: { battery: 35, pi_heating_demand: 80 } });
    await shows('Battery', '.state').toBe('35%');
    await shows('Valve open', '.state').toBe('80%');
  });

  test('is set on the first page', async ({ card, page }) => {
    await card.popUp();
    await plus(card.row('Target'));
    await expectState('climate.heater_attic', 'temperature').toBe(20.5);
    // No schedule: no row and no bar.
    await expect(card.row('Scheduler')).toHaveCount(0);
    await expect(card.dialog.locator('.day:visible')).toHaveCount(0);
    const modes = card.row('Mode').getByRole('radio');
    await expect(modes).toHaveCount(3);
    await card.row('Mode').getByRole('radio', { name: 'Off' }).click();
    await expectState('climate.heater_attic').toBe('off');
    await card.row('Mode').getByRole('radio', { name: 'Heat' }).click();
    await expectState('climate.heater_attic').toBe('heat');
    await card.row('Mode').getByRole('radio', { name: 'Auto' }).click();
    const ask = page.locator('dialog-box');
    await expect(ask.getByText('Set all seven days before using Auto.')).toBeVisible();
    expect(await home.value('climate.heater_attic')).toBe('heat');
    await ask.locator('ha-button[slot=primaryAction]').click();
    await expectState('climate.heater_attic').toBe('auto');
  });

  test('boosts for a short time', async ({ card }) => {
    await card.popUp();
    // Without the setup there is one button.
    const button = card.row('Boost').locator('ha-control-button');
    await expect(button).toHaveCount(1);
    await button.click();
    await expectState('switch.heater_attic_boost_heating').toBe('on');
    await text(card).toMatch(/^Boost · up to 5 min/);
    await button.click();
    await expectState('switch.heater_attic_boost_heating').toBe('off');
  });

  test('has settings', async ({ card }) => {
    await card.popUp();
    await card.enter('Settings');
    const pause = lever(card, 'Pause heating now');
    await pause.click();
    await expectState('switch.heater_attic_window_detection').toBe('on');
    await text(card).toBe('Heating paused');
    await pause.click();
    await expectState('switch.heater_attic_window_detection').toBe('off');
    await card.row('Display shows').getByRole('radio', { name: 'Room' }).click();
    await expectState('select.heater_attic_displayed_temperature').toBe('measured_temperature');
    await lever(card, 'Upside down').click();
    await expectState('select.heater_attic_display_orientation').toBe('rotated_by_180_degrees');
    await lever(card, 'Upside down').click();
    await expectState('select.heater_attic_display_orientation').toBe('standard_arrangement');
  });

  test('warns about open windows', async ({ card }) => {
    await card.popUp();
    const badge = card.tile().locator('ha-tile-badge').first();
    const window = (name, open) => home.call('pretend_heater', 'change', { window: `attic_${name}`, open });
    await expect(badge).toBeHidden();
    await window('window', true);
    await expect(card.row('Window open while heating').locator('.state')).toHaveText('Attic window');
    await text(card).toBe('Window open');
    // A warning is orange. An error is red and comes first.
    await expect(badge.locator('.badge')).toHaveCSS('background-color', 'rgb(255, 166, 0)');
    await home.change('attic', { sensor: { error_state: 'E05' } });
    await expect(badge.locator('.badge')).toHaveCSS('background-color', 'rgb(244, 67, 54)');
    await text(card).toBe('Heater fault');
    await expect(badge).toHaveText('2');
    await home.change('attic', { sensor: { error_state: 'ok' } });
    await text(card).toBe('Window open');
    // No warning while it pauses.
    await home.call('switch', 'turn_on', { entity_id: 'switch.heater_attic_window_detection' });
    await expect(badge).toBeHidden();
    await home.call('switch', 'turn_off', { entity_id: 'switch.heater_attic_window_detection' });
    await expect(badge).toBeVisible();
    // A door does not count: only the window keeps the warning.
    await window('hatch', true);
    await window('window', false);
    await expect(badge).toBeHidden();
    await text(card).toBe('Heating · 18.5 °C');
  });
});

test('Schedules can be switched', async ({ card }) => {
  await home.reset('guest');
  await card.open('guest');
  await card.popUp();
  const bar = card.dialog.locator('.day:visible .blocks span');
  await expect.poll(() => bar.count()).toBeGreaterThan(2);
  await card.enter('Scheduler');
  await expect(card.dialog.locator('.slot:visible')).toHaveCount(6);
  await expect(card.dialog.locator('.slot.current:visible')).toHaveCount(2);
  // Only the Scheduler card can edit them.
  await expect(card.row('Edit schedules')).toHaveCount(0);
  await lever(card, 'Weekend guests').click();
  await expectState('switch.schedule_guest_weekend').toBe('off');
  await card.leave();
  // One schedule is left in the bar.
  await expect(bar).toHaveCount(3);
  const week = Object.fromEntries(['monday','tuesday','wednesday','thursday','friday','saturday','sunday']
    .map(day => ['weekly_schedule_' + day, '06:00/21 22:00/17']));
  await home.change('guest', { climate: { mode: 'auto' }, text: week });
  const titles = card.dialog.locator('.day:visible h3');
  await expect(titles).toHaveText(['Schedule today · Heater schedule', 'Schedule today · Scheduler']);
  await expect(card.dialog.locator('.day:visible').first().locator('.blocks span')).toHaveText(['17°', '21°', '17°']);
  await home.call('switch', 'turn_off', { entity_id: 'switch.schedule_guest' });
  await expect(titles).toHaveText(['Schedule today']);
  await expect(bar).toHaveText(['17°', '21°', '17°']);
  await home.change('guest', { climate: { mode: 'heat' } });
  await expect(card.dialog.locator('.day:visible')).toHaveCount(0);
  await expect(card.row('Scheduler').locator('.state')).toHaveText('Off');
});

test('The graph shows its values', async ({ page, context, card }) => {
  await card.open('legacy-graph');
  await page.evaluate(require('./day.js'));
  await card.popUp();
  await expect(card.dialog.locator('.temperatures')).toHaveCount(0);
  await card.enter('History');
  const heading = card.dialog.locator('.history-heading');
  const activity = card.dialog.locator('ha-more-info-logbook');
  await expect(heading.locator('h2')).toHaveText('History');
  await expect(activity.locator('h2')).toHaveText('Activity');
  await expect(card.dialog.getByRole('link', { name: 'Show more' })).toHaveCount(2);
  const more = heading.locator('a');
  await expect(more).toHaveAttribute('href', /^\/history\?entity_id=climate.heater_bedroom&start_date=.+&back=1$/);
  await expect(card.dialog.locator('ha-more-info-history')).toHaveCount(0);
  const plot = card.dialog.locator('.temperatures .plot');
  await expect(plot.locator('svg').first()).toBeVisible();
  for (const element of [plot, plot.locator('svg').first()]) {
    expect((await element.boundingBox()).height).toBeCloseTo(119.6 * 1.15, 1);
  }
  const style = node => {
    const css = getComputedStyle(node);
    return [css.font, css.color, css.textDecorationLine];
  };
  for (const tag of ['h2', 'a']) {
    const first = heading.locator(tag);
    const second = activity.locator(tag);
    expect(await first.evaluate(style)).toEqual(await second.evaluate(style));
    const edge = node => node.getBoundingClientRect()[node.localName === 'a' ? 'right' : 'left'];
    expect(await first.evaluate(edge)).toBeCloseTo(await second.evaluate(edge), 0);
  }
  const legend = await card.dialog.locator('.temperatures .legend').boundingBox();
  expect((await activity.locator('h2').boundingBox()).y - legend.y - legend.height).toBeGreaterThanOrEqual(24);
  await plot.scrollIntoViewIfNeeded();
  const bubble = plot.locator('.bubble');
  // The pop-up may still be moving, so the place is measured again until the mouse is over the graph.
  let box;
  await expect(async () => {
    box = await plot.boundingBox();
    await page.mouse.move(box.x + box.width * 0.45, box.y + box.height / 2);
    await page.mouse.move(box.x + box.width * 0.5, box.y + box.height / 2);
    expect(plain(await bubble.textContent())).toMatch(/^\d+:\d\d.* · \d\d\.\d °C · Target \d\d\.\d °C$/);
    expect(await plot.boundingBox()).toEqual(box);
  }).toPass({ timeout: 10000 });
  await page.mouse.move(5, 5);
  await expect(bubble).toBeHidden();
  const cdp = await context.newCDPSession(page);
  const touch = (type, x) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: box.x + box.width * x, y: box.y + box.height / 2 }] });
  await touch('touchStart', 0.3);
  for (let x = 0.32; x < 0.6; x += 0.04) await touch('touchMove', x);
  await expect(bubble).toBeVisible();
  await touch('touchEnd');
  await expect(bubble).toBeHidden();
  await plot.focus();
  await page.keyboard.press('ArrowLeft');
  await expect(bubble).toBeVisible();
});

test('A schedule in the heater allows Auto', async ({ card }) => {
  await card.open('hall');
  await card.popUp();
  await expect(card.row('Mode').getByRole('radio')).toHaveCount(3);
});

// Both change the office.
test.describe('Office', () => {
  test.describe.configure({ mode: 'default' });
  test.beforeEach(async ({ card }) => {
    await home.reset('office');
    await card.open('office');
  });

  test('lists all problems and calibrates the valve', async ({ page, card }) => {
    await card.popUp();
    await expect.poll(async () => (await card.names.allTextContents()).slice(0, 3)).toEqual(['Heater fault', 'Valve needs calibration', 'Replace batteries']);
    await card.enter('Settings');
    const button = card.row('Valve calibration').locator('ha-control-button');
    await button.click();
    const ask = page.locator('dialog-box');
    await expect(ask.getByText('Calibrate the valve now?')).toBeVisible();
    // It asks first.
    expect(await home.value('sensor.heater_office_valve_adapt_status')).toBe('ready_to_calibrate');
    await ask.locator('ha-button[slot=primaryAction]').click();
    await expectState('sensor.heater_office_valve_adapt_status').toBe('calibration_in_progress');
    // Not twice.
    await expect.poll(() => button.evaluate((node) => node.disabled)).toBe(true);
  });

  test('has numbers with plus and minus', async ({ page, card }) => {
    const sent = [];
    await page.exposeFunction('sentCall', (value) => sent.push(value));
    // Each change is sent once, with the last number. A page only sees its own connection from the start.
    await page.evaluate(() => {
      const { hass } = document.querySelector('home-assistant');
      const { sendMessagePromise } = hass.connection;
      hass.connection.sendMessagePromise = function send(message) { if (message.type === 'call_service') window.sentCall(message.service_data.value); return sendMessagePromise.call(this, message); };
    });
    await card.popUp();
    await card.enter('Settings');
    const wanted = [];
    const press = async (name, button, times, value, shown) => {
      const row = card.row(name);
      for (let i = 0; i < times; i += 1) await row.locator(`button.${button}`).click();
      wanted.push(value);
      await expect.poll(() => sent, { message: `${name} ${button}` }).toEqual(wanted);
      await expect.poll(async () => (await row.locator('#input').innerText()).replace(/\s/g, '')).toBe(shown);
    };
    await press('Temperature offset', 'minus', 3, -1.5, '-1.5°C');
    await press('Temperature offset', 'plus', 3, 0, '0.0°C');
    await press('Display brightness', 'minus', 2, 80, '80%');
    await press('Display brightness', 'plus', 2, 100, '100%');
    await press('Display stays on', 'plus', 1, 15, '15s');
    await press('Display stays on', 'minus', 1, 10, '10s');
    // Whether anything is sent twice shows only after the delay of the buttons.
    await page.waitForTimeout(1500);
    expect(sent).toEqual(wanted);
    const look = () => expect.poll(() => lever(card, 'Child lock').evaluate((node) => [node.classList.contains('on'), node.checked]));
    await look().toEqual([false, false]);
    await lever(card, 'Child lock').click();
    await look().toEqual([true, true]);
    await expectState('switch.heater_office_child_lock').toBe('on');
    await lever(card, 'Child lock').click();
    await look().toEqual([false, false]);
    await expectState('switch.heater_office_child_lock').toBe('off');
  });

  test('can hide the problems on the tile', async ({ card }) => {
    const show = (value) => card.tile().evaluate((tile, show_problems) => tile.setConfig({ ...tile._config, show_problems }), value);
    const badge = card.tile().locator('ha-tile-badge');
    await expect(badge).toBeVisible();
    await expect(card.state()).toHaveText(/fault/i);
    await show(false);
    await expect(badge).toBeHidden();
    await expect(card.state()).not.toHaveText(/fault/i);
    // The pop-up still lists them.
    await card.tile().locator('ha-tile-container > .background').first().click(NAME);
    await expect(card.row('Heater fault')).toBeVisible();
  });
});

test('heater heading omits unsupported valve readings', async ({ card }) => {
  await card.open('plain');
  await card.popUp();
  await expect(card.dialog.locator('.heater-estimate strong:visible')).toHaveCount(1);
  await expect(card.dialog.locator('.heater-heading h2')).toHaveText('Heat');
});

test('heater heading leaves unavailable readings blank', async ({ card }) => {
  await card.open('cellar');
  await card.popUp();
  await expect(card.dialog.locator('.heater-heading h2')).toHaveText('Unavailable');
  await expect(card.dialog.locator('.heater-estimate strong:visible')).toHaveText(['—', '—']);
});
