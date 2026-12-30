// The boost script as it is in the card, so that there is only one of it.
const { readFileSync } = require('fs');
const path = require('path');

module.exports = { BOOST() {
  const source = readFileSync(process.env.CARD || path.join(__dirname, '..', 'heater-tile.js'), 'utf8');
  const part = source.slice(source.indexOf("  const SCRIPT = 'heater_boost'"), source.indexOf('  const timerOf ='));
  return new Function('README', `${part}; return BOOST_SCRIPT;`)(source.match(/const README = '([^']+)'/)[1]);
} };
