// The tile, what opens from it, and its texts: what all cards have in common, and the options of this one.
const common = require('./common.js');
const { test, expect, plain } = require('./test.js');

common({
  view: 'bedroom', entity: 'climate.heater_bedroom', gone: 'cellar',
  small: { view: 'plain', names: ['Target', 'Mode', 'History'] },
  features: ['target-temperature', 'climate-hvac-modes', 'trend-graph'],
  control: 'ha-control-number-buttons',
  options: { missing: 5, hidden: 6 },
  rows: {
    'Main/Target': 'climate.heater_bedroom', 'Main/Boost': 'switch.heater_bedroom_boost_heating',
    'Settings/Pause heating now': 'switch.heater_bedroom_window_detection', 'Device/Battery': 'sensor.heater_bedroom_battery', 'Scheduler/Weekend': 'switch.schedule_bedroom_weekend',
  },
  pages: {
    'Main/History': async (card) => {
      await expect(card.dialog.locator('.history-heading a')).toBeVisible();
    },
    'Main/Heater schedule': async (card) => {
      await expect(card.dialog.locator('.calendar:visible .blocks')).toHaveCount(7);
      await expect(card.dialog.getByRole('button', { name: 'Edit schedule', exact: true })).toBeVisible();
    },
  },
  all: 14,
  detail: 'Mode',
  badges: { only: '.slots', count: 2, another: 'Child lock', first: 'Target' },
  languages: {
    en: ['Target', 'Mode', 'Boost', 'Heater schedule', 'Scheduler', 'History', 'Settings'],
    de: ['Ziel', 'Modus', 'Heizplan', 'Verlauf', 'Einstellungen'],
    es: ['Objetivo', 'Modo', 'Horario', 'Historial', 'Ajustes'],
    fr: ['Cible', 'Mode', 'Programme', 'Historique', 'Paramètres'],
    it: ['Obiettivo', 'Modalità', 'Programma', 'Storico', 'Impostazioni'],
    nl: ['Doel', 'Modus', 'Verwarmingsschema', 'Geschiedenis', 'Instellingen'],
    // Card texts fall back to English. Home Assistant still translates History.
    pl: ['Target', 'Mode', 'Heater schedule', 'Scheduler', 'Historia', 'Settings'],
  },
});

test('Options change the tile', async ({ card }) => {
  await card.open('options');
  await expect(card.tile(1).locator('heater-tile-boost')).toHaveCount(1);
  await expect(card.tile(2).locator('hui-card-features')).toHaveCount(0);
  await expect(card.tile(3).locator('ha-control-number-buttons, ha-control-select, heater-tile-boost')).toHaveCount(3);
  await expect.poll(async () => plain(await card.state(4).textContent())).toMatch(/^20\.0 °C · .+ · Valve open 0%$/);
});

test('Native behavior with a number format independent of language', async ({ card }) => {
  await card.open('bedroom');
  await card.tile().evaluate((tile) => {
    const app = document.querySelector('home-assistant');
    app._updateHass({ locale: { ...app.hass.locale, language: 'en', number_format: 'decimal_comma' } });
  });
  await expect(card.state()).toContainText('20,0');
  await card.popUp();
  await expect(card.dialog.locator('.heater-estimate')).toContainText('20,0');
  await expect(card.row('Target')).toContainText('18,5');
});
