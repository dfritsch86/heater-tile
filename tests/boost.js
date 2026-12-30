// The boost: setting it up with the calls of the card, and what the script does with a heater that stops by itself.
const { chromium } = require('playwright');
const home = require('./home.js');

const SWITCH = 'switch.heater_bedroom_boost_heating';
const TIMER = 'timer.heater_bedroom_boost';
const wait = (seconds) => new Promise((done) => { setTimeout(done, seconds * 1000); });
let failed = 0;
const check = (name, ok, more = '') => { if (!ok) failed += 1; console.log(ok ? 'ok' : 'FAILED', name, ok ? '' : more); };
const value = async (id) => (await home.state(id).catch(() => ({ state: 'missing' }))).state;
const boost = (more) => home.call('script', 'turn_on', { entity_id: 'script.heater_boost', variables: { heater: 'climate.heater_bedroom', ...more } });

(async () => {
  await home.setUp();
  const browser = await chromium.launch({ channel: 'chromium' });
  const context = await browser.newContext({ viewport: { width: 1200, height: 900 }, storageState: home.login().page });
  const page = await context.newPage();
  page.on('pageerror', (err) => check('no page errors', false, err.message));
  // The editor by itself, so that the test does not depend on Home Assistant's page around it.
  const edit = async (name) => {
    await page.goto(`${home.URL}/test-rooms/${name}`);
    await page.locator('heater-tile ha-tile-info').first().waitFor({ timeout: 15000 });
    await page.evaluate(async (entity) => {
      const { hass } = document.querySelector('home-assistant');
      const helpers = await window.loadCardHelpers(); helpers.createRowElement({ type: 'button' });
      const editor = document.createElement('heater-tile-editor');
      editor.hass = hass; editor.setConfig({ type: 'custom:heater-tile', entity });
      setInterval(() => { editor.hass = document.querySelector('home-assistant').hass; }, 300);
      document.querySelector('home-assistant').shadowRoot.prepend(editor);
    }, `climate.heater_${name}`);
    await wait(2);
  };
  const press = (text) => page.evaluate((label) => {
    const button = [...document.querySelector('home-assistant').shadowRoot.querySelector('heater-tile-editor').shadowRoot.querySelectorAll('.setup ha-button')].find((one) => one.textContent === label);
    if (!button) return document.querySelector('home-assistant').shadowRoot.querySelector('heater-tile-editor').shadowRoot.querySelector('.setup').innerText;
    button.click();
    return 'pressed';
  }, text);
  const shown = () => page.evaluate(() => document.querySelector('home-assistant').shadowRoot.querySelector('heater-tile-editor').shadowRoot.querySelector('.setup').innerText);

  await edit('bedroom');
  check('says what it creates', /timer for this heater/.test(await shown()) && /script for all/.test(await shown()), await shown());
  check('set up', await press('Set up boost') === 'pressed');
  await wait(3);
  check('the timer', await value(TIMER) === 'idle', await value(TIMER));
  check('its name', (await home.state(TIMER)).attributes.friendly_name === 'Heater Bedroom Boost');
  check('the script', await value('script.heater_boost') === 'off', await value('script.heater_boost'));
  check('says that it is ready', /set up for this heater/.test(await shown()), await shown());
  await edit('kitchen');
  check('only needs a timer for the second', !/script for all/.test(await shown()), await shown());
  await press('Set up boost');
  await wait(3);
  check('the second timer', await value('timer.heater_kitchen_boost') === 'idle');

  await boost({ minutes: 1 });
  await wait(1);
  check('boosts', await value(SWITCH) === 'on' && await value(TIMER) === 'active');
  let gaps = 0;
  for (let i = 0; i < 28; i += 1) { await wait(0.5); if (await value(SWITCH) !== 'on') gaps += 1; }
  check('goes on after the heater stops', gaps <= 4 && await value(SWITCH) === 'on', `${gaps} gaps`);
  const { finishes_at: first } = (await home.state(TIMER)).attributes;
  await boost({ minutes: 60 });
  await wait(1);
  const { finishes_at: second } = (await home.state(TIMER)).attributes;
  check('a new time replaces the old one', new Date(second) - new Date(first) > 50 * 60000, `${first} ${second}`);
  await wait(9);
  check('only one of the runs is left', (await home.state('script.heater_boost')).attributes.current === 1, JSON.stringify((await home.state('script.heater_boost')).attributes));
  check('still boosts', await value(TIMER) === 'active');
  await boost({ stop: true });
  await wait(2);
  check('stops', await value(SWITCH) === 'off' && await value(TIMER) === 'idle');
  check('no run is left', await value('script.heater_boost') === 'off');
  await boost({ minutes: 0.1 }).catch(() => {});
  await wait(2);
  await boost({ stop: true });

  // One second more than a minute, so that the end is seen.
  await boost({ minutes: 1 });
  await wait(62);
  check('ends by itself', await value(TIMER) === 'idle' && await value('script.heater_boost') === 'off', `${await value(TIMER)} ${await value('script.heater_boost')}`);
  await wait(1);
  check('switched off in the end', await value(SWITCH) === 'off');

  // The heater does not answer, for example with an empty battery.
  await home.call('pretend_heater', 'change', { heater: 'kitchen', obeys: false });
  await home.call('script', 'turn_on', { entity_id: 'script.heater_boost', variables: { heater: 'climate.heater_kitchen', minutes: 5 } });
  await wait(32);
  check('gives up if the heater never confirms', await value('timer.heater_kitchen_boost') === 'idle' && await value('script.heater_boost') === 'off');

  await press('Remove boost');
  await press('Really remove?');
  await wait(3);
  check('removed, but not the script', await value('timer.heater_kitchen_boost') === 'missing' && await value('script.heater_boost') !== 'missing');
  await edit('bedroom');
  await press('Remove boost');
  await press('Really remove?');
  await wait(3);
  check('the script goes with the last one', await value(TIMER) === 'missing' && ['missing', 'unavailable'].includes(await value('script.heater_boost')), `${await value(TIMER)} ${await value('script.heater_boost')} ${await shown()}`);
  await browser.close();
  process.exit(failed ? 1 : 0);
})().catch((err) => { console.log(err); process.exit(1); });
