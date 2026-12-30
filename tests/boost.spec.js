// The longer boost: setting it up in the settings, and what the script does with a heater that stops by itself.
// One after the other, because the script is there once for all heaters.
const { test, expect, expectState, home } = require('./test.js');

test.describe.configure({ mode: 'serial' });
test.use({ viewport: { width: 1200, height: 1700 }, hasTouch: false });

const SCRIPT = 'script.heater_boost';
const heater = (name) => ({
  button: `switch.heater_boost_${name}_boost_heating`,
  timer: `timer.heater_boost_${name}_boost`,
  boost: (more) => home.call('script', 'turn_on', { entity_id: SCRIPT, variables: { heater: `climate.heater_boost_${name}`, ...more } }),
});
const wait = (seconds) => new Promise((done) => { setTimeout(done, seconds * 1000); });
const value = (id) => home.value(id).catch(() => 'missing');

// The settings by themselves, so that the test does not depend on Home Assistant's page around them.
async function settings(page, card, name) {
  await card.open(`boost_${name}`);
  await page.evaluate(async (entity) => {
    (await window.loadCardHelpers()).createRowElement({ type: 'button' });
    const root = document.querySelector('home-assistant');
    const editor = document.createElement('heater-tile-editor');
    editor.hass = root.hass;
    editor.setConfig({ type: 'custom:heater-tile', entity });
    setInterval(() => { editor.hass = root.hass; }, 300);
    root.shadowRoot.prepend(editor);
  }, `climate.heater_boost_${name}`);
  const box = page.locator('heater-tile-editor .setup');
  // The section is folded.
  const press = (label) => box.locator('ha-button').filter({ hasText: new RegExp(`^\\s*${label.replace('?', '\\?')}\\s*$`) }).evaluate((button) => button.click());
  const says = () => expect.poll(() => box.evaluate((node) => node.textContent));
  return { press, says };
}

test('is set up in the settings', async ({ page, card }) => {
  const a = await settings(page, card, 'a');
  await a.says().toMatch(/timer for this heater/);
  await a.says().toMatch(/script for all/);
  await a.press('Set up boost');
  await expectState(heater('a').timer).toBe('idle');
  await expectState(heater('a').timer, 'friendly_name').toBe('Heater A Boost');
  await expectState(SCRIPT).toBe('off');
  await a.says().toMatch(/set up for this heater/);
  // The second heater only needs a timer.
  const b = await settings(page, card, 'b');
  await b.says().toMatch(/timer for this heater/);
  await b.says().not.toMatch(/script for all/);
  await b.press('Set up boost');
  await expectState(heater('b').timer).toBe('idle');
  const c = await settings(page, card, 'c');
  await c.says().toMatch(/timer for this heater/);
  await c.press('Set up boost');
  await expectState(heater('c').timer).toBe('idle');
});

test('goes on, ends and gives up', async () => {
  test.setTimeout(150000);
  const [a, b, c] = ['a', 'b', 'c'].map(heater);
  // Side by side: a ends by itself, b gets a new time and is stopped, c does not answer, for example with an empty battery.
  await home.change('boost_c', { obeys: false });
  const start = Date.now();
  const at = (second) => wait(Math.max(0, second - (Date.now() - start) / 1000));
  await Promise.all([a.boost({ minutes: 1 }), b.boost({ minutes: 1 }), c.boost({ minutes: 5 })]);

  const ends = async () => {
    await expectState(a.button).toBe('on');
    expect(await value(a.timer)).toBe('active');
    // The heater stops by itself every few seconds, and is switched on again.
    let gaps = 0;
    for (let i = 0; i < 28; i += 1) { await wait(0.5); if (await value(a.button) !== 'on') gaps += 1; }
    expect(gaps, 'the boost goes on').toBeLessThanOrEqual(4);
    await expectState(a.button).toBe('on');
    // Nearly a minute is over: it must neither end too early nor go on.
    await at(57);
    expect(await value(a.timer)).toBe('active');
    await at(62);
    expect(await value(a.timer)).toBe('idle');
    await expectState(a.button).toBe('off');
  };
  const stops = async () => {
    await expectState(b.button).toBe('on');
    const { finishes_at: first } = (await home.state(b.timer)).attributes;
    // After c has given up, so that the runs can be counted: a, and the old and the new one of b.
    await at(35);
    await expectState(SCRIPT, 'current').toBe(2);
    await b.boost({ minutes: 60 });
    await expect.poll(async () => new Date((await home.state(b.timer)).attributes.finishes_at) - new Date(first)).toBeGreaterThan(50 * 60000);
    // The old run ends when it sees the new time.
    await at(46);
    expect(await home.value(SCRIPT, 'current'), 'only one of the runs is left').toBe(2);
    expect(await value(b.timer)).toBe('active');
    await b.boost({ stop: true });
    await expectState(b.button).toBe('off');
    await expectState(b.timer).toBe('idle');
    await expectState(SCRIPT, 'current').toBe(1);
  };
  const givesUp = async () => {
    await at(5);
    expect(await value(c.timer)).toBe('active');
    await at(33);
    expect(await value(c.timer)).toBe('idle');
  };
  await Promise.all([ends(), stops(), givesUp()]);
  // No run is left, and a boost of no time leaves nothing behind.
  await expectState(SCRIPT).toBe('off');
  await b.boost({ minutes: 0.1 }).catch(() => {});
  await wait(2);
  await b.boost({ stop: true });
  await expectState(b.timer).toBe('idle');
  await expectState(SCRIPT).toBe('off');
});

test('is removed again', async ({ page, card }) => {
  for (const [name, last] of [['c', false], ['b', false], ['a', true]]) {
    const { press, says } = await settings(page, card, name);
    await says().toMatch(/set up for this heater/);
    await press('Remove boost');
    await press('Really remove?');
    await expectState(heater(name).timer).toBe('missing');
    // The script goes with the last one.
    if (last) await expect.poll(() => value(SCRIPT)).toMatch(/missing|unavailable/);
    else expect(await value(SCRIPT)).toBe('off');
  }
});

test('and saved in the dialog', async ({ page, card }) => {
  await card.edit('boost_a');
  const save = page.locator('hui-dialog-edit-card ha-dialog-footer ha-button[slot="primaryAction"]');
  const canSave = (yes) => expect.poll(() => save.evaluate((button) => !button.disabled)).toBe(yes);
  const editor = page.locator('heater-tile-editor');
  const minutes = () => expect.poll(() => editor.evaluate((node) => node._config.boost_minutes));
  const button = (label) => editor.locator('.setup ha-button').filter({ hasText: label });
  const help = () => expect.poll(() => editor.locator('.setup a').evaluate((a) => [a.href, a.target, a.offsetHeight > 0]));
  const HELP = ['https://github.com/dfritsch86/heater-tile#how-the-boost-works', '_blank', true];
  await card.section('Boost').locator('#summary').click();
  await canSave(false);
  await help().toEqual(HELP);
  await button('Set up boost').click();
  await minutes().toEqual([60, 120]);
  await canSave(true);
  await help().toEqual(HELP);
  // Removing takes the times away.
  await button('Remove boost').click();
  await button('Really remove?').click();
  await minutes().toBeUndefined();
  await canSave(false);
  await button('Set up boost').click();
  await minutes().toEqual([60, 120]);
  await canSave(true);
  await button('Remove boost').click();
  await button('Really remove?').click();
  await expectState(heater('a').timer).toBe('missing');
});
