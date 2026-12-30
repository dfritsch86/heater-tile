// Records the pictures of images/demo.gif: RUN="node record.js" ./run.sh, then python3 gif.py
const { chromium } = require('playwright');
const { mkdirSync, rmSync, writeFileSync } = require('fs');
const path = require('path');
const home = require('./home.js');

const WIDTH = 412;
const HEIGHT = 720;
const frames = path.join(process.env.TEST_OUTPUT || path.join(__dirname, 'output'), 'frames');

(async () => {
  await home.setUp();
  await home.setUpBoost(['bedroom', 'kitchen', 'bathroom']);
  await home.call('switch', 'turn_off', { entity_id: 'switch.schedule_bedroom_weekend' });
  await home.call('pretend_heater', 'change', { heater: 'bedroom', climate: { action: 'idle', room: 19.4, target: 19 }, sensor: { battery: 85 } });
  await home.call('pretend_heater', 'change', { heater: 'bathroom', climate: { mode: 'heat', action: 'idle', room: 20.8, target: 20.5 } });
  rmSync(frames, { recursive: true, force: true });
  mkdirSync(frames, { recursive: true });
  const browser = await chromium.launch({ channel: 'chromium', args: ['--force-device-scale-factor=2'] });
  const context = await browser.newContext({ storageState: home.login().page, viewport: null });
  const page = await context.newPage();
  // The size of a phone. With "viewport" above, the pictures would have half the resolution.
  const cdp = await context.newCDPSession(page);
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: WIDTH, height: HEIGHT, deviceScaleFactor: 0, mobile: false });
  await page.goto(`${home.URL}/demo-home/home`);
  await page.locator('heater-tile ha-control-number-buttons button.plus').first().waitFor();
  await page.waitForTimeout(2500);

  // A fingertip above everything, also above pop-ups.
  await page.evaluate(() => {
    const finger = document.createElement('div');
    finger.popover = 'manual';
    finger.style.cssText = 'position:fixed;inset:auto;margin:0;padding:0;width:34px;height:34px;border-radius:50%;pointer-events:none;'
      + 'border:2px solid rgba(255,255,255,.9);background:rgba(60,60,60,.35);box-shadow:0 1px 4px rgba(0,0,0,.4);'
      + 'transform:translate(-50%,-50%);transition:scale .12s,background .12s;overflow:hidden';
    document.body.append(finger);
    const place = (ev) => { finger.style.left = `${ev.clientX}px`; finger.style.top = `${ev.clientY}px`; };
    window.addEventListener('pointermove', place, true);
    window.addEventListener('pointerdown', () => { finger.style.scale = '.75'; finger.style.background = 'rgba(60,60,60,.6)'; }, true);
    window.addEventListener('pointerup', () => { finger.style.scale = '1'; finger.style.background = 'rgba(60,60,60,.35)'; }, true);
    const raise = () => { finger.hidePopover(); finger.showPopover(); };
    finger.showPopover();
    window.raiseFinger = raise;
  });

  const times = [];
  cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
    writeFileSync(path.join(frames, `${String(times.length).padStart(5, '0')}.png`), Buffer.from(data, 'base64'));
    times.push(metadata.timestamp);
    cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
  });

  let at = { x: WIDTH / 2, y: HEIGHT - 120 };
  const glide = async (x, y, ms = 500) => {
    const steps = Math.round(ms / 25);
    for (let i = 1; i <= steps; i++) {
      const part = (1 - Math.cos((i / steps) * Math.PI)) / 2;
      await page.mouse.move(at.x + (x - at.x) * part, at.y + (y - at.y) * part);
      await page.waitForTimeout(20);
    }
    at = { x, y };
  };
  const point = async (locator, part = 0.5, ms) => {
    const box = await locator.boundingBox();
    await glide(box.x + box.width * part, box.y + box.height / 2, ms);
  };
  const tap = async (locator, part) => {
    await point(locator, part);
    await page.mouse.down();
    await page.waitForTimeout(110);
    await page.mouse.up();
  };
  const raise = async (ms) => {
    await page.waitForTimeout(120);
    await page.evaluate(() => window.raiseFinger());
    await page.waitForTimeout(ms);
  };
  await page.mouse.move(at.x, at.y);
  await page.waitForTimeout(500);
  await cdp.send('Page.startScreencast', { format: 'png', everyNthFrame: 1, maxWidth: WIDTH * 2, maxHeight: HEIGHT * 2 });
  await page.waitForTimeout(700);
  const tile = page.locator('heater-tile').first();
  const dialog = page.locator('heater-tile-dialog');
  const row = (name) => dialog.locator('.row:visible').filter({ has: page.locator(`.name:text-is("${name}")`) });
  const back = async () => { await tap(dialog.locator('ha-icon-button-prev:visible')); await raise(800); };

  // Warmer on the tile.
  for (let i = 0; i < 2; i += 1) await tap(tile.locator('ha-control-number-buttons button.plus'));
  await page.waitForTimeout(700);
  await home.call('pretend_heater', 'change', { heater: 'bedroom', climate: { action: 'heating' }, sensor: { pi_heating_demand: 45 } });
  await page.waitForTimeout(900);
  await page.evaluate(require('./day.js'));
  await tap(tile.locator('ha-tile-info'), 0.4);
  await dialog.locator('.page').first().waitFor();
  await raise(1300);
  // A boost, and its end.
  await tap(row('Boost').locator('ha-control-button').first());
  await page.waitForTimeout(1500);
  await tap(row('Boost').locator('ha-control-button').first());
  await page.waitForTimeout(1000);
  // The day in the graph.
  const plot = dialog.locator('.temperatures .plot');
  await point(plot, 0.15);
  await page.mouse.down();
  await point(plot, 0.6, 1600);
  await page.waitForTimeout(400);
  await point(plot, 0.8, 700);
  await page.mouse.up();
  await page.waitForTimeout(400);
  await tap(row('Schedule'), 0.3);
  await dialog.locator('.slots:visible').first().waitFor();
  await raise(1700);
  await back();
  await tap(row('Settings'), 0.3);
  await dialog.locator('.name:visible', { hasText: 'Child lock' }).waitFor();
  await raise(900);
  await tap(row('Child lock').locator('ha-control-switch'));
  await page.waitForTimeout(1000);
  await back();
  await tap(dialog.locator('[data-dialog=close]:visible').first());
  await page.waitForTimeout(1300);
  await cdp.send('Page.stopScreencast');
  writeFileSync(path.join(frames, 'times.json'), JSON.stringify([...times, Date.now() / 1000]));
  console.log(`${times.length} pictures in ${(times.at(-1) - times[0]).toFixed(1)} s`);
  await browser.close();
})().catch((error) => { console.error(error); process.exit(1); });
