// Pictures of the card, only to look at: RUN="node look.js" tests/run.sh
const { chromium } = require('playwright');
const { readFileSync } = require('fs');
const home = require('./home.js');

const out = process.env.TEST_OUTPUT;
const SHEETS = {
  '1-tiles': [['tiles'], ['options'], ['tiles', [], 'dark', 'de']],
  '2-popup': [['kitchen', []], ['bedroom', []], ['office', []], ['bathroom', []]],
  '3-pages': [['bedroom', ['Schedule']], ['bedroom', ['Settings']], ['office', ['Settings', 'Device'], 'dark'], ['hall', ['Settings', 'Schedule stored']]],
  '4-states': [['hall', []], ['cellar', []], ['plain', []]],
  '5-german': [['office', [], 'light', 'de'], ['bedroom', ['Zeitplan'], 'dark', 'de'], ['bedroom', ['Einstellungen'], 'light', 'de'], ['kitchen', ['Verlauf'], 'dark', 'de']],
  '7-settings': [['office', ['Settings']], ['office', ['Settings'], 'dark'], ['office', ['Einstellungen'], 'light', 'de'], ['office', ['Settings', 'Device']]],
  '8-languages': [['office', ['Ajustes'], 'light', 'es'], ['office', ['Paramètres'], 'light', 'fr'], ['office', ['Impostazioni'], 'light', 'it'], ['office', ['Instellingen'], 'light', 'nl']],
  '6-boost': [['tiles'], ['kitchen', []], ['kitchen', [], 'dark'], ['options']],
};

(async () => {
  await home.setUp();
  await home.call('pretend_heater', 'change', { window: 'bedroom_window', open: process.env.ONLY === '6-boost' });
  if (process.env.ONLY === '6-boost') {
    const { BOOST } = require('./script.js');
    await home.request('/api/config/script/config/heater_boost', BOOST(), home.login().token);
    await home.commands(home.login().token, ['kitchen', 'bedroom', 'bathroom'].map((name) => ({ type: 'timer/create', name: `heater_${name}_boost`, icon: 'mdi:fire', duration: '01:00:00' })));
    await home.call('script', 'turn_on', { entity_id: 'script.heater_boost', variables: { heater: 'climate.heater_kitchen', minutes: 42 } });
  }
  const browser = await chromium.launch({ channel: 'chromium' });
  const shots = {};
  const one = async ([view, clicks, colorScheme = 'light', language]) => {
    const page_ = JSON.parse(JSON.stringify(home.login().page));
    if (language) page_.origins[0].localStorage.push({ name: 'selectedLanguage', value: JSON.stringify(language) });
    const context = await browser.newContext({ viewport: { width: 412, height: 860 }, hasTouch: true, deviceScaleFactor: 2, colorScheme, storageState: page_ });
    try {
      const page = await context.newPage();
      page.on('pageerror', (err) => console.log('ERROR', view, clicks, err.message));
      page.on('console', (msg) => msg.type() === 'error' && /heater/i.test(msg.text() + msg.location().url) && console.log('CONSOLE', view, msg.text()));
      await page.goto(`${home.URL}/test-rooms/${view}`);
      await page.locator('heater-tile ha-tile-info').first().waitFor({ timeout: 15000 });
      if (clicks && view !== 'tiles') {
        await page.locator('heater-tile .background').first().click({ position: { x: 100, y: 28 } });
        await page.locator('heater-tile-dialog .page').first().waitFor({ timeout: 8000 });
        await page.waitForTimeout(700);
        for (const name of clicks) if (name === 'BOTTOM') await page.locator('heater-tile-dialog .row').last().scrollIntoViewIfNeeded(); else await page.locator('heater-tile-dialog').getByRole('button', { name }).first().click({ timeout: 5000 });
      }
      await page.waitForTimeout(2200);
      return (await page.screenshot()).toString('base64');
    } finally {
      await context.close();
    }
  };
  const only = process.env.ONLY ? process.env.ONLY.split(',') : Object.keys(SHEETS);
  const jobs = only.flatMap((name) => SHEETS[name].map((shot, i) => [name, i, shot]));
  const work = async (job) => {
    const [name, i, shot] = job;
    shots[name + i] = await one(shot).catch((err) => { console.log('retry', JSON.stringify(shot), err.message.split('\n')[0]); return one(shot).catch(() => undefined); });
  };
  await work(jobs.shift());
  await Promise.all([0, 1, 2].map(async () => { for (let job = jobs.shift(); job; job = jobs.shift()) await work(job); }));
  for (const name of only) {
    const page = await browser.newPage({ viewport: { width: SHEETS[name].length * 440 + 20, height: 400 }, deviceScaleFactor: 2 });
    await page.setContent(`<body style="margin:0;padding:24px;background:#c9ced6;display:flex;align-items:flex-start;gap:28px">${SHEETS[name].map((_, i) => `<img width=412 style="border-radius:16px" src="data:image/png;base64,${shots[name + i]}">`).join('')}`);
    await page.waitForTimeout(200);
    await page.screenshot({ path: `${out}/${name}.png`, fullPage: true });
  }
  await browser.close();
})().catch((err) => { console.log(err); process.exit(1); });
