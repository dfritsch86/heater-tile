// Prepares the test Home Assistant and gives the tests access to it.
const { readFileSync, writeFileSync, existsSync } = require('fs');
const path = require('path');

const URL_ = process.env.HA_URL || 'http://localhost:8123';
const LOGIN = path.join(process.env.TEST_OUTPUT || __dirname, '.login.json');
const CLIENT = `${URL_}/`;

const card = (options) => ({ type: 'custom:heater-tile', ...options });
const HEATERS = ['bedroom', 'kitchen', 'office', 'bathroom', 'hall', 'cellar', 'plain'];
const view = (path_, cards) => ({ title: path_, path: path_, type: 'sections', sections: [{ type: 'grid', cards }] });
const climate = (name) => `climate.heater_${name}`;
const DASHBOARD = { views: [
  view('tiles', HEATERS.map((name) => card({ entity: climate(name) }))),
  ...HEATERS.map((name) => view(name, [card({ entity: climate(name) })])),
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

async function request(url, body, token) {
  const form = body instanceof URLSearchParams;
  const response = await fetch(URL_ + url, {
    method: body ? 'POST' : 'GET',
    headers: { ...(token && { Authorization: `Bearer ${token}` }), ...(!form && { 'Content-Type': 'application/json' }) },
    body: form ? body : body && JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`${url}: ${response.status} ${await response.text()}`);
  return response.json();
}

async function waitFor(check, seconds, what) {
  for (const end = Date.now() + seconds * 1000; Date.now() < end;) {
    const result = await check().catch(() => undefined);
    if (result) return result;
    await new Promise((done) => { setTimeout(done, 500); });
  }
  throw new Error(`Timed out: ${what}`);
}

// Sends commands through the same connection that Home Assistant's own pages use.
async function commands(token, list) {
  const socket = new WebSocket(`${URL_.replace('http', 'ws')}/api/websocket`);
  let id = 0;
  try {
    await new Promise((resolve, reject) => {
      const next = () => (id < list.length ? socket.send(JSON.stringify({ id: id + 1, ...list[id++] })) : resolve());
      socket.onerror = () => reject(new Error('No connection'));
      socket.onmessage = ({ data }) => {
        const message = JSON.parse(data);
        if (message.type === 'auth_required') socket.send(JSON.stringify({ type: 'auth', access_token: token }));
        else if (message.type === 'auth_ok') next();
        else if (message.type === 'result' && !message.success) reject(new Error(JSON.stringify(message.error)));
        else if (message.type === 'result') next();
      };
    });
  } finally {
    socket.close();
  }
}

// Goes through the welcome steps of a new Home Assistant and adds the heaters, card and dashboard.
async function setUp() {
  await waitFor(() => request('/api/onboarding'), 180, 'Home Assistant did not start');
  if (existsSync(LOGIN)) return;
  const user = { client_id: CLIENT, name: 'Test', username: 'test', password: 'only-for-tests', language: 'en' };
  const { auth_code: code } = await waitFor(() => request('/api/onboarding/users', user), 60, 'could not create the user');
  const tokens = await request('/auth/token', new URLSearchParams({ grant_type: 'authorization_code', code, client_id: CLIENT }));
  const token = tokens.access_token;
  await request('/api/onboarding/core_config', {}, token);
  await request('/api/onboarding/analytics', {}, token);
  await request('/api/onboarding/integration', { client_id: CLIENT, redirect_uri: CLIENT }, token);
  await request('/api/config/config_entries/flow', { handler: 'pretend_heater' }, token);
  await waitFor(() => request('/api/states/climate.heater_bedroom', undefined, token), 30, 'the heaters did not appear');
  await commands(token, [
    { type: 'lovelace/resources/create', res_type: 'module', url: '/local/heater-tile.js' },
    { type: 'lovelace/dashboards/create', url_path: 'test-rooms', title: 'Test rooms', mode: 'storage' },
    { type: 'lovelace/config/save', url_path: 'test-rooms', config: DASHBOARD },
    { type: 'lovelace/dashboards/create', url_path: 'demo-home', title: 'Home', mode: 'storage' },
    { type: 'lovelace/config/save', url_path: 'demo-home', config: DEMO },
  ]);
  const hassTokens = { ...tokens, hassUrl: URL_, clientId: CLIENT, expires: Date.now() + tokens.expires_in * 1000 };
  writeFileSync(LOGIN, JSON.stringify({
    token,
    page: { cookies: [], origins: [{ origin: URL_, localStorage: [{ name: 'hassTokens', value: JSON.stringify(hassTokens) }] }] },
  }));
}

// The script and the timers for longer boosts, as "Set up boost" creates them.
async function setUpBoost(names) {
  const { token } = login();
  await request('/api/config/script/config/heater_boost', require('./script.js').BOOST(), token);
  await commands(token, names.map((name) => ({ type: 'timer/create', name: `heater_${name}_boost`, icon: 'mdi:heat-wave', duration: '01:00:00' })));
}

const login = () => JSON.parse(readFileSync(LOGIN, 'utf8'));
const call = (domain, service, data = {}) => request(`/api/services/${domain}/${service}`, data, login().token);

const state = (entityId) => request(`/api/states/${entityId}`, undefined, login().token);

module.exports = { URL: URL_, setUpBoost, commands, request, setUp, login, call, state };
