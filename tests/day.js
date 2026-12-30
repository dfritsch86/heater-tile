// Runs in the page: gives the graph of the pop-up an invented day that fits the schedule of the bedroom.
module.exports = () => {
  const { hass } = document.querySelector('home-assistant');
  const { callWS } = hass;
  const target = (hour) => (hour < 7 ? 16.5 : hour < 22 ? 20 : 18.5);
  const hourOf = (time) => { const [h, m] = new Date(time).toLocaleTimeString('en-GB', { timeZone: hass.config.time_zone }).split(':').map(Number); return h + m / 60; };
  const answer = (message) => {
    const end = Date.now();
    const [id, button] = message.entity_ids;
    const states = [];
    let room = 18.6;
    let heating = false;
    for (let time = end - 86400000; time <= end; time += 300000) {
      const aim = target(hourOf(time));
      heating = heating ? room < aim + 0.2 : room < aim - 0.3;
      room += heating ? 0.07 : -0.025;
      states.push({ s: 'heat', a: { current_temperature: Math.round(room * 10) / 10, temperature: aim, hvac_action: heating ? 'heating' : 'idle' }, lu: time / 1000 });
    }
    return { [id]: states, ...(button && { [button]: [{ s: 'off', a: {}, lu: end / 1000 - 86400 }] }) };
  };
  const fake = (message) => (message.type === 'history/history_during_period' ? Promise.resolve(answer(message)) : callWS(message));
  // Home Assistant hands out a new object with every change, so the cards get theirs from here.
  const find = (root, found = []) => { for (const node of root.querySelectorAll('*')) { if (node.localName === 'heater-tile') found.push(node); if (node.shadowRoot) find(node.shadowRoot, found); } return found; };
  for (const tile of find(document)) {
    let owner = tile;
    while (!Object.getOwnPropertyDescriptor(owner, 'hass')) owner = Object.getPrototypeOf(owner);
    const proto = Object.getOwnPropertyDescriptor(owner, 'hass');
    Object.defineProperty(tile, 'hass', { configurable: true, get: proto.get, set(value) { proto.set.call(this, { ...value, callWS: fake }); } });
    tile.hass = hass;
    tile.refresh();
  }
};
