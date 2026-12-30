// The tile, what opens from it, and its texts: what all cards have in common, and the options of this one.
const common = require('./common.js');
const { test, expect, plain } = require('./test.js');

common({
  view: 'bedroom', entity: 'climate.heater_bedroom', gone: 'cellar',
  small: { view: 'plain', names: ['Target', 'Mode', 'History'] },
  features: ['target-temperature', 'climate-hvac-modes', 'trend-graph'],
  control: 'ha-control-number-buttons',
  options: { missing: 5, missingText: 'climate.missing', hidden: 6 },
  rows: {
    'Main/Target': 'climate.heater_bedroom', 'Main/Boost': 'switch.heater_bedroom_boost_heating', 'Main/History': 'climate.heater_bedroom',
    'Settings/Pause heating now': 'switch.heater_bedroom_window_detection', 'Device/Battery': 'sensor.heater_bedroom_battery', 'Schedule/Weekend': 'switch.schedule_bedroom_weekend',
  },
  all: 15,
  detail: 'Mode',
  badges: { only: '.slots', count: 2, another: 'Child lock', first: 'Target' },
  languages: {
    en: ['Target', 'Mode', 'Boost', 'Schedule', 'History', 'Settings'],
    de: ['Ziel', 'Modus', 'Zeitplan', 'Verlauf', 'Einstellungen'],
    es: ['Objetivo', 'Modo', 'Horario', 'Historial', 'Ajustes'],
    fr: ['Cible', 'Mode', 'Programme', 'Historique', 'Paramètres'],
    it: ['Obiettivo', 'Modalità', 'Programma', 'Cronologia', 'Impostazioni'],
    nl: ['Doel', 'Modus', 'Schema', 'Geschiedenis', 'Instellingen'],
    // Not translated: English.
    pl: ['Target', 'Mode', 'Schedule', 'History', 'Settings'],
  },
});

test('Options change the tile', async ({ card }) => {
  await card.open('options');
  await expect(card.tile(1).locator('heater-tile-boost')).toHaveCount(1);
  await expect(card.tile(2).locator('hui-card-features')).toHaveCount(0);
  await expect(card.tile(3).locator('ha-control-number-buttons, ha-control-select, heater-tile-boost')).toHaveCount(3);
  await expect.poll(async () => plain(await card.state(4).textContent())).toMatch(/^20\.0 °C · .+ · Valve open 0%$/);
});
