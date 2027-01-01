// What is in the test Home Assistant.
const ha = require('./ha.js');

const card = (options) => ({ type: 'custom:heater-tile', ...options });
const HEATERS = ['bedroom', 'kitchen', 'office', 'bathroom', 'hall', 'cellar', 'plain'];
// Each for one test that changes something.
const CHANGED = ['program', 'attic', 'guest', 'boost_a', 'boost_b', 'boost_c'];
const view = (path_, cards) => ({ title: path_, path: path_, type: 'sections', sections: [{ type: 'grid', cards }] });
const climate = (name) => `climate.heater_${name}`;
const DASHBOARD = { views: [
  view('legacy-graph', [card({ entity: climate('bedroom'), temperature_graph: false })]),
  view('power-hidden', [card({ entity: climate('bedroom'), show_power_button: false })]),
  view('tiles', HEATERS.map((name) => card({ entity: climate(name) }))),
  view('deep-link', [{ type: 'custom:heater-tile', entity: climate('bedroom'), deep_link: 'tile-details' }]),
  ...[...HEATERS, ...CHANGED].map((name) => view(name, [card({ entity: climate(name) })])),
  // Badges that open the pop-up of the card.
  { ...view('pill', [card({ entity: climate('bedroom') }), card({ entity: climate('plain') })]), badges: [
    ['bedroom', 'schedule'], ['bedroom', 'settings'], ['plain', 'schedule'], ['kitchen', 'settings']].map(([name, page]) => (
    { type: 'entity', entity: climate(name), tap_action: { action: 'fire-dom-event', heater_tile: { entity: climate(name), page } } })) },
  // Next to Home Assistant's own tile, and with other options.
  view('options', [
    card({ entity: climate('kitchen'), name: 'Same' }),
    { type: 'tile', entity: climate('kitchen'), name: 'Same', state_content: ['hvac_action', 'current_temperature'], features_position: 'inline', features: [{ type: 'target-temperature' }], grid_options: { columns: 12 } },
    card({ entity: climate('bedroom'), features: [{ type: 'custom:heater-tile-boost' }], features_position: 'bottom', grid_options: { columns: 6 } }),
    card({ entity: climate('kitchen'), features: [], grid_options: { columns: 6 } }),
    card({ entity: climate('kitchen'), features: [{ type: 'target-temperature' }, { type: 'climate-hvac-modes' }, { type: 'custom:heater-tile-boost' }], color: 'teal', boost_minutes: [30, 60, 120] }),
    card({ entity: climate('bedroom'), state_content: ['current_temperature', 'next_change', 'valve'] }),
    card({ entity: 'climate.missing' }),
    card({ entity: climate('kitchen'), hide_state: true, tap_action: { action: 'more-info' } }),
  ]),
] };

// For the pictures of the readme.
const DEMO = { views: [view('home', [{ type: 'heading', heading: 'Heating', icon: 'mdi:radiator' },
  ...['Bedroom', 'Kitchen', 'Bathroom'].map((name) => card({ entity: climate(name.toLowerCase()), name }))])] };

const home = ha({
  card: 'heater-tile',
  integration: 'pretend_heater',
  first: 'climate.heater_bedroom',
  dashboards: { 'test-rooms': { title: 'Test rooms', ...DASHBOARD }, 'demo-home': { title: 'Home', ...DEMO } },
});

// The script and the timers for longer boosts, as "Set up boost" creates them.
async function setUpBoost(names) {
  const { token } = home.login();
  await home.request('/api/config/script/config/heater_boost', require('./script.js').BOOST(), token);
  await home.commands(token, names.map((name) => ({ type: 'timer/create', name: `heater_${name}_boost`, icon: 'mdi:heat-wave', duration: '01:00:00' })));
}

module.exports = {
  ...home,
  setUpBoost,
  // Runs in the page: whether the card knows what its heater can do.
  loaded: ({ data }) => data.error || data.settings || data.climate.entity_id.endsWith('_plain'),
  change: (heater, more) => home.call('pretend_heater', 'change', { heater, ...more }),
  // A heater as it was at the start, with its schedules and windows.
  reset: (heater) => home.call('pretend_heater', 'reset', { heater }),
};
