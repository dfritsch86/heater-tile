/*!
 * Heater Tile for Home Assistant
 * A radiator thermostat in one row, in the look of Home Assistant's own tiles, with a pop-up for everything else.
 * Made for the Bosch Radiator thermostat II (BTH-RA) with Zigbee2MQTT; others show what they have.
 * No dependencies, no build step. MIT license.
 */
(() => {
  'use strict';

  const VERSION = '0.1.0';

  // ================================================================ shared: helpers
  // The parts called "shared" know nothing about heaters. They are the same in the other tiles.

  const el = (tag, cls, props) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    return Object.assign(node, props);
  };
  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
  const isGone = (st) => !st || st.state === 'unavailable';
  const isKnown = (st) => !isGone(st) && st.state !== 'unknown';
  const isOn = (st) => !!st && st.state === 'on';
  const numberOf = (st) => (isKnown(st) && Number.isFinite(Number(st.state)) ? Number(st.state) : undefined);
  const OFF = 'var(--state-inactive-color, #9e9e9e)';
  const RED = 'var(--red-color, #f44336)';
  const README = 'https://github.com/dfritsch86/heater-tile';
  // An error keeps the device from doing its job. With a warning it still works, but somebody should take care of it.
  const WARNING = 'var(--warning-color, #ffa600)';
  const problemColor = (problem) => (problem.warning ? WARNING : RED);
  // Errors before warnings, otherwise in the given order.
  const bySeverity = (problems) => problems.sort((a, b) => !!a.warning - !!b.warning);

  const put = (text, value) => text.replace(/\{.\}/, value);

  function formatNumber(value, language, options) {
    try {
      return new Intl.NumberFormat(language, options).format(value);
    } catch (err) {
      return String(value);
    }
  }

  // A color of Home Assistant's color picker: one of the theme, or any CSS color.
  function cssColor(value) {
    if (!value || value === 'state') return undefined;
    const name = `--${value}-color`;
    if (/^[a-z-]+$/.test(value) && getComputedStyle(document.body).getPropertyValue(name).trim()) return `var(${name})`;
    return CSS.supports('color', value) ? value : undefined;
  }

  // "1 hr 45 min"
  function formatMinutes(minutes, language) {
    const unit = (value, name) => formatNumber(value, language, { style: 'unit', unit: name, unitDisplay: 'short' });
    return [minutes >= 60 && unit(Math.floor(minutes / 60), 'hour'), minutes % 60 && unit(minutes % 60, 'minute')].filter(Boolean).join(' ');
  }

  // ================================================================ shared: Home Assistant's elements

  // Home Assistant's own cards leave taps, holds and double taps to one shared element.
  function listenForPresses(node, options) {
    customElements.whenDefined('action-handler').then(() => {
      let handler = document.body.querySelector('action-handler');
      if (!handler) document.body.append(handler = el('action-handler'));
      handler.bind(node, options);
    });
  }
  const pressOptions = ({ hold, double_tap }) => ({ hasHold: !!hold, hasDoubleClick: !!double_tap });
  function runPresses(node, actions) {
    node.addEventListener('action', (ev) => {
      ev.stopPropagation();
      const run = actions[ev.detail.action];
      if (run) run();
    });
  }

  // Home Assistant loads its controls on demand, so ask for the tile features that use them.
  let controls;
  function loadControls(entity, types) {
    if (!controls && window.loadCardHelpers) {
      controls = window.loadCardHelpers().then((helpers) => {
        for (const type of types) helpers.createCardElement({ type: 'tile', entity, features: [{ type }] });
      }).catch(() => { controls = undefined; });
    }
  }

  const STYLE = `
    ha-card { height: 100%; box-sizing: border-box; display: flex; flex-direction: column; }
    /* A row has the structure of Home Assistant's own tile: a background that reacts to presses, and on it the
       icon, the name and the controls. */
    .row { position: relative; display: flex; align-items: center; gap: 10px; min-width: 0; --tile-color: var(--color); }
    .background { position: absolute; inset: -4px -8px; border-radius: var(--ha-card-border-radius, var(--ha-border-radius-lg)); overflow: hidden;
      -webkit-tap-highlight-color: transparent; --ha-ripple-color: var(--color); --ha-ripple-hover-opacity: .04; --ha-ripple-pressed-opacity: .12; }
    .background[role=button] { cursor: pointer; }
    .background:focus { outline: none; }
    .background:focus-visible { box-shadow: inset 0 0 0 2px var(--color); }
    .content { position: relative; flex: 1; min-width: 0; min-height: 42px; box-sizing: border-box; display: flex; align-items: center; gap: 10px;
      pointer-events: none; }
    .symbol { position: relative; display: flex; flex: none; }
    ha-tile-icon { --tile-icon-color: var(--tile-color); position: relative; padding: 6px; margin: -6px; }
    ha-tile-info { position: relative; min-width: 0; }
    [slot=secondary][hidden], .badge[hidden], .badge [hidden], .row[hidden] { display: none; }
    /* The size and place of the badge on Home Assistant's own tile. */
    .badge span { font-size: 11px; font-weight: 700; line-height: 16px; }
    .badge { position: absolute; top: -3px; inset-inline-end: -3px; width: 16px; height: 16px; border-radius: 50%; background: var(--badge-color, ${RED}); color: #fff;
      display: flex; align-items: center; justify-content: center; --mdc-icon-size: 12px; }
    /* On the tile, sizes count from the outer edge of the card, whatever the width of the theme's border. */
    ha-card { --border: var(--ha-card-border-width, 1px); justify-content: space-between;
      transition: box-shadow .18s ease-in-out, border-color .18s ease-in-out; }
    ha-card:has(.background:focus-visible) { border-color: var(--color);
      box-shadow: var(--ha-card-box-shadow, 0 0 0 0 transparent), 0 0 0 1px var(--color); }
    ha-card .row { position: static; flex: 1; gap: 0; margin: calc(-1 * var(--border)); }
    ha-card .background { inset: 0; margin: calc(-1 * var(--border)); box-shadow: none; }
    ha-card .content { min-height: var(--row-height, 56px); padding: 0 10px; }
    .features { position: relative; box-sizing: border-box; --feature-color: var(--color); }
    .row > .features { flex: none; width: calc(50% - var(--column-gap, 0px) / 2 - 12px); padding-inline-end: 12px; --feature-height: 36px; }
    ha-card > .features { --side: calc(12px - var(--border)); padding: 0 var(--side) var(--side); margin-top: var(--border); }
    .two-lines.fixed > .row > .features { --feature-height: 42px; }
    .two-lines > .features { --ha-card-feature-column-gap: calc(var(--column-gap, 0px) + 24px);
      --ha-card-feature-divider: 1px solid var(--ha-color-border-neutral-quiet);
      --ha-card-feature-divider-inset: calc(12px + var(--column-gap, 0px) / 2); }
    .error { padding: 16px; color: var(--error-color); }
    /* The pop-up. */
    .page { display: flex; flex-direction: column; gap: 12px; }
    .page.lines { gap: 6px; }
    /* Another card inside the pop-up, without a frame of its own. */
    .scheduler { margin: 0 -16px; --ha-card-border-width: 0; --ha-card-box-shadow: none; --ha-card-background: transparent; }
    .page.lines h3:not(:first-child) { margin-top: 14px; }
    .control { position: relative; flex: none; width: calc(50% - 4px); }
    .value { position: relative; flex: none; max-width: 60%; font-size: 14px; color: var(--secondary-text-color); pointer-events: none; }
    /* What the schedules plan for today. */
    .pictures { display: flex; flex-direction: column; gap: 14px; }
    .pictures:not(:has(> :not(hr, [hidden]))) { display: none; }
    .pictures h3 { margin: 0 0 8px; }
    .day { direction: ltr; font-size: 11px; line-height: 16px; color: var(--secondary-text-color); }
    .day[hidden], .temperatures[hidden], .temperatures [hidden] { display: none; }
    .blocks { position: relative; height: 32px; border-radius: 10px; overflow: hidden; background: color-mix(in srgb, var(--secondary-text-color) 8%, transparent); }
    .blocks span { position: absolute; top: 0; bottom: 0; display: flex; align-items: center; justify-content: center; overflow: hidden; white-space: nowrap;
      font-size: 12px; font-weight: 500; color: var(--primary-text-color); box-shadow: inset -2px 0 var(--ha-dialog-surface-background, var(--card-background-color, #fff)); }
    .blocks span:last-child { box-shadow: none; }
    .blocks span.current { color: #fff; }
    .day i { position: absolute; top: 1px; margin-left: -4px; border: 4px solid transparent; border-top: 0; border-bottom: 5px solid var(--color); }
    .times { position: relative; height: 16px; }
    .day .times { top: 7px; margin-bottom: 7px; }
    .times span { position: absolute; white-space: nowrap; transform: translateX(-50%); }
    .times span:first-child:not(.free) { transform: none; }
    .times span:last-child:not(.free) { transform: translateX(-100%); }
    /* Room and target of the last 24 hours. Sideways movements belong to the graph, up and down still scrolls. */
    .temperatures { direction: ltr; font-size: 11px; line-height: 16px; color: var(--secondary-text-color); }
    .plot { position: relative; height: 104px; margin-right: 30px; touch-action: pan-y; cursor: crosshair; user-select: none; -webkit-user-select: none;
      -webkit-touch-callout: none; border-radius: 4px; }
    .plot:focus { outline: none; }
    .plot:focus-visible { box-shadow: 0 0 0 2px var(--divider-color); }
    .plot svg { display: block; width: 100%; height: 104px; }
    .plot path, .plot line { fill: none; vector-effect: non-scaling-stroke; stroke-linecap: round; stroke-linejoin: round; }
    .plot line { stroke: var(--divider-color); }
    .plot .room { stroke: var(--color); stroke-width: 2.25px; }
    .plot .target { stroke: var(--secondary-text-color); stroke-width: 1.5px; stroke-dasharray: 1 4; }
    .plot .heating { fill: var(--color); opacity: .25; }
    .plot .degrees { position: absolute; left: calc(100% + 6px); transform: translateY(-50%); }
    .plot .at { position: absolute; top: 0; bottom: 0; width: 1px; margin-left: -.5px; background: var(--secondary-text-color); pointer-events: none; }
    .plot .dot { position: absolute; width: 8px; height: 8px; margin: -6px 0 0 -6px; border: 2px solid var(--card-background-color, #fff); border-radius: 50%; background: var(--color); pointer-events: none; }
    .temperatures .times { margin: 5px 30px 0 0; }
    .legend { display: flex; justify-content: center; gap: 16px; margin-top: 4px; font-size: 12px; }
    .legend span { display: flex; align-items: center; gap: 6px; }
    .legend span::before { content: ''; width: 14px; border-top: 2px solid var(--color); }
    .legend .target::before { border-top: 2px dotted var(--secondary-text-color); }
    .legend .heating::before { width: 12px; height: 12px; border: 0; border-radius: 3px; background: var(--color); opacity: .3; }
    .bubble { position: fixed; inset: auto; margin: 0; border: 0; padding: .2em .5em; pointer-events: none; user-select: none;
      transform: translate(-50%, -100%); font-size: 14px; line-height: normal; white-space: nowrap; border-radius: 12px;
      color: var(--primary-text-color); background: var(--clear-background-color, var(--card-background-color));
      box-shadow: 0 2px 5px rgba(0, 0, 0, .2); }
    h3 { margin: 4px 0 0; font-size: 14px; font-weight: 500; line-height: 20px; color: var(--secondary-text-color); }
    hr { width: 100%; border: 0; border-top: 1px solid var(--divider-color); margin: 4px 0; }
    .arrow { position: relative; flex: none; color: var(--secondary-text-color); pointer-events: none; }
    .arrow:dir(rtl) { transform: scaleX(-1); }
    ha-control-select, ha-control-select-menu, ha-control-switch { display: block; width: 100%; }
    ha-control-number-buttons { --feature-height: 36px; --control-number-buttons-focus-color: var(--color); --control-number-buttons-border-radius: 12px; }
    ha-control-select { --control-select-color: var(--color); --control-select-thickness: 36px; --control-select-border-radius: 12px;
      --control-select-button-border-radius: 12px; --control-select-padding: 0; --mdc-icon-size: 18px; font-size: 13px; font-weight: 500; }
    ha-control-select-menu { height: 36px; line-height: 1.2; --control-select-menu-height: 36px; --control-select-menu-border-radius: 12px;
      --control-select-menu-focus-color: var(--color); }
    /* Three looks: the full color for on, a light one with a colored icon for off, and grey if it cannot be used. */
    ha-control-switch { --control-switch-on-color: var(--color); --control-switch-off-color: color-mix(in srgb, var(--color) 35%, var(--card-background-color, #fff));
      --control-switch-thickness: 36px; --control-switch-border-radius: 12px; --control-switch-padding: 0px; --mdc-icon-size: 20px; }
    ha-control-switch:not(.on) ha-icon { color: var(--color); }
    .disabled ha-control-switch { --control-switch-on-color: var(--disabled-color); --control-switch-off-color: var(--disabled-color); }
    .disabled ha-control-switch ha-icon { color: #fff; }
    ha-control-button { width: 100%; height: 36px; --control-button-border-radius: 12px; --control-button-background-color: var(--color); --control-button-icon-color: var(--color); }
    .native { --feature-height: 36px; --feature-color: var(--color); }
    .buttons { display: flex; gap: 8px; }
    .buttons ha-control-button { flex: 1; width: auto; min-width: 0; --control-button-background-opacity: .2; }
    .buttons ha-control-button.solid { --control-button-background-opacity: 1; }
    .inside { display: flex; align-items: center; justify-content: center; gap: 6px; font-size: 14px; font-weight: 500; white-space: nowrap; color: var(--color); --mdc-icon-size: 20px; }
    .solid .inside { color: #fff; }
    .buttons ha-control-button[disabled] .inside { color: var(--disabled-text-color); }
    .hint { margin: 0; font-size: 14px; color: var(--secondary-text-color); }
    .slots { margin: 0 -8px; font-size: 14px; line-height: 20px; }
    .slots.off { opacity: .5; }
    .slot { display: flex; gap: 12px; padding: 8px; border-radius: 12px; position: relative; }
    .slot b { flex: 1; text-align: end; font-weight: 500; color: var(--color); }
    .slot.current { font-weight: 500; }
    .slot.current::before { content: ''; position: absolute; inset: 0; border-radius: 12px; background: var(--color); opacity: .15; }
    .slot > * { position: relative; }
  `;

  const EDITOR_STYLE = `
    :host { display: flex; flex-direction: column; gap: 24px; }
    ha-form { display: block; }
    ha-form[hidden] { display: none; }
    .content { display: flex; flex-direction: column; gap: 24px; padding: 12px; }
    ha-expansion-panel { --expansion-panel-content-padding: 0; --ha-card-border-radius: var(--ha-border-radius-md); }
    ha-icon { color: var(--secondary-text-color); }
    .setup { display: flex; flex-direction: column; align-items: flex-start; gap: 12px; }
    .setup p, .setup ul { margin: 0; line-height: 20px; }
    .setup ul { padding-inline-start: 20px; }
    .setup a { color: var(--primary-color); line-height: 20px; }
    .setup .error { color: var(--error-color); }
  `;


  // On a phone always the full height, like Home Assistant's own details.
  const DIALOG_STYLE = `
    ha-adaptive-dialog { --ha-bottom-sheet-height: calc(100dvh - max(var(--safe-area-inset-top), 48px));
      --ha-bottom-sheet-max-height: var(--ha-bottom-sheet-height); }
    ha-adaptive-dialog.details { --dialog-content-padding: 0; }
    ha-more-info-info, ha-more-info-history-and-logbook { flex: 1; min-width: 0; }
    ha-more-info-history-and-logbook { padding: 8px 0 24px; }
  `;

  // ================================================================ shared: controls

  class Control {
    constructor(onChange) {
      this.onChange = onChange;
      this.root = el('div', 'control');
    }

    // With a delay, only the last of several quick changes is sent.
    choose(value, delay = 0) {
      this.held = value;
      clearTimeout(this.timer);
      const send = () => {
        this.timer = setTimeout(() => { this.held = undefined; if (this.last) this.update(this.last); }, 4000);
        this.onChange(value);
      };
      if (delay) this.timer = setTimeout(send, delay);
      else send();
      if (this.last) this.update(this.last);
    }

    update(v) {
      this.last = v;
      if (this.held !== undefined && this.held === v.value) this.held = undefined;
      this.value = this.held === undefined ? v.value : this.held;
      this.node.disabled = !!v.gone;
      this.root.classList.toggle('disabled', !!v.gone);
      this.node.label = v.name;
      this.node.ariaLabel = v.name;
      this.show(this.value, v);
    }
  }

  // A number between a minus and a plus, as for the target temperature of a heater.
  class Stepper extends Control {
    constructor(onChange) {
      super(onChange);
      this.node = el('ha-control-number-buttons');
      this.node.addEventListener('value-changed', (ev) => { if (Number.isFinite(ev.detail.value)) this.choose(Number(ev.detail.value.toFixed(4)), 700); });
      this.root.append(this.node);
    }

    show(value, { min, max, step, unit, digits, hass }) {
      Object.assign(this.node, { min, max, step, unit, value, locale: hass.locale, formatOptions: { minimumFractionDigits: digits, maximumFractionDigits: digits } });
    }
  }

  class Switch extends Control {
    constructor(onChange, iconOn, iconOff) {
      super(onChange);
      this.node = el('ha-control-switch');
      this.node.append(el('ha-icon', '', { slot: 'icon-on', icon: iconOn }), el('ha-icon', '', { slot: 'icon-off', icon: iconOff }));
      this.node.addEventListener('change', () => this.choose(this.node.checked));
      this.root.append(this.node);
    }

    // The color of the row can be grey while the switch is off, that of the switch is not.
    show(value, { color }) {
      this.node.checked = !!value;
      this.node.classList.toggle('on', !!value);
      if (color) this.node.style.setProperty('--color', color);
    }
  }

  // A few choices next to each other: { value, label, icon }.
  class Choice extends Control {
    constructor(onChange) {
      super(onChange);
      this.node = el('ha-control-select');
      this.node.addEventListener('value-changed', (ev) => { if (ev.detail.value !== undefined) this.choose(ev.detail.value); });
      this.root.append(this.node);
    }

    // "short" leaves out the labels if there is no room for them.
    show(value, { options, short }) {
      const key = JSON.stringify([options, short]);
      if (key !== this.key) {
        this.key = key;
        // Home Assistant puts the label below the icon, which needs more height, so both go in as the icon.
        this.node.options = options.map(({ icon, label, value: id }) => {
          const both = el('span');
          both.style.cssText = 'display: flex; align-items: center; justify-content: center; gap: 6px; width: 100%;';
          both.append(...(icon ? [el('ha-icon', '', { icon })] : []), ...(icon && short ? [] : [label]));
          return { value: id, ariaLabel: label, icon: both };
        });
      }
      this.node.value = value;
    }
  }

  // Many choices as a drop-down.
  class Menu extends Control {
    constructor(onChange) {
      super(onChange);
      this.node = el('ha-control-select-menu', '', { showArrow: true, hideLabel: true });
      this.node.addEventListener('wa-select', (ev) => this.choose(ev.detail.item.value));
      this.root.append(this.node);
    }

    show(value, { options }) {
      // Only if they have changed, to leave an open menu alone.
      const key = JSON.stringify(options);
      if (key !== this.key) {
        this.key = key;
        this.node.options = options;
      }
      this.node.value = value;
    }
  }

  // The value next to a finger or the mouse, above everything else, because a scrolling area would cut it off.
  class Bubble {
    constructor() { this.root = el('div', 'bubble', { popover: 'manual', ariaHidden: 'true' }); }

    show(x, y, text) {
      if (!this.root.isConnected) return;
      this.root.textContent = text;
      if (!this.root.matches(':popover-open')) this.root.showPopover();
      const half = this.root.offsetWidth / 2 + 4;
      this.root.style.left = `${clamp(x, half, window.innerWidth - half)}px`;
      this.root.style.top = `${y - 4}px`;
    }

    hide() { if (this.root.matches(':popover-open')) this.root.hidePopover(); }
  }

  // ================================================================ shared: one row

  // Icon, name with state, and controls. The elements stay in place and only their values change, so an update never
  // interrupts a finger on a slider. Without an icon it is a line of a page with settings.
  let rows = 0;
  class Row {
    constructor({ onIcon, onInfo = {}, control, arrow, plain }) {
      this.root = el('div', 'row');
      const id = `info-${rows += 1}`;
      const used = Object.values(onInfo).some(Boolean);
      this.background = el('div', 'background');
      this.background.append(el('ha-ripple', '', { disabled: !used }));
      if (used) {
        this.background.setAttribute('role', 'button');
        this.background.setAttribute('aria-labelledby', id);
        this.background.tabIndex = 0;
        runPresses(this.background, onInfo);
      }
      listenForPresses(this.background, { ...pressOptions(onInfo), disabled: !used });
      const info = el('ha-tile-info', '', { id });
      info.append(this.name = el('span', 'name', { slot: 'primary' }), this.state = el('span', 'state', { slot: 'secondary' }));
      const content = el('div', 'content');
      if (!plain) {
        const active = !!onIcon && Object.values(onIcon).some(Boolean);
        this.icon = el('ha-tile-icon', '', { interactive: active, actionHandlerOptions: pressOptions(onIcon || {}) });
        if (active) this.icon.style.pointerEvents = 'auto';
        runPresses(this.icon, onIcon || {});
        this.icon.append(this.symbol = el('ha-state-icon', '', { slot: 'icon' }));
        this.badge = el('div', 'badge', { hidden: true });
        this.badge.append(this.mark = el('ha-icon', '', { icon: 'mdi:exclamation-thick' }), this.count = el('span'));
        const box = el('div', 'symbol');
        box.append(this.icon, this.badge);
        content.append(box);
      }
      content.append(info);
      this.root.append(this.background, content);
      this.control = control;
      if (control) this.root.append(control.root);
      if (arrow) this.root.append(el('ha-icon', 'arrow', { icon: 'mdi:chevron-right' }));
    }

    // Several parts. A part that is no text is for Home Assistant's own state display, which also keeps times up to date.
    _showState(parts, entity, hass) {
      const old = [...this.state.children];
      this.state.replaceChildren(...parts.flatMap((part, i) => {
        const node = typeof part === 'string' ? part
          : Object.assign(old.find((n) => n.content === part.content) || el('state-display'), { content: part.content, stateObj: entity, hass });
        return i ? [' · ', node] : [node];
      }));
    }

    update(v) {
      this.root.hidden = !!v.hidden;
      this.root.style.setProperty('--color', v.color);
      this.name.textContent = v.name;
      const parts = [v.state].flat().filter(Boolean);
      this.state.hidden = !parts.length;
      this._showState(parts, v.entity, v.hass);
      if (this.icon) {
        this.symbol.icon = v.icon;
        this.symbol.stateObj = v.entity;
        this.symbol.hass = v.hass;
        this.icon.accessibleLabel = v.iconLabel || v.name;
        // The number of problems, if there are several, in the color of the worst one.
        const problems = v.problems || [];
        this.badge.hidden = !problems.length;
        if (problems.length) this.badge.style.setProperty('--badge-color', problemColor(problems[0]));
        this.mark.hidden = problems.length > 1;
        this.count.textContent = problems.length > 1 ? problems.length : '';
        this.mark.icon = (problems.length === 1 && problems[0].icon) || 'mdi:exclamation-thick';
      }
      if (this.control) this.control.update({ name: v.name, hass: v.hass, ...v.control });
      if (v.value !== undefined) {
        if (!this.value) this.root.append(this.value = el('div', 'value'));
        this.value.textContent = v.value;
      }
    }
  }

  // ================================================================ shared: the pop-up

  // Opened through Home Assistant's dialog manager. Its pages are views inside the same dialog, with an arrow back.
  // The tile has "data" and calls "onData" with every change of it.
  class PagesDialog extends HTMLElement {
    constructor() {
      super();
      this.dialogNext = true;
      this.params = undefined;
    }

    connectedCallback() {
      if (this._dialog || !this.params) return;
      const { tile } = this.params;
      this._views = [];
      this._dialog = el('ha-adaptive-dialog', '', { width: 'medium' });
      this._dialog.addEventListener('closed', (ev) => {
        if (ev.target !== this._dialog) return;
        this._closed();
        this.remove();
      });
      this.attachShadow({ mode: 'open' }).append(el('style', '', { textContent: STYLE + DIALOG_STYLE }), this._dialog);
      tile.onData = (d) => this._update(d);
      this._d = tile.data;
      this._start();
      this._dialog.open = true;
    }

    disconnectedCallback() {
      if (this.params) this.params.tile.onData = undefined;
      this._closed();
    }

    // A page is a list of rows; each has a root and an update(d).
    _row(options, read) {
      const row = new Row(options);
      return { row, root: row.root, update: (d) => row.update({ hass: d.hass, color: d.color, ...read(d) }) };
    }

    _title(text) { return { root: el('h3', '', { textContent: text }) }; }

    // Leads to another page.
    _link(title, open, read, control, plain) {
      return this._row({ arrow: true, control, plain, onInfo: { tap: () => this._openPage(open(this._d), () => title) } }, read);
    }

    _line(id, control, read) {
      return this._row({ plain: true, control, onInfo: { tap: () => this._openDetails(id) } }, read);
    }

    // -------------------------------------------------------------- views

    _push(view) {
      const below = this._views[this._views.length - 1];
      if (below) {
        below.scrolled = this._scrolled();
        for (const node of below.nodes) node.style.display = 'none';
        const arrow = el('ha-icon-button-prev', '', { slot: 'headerNavigationIcon' });
        arrow.addEventListener('click', () => this._goBack());
        view.nodes.push(arrow);
      }
      this._views.push(view);
      this._dialog.append(...view.nodes);
      this._showTop();
      view.update(this._d);
    }

    _openPage({ rows: list, lines }, title) {
      const root = el('div', `page${lines ? ' lines' : ''}`);
      root.append(...list.map((row) => row.root));
      this._push({ title, nodes: [root], update: (d) => { for (const row of list) if (row.update) row.update(d); } });
    }

    // Something of Home Assistant about one entity, with buttons at the top right.
    _openEntity(tag, entityId, buttons = []) {
      const { hass } = this._d;
      const content = el(tag, '', { hass, entityId });
      const name = hass.formatEntityName(hass.states[entityId], { type: 'entity' }) || this._d.name;
      this._push({ title: () => name, details: true, nodes: [content, ...buttons], update: (d) => { content.hass = d.hass; } });
      return content;
    }

    // Home Assistant's own details, with the history and the settings at the top right, as in its dialog.
    _openDetails(entityId) {
      const { hass } = this._d;
      const button = (key, icon, onclick) => {
        const node = el('ha-icon-button', '', { slot: 'headerActionItems', label: hass.localize(`ui.dialogs.more_info_control.${key}`), onclick });
        node.append(el('ha-icon', '', { icon }));
        return node;
      };
      const admin = !!hass.user && hass.user.is_admin;
      const buttons = [button('history', 'mdi:chart-box-outline', () => this._openEntity('ha-more-info-history-and-logbook', entityId))];
      if (admin) {
        buttons.push(button('settings', 'mdi:cog-outline', () => this.dispatchEvent(new CustomEvent('hass-more-info',
          { detail: { entityId, view: 'settings' }, bubbles: true, composed: true }))));
      }
      const content = this._openEntity('ha-more-info-info', entityId, buttons);
      if (!admin) { content.entry = null; return; }
      hass.callWS({ type: 'config/entity_registry/get', entity_id: entityId })
        .then((entry) => { content.entry = entry; }, () => { content.entry = null; });
    }

    _goBack() {
      for (const node of this._views.pop().nodes) node.remove();
      this._showTop();
    }

    _showTop() {
      const { title, nodes, details, scrolled = [] } = this._views[this._views.length - 1];
      for (const node of nodes) node.style.display = '';
      this._dialog.headerTitle = title();
      this._dialog.flexContent = !!details;
      this._dialog.classList.toggle('details', !!details);
      for (const [node, top] of scrolled) node.scrollTop = top;
    }

    // The scrolling area belongs to Home Assistant's dialog, around our content.
    _scrolled() {
      const found = [];
      for (let node = this._dialog.firstChild; node; node = node.assignedSlot || node.parentNode || node.host) {
        if (node.scrollTop) found.push([node, node.scrollTop]);
      }
      return found;
    }

    _update(d) {
      this._d = d;
      for (const view of this._views) view.update(d);
    }

    _call(domain, service, data) { this.params.tile.call(domain, service, data); }

    _closed() {
      if (this._told) return;
      this._told = true;
      this.dispatchEvent(new CustomEvent('dialog-closed', { detail: { dialog: this.localName }, bubbles: true, composed: true }));
    }

    closeDialog() {
      if (this._dialog) this._dialog.open = false;
      return true;
    }

    // card-mod calls these on every dialog, because Home Assistant's own ones have them.
    requestUpdate() {}

    get updateComplete() { return Promise.resolve(true); }
  }

  // ================================================================ shared: the editor

  // Forms, with Home Assistant's own list of features as the last section, as in the editor of its tile.
  class TileEditor extends HTMLElement {
    setConfig(config) {
      this._config = config;
      this._update();
    }

    set hass(hass) {
      this._hass = hass;
      this._update();
    }

    _change(config) {
      this.dispatchEvent(new CustomEvent('config-changed', { detail: { config }, bubbles: true, composed: true }));
    }

    _changeFeatures(change) {
      const { features, position } = featuresOf(this._config);
      this._change({ ...this._config, features, features_position: position, ...change });
    }

    // From 2027.1 on, the list of features is an official field of a form. Before, it is an element that comes
    // with the editor of Home Assistant's own tile.
    _buildList() {
      const [year, month] = this._hass.config.version.split('.').map(Number);
      if (year > 2027 || (year === 2027 && month >= 1)) {
        return this._form([{ name: 'features', selector: { ui_card_features: { types: FEATURES } }, context: { entity_id: 'entity' } }],
          ({ features = [] }) => this._changeFeatures({ features }));
      }
      if (!customElements.get('hui-card-features-editor')) {
        window.loadCardHelpers().then(({ createCardElement }) => createCardElement({ type: 'tile', entity: this._config.entity })
          .constructor.getConfigElement()).catch(() => {});
      }
      const list = el('hui-card-features-editor', '', { featuresTypes: FEATURES });
      list.addEventListener('features-changed', (ev) => {
        ev.stopPropagation();
        this._changeFeatures({ features: ev.detail.features });
      });
      // The pencil of a feature that has options of its own: Home Assistant's dialog shows them.
      list.addEventListener('edit-detail-element', (ev) => {
        ev.stopPropagation();
        const { index } = ev.detail.subElementConfig;
        this.dispatchEvent(new CustomEvent('edit-sub-element', { detail: {
          type: 'feature',
          config: list.features[index],
          context: list.context,
          saveConfig: (feature) => this._changeFeatures({ features: featuresOf(this._config).features.map((old, i) => (i === index ? feature : old)) }),
        }, bubbles: true, composed: true }));
      });
      return list;
    }

    _form(schema, changed = (value) => this._change(value)) {
      const generic = 'ui.panel.lovelace.editor.card.generic.';
      const node = el('ha-form', '', {
        schema,
        computeLabel: (field) => (field.name === 'features' && field.selector ? '' : this._labels.computeLabel(field) || this._hass.localize(generic + field.name)
          || this._hass.localize(`ui.panel.lovelace.editor.card.tile.${field.name}`) || field.name),
        computeHelper: (field) => this._labels.computeHelper(field),
      });
      node.addEventListener('value-changed', (ev) => {
        ev.stopPropagation();
        changed(ev.detail.value);
      });
      return node;
    }

    _build() {
      const sections = this._sections();
      const tile = 'ui.panel.lovelace.editor.card.tile.features_position_options.';
      this._position = this._form([{ name: 'features_position', required: true, selector: { select: { mode: 'box',
        options: POSITIONS.map((value) => ({
          value,
          label: this._hass.localize(tile + value),
          description: this._hass.localize(`${tile}${value}_description`),
          image: { src: `/static/images/form/tile_features_position_${value}.svg`,
            src_dark: `/static/images/form/tile_features_position_${value}_dark.svg`, flip_rtl: true },
        })) } } }], ({ features_position }) => this._changeFeatures({ features_position }));
      this._list = this._buildList();
      const content = el('div', 'content');
      content.append(this._list, this._position);
      const panel = el('ha-expansion-panel', '', { outlined: true, header: this._hass.localize('ui.panel.lovelace.editor.card.generic.features') });
      panel.append(el('ha-icon', '', { slot: 'leading-icon', icon: 'mdi:list-box' }), content);
      this.attachShadow({ mode: 'open' }).append(el('style', '', { textContent: EDITOR_STYLE }), ...sections, panel);
    }

    _update() {
      if (!this._config || !this._hass) return;
      if (!this.shadowRoot) this._build();
      const { features, position } = featuresOf(this._config);
      for (const form of [...this._forms, this._position]) form.hass = this._hass;
      for (const form of this._forms) form.data = this._config;
      this._position.data = { features_position: position };
      this._position.hidden = !features.length;
      // The same list as long as nothing has changed: it tells the features apart by their objects.
      const key = JSON.stringify([this._config.entity, features]);
      if (key !== this._key) {
        this._key = key;
        this._list.features = features;
        // As a field of a form.
        this._list.data = { entity: this._config.entity, features };
      }
      this._list.hass = this._hass;
      if (!this._list.context || this._list.context.entity_id !== this._config.entity) this._list.context = { entity_id: this._config.entity };
      this._fill();
    }
  }

  // ================================================================ heater: data

  const HEAT = 'var(--state-climate-heat-color, var(--deep-orange-color, #ff6f22))';

  // The words Home Assistant has no translation for. Everything else comes from it.
  const TEXT = {
    en: { mode: 'Mode', boost: 'Boost', stop: 'Stop', left: '{n} left', upTo: 'up to {n}', schedule: 'Schedule', editSchedules: 'Edit schedules', at: '{v} at {t}', today: 'Schedule today', history: 'History', day: 'Last 24 hours', settings: 'Settings', off: 'Off', now: 'now',
      paused: 'Heating paused', windowOpen: 'Window open', windowHeating: 'Window open while heating', batteryLow: 'Battery low', batteries: 'Replace batteries', needsCalibration: 'Valve needs calibration', fault: 'Heater fault',
      controls: 'Controls', display: 'Display', device: 'Device', childLock: 'Child lock', windowMode: 'Pause heating', windowModeHint: 'while a window is open', shows: 'Display shows', room: 'Room', target: 'Target', brightness: 'Display brightness', displayOff: 'Display stays on', rotate: 'Upside down',
      offset: 'Temperature offset', sensor: 'External room sensor', valve: 'Valve open', calibration: 'Valve calibration', requested: 'Calibration requested', calibrate: 'Calibrate', calibrateAsk: 'Calibrate the valve now? The heater moves its valve for a few minutes.',
      adapt: { none: 'Not done yet', ready_to_calibrate: 'Needed', calibration_in_progress: 'Running', error: 'Failed', success: 'Done' }, battery: 'Battery', firmware: 'Firmware', upToDate: 'Up to date', update: 'Update available',
      changed: 'Target last set', sources: { manual: 'on the heater', schedule: 'by its own schedule', externally: 'by Home Assistant' }, weekly: 'Schedule stored in the heater', weeklyHint: 'Used in Auto mode',
      popup: 'Pop-up', showProblems: 'Show errors and warnings', problemsHint: 'Badge on the icon, and the message instead of the state. The pop-up always shows them.', showBar: 'Schedule bar', showGraph: 'Temperature graph', barHint: 'Shown on days with an active schedule for this heater.', entity: 'Heater', windows: 'Windows', windowsHint: 'Default: the window sensors in the same room. An open one is shown while the heater is on.', times: 'Times on the buttons', stateContent: 'State content', hideState: 'Hide state',
      content: 'Default: heating and room temperature. A problem takes their place.', cAction: 'Heating or idle', cRoom: 'Room temperature', cTarget: 'Target temperature', cNext: 'Next schedule change', cValve: 'Valve open', cChanged: 'Last changed', tap: 'Default: opens the pop-up',
      why: 'This heater ends a boost by itself after 5 minutes. For longer times, Home Assistant has to keep it going.', creates: 'This will be created:', aTimer: 'a timer for this heater', aScript: 'a script for all heaters', howBoost: 'How the boost works', setUp: 'Set up boost', ready: 'Longer boosts are set up for this heater and work right away, even without saving the card.', newer: 'There is a newer version of the script.', renew: 'Update script', remove: 'Remove boost', sure: 'Really remove?',
      noBoost: 'This heater has no boost.', admin: 'Only an administrator can set this up.', foreign: 'There already is another script called heater_boost, so nothing was changed.', failed: 'That did not work: {e}' },
    de: { mode: 'Modus', boost: 'Boost', stop: 'Stopp', left: 'noch {n}', upTo: 'bis zu {n}', schedule: 'Zeitplan', editSchedules: 'Zeitpläne bearbeiten', at: '{v} um {t}', today: 'Zeitplan heute', history: 'Verlauf', day: 'Letzte 24 Stunden', settings: 'Einstellungen', off: 'Aus', now: 'jetzt',
      paused: 'Heizen pausiert', windowOpen: 'Fenster offen', windowHeating: 'Fenster offen beim Heizen', batteryLow: 'Batterie schwach', batteries: 'Batterien wechseln', needsCalibration: 'Ventil muss kalibriert werden', fault: 'Fehler am Thermostat',
      controls: 'Bedienung', display: 'Display', device: 'Gerät', childLock: 'Kindersicherung', windowMode: 'Heizen pausieren', windowModeHint: 'solange ein Fenster offen ist', shows: 'Display zeigt', room: 'Raum', target: 'Ziel', brightness: 'Displayhelligkeit', displayOff: 'Display bleibt an', rotate: 'Kopfüber',
      offset: 'Temperaturkorrektur', sensor: 'Externer Raumsensor', valve: 'Ventil offen', calibration: 'Ventilkalibrierung', requested: 'Kalibrierung angefordert', calibrate: 'Kalibrieren', calibrateAsk: 'Ventil jetzt kalibrieren? Das Thermostat bewegt das Ventil einige Minuten lang.',
      adapt: { none: 'Noch nicht erfolgt', ready_to_calibrate: 'Nötig', calibration_in_progress: 'Läuft', error: 'Fehlgeschlagen', success: 'Erledigt' }, battery: 'Batterie', firmware: 'Firmware', upToDate: 'Aktuell', update: 'Update verfügbar',
      changed: 'Ziel zuletzt gesetzt', sources: { manual: 'am Thermostat', schedule: 'vom eigenen Zeitplan', externally: 'von Home Assistant' }, weekly: 'Zeitplan im Thermostat', weeklyHint: 'Gilt im Modus Auto',
      popup: 'Pop-up', showProblems: 'Fehler und Warnungen anzeigen', problemsHint: 'Badge am Symbol und die Meldung anstelle des Status. Das Pop-up zeigt sie immer.', showBar: 'Zeitplan-Balken', showGraph: 'Temperaturverlauf', barHint: 'Erscheint an Tagen mit einem aktiven Zeitplan für dieses Thermostat.', entity: 'Thermostat', windows: 'Fenster', windowsHint: 'Standard: die Fenstersensoren im selben Raum. Ein offenes wird angezeigt, solange geheizt wird.', times: 'Zeiten auf den Tasten', stateContent: 'Statusinhalt', hideState: 'Status ausblenden',
      content: 'Standard: Heizen und Raumtemperatur. Ein Problem steht an ihrer Stelle.', cAction: 'Heizt oder inaktiv', cRoom: 'Raumtemperatur', cTarget: 'Zieltemperatur', cNext: 'Nächste Änderung im Zeitplan', cValve: 'Ventil offen', cChanged: 'Zuletzt geändert', tap: 'Standard: öffnet das Pop-up',
      why: 'Dieses Thermostat beendet einen Boost nach 5 Minuten selbst. Für längere Zeiten muss Home Assistant ihn fortsetzen.', creates: 'Das wird angelegt:', aTimer: 'ein Timer für dieses Thermostat', aScript: 'ein Skript für alle Thermostate', howBoost: 'So funktioniert der Boost', setUp: 'Boost einrichten', ready: 'Längere Boosts sind für dieses Thermostat eingerichtet und funktionieren sofort, auch ohne die Karte zu speichern.', newer: 'Es gibt eine neuere Version des Skripts.', renew: 'Skript aktualisieren', remove: 'Boost entfernen', sure: 'Wirklich entfernen?',
      noBoost: 'Dieses Thermostat hat keinen Boost.', admin: 'Das kann nur ein Administrator einrichten.', foreign: 'Es gibt schon ein anderes Skript namens heater_boost. Es wurde nichts geändert.', failed: 'Das hat nicht geklappt: {e}' },
    es: { mode: 'Modo', boost: 'Boost', stop: 'Parar', left: 'queda {n}', upTo: 'hasta {n}', schedule: 'Horario', editSchedules: 'Editar horarios', at: '{v} a las {t}', today: 'Horario de hoy', history: 'Historial', day: 'Últimas 24 horas', settings: 'Ajustes', off: 'Apagado', now: 'ahora',
      paused: 'Calefacción en pausa', windowOpen: 'Ventana abierta', windowHeating: 'Ventana abierta al calentar', batteryLow: 'Batería baja', batteries: 'Cambiar pilas', needsCalibration: 'Hay que calibrar la válvula', fault: 'Fallo del termostato',
      controls: 'Controles', display: 'Pantalla', device: 'Dispositivo', childLock: 'Bloqueo infantil', windowMode: 'Pausar calefacción', windowModeHint: 'con una ventana abierta', shows: 'La pantalla muestra', room: 'Actual', target: 'Objetivo', brightness: 'Brillo de pantalla', displayOff: 'Pantalla encendida', rotate: 'Boca abajo',
      offset: 'Corrección de temperatura', sensor: 'Sensor externo', valve: 'Válvula abierta', calibration: 'Calibración de válvula', requested: 'Calibración solicitada', calibrate: 'Calibrar', calibrateAsk: '¿Calibrar la válvula ahora? El termostato la moverá durante unos minutos.',
      adapt: { none: 'Sin hacer', ready_to_calibrate: 'Necesaria', calibration_in_progress: 'En curso', error: 'Fallida', success: 'Hecha' }, battery: 'Batería', firmware: 'Firmware', upToDate: 'Actualizado', update: 'Actualización disponible',
      changed: 'Último ajuste', sources: { manual: 'en el termostato', schedule: 'por su propio horario', externally: 'por Home Assistant' }, weekly: 'Horario guardado en el termostato', weeklyHint: 'Se usa en modo Auto',
      popup: 'Ventana emergente', showProblems: 'Mostrar errores y avisos', problemsHint: 'Insignia en el icono y el mensaje en lugar del estado. La ventana emergente los muestra siempre.', showBar: 'Barra del horario', showGraph: 'Gráfico de temperatura', barHint: 'Aparece los días con un horario activo para este termostato.', entity: 'Termostato', windows: 'Ventanas', windowsHint: 'Por defecto: los sensores de ventana de la misma habitación. Se avisa si hay una abierta con la calefacción encendida.', times: 'Tiempos de los botones', stateContent: 'Contenido del estado', hideState: 'Ocultar estado',
      content: 'Por defecto: calefacción y temperatura actual. Un problema ocupa su lugar.', cAction: 'Calentando o inactivo', cRoom: 'Temperatura actual', cTarget: 'Temperatura objetivo', cNext: 'Próximo cambio del horario', cValve: 'Válvula abierta', cChanged: 'Último cambio', tap: 'Por defecto: abre la ventana',
      why: 'Este termostato termina el boost por sí mismo a los 5 minutos. Para más tiempo, Home Assistant tiene que mantenerlo.', creates: 'Se creará:', aTimer: 'un temporizador para este termostato', aScript: 'un script para todos los termostatos', howBoost: 'Cómo funciona el boost', setUp: 'Configurar boost', ready: 'Los boosts largos están configurados para este termostato y ya funcionan, incluso sin guardar la tarjeta.', newer: 'Hay una versión más nueva del script.', renew: 'Actualizar script', remove: 'Quitar boost', sure: '¿Quitar de verdad?',
      noBoost: 'Este termostato no tiene boost.', admin: 'Solo un administrador puede configurarlo.', foreign: 'Ya existe otro script llamado heater_boost. No se ha cambiado nada.', failed: 'No ha funcionado: {e}' },
    fr: { mode: 'Mode', boost: 'Boost', stop: 'Arrêter', left: 'reste {n}', upTo: 'jusqu\'à {n}', schedule: 'Programme', editSchedules: 'Modifier les programmes', at: '{v} à {t}', today: 'Programme du jour', history: 'Historique', day: 'Dernières 24 heures', settings: 'Paramètres', off: 'Éteint', now: 'maintenant',
      paused: 'Chauffage en pause', windowOpen: 'Fenêtre ouverte', windowHeating: 'Fenêtre ouverte, chauffage allumé', batteryLow: 'Batterie faible', batteries: 'Remplacer les piles', needsCalibration: 'Vanne à calibrer', fault: 'Défaut du thermostat',
      controls: 'Commandes', display: 'Écran', device: 'Appareil', childLock: 'Sécurité enfant', windowMode: 'Suspendre le chauffage', windowModeHint: 'quand une fenêtre est ouverte', shows: 'L\'écran affiche', room: 'Pièce', target: 'Cible', brightness: 'Luminosité de l\'écran', displayOff: 'Écran allumé', rotate: 'À l\'envers',
      offset: 'Correction de température', sensor: 'Capteur externe', valve: 'Vanne ouverte', calibration: 'Calibrage de la vanne', requested: 'Calibrage demandé', calibrate: 'Calibrer', calibrateAsk: 'Calibrer la vanne maintenant ? Le thermostat la fait bouger pendant quelques minutes.',
      adapt: { none: 'Pas encore fait', ready_to_calibrate: 'Nécessaire', calibration_in_progress: 'En cours', error: 'Échoué', success: 'Fait' }, battery: 'Batterie', firmware: 'Micrologiciel', upToDate: 'À jour', update: 'Mise à jour disponible',
      changed: 'Dernier réglage', sources: { manual: 'sur le thermostat', schedule: 'par son programme', externally: 'par Home Assistant' }, weekly: 'Programme dans le thermostat', weeklyHint: 'Utilisé en mode Auto',
      popup: 'Fenêtre contextuelle', showProblems: 'Afficher les erreurs et avertissements', problemsHint: 'Badge sur l\'icône et message à la place de l\'état. La fenêtre contextuelle les affiche toujours.', showBar: 'Barre du programme', showGraph: 'Graphique de température', barHint: 'Affichée les jours où un programme est actif pour ce thermostat.', entity: 'Thermostat', windows: 'Fenêtres', windowsHint: 'Par défaut : les capteurs de fenêtre de la même pièce. Une fenêtre ouverte est signalée quand le chauffage est allumé.', times: 'Durées des boutons', stateContent: 'Contenu de l\'état', hideState: 'Masquer l\'état',
      content: 'Par défaut : chauffage et température de la pièce. Un problème prend leur place.', cAction: 'En chauffe ou inactif', cRoom: 'Température de la pièce', cTarget: 'Température cible', cNext: 'Prochain changement', cValve: 'Vanne ouverte', cChanged: 'Dernière modification', tap: 'Par défaut : ouvre la fenêtre',
      why: 'Ce thermostat arrête un boost de lui-même après 5 minutes. Pour plus longtemps, Home Assistant doit le prolonger.', creates: 'Seront créés :', aTimer: 'un minuteur pour ce thermostat', aScript: 'un script pour tous les thermostats', howBoost: 'Comment fonctionne le boost', setUp: 'Configurer le boost', ready: 'Les boosts plus longs sont configurés pour ce thermostat et fonctionnent déjà, même sans enregistrer la carte.', newer: 'Une version plus récente du script existe.', renew: 'Mettre à jour le script', remove: 'Supprimer le boost', sure: 'Vraiment supprimer ?',
      noBoost: 'Ce thermostat n\'a pas de boost.', admin: 'Seul un administrateur peut le configurer.', foreign: 'Un autre script nommé heater_boost existe déjà. Rien n\'a été modifié.', failed: 'Cela n\'a pas fonctionné : {e}' },
    it: { mode: 'Modalità', boost: 'Boost', stop: 'Ferma', left: 'resta {n}', upTo: 'fino a {n}', schedule: 'Programma', editSchedules: 'Modifica programmi', at: '{v} alle {t}', today: 'Programma di oggi', history: 'Cronologia', day: 'Ultime 24 ore', settings: 'Impostazioni', off: 'Spento', now: 'ora',
      paused: 'Riscaldamento in pausa', windowOpen: 'Finestra aperta', windowHeating: 'Finestra aperta col riscaldamento', batteryLow: 'Batteria scarica', batteries: 'Sostituisci le batterie', needsCalibration: 'Valvola da calibrare', fault: 'Guasto del termostato',
      controls: 'Comandi', display: 'Schermo', device: 'Dispositivo', childLock: 'Blocco bambini', windowMode: 'Sospendi riscaldamento', windowModeHint: 'con una finestra aperta', shows: 'Lo schermo mostra', room: 'Stanza', target: 'Obiettivo', brightness: 'Luminosità schermo', displayOff: 'Schermo acceso', rotate: 'Capovolto',
      offset: 'Correzione temperatura', sensor: 'Sensore esterno', valve: 'Valvola aperta', calibration: 'Calibrazione valvola', requested: 'Calibrazione richiesta', calibrate: 'Calibra', calibrateAsk: 'Calibrare la valvola adesso? Il termostato la muove per qualche minuto.',
      adapt: { none: 'Non ancora fatta', ready_to_calibrate: 'Necessaria', calibration_in_progress: 'In corso', error: 'Non riuscita', success: 'Fatta' }, battery: 'Batteria', firmware: 'Firmware', upToDate: 'Aggiornato', update: 'Aggiornamento disponibile',
      changed: 'Ultima impostazione', sources: { manual: 'sul termostato', schedule: 'dal suo programma', externally: 'da Home Assistant' }, weekly: 'Programma nel termostato', weeklyHint: 'Usato in modalità Auto',
      popup: 'Finestra popup', showProblems: 'Mostra errori e avvisi', problemsHint: 'Badge sull\'icona e messaggio al posto dello stato. La finestra popup li mostra sempre.', showBar: 'Barra del programma', showGraph: 'Grafico della temperatura', barHint: 'Appare nei giorni con un programma attivo per questo termostato.', entity: 'Termostato', windows: 'Finestre', windowsHint: 'Predefinito: i sensori delle finestre nella stessa stanza. Una aperta viene segnalata con il riscaldamento acceso.', times: 'Durate sui pulsanti', stateContent: 'Contenuto dello stato', hideState: 'Nascondi stato',
      content: 'Predefinito: riscaldamento e temperatura della stanza. Un problema prende il loro posto.', cAction: 'In riscaldamento o inattivo', cRoom: 'Temperatura della stanza', cTarget: 'Temperatura obiettivo', cNext: 'Prossimo cambio del programma', cValve: 'Valvola aperta', cChanged: 'Ultima modifica', tap: 'Predefinito: apre la finestra',
      why: 'Questo termostato termina da solo un boost dopo 5 minuti. Per tempi più lunghi deve prolungarlo Home Assistant.', creates: 'Verranno creati:', aTimer: 'un timer per questo termostato', aScript: 'uno script per tutti i termostati', howBoost: 'Come funziona il boost', setUp: 'Configura boost', ready: 'I boost più lunghi sono configurati per questo termostato e funzionano già, anche senza salvare la scheda.', newer: 'C\'è una versione più recente dello script.', renew: 'Aggiorna script', remove: 'Rimuovi boost', sure: 'Rimuovere davvero?',
      noBoost: 'Questo termostato non ha il boost.', admin: 'Solo un amministratore può configurarlo.', foreign: 'Esiste già un altro script chiamato heater_boost. Non è stato modificato nulla.', failed: 'Non ha funzionato: {e}' },
    nl: { mode: 'Modus', boost: 'Boost', stop: 'Stop', left: 'nog {n}', upTo: 'tot {n}', schedule: 'Schema', editSchedules: 'Schema\'s bewerken', at: '{v} om {t}', today: 'Schema vandaag', history: 'Geschiedenis', day: 'Laatste 24 uur', settings: 'Instellingen', off: 'Uit', now: 'nu',
      paused: 'Verwarmen gepauzeerd', windowOpen: 'Raam open', windowHeating: 'Raam open tijdens verwarmen', batteryLow: 'Batterij bijna leeg', batteries: 'Batterijen vervangen', needsCalibration: 'Klep moet gekalibreerd worden', fault: 'Storing in de thermostaat',
      controls: 'Bediening', display: 'Scherm', device: 'Apparaat', childLock: 'Kinderslot', windowMode: 'Verwarmen pauzeren', windowModeHint: 'zolang een raam open is', shows: 'Scherm toont', room: 'Kamer', target: 'Doel', brightness: 'Helderheid scherm', displayOff: 'Scherm blijft aan', rotate: 'Ondersteboven',
      offset: 'Temperatuurcorrectie', sensor: 'Externe kamersensor', valve: 'Klep open', calibration: 'Klepkalibratie', requested: 'Kalibratie aangevraagd', calibrate: 'Kalibreren', calibrateAsk: 'De klep nu kalibreren? De thermostaat beweegt de klep een paar minuten.',
      adapt: { none: 'Nog niet gedaan', ready_to_calibrate: 'Nodig', calibration_in_progress: 'Bezig', error: 'Mislukt', success: 'Klaar' }, battery: 'Batterij', firmware: 'Firmware', upToDate: 'Bijgewerkt', update: 'Update beschikbaar',
      changed: 'Doel laatst ingesteld', sources: { manual: 'op de thermostaat', schedule: 'door eigen schema', externally: 'door Home Assistant' }, weekly: 'Schema in de thermostaat', weeklyHint: 'Gebruikt in de modus Auto',
      popup: 'Pop-up', showProblems: 'Fouten en waarschuwingen tonen', problemsHint: 'Badge op het pictogram en de melding in plaats van de status. De pop-up toont ze altijd.', showBar: 'Schemabalk', showGraph: 'Temperatuurgrafiek', barHint: 'Zichtbaar op dagen met een actief schema voor deze thermostaat.', entity: 'Thermostaat', windows: 'Ramen', windowsHint: 'Standaard: de raamsensoren in dezelfde kamer. Een open raam wordt getoond zolang de verwarming aan is.', times: 'Tijden op de knoppen', stateContent: 'Statusinhoud', hideState: 'Status verbergen',
      content: 'Standaard: verwarmen en kamertemperatuur. Een probleem komt ervoor in de plaats.', cAction: 'Verwarmt of inactief', cRoom: 'Kamertemperatuur', cTarget: 'Doeltemperatuur', cNext: 'Volgende wijziging in schema', cValve: 'Klep open', cChanged: 'Laatst gewijzigd', tap: 'Standaard: opent de pop-up',
      why: 'Deze thermostaat stopt een boost zelf na 5 minuten. Voor langere tijden moet Home Assistant hem laten doorgaan.', creates: 'Dit wordt aangemaakt:', aTimer: 'een timer voor deze thermostaat', aScript: 'een script voor alle thermostaten', howBoost: 'Zo werkt de boost', setUp: 'Boost instellen', ready: 'Langere boosts zijn ingesteld voor deze thermostaat en werken meteen, ook zonder de kaart op te slaan.', newer: 'Er is een nieuwere versie van het script.', renew: 'Script bijwerken', remove: 'Boost verwijderen', sure: 'Echt verwijderen?',
      noBoost: 'Deze thermostaat heeft geen boost.', admin: 'Alleen een beheerder kan dit instellen.', foreign: 'Er is al een ander script met de naam heater_boost. Er is niets gewijzigd.', failed: 'Dat is niet gelukt: {e}' },
  };
  const textFor = (language) => TEXT[(language || 'en').split('-')[0]] || TEXT.en;
  // Home Assistant sets the language of the page before it opens an editor.
  const editorText = () => textFor(document.documentElement.lang);

  // ---------------------------------------------------------------- boost

  // The heater ends a boost after five minutes, and a card only runs while somebody looks at it. So for longer boosts
  // Home Assistant itself has to start it again and again: with one script for all heaters and a timer for each.
  const SCRIPT = 'heater_boost';
  // The section of the readme that explains this. Its heading must stay the same.
  const BOOST_HELP = `${README}#how-the-boost-works`;
  const SCRIPT_VERSION = 1;
  const MARK = 'Heater Tile boost script, version ';
  const SAME = "state_attr(boost_timer, 'finishes_at') == ends";
  const BOOST_SCRIPT = {
    alias: 'Heater Boost',
    icon: 'mdi:heat-wave',
    description: `Boosts a heater for longer than the five minutes it does by itself. It switches the boost on again until the timer of the heater ends. Starting it again only sets a new time. (${MARK}${SCRIPT_VERSION})`,
    mode: 'parallel',
    max: 50,
    fields: {
      heater: { name: 'Heater', required: true, selector: { entity: { domain: 'climate' } } },
      minutes: { name: 'Minutes', default: 60, selector: { number: { min: 5, max: 360, step: 5, unit_of_measurement: 'min' } } },
      stop: { name: 'Stop', description: 'Ends a running boost instead of starting one.', default: false, selector: { boolean: {} } },
    },
    sequence: [
      { variables: {
        boost_switch: "{{ device_entities(device_id(heater)) | select('match', '^switch\\..*boost') | first | default('') }}",
        boost_timer: "timer.{{ heater.split('.')[1] }}_boost",
      } },
      { if: [{ condition: 'template', value_template: "{{ boost_switch == '' or states[boost_timer] is none }}" }],
        then: [{ stop: 'This heater has no boost or no timer for it', error: true }] },
      { if: [{ condition: 'template', value_template: '{{ stop | default(false) | bool }}' }],
        then: [
          { action: 'timer.cancel', target: { entity_id: '{{ boost_timer }}' } },
          { action: 'switch.turn_off', target: { entity_id: '{{ boost_switch }}' } },
          { stop: 'Boost ended' },
        ] },
      { action: 'timer.start', target: { entity_id: '{{ boost_timer }}' }, data: { duration: '{{ minutes | default(60) | int * 60 }}' } },
      // A newer run changes the end of the timer, so this one knows that it is no longer in charge.
      { variables: { ends: "{{ state_attr(boost_timer, 'finishes_at') }}" } },
      { repeat: {
        while: [{ condition: 'template', value_template: `{{ ${SAME} }}` }],
        sequence: [
          { action: 'switch.turn_on', target: { entity_id: '{{ boost_switch }}' } },
          { wait_template: "{{ is_state(boost_switch, 'on') }}", timeout: '00:00:30', continue_on_timeout: true },
          // Later on, a missed answer is no reason to give up: the loop tries again.
          { if: [{ condition: 'template', value_template: `{{ not wait.completed and repeat.index == 1 and ${SAME} }}` }],
            then: [{ action: 'timer.cancel', target: { entity_id: '{{ boost_timer }}' } }, { stop: 'The heater did not confirm the boost', error: true }] },
          { wait_template: `{{ is_state(boost_switch, 'off') or not (${SAME}) }}`, timeout: '00:05:30', continue_on_timeout: true },
        ],
      } },
      { if: [{ condition: 'template', value_template: "{{ not is_state(boost_timer, 'active') }}" }],
        then: [{ action: 'switch.turn_off', target: { entity_id: '{{ boost_switch }}' } }] },
    ],
  };
  const timerOf = (entity) => `timer.${entity.split('.')[1]}_boost`;
  const SCRIPT_PATH = `config/script/config/${SCRIPT}`;

  // These are the calls of Home Assistant's own pages for scripts and helpers. Only administrators may use them.
  const boostSetup = {
    async version(hass) {
      try {
        const { description = '' } = await hass.callApi('GET', SCRIPT_PATH);
        return description.includes(MARK) ? Number.parseInt(description.split(MARK)[1], 10) : -1;
      } catch (err) {
        if (err && err.status_code === 404) return 0;
        throw err;
      }
    },
    async create(hass, entity) {
      const version = await this.version(hass);
      if (version < 0) throw new Error(editorText().foreign);
      if (version < SCRIPT_VERSION) await hass.callApi('POST', SCRIPT_PATH, BOOST_SCRIPT);
      const timer = timerOf(entity);
      if (hass.states[timer]) return;
      // Home Assistant makes the entity ID from the first name.
      const { id } = await hass.callWS({ type: 'timer/create', name: timer.split('.')[1], icon: 'mdi:heat-wave', duration: '01:00:00' });
      await hass.callWS({ type: 'timer/update', timer_id: id, name: `${hass.states[entity].attributes.friendly_name} Boost`, icon: 'mdi:heat-wave', duration: '01:00:00' });
      const area = areaOf(hass, entity);
      if (area) await hass.callWS({ type: 'config/entity_registry/update', entity_id: timer, area_id: area });
    },
    // The script goes with the last timer.
    async remove(hass, entity) {
      const timer = timerOf(entity);
      const { unique_id: id } = await hass.callWS({ type: 'config/entity_registry/get', entity_id: timer });
      await hass.callWS({ type: 'timer/delete', timer_id: id });
      const others = Object.keys(hass.states).some((one) => one.startsWith('climate.') && one !== entity && hass.states[timerOf(one)]);
      if (!others && await this.version(hass) > 0) await hass.callApi('DELETE', SCRIPT_PATH);
    },
  };

  // ---------------------------------------------------------------- everything about one heater

  // What Zigbee2MQTT calls the functions of a heater. It is part of the unique ID, which stays the same when somebody
  // renames an entity. Longer ones first, because "battery" is also the start of "battery_low".
  const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
  const FUNCTIONS = ['boost_heating', 'child_lock', 'window_detection', 'displayed_temperature', 'display_brightness', 'display_orientation', 'display_switch_on_duration',
    'local_temperature_calibration', 'remote_temperature', 'pi_heating_demand', 'valve_adapt_status', 'valve_adapt_process', 'automatic_valve_adapt', 'error_state', 'battery', 'battery_low',
    'setpoint_change_source', 'update', ...DAYS.map((day) => `weekly_schedule_${day}`)].sort((a, b) => b.length - a.length);
  const functionOf = (id) => FUNCTIONS.find((key) => new RegExp(`^0x[0-9a-f]+_(switch_)?${key}_`).test(id));

  const areaOf = (hass, entity) => {
    const { area_id: area, device_id: device } = hass.entities[entity] || {};
    return area || (hass.devices[device] || {}).area_id;
  };

  // The unique IDs are not part of what every card gets, so they are asked for once per device.
  const watchers = new Set();
  const known = new Map();
  function functionsOf(hass, entity) {
    const { device_id: device } = hass.entities[entity] || {};
    if (!device) return {};
    const ids = Object.values(hass.entities).filter((e) => e.device_id === device && !e.hidden).map((e) => e.entity_id).sort();
    const key = ids.join();
    if (!known.has(key)) {
      known.set(key, {});
      hass.callWS({ type: 'config/entity_registry/get_entries', entity_ids: ids }).then((entries) => {
        const found = {};
        for (const [id, entry] of Object.entries(entries)) {
          const name = entry && functionOf(entry.unique_id);
          if (name) found[name] = id;
        }
        known.set(key, found);
        for (const one of watchers) one.refresh();
      }, () => setTimeout(() => known.delete(key), 10000));
    }
    return known.get(key);
  }

  const temperature = (hass, language, value) => `${formatNumber(value, language, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} ${hass.config.unit_system.temperature}`;

  // The times of a schedule are those of the home, wherever somebody looks at them.
  function formatTime(hass, language, date, options = {}) {
    const format = hass.locale.time_format;
    return date.toLocaleTimeString(format === 'system' ? undefined : language, { hour: 'numeric', minute: '2-digit', timeZone: hass.config.time_zone, ...options,
      ...(['12', '24'].includes(format) && { hourCycle: format === '12' ? 'h12' : 'h23' }) });
  }

  // Only the hour, as "6 PM" or "18:00".
  function formatHour(hass, language, date, options) {
    const full = formatTime(hass, language, date, options);
    return /[^\d:.\s]/.test(full) ? formatTime(hass, language, date, { ...options, minute: undefined }) : full;
  }

  // Whether a schedule applies today. The integration takes workdays from a sensor with this name, if there is one.
  function isToday(hass, { attributes: { weekdays = [] } }) {
    const today = new Date().toLocaleDateString('en', { timeZone: hass.config.time_zone, weekday: 'short' }).toLowerCase();
    const sensor = hass.states['binary_sensor.workday_sensor'];
    const workday = isKnown(sensor) ? isOn(sensor) : !['sat', 'sun'].includes(today);
    return !weekdays.length || weekdays.some((day) => day === 'daily' || day === today || day === (workday ? 'workday' : 'weekend'));
  }

  // Those of the Scheduler integration, which lists the heaters of each schedule.
  function readSchedules(hass, entity, language, text) {
    const found = Object.values(hass.states).filter(({ entity_id: id, attributes: a }) => id.startsWith('switch.')
      && Array.isArray(a.timeslots) && Array.isArray(a.actions) && [a.entities].flat().includes(entity)).map((st) => {
      const { timeslots, actions, next_slot: next, next_trigger: trigger, current_slot: current } = st.attributes;
      const slots = timeslots.map((slot, i) => {
        const { service = '', data = {} } = actions[i] || {};
        const off = data.hvac_mode === 'off' || service.endsWith('turn_off');
        const [hour, minute] = String(slot).split(':').map(Number);
        const [from, to] = String(slot).split(' - ').map((part) => { const [h, m] = part.split(':').map(Number); return h * 60 + m; });
        return { from, to, off, degrees: off ? undefined : data.temperature, value: off ? text.off : data.temperature !== undefined ? temperature(hass, language, data.temperature) : '–',
          time: Number.isFinite(minute) ? formatTime(hass, language, new Date(Date.UTC(2025, 0, 1, hour, minute)), { timeZone: 'UTC' }) : String(slot) };
      });
      const on = st.state !== 'off' && !isGone(st);
      const full = hass.formatEntityName(st, { type: 'entity' }) || st.attributes.friendly_name || st.entity_id;
      const at = trigger && new Date(trigger);
      let change;
      if (on && at && slots[next]) {
        const day = (date) => date.toLocaleDateString('en', { timeZone: hass.config.time_zone });
        const { value } = slots[next];
        change = { at, text: day(at) === day(new Date()) ? text.at.replace('{v}', value).replace('{t}', formatTime(hass, language, at))
          : `${value} · ${formatTime(hass, language, at, { weekday: 'short' })}` };
      }
      return { st, id: st.entity_id, on, slots, current: on ? current : undefined, change, name: full.split(': ').pop() };
    });
    const next = found.map((s) => s.change).filter(Boolean).sort((a, b) => a.at - b.at)[0];
    return { list: found, next };
  }

  // Sensors of the class "door" are only used if chosen: in a kitchen, that can be the one of the oven.
  function readWindows(hass, config) {
    const area = areaOf(hass, config.entity);
    const ids = config.windows ? [config.windows].flat()
      : Object.values(hass.entities).filter((e) => area && !e.hidden && e.entity_id.startsWith('binary_sensor.') && hass.states[e.entity_id]
        && ['window', 'opening'].includes(hass.states[e.entity_id].attributes.device_class) && areaOf(hass, e.entity_id) === area).map((e) => e.entity_id);
    return { ids, open: ids.map((id) => hass.states[id]).filter(isOn) };
  }

  function readHeater(hass, config) {
    const { states } = hass;
    const { entity } = config;
    const climate = states[entity];
    if (!climate) return { error: `Entity not found: ${entity}` };
    const functions = functionsOf(hass, entity);
    const get = (key) => states[functions[key]];
    const language = hass.locale ? hass.locale.language : hass.language;
    const text = textFor(language);
    const percent = (value) => formatNumber(value / 100, language, { style: 'percent' });
    const gone = isGone(climate);
    const { hvac_action: action, current_temperature: room, temperature: target } = climate.attributes;
    const on = !gone && climate.state !== 'off';

    const timer = states[timerOf(entity)];
    const button = get('boost_heating');
    const running = !!timer && timer.state === 'active';
    const boost = button && { button, timer, ready: !!timer && !!states[`script.${SCRIPT}`], active: !gone && (running || isOn(button)),
      left: running ? Math.max(1, Math.ceil((new Date(timer.attributes.finishes_at) - Date.now()) / 60000)) : undefined };
    if (boost && boost.active) boost.text = boost.left ? put(text.left, formatMinutes(boost.left, language)) : put(text.upTo, formatMinutes(5, language));

    const windows = readWindows(hass, config);
    const schedules = readSchedules(hass, entity, language, text);
    const weekly = DAYS.map((day) => get(`weekly_schedule_${day}`)).filter(Boolean);
    const adapt = get('valve_adapt_status');
    const fault = get('error_state');
    const low = get('battery_low');
    const battery = get('battery');
    const pause = get('window_detection');

    const problems = [];
    if (!gone) {
      if (isKnown(fault) && fault.state && fault.state !== 'ok') problems.push({ st: fault, icon: 'mdi:alert-circle', name: text.fault, state: fault.state });
      if (isOn(low)) problems.push({ warning: true, st: battery || low, icon: 'mdi:battery-alert', name: text.batteries, short: text.batteryLow, state: numberOf(battery) === undefined ? '' : percent(numberOf(battery)) });
      // Without the calibration, the heater does not know how far to open the valve.
      if (adapt && ['ready_to_calibrate', 'error'].includes(adapt.state)) problems.push({ st: adapt, icon: 'mdi:valve', name: text.needsCalibration });
      if (on && windows.open.length && !isOn(pause)) problems.push({ warning: true, st: windows.open[0], icon: 'mdi:window-open-variant', name: text.windowHeating, short: text.windowOpen, state: windows.open.map((st) => st.attributes.friendly_name).join(', ') });
    }
    bySeverity(problems);
    const actionText = action && action !== 'idle' && action !== 'off' ? hass.formatEntityAttributeValue(climate, 'hvac_action') : undefined;
    const roomText = Number.isFinite(room) ? temperature(hass, language, room) : undefined;
    const hot = on && (action ? ['heating', 'preheating'].includes(action) : climate.state === 'heat');
    const color = cssColor(config.color) || HEAT;
    return {
      settings: Object.keys(functions).some((key) => key !== 'boost_heating'), hass, text, language, percent, climate, gone, on, action, actionText, roomText, target, hot, color, boost, windows, schedules, weekly, adapt, battery, pause, problems, get,
      temperature: (value) => temperature(hass, language, value),
      stateText: hass.formatEntityState(climate),
      active: hot || !!(boost && boost.active),
      // A schedule in the heater that nobody has filled in is of no use, and neither is the mode for it.
      modes: (climate.attributes.hvac_modes || []).filter((mode) => mode !== 'auto' || !weekly.length || climate.state === 'auto' || weekly.some((st) => isKnown(st) && st.state)),
      name: typeof config.name === 'string' ? config.name : config.name ? hass.formatEntityName(climate, config.name) : climate.attributes.friendly_name || entity,
      ids: [entity, ...Object.values(functions), timerOf(entity), `script.${SCRIPT}`, ...windows.ids, ...schedules.list.map((s) => s.id)],
    };
  }

  // Only the states of this heater matter, of all that change in a home.
  const isSame = (old, hass, d) => !!old && !!d && !!d.ids && old.entities === hass.entities && old.localize === hass.localize && old.locale === hass.locale
    && old.formatEntityState === hass.formatEntityState && !d.ids.some((id) => old.states[id] !== hass.states[id]);

  // What the tile can say below its name. Anything else, such as an attribute, is left to Home Assistant.
  const STATE_CONTENT = { hvac_action: 'cAction', current_temperature: 'cRoom', temperature: 'cTarget', next_change: 'cNext', valve: 'cValve', last_changed: 'cChanged' };
  const DEFAULT_CONTENT = ['hvac_action', 'current_temperature'];

  // The pop-up always lists the problems, the tile only if they are wanted.
  const problemsOnTile = (d, config) => (config.show_problems === false ? [] : d.problems);

  function stateContent(d, config) {
    const { text, boost } = d;
    const [problem] = problemsOnTile(d, config);
    if (d.gone) return [d.stateText];
    if (problem) return [problem.short || problem.name];
    if (boost && boost.active) return [text.boost, boost.text];
    if (isOn(d.pause)) return [text.paused];
    const valve = numberOf(d.get('pi_heating_demand'));
    const parts = { hvac_action: () => (d.on ? d.actionText : d.stateText), current_temperature: () => d.roomText,
      temperature: () => (d.on && Number.isFinite(d.target) ? d.temperature(d.target) : undefined), next_change: () => d.schedules.next && d.schedules.next.text,
      valve: () => (valve === undefined ? undefined : `${text.valve} ${d.percent(valve)}`) };
    const found = [config.state_content || DEFAULT_CONTENT].flat().map((key) => (parts[key] ? parts[key]() : { content: key })).filter(Boolean);
    return found.length ? found : [d.stateText];
  }

  // ================================================================ heater: controls

  // The times to start a boost, or a button to stop it.
  const timesOf = ({ boost_minutes: minutes }) => {
    const times = [minutes || [60, 120]].flat().map(Number).filter((n) => n > 0).sort((a, b) => a - b).slice(0, 3);
    return times.length ? times : [60, 120];
  };
  class BoostControl {
    constructor(call) {
      this.call = call;
      this.root = el('div', 'control buttons');
    }

    update({ d, config }) {
      // Not that of the row, which is grey while nothing is on.
      this.root.style.setProperty('--color', d.color);
      const { boost, text, language } = d;
      const id = d.climate.entity_id;
      const run = (variables) => this.call('script', 'turn_on', { entity_id: `script.${SCRIPT}`, variables: { heater: id, ...variables } });
      const press = (on) => this.call('switch', on ? 'turn_on' : 'turn_off', { entity_id: boost.button.entity_id });
      // Without the script, only what the heater can do by itself.
      const list = !boost ? [] : boost.active ? [[text.stop, () => (boost.left ? run({ stop: true }) : press(false)), 'mdi:stop']]
        : boost.ready ? timesOf(config).map((minutes) => [formatMinutes(minutes, language), () => run({ minutes })]) : [[formatMinutes(5, language), () => press(true)]];
      const key = JSON.stringify([list, !!(boost && boost.active), id]);
      if (key !== this.key) {
        this.key = key;
        this.root.replaceChildren(...list.map(([label, onclick, icon]) => {
          const button = el('ha-control-button', icon ? 'solid' : '', { label: `${text.boost}: ${label}`, onclick });
          const inside = el('span', 'inside');
          inside.append(...(icon ? [el('ha-icon', '', { icon })] : []), label);
          button.append(inside);
          return button;
        }));
      }
      for (const button of this.root.children) button.disabled = !boost || d.gone || isGone(boost.button);
    }
  }

  // The same as a feature, for this tile and for Home Assistant's own.
  class BoostFeature extends HTMLElement {
    static getStubConfig() { return { type: 'custom:heater-tile-boost' }; }

    setConfig(config) { this._config = config; this.refresh(); }

    set hass(hass) {
      const old = this._hass;
      this._hass = hass;
      if (!isSame(old, hass, this._d)) this.refresh();
    }

    set context(context) { this._entity = context && context.entity_id; this.refresh(); }

    set color(color) { this._color = color; this.refresh(); }

    connectedCallback() { watchers.add(this); }

    disconnectedCallback() { watchers.delete(this); }

    refresh() {
      if (!this._config || !this._hass || !this._entity) return;
      const d = this._d = readHeater(this._hass, { entity: this._entity, color: this._color });
      if (d.error) return;
      if (!this._control) {
        this._control = new BoostControl((domain, service, data) => {
          this.dispatchEvent(new CustomEvent('haptic', { detail: 'light', bubbles: true, composed: true }));
          this._hass.callService(domain, service, data);
        });
        this.attachShadow({ mode: 'open' }).append(el('style', '', { textContent: `${STYLE}
          .control { width: 100%; } .buttons ha-control-button { height: var(--feature-height, 42px); --control-button-border-radius: var(--feature-border-radius, 12px); }
          /* On a tile, the times are as neutral as Home Assistant's own buttons: only a running boost has a color. */
          .buttons ha-control-button:not(.solid) { --control-button-background-color: var(--disabled-color); }
          :not(.solid) > .inside { color: var(--primary-text-color); }` }), this._control.root);
      }
      this._control.update({ d, config: this._config });
    }
  }

  // One of Home Assistant's own features, next to the name of a row.
  class Native {
    constructor(feature) { this.root = el('hui-card-features', 'control native', { position: 'inline', features: [feature] }); }

    update({ hass, id }) {
      this.root.hass = hass;
      if (!this.root.context || this.root.context.entity_id !== id) this.root.context = { entity_id: id };
    }
  }

  const SCHEDULER_CARD = 'scheduler-card';
  const MODE_ICONS = { off: 'mdi:power', heat: 'mdi:fire', auto: 'mdi:thermostat-auto', heat_cool: 'mdi:sun-snowflake-variant', cool: 'mdi:snowflake', dry: 'mdi:water-percent', fan_only: 'mdi:fan' };

  // ================================================================ heater: the pictures in the pop-up

  const minutesOfDay = (hass) => {
    const [hour, minute] = new Date().toLocaleTimeString('en-GB', { timeZone: hass.config.time_zone, hour: '2-digit', minute: '2-digit' }).split(':').map(Number);
    return hour * 60 + minute;
  };

  // The temperatures that the active schedules set today, from midnight to midnight.
  class DayBar {
    constructor() {
      this.root = el('div', 'day');
      this.title = el('h3');
      this.blocks = el('div', 'blocks', { ariaHidden: 'true' });
      this.times = el('div', 'times');
      this.now = el('i');
      const below = el('div', '', { ariaHidden: 'true' });
      below.style.position = 'relative';
      below.append(this.now, this.times);
      this.root.append(this.title, this.blocks, below);
    }

    update({ hass, text, language, color, schedules }) {
      const slots = schedules.list.filter((s) => s.on && isToday(hass, s.st)).flatMap((s) => s.slots).filter((s) => Number.isFinite(s.from)).sort((a, b) => a.from - b.from);
      this.root.hidden = !slots.length;
      if (!slots.length) return;
      this.root.style.setProperty('--color', color);
      this.title.textContent = text.today;
      const DAY_MINUTES = 1440;
      const now = minutesOfDay(hass);
      const degrees = slots.map((s) => s.degrees).filter(Number.isFinite);
      const lowest = Math.min(...degrees);
      const range = Math.max(...degrees) - lowest || 1;
      this.blocks.replaceChildren(...slots.map((slot, i) => {
        const next = i + 1 < slots.length ? slots[i + 1].from : DAY_MINUTES;
        // A slot that ends at midnight ends at 0. One without an end lasts until the next.
        const end = Math.min(next, slot.to || DAY_MINUTES);
        const current = slot.from <= now && now < end;
        const share = ((end - slot.from) / DAY_MINUTES) * 100;
        const known = Number.isFinite(slot.degrees);
        const block = el('span', current ? 'current' : '', { textContent: share < (known ? 8 : 12) ? '' : known ? `${formatNumber(slot.degrees, language)}°` : slot.value });
        block.style.left = `${(slot.from / DAY_MINUTES) * 100}%`;
        block.style.width = `${share}%`;
        // The warmer, the stronger.
        const strength = known ? 12 + (26 * (slot.degrees - lowest)) / range : 0;
        block.style.backgroundColor = current ? (slot.off ? OFF : 'var(--color)') : `color-mix(in srgb, var(--color) ${Math.round(strength)}%, transparent)`;
        return block;
      }));
      this.now.style.left = `${(now / DAY_MINUTES) * 100}%`;
      this.times.replaceChildren(...[0, 6, 12, 18, 24].map((hour) => {
        const node = el('span', '', { textContent: formatHour(hass, language, new Date(Date.UTC(2025, 0, 1, hour)), { timeZone: 'UTC' }) });
        node.style.left = `${(hour / 24) * 100}%`;
        return node;
      }));
    }
  }

  const DAY = 24 * 60 * 60 * 1000;
  const STEPS = 96; // One point of the line for every 15 minutes.
  const WIDTH = 1000; // Stretched to the width of the pop-up.
  const HEIGHT = 104;

  // Room and target temperature of the last 24 hours, with the times of heating. Home Assistant's own graph shows the same,
  // but is made for a whole card.
  class TemperatureGraph {
    constructor() {
      this.root = el('div', 'temperatures');
      this.plot = el('div', 'plot', { tabIndex: 0, role: 'slider', ariaValueMin: '0', ariaValueMax: String(STEPS - 1) });
      this.bubble = new Bubble();
      this.drawing = el('div');
      this.plot.append(this.drawing, this.line = el('div', 'at', { hidden: true }), this.dot = el('div', 'dot', { hidden: true }), this.bubble.root);
      this.times = el('div', 'times');
      this.legend = el('div', 'legend');
      this.title = el('h3');
      this.root.append(this.title, this.plot, this.times, this.legend);
      const follow = (ev) => {
        const { left, width } = this.plot.getBoundingClientRect();
        this._point(Math.floor(((ev.clientX - left) / width) * STEPS));
      };
      this.plot.addEventListener('pointerdown', follow);
      this.plot.addEventListener('pointermove', follow);
      for (const type of ['pointerleave', 'pointercancel', 'blur']) this.plot.addEventListener(type, () => this._point());
      this.plot.addEventListener('keydown', (ev) => {
        const step = { ArrowLeft: -1, ArrowRight: 1, PageDown: -4, PageUp: 4, Home: -STEPS, End: STEPS }[ev.key];
        if (!step) return;
        ev.preventDefault();
        this._point((this.at === undefined ? STEPS - 1 : this.at) + step);
      });
    }

    update(d) {
      this.d = d;
      const { hass, text, color, climate, boost } = d;
      this.root.style.setProperty('--color', color);
      const button = boost && boost.button;
      if (!this.heater) {
        this.heater = [];
        this.boosts = [];
        const now = Date.now();
        const heats = !!button || 'hvac_action' in climate.attributes;
        this.title.textContent = text.day;
        this.plot.ariaLabel = `${text.room}, ${text.target}`;
        this.legend.append(...[['room', text.room], ['target', text.target], heats && ['heating', hass.formatEntityAttributeValue(climate, 'hvac_action', 'heating')]]
          .filter(Boolean).map(([kind, textContent]) => el('span', kind, { textContent })));
        hass.callWS({ type: 'history/history_during_period', start_time: new Date(now - DAY).toISOString(), end_time: new Date(now).toISOString(),
          entity_ids: [climate, button].filter(Boolean).map((st) => st.entity_id), minimal_response: false, no_attributes: false, significant_changes_only: false }).then((found) => {
          const merge = (st, read, newer) => {
            const old = ((st && found[st.entity_id]) || []).map(({ s: state, a: attributes, lu, lc }) => read({ state, attributes: attributes || {} }, (lu || lc) * 1000));
            return [...old, ...newer.filter(({ time }) => !old.length || time > old[old.length - 1].time)];
          };
          this.heater = merge(climate, this._heater, this.heater);
          this.boosts = merge(button, this._boost, this.boosts);
          this.loaded = true;
          this._draw();
        }, () => { this.root.hidden = true; });
      }
      const add = (list, st, read) => {
        const time = Date.parse(st.last_updated);
        if (!list.length || time > list[list.length - 1].time) list.push(read(st, time));
      };
      add(this.heater, climate, this._heater);
      if (button) add(this.boosts, button, this._boost);
      this._draw();
    }

    // What matters of one state. Undefined where there is no value.
    _heater({ state, attributes: { current_temperature: room, temperature: target, hvac_action: action } }, time) {
      const known = (value) => (typeof value === 'number' ? value : undefined);
      return { time, room: known(room), target: state === 'off' ? undefined : known(target), off: state === 'off', heating: ['heating', 'preheating'].includes(action) };
    }

    _boost({ state }, time) { return { time, heating: state === 'on' }; }

    // From when to when each state lasted, as parts of the 24 hours.
    _periods(list) {
      const end = this.start + DAY;
      return list.map((one, i) => ({ ...one, from: Math.max(0, (one.time - this.start) / DAY), to: ((i + 1 < list.length ? list[i + 1].time : end) - this.start) / DAY }))
        .filter(({ from, to }) => to > from);
    }

    _draw() {
      if (!this.loaded) return;
      this.start = Date.now() - DAY;
      this.periods = this._periods(this.heater);
      const { hass, language } = this.d;
      // A target of a few minutes, such as with an open window, may leave the picture instead of flattening everything else.
      const lasted = new Map();
      for (const { target, from, to } of this.periods) lasted.set(target, (lasted.get(target) || 0) + to - from);
      const rooms = this.periods.map(({ room }) => room).filter((value) => value !== undefined);
      this.root.hidden = !rooms.length;
      if (!rooms.length) { this.values = undefined; this._point(); return; }
      const all = [...rooms, ...[...lasted].filter(([target, time]) => target !== undefined && time > 1 / 48).map(([target]) => target)];
      let [lowest, highest] = [Math.min(...all), Math.max(...all)];
      // Without a least height, small changes would look dramatic.
      const missing = 2 - (highest - lowest);
      if (missing > 0) { lowest -= missing / 2; highest += missing / 2; }
      this.height = (value) => HEIGHT - 14 - ((value - lowest) / (highest - lowest)) * (HEIGHT - 22);
      const x = (part) => (part * WIDTH).toFixed(1);

      // The average of each step, so that the steps of a sensor become a calm line.
      const sums = Array.from({ length: STEPS }, () => [0, 0]);
      for (const { from, to, room } of this.periods) {
        if (room === undefined) continue;
        for (let step = Math.floor(from * STEPS); step < Math.min(to * STEPS, STEPS); step += 1) {
          const share = Math.min(to * STEPS, step + 1) - Math.max(from * STEPS, step);
          sums[step][0] += room * share;
          sums[step][1] += share;
        }
      }
      this.values = sums.map(([sum, share]) => (share > 0 ? sum / share : undefined));

      // One part for each time without a gap, from the start of its first step to the end of its last.
      const parts = [];
      this.values.forEach((value, i) => {
        if (value === undefined) return;
        const y = this.height(value);
        if (i === 0 || this.values[i - 1] === undefined) parts.push([[(i / STEPS) * WIDTH, y]]);
        const part = parts[parts.length - 1];
        part.push([((i + 0.5) / STEPS) * WIDTH, y]);
        if (i + 1 === STEPS || this.values[i + 1] === undefined) part.push([((i + 1) / STEPS) * WIDTH, y]);
      });
      const at = ([a, b]) => `${a.toFixed(1)},${b.toFixed(1)}`;
      // Rounded between the points, without going beyond them.
      const lines = parts.map((points) => {
        const middle = points.slice(1, -1).map((point, i) => `Q${at(point)} ${at([(point[0] + points[i + 2][0]) / 2, (point[1] + points[i + 2][1]) / 2])}`);
        return `M${at(points[0])} ${middle.join(' ')} L${at(points[points.length - 1])}`;
      });
      const areas = lines.map((line, i) => `${line} V${HEIGHT} H${parts[i][0][0].toFixed(1)} Z`);

      let target = '';
      let last;
      for (const period of this.periods) {
        if (period.target !== undefined) {
          const y = this.height(period.target).toFixed(1);
          target += `${last === undefined ? `M${x(period.from)},${y}` : `V${y}`} H${x(period.to)} `;
        }
        last = period.target;
      }

      // The heater does not always report a boost as heating.
      const heating = [...this.periods, ...this._periods(this.boosts)].filter((one) => one.heating);
      // Wide enough to be seen.
      const bands = heating.map(({ from, to }) => `<rect x="${x(from)}" y="0" width="${Math.max(10, (to - from) * WIDTH).toFixed(1)}" height="${HEIGHT}"/>`);
      const marks = [...new Set([Math.ceil(lowest), Math.floor(highest)])];
      this.drawing.innerHTML = `<svg viewBox="0 0 ${WIDTH} ${HEIGHT}" preserveAspectRatio="none" aria-hidden="true">
        <clipPath id="heating">${bands.join('')}</clipPath>
        ${marks.map((value) => `<line x1="0" x2="${WIDTH}" y1="${this.height(value)}" y2="${this.height(value)}"/>`).join('')}
        ${bands.length ? `<path class="heating" clip-path="url(#heating)" d="${areas.join(' ')}"/>` : ''}
        <path class="target" d="${target}"/><path class="room" d="${lines.join(' ')}"/></svg>`;
      this.drawing.append(...marks.map((value) => {
        const node = el('span', 'degrees', { textContent: `${formatNumber(value, language)}°` });
        node.style.top = `${this.height(value)}px`;
        return node;
      }));

      // Every six hours of the clock.
      const labels = [];
      const hour = new Date(this.start + DAY);
      hour.setMinutes(0, 0, 0);
      for (let time = hour.getTime(); time > this.start; time -= DAY / 24) {
        const date = new Date(time);
        const part = (time - this.start) / DAY;
        if (Number(date.toLocaleTimeString('en-GB', { timeZone: hass.config.time_zone, hour: '2-digit' }).slice(0, 2)) % 6 || part < 0.06 || part > 0.97) continue;
        const node = el('span', 'free', { textContent: formatHour(hass, language, date) });
        node.style.left = `${part * 100}%`;
        labels.push(node);
      }
      this.times.replaceChildren(...labels);
      if (this.at !== undefined) this._point(this.at);
    }

    // Shows one moment, or nothing.
    _point(step) {
      this.at = step === undefined || !this.values ? undefined : clamp(step, 0, STEPS - 1);
      const value = this.at === undefined ? undefined : this.values[this.at];
      this.line.hidden = this.dot.hidden = value === undefined;
      if (value === undefined) { this.bubble.hide(); return; }
      const { hass, text, language, temperature: degrees } = this.d;
      const part = (this.at + 0.5) / STEPS;
      const { target, off } = this.periods.find(({ from, to }) => from <= part && part < to) || {};
      const { left, top, width } = this.plot.getBoundingClientRect();
      this.line.style.left = this.dot.style.left = `${part * 100}%`;
      this.dot.style.top = `${this.height(value)}px`;
      this.plot.ariaValueNow = String(this.at);
      this.plot.ariaValueText = [formatTime(hass, language, new Date(this.start + part * DAY)), degrees(Math.round(value * 10) / 10),
        off ? text.off : target !== undefined && `${text.target} ${degrees(target)}`].filter(Boolean).join(' · ');
      this.bubble.show(left + part * width, top, this.plot.ariaValueText);
    }
  }

  // ================================================================ heater: the pop-up

  class HeaterDialog extends PagesDialog {
    connectedCallback() {
      super.connectedCallback();
      // The pictures move on with the time.
      this._clock = setInterval(() => this._update(this._d), 60000);
    }

    disconnectedCallback() {
      clearInterval(this._clock);
      super.disconnectedCallback();
    }

    _start() {
      const { settings, schedule } = this._d.text;
      const pages = { settings: this._d.settings && [this._settingsPage, settings], schedule: this._d.schedules.list.length && [this._schedulePage, schedule] };
      const [open, title] = pages[this.params.page] || [this._mainPage];
      this._openPage(open.call(this, this._d), () => title || this._d.name);
    }

    _mainPage(d) {
      const { text } = d;
      const id = d.climate.entity_id;
      const has = (flag) => ((d.climate.attributes.supported_features || 0) & flag) !== 0;
      // One row for each problem that can come up while the pop-up is open.
      const problems = Array.from({ length: 4 }, (_, i) => this._row({ onInfo: { tap: () => this._openDetails(this._d.problems[i].st.entity_id) } },
        (now) => { const p = now.problems[i]; return p ? { name: p.name, state: p.state, icon: p.icon, color: problemColor(p) } : { name: '', hidden: true }; }));
      const list = [...problems];
      list.push(this._row({ control: has(1) ? new Native({ type: 'target-temperature' }) : undefined, onInfo: { tap: () => this._openDetails(id) } }, (now) => ({
        name: text.target, icon: now.on || now.gone ? 'mdi:radiator' : 'mdi:radiator-off', color: now.active ? now.color : OFF,
        state: now.gone ? now.stateText : [isOn(now.pause) ? text.paused : now.on ? now.actionText : now.stateText, now.roomText], control: { id } })));
      if (d.modes.length > 1) {
        const choose = (mode) => this._call('climate', 'set_hvac_mode', { entity_id: id, hvac_mode: mode });
        const many = d.modes.length > 4;
        list.push(this._row({ control: many ? new Menu(choose) : new Choice(choose), onInfo: { tap: () => this._openDetails(id) } }, (now) => ({
          name: text.mode, icon: MODE_ICONS[now.climate.state] || 'mdi:thermostat', color: now.on ? now.color : OFF,
          control: { value: now.climate.state, gone: now.gone, short: now.modes.length > 2,
            options: now.modes.map((value) => ({ value, label: now.hass.formatEntityState(now.climate, value), icon: MODE_ICONS[value] })) } })));
      }
      if (d.boost) {
        list.push(this._row({ control: new BoostControl((...args) => this._call(...args)), onInfo: { tap: () => this._openDetails(d.boost.button.entity_id) } }, (now) => ({
          name: text.boost, icon: 'mdi:heat-wave', color: now.boost && now.boost.active ? now.color : OFF, state: now.boost && now.boost.text, control: { d: now, config: this.params.config } })));
      }
      list.push({ root: el('hr') });
      if (d.schedules.list.length) {
        list.push(this._link(text.schedule, (now) => this._schedulePage(now), (now) => ({ name: text.schedule, icon: 'mdi:calendar-clock',
          color: now.schedules.next ? now.color : OFF, state: now.schedules.next ? now.schedules.next.text : text.off })));
      }
      list.push(this._row({ arrow: true, onInfo: { tap: () => this._openEntity('ha-more-info-history-and-logbook', id) } }, () => ({ name: text.history, icon: 'mdi:chart-line' })));
      if (d.settings) list.push(this._link(text.settings, (now) => this._settingsPage(now), (now) => ({ name: text.settings, icon: 'mdi:cog', color: 'var(--secondary-text-color)',
        state: numberOf(now.battery) === undefined ? undefined : `${text.battery} ${now.percent(numberOf(now.battery))}` })));
      // Only to look at, so they are apart from the rows that open something.
      const { schedule_bar: bar, temperature_graph: graph } = this.params.config;
      const pictures = [bar !== false && new DayBar(), graph !== false && new TemperatureGraph()].filter(Boolean);
      const root = el('div', 'pictures');
      root.append(el('hr'), ...pictures.map((picture) => picture.root));
      list.push({ root, update: (now) => pictures.forEach((picture) => picture.update(now)) });
      return { rows: list };
    }

    _schedulePage(d) {
      const { text } = d;
      const list = [];
      const find = (now, id) => now.schedules.list.find((s) => s.id === id);
      for (const { id, name } of d.schedules.list) {
        list.push(this._line(id, new Switch((on) => this._call('switch', on ? 'turn_on' : 'turn_off', { entity_id: id }), 'mdi:calendar-check', 'mdi:calendar-remove'), (now) => {
          const s = find(now, id);
          return s ? { name, state: s.change ? s.change.text : text.off, control: { value: s.on, gone: isGone(s.st) } } : { name, hidden: true, control: { gone: true } };
        }));
      }
      // Only the Scheduler card can edit a schedule, so without it there is nothing to open.
      if (customElements.get(SCHEDULER_CARD)) list.push(this._link(text.editSchedules, (now) => this._editSchedulesPage(now), () => ({ name: text.editSchedules }), undefined, true));
      for (const { id, name } of d.schedules.list) {
        const table = el('div', 'slots');
        list.push(this._title(name), { root: table, update: (now) => {
          const s = find(now, id);
          table.style.setProperty('--color', now.color);
          table.classList.toggle('off', !s || !s.on);
          table.replaceChildren(...(s ? s.slots : []).map(({ time, value }, i) => {
            const line = el('div', i === s.current ? 'slot current' : 'slot');
            line.append(el('span', '', { textContent: time }), el('b', '', { textContent: i === s.current ? text.now : '' }), el('span', '', { textContent: value }));
            return line;
          }));
        } });
      }
      return { lines: true, rows: list };
    }

    // The Scheduler card itself, with only the schedules of this heater. A tap on one opens its editor. There is no way to
    // open the editor directly.
    _editSchedulesPage(d) {
      const root = el('div', 'scheduler');
      // A schedule can belong to several devices, and the card only shows it if all of them are listed.
      const include = [...new Set([d.climate.entity_id, ...d.schedules.list.flatMap((s) => s.st.attributes.entities)])];
      let card;
      window.loadCardHelpers().then((helpers) => {
        card = helpers.createCardElement({ type: `custom:${SCHEDULER_CARD}`, include, title: false, discover_existing: false, show_header_toggle: false });
        card.hass = this._d.hass;
        root.append(card);
      });
      return { rows: [{ root, update: ({ hass }) => { if (card) card.hass = hass; } }] };
    }

    _settingsPage(d) {
      const { text } = d;
      const list = [];
      const section = (title, rows) => { const found = rows.filter(Boolean); if (found.length) list.push(this._title(title), ...found); };
      const onOff = (key, on, off, name, hint) => d.get(key) && this._switchLine(key, on, off, name, hint);
      const number = (key, name, step) => d.get(key) && this._numberLine(key, name, step);
      const option = (key) => (value_) => this._call('select', 'select_option', { entity_id: d.get(key).entity_id, option: value_ });
      const UPSIDE_DOWN = 'rotated_by_180_degrees';

      section(text.controls, [
        onOff('child_lock', 'mdi:lock', 'mdi:lock-open-variant', text.childLock),
        // The heater does not notice open windows by itself: this switch is how it is told about one.
        onOff('window_detection', 'mdi:window-open-variant', 'mdi:window-closed-variant', text.windowMode, text.windowModeHint),
        number('local_temperature_calibration', text.offset, 0.5),
      ]);
      section(text.display, [
        d.get('displayed_temperature') && this._line(d.get('displayed_temperature').entity_id, new Choice(option('displayed_temperature')), (now) => ({ name: text.shows,
          control: { value: now.get('displayed_temperature').state, gone: isGone(now.get('displayed_temperature')), options: [{ value: 'measured_temperature', label: text.room }, { value: 'set_temperature', label: text.target }] } })),
        number('display_brightness', text.brightness, 10),
        number('display_switch_on_duration', text.displayOff, 5),
        d.get('display_orientation') && this._line(d.get('display_orientation').entity_id,
          new Switch((on) => option('display_orientation')(on ? UPSIDE_DOWN : 'standard_arrangement'), 'mdi:rotate-3d-variant', 'mdi:format-vertical-align-top'),
          (now) => ({ name: text.rotate, control: { value: now.get('display_orientation').state === UPSIDE_DOWN, gone: isGone(now.get('display_orientation')) } })),
      ]);
      // Only to look at, so on pages of their own.
      const more = [
        d.weekly.length && this._link(text.weekly, (now) => this._weeklyPage(now), () => ({ name: text.weekly }), undefined, true),
        this._deviceRows(d).length && this._link(text.device, (now) => ({ lines: true, rows: this._deviceRows(now) }), (now) => ({ name: text.device,
          state: numberOf(now.battery) === undefined ? undefined : `${text.battery} ${now.percent(numberOf(now.battery))}` }), undefined, true),
      ].filter(Boolean);
      if (more.length) list.push(...(list.length ? [{ root: el('hr') }] : []), ...more);
      return { lines: true, rows: list };
    }

    _deviceRows(d) {
      const { text } = d;
      const value = (key, name, read) => d.get(key) && this._line(d.get(key).entity_id, undefined, (now) => ({ name, value: isKnown(now.get(key)) && read ? read(now.get(key), now) : now.hass.formatEntityState(now.get(key)) }));
      return [
        value('battery', text.battery, (st, now) => now.percent(Number(st.state))),
        value('pi_heating_demand', text.valve, (st, now) => now.percent(Number(st.state))),
        // 0 means that none has ever sent a temperature.
        value('remote_temperature', text.sensor, (st, now) => (Number(st.state) ? now.temperature(Number(st.state)) : '–')),
        value('setpoint_change_source', text.changed, (st) => text.sources[st.state] || st.state),
        d.adapt && this._calibrationLine(),
        value('automatic_valve_adapt', text.requested),
        value('update', text.firmware, (st) => (isOn(st) ? text.update : text.upToDate)),
        value('error_state', text.fault, (st) => (st.state === 'ok' ? '–' : st.state)),
      ].filter(Boolean);
    }

    // The heater only accepts a calibration when it asks for one, or after one that failed.
    _calibrationLine() {
      const { text } = this._d;
      const button = this._d.get('valve_adapt_process');
      const node = el('ha-control-button', '', { label: text.calibrate, onclick: () => this.params.tile.act({
        action: 'perform-action', perform_action: 'button.press', target: { entity_id: button.entity_id }, confirmation: { text: text.calibrateAsk } }) });
      node.append(el('span', 'inside', { textContent: text.calibrate }));
      const root = el('div', 'control buttons');
      root.append(node);
      return this._line(this._d.adapt.entity_id, button && { root, update: ({ gone }) => { node.disabled = gone; root.classList.toggle('disabled', gone); } }, (now) => ({
        name: text.calibration, state: text.adapt[now.adapt.state] || now.hass.formatEntityState(now.adapt), control: { gone: !['ready_to_calibrate', 'error'].includes(now.adapt.state) } }));
    }

    // A tap opens Home Assistant's own field for the text.
    _weeklyPage(d) {
      const { text } = d;
      const list = [el('p', 'hint', { textContent: text.weeklyHint })].map((root) => ({ root }));
      DAYS.forEach((day, i) => {
        const key = `weekly_schedule_${day}`;
        if (!d.get(key)) return;
        // The 6th of January 2025 was a Monday.
        const name = new Date(2025, 0, 6 + i).toLocaleDateString(d.language, { weekday: 'long' });
        list.push(this._line(d.get(key).entity_id, undefined, (now) => { const st = now.get(key); return { name, state: isKnown(st) && st.state ? st.state.replaceAll('/', ' → ').replaceAll(/ (?=\d+:)/g, ' · ') : '–' }; }));
      });
      return { lines: true, rows: list };
    }

    _switchLine(key, iconOn, iconOff, name, hint) {
      const id = this._d.get(key).entity_id;
      return this._line(id, new Switch((on) => this._call('switch', on ? 'turn_on' : 'turn_off', { entity_id: id }), iconOn, iconOff),
        (d) => ({ name, state: hint, control: { value: isOn(d.get(key)), gone: isGone(d.get(key)) } }));
    }

    // Coarser steps than the heater allows, to get there with a few taps. The details have the fine ones.
    _numberLine(key, name, step) {
      const id = this._d.get(key).entity_id;
      return this._line(id, new Stepper((value) => this._call('number', 'set_value', { entity_id: id, value })), (d) => {
        const st = d.get(key);
        const { min, max, step: own, unit_of_measurement: unit } = st.attributes;
        return { name, control: { value: numberOf(st), min, max, step: Math.max(step, own || 0), digits: own < 1 ? 1 : 0, unit, gone: isGone(st) } };
      });
    }
  }

  // ================================================================ heater: the tile

  const POSITIONS = ['bottom', 'inline'];
  const BOOST_FEATURE = 'custom:heater-tile-boost';
  // Those of Home Assistant that fit a heater. Our own comes first.
  const FEATURES = ['target-temperature', 'climate-hvac-modes', 'climate-preset-modes', 'trend-graph'];
  const featuresOf = ({ features, features_position }) => (features ? { features, position: features_position || 'bottom' }
    : { features: [{ type: 'target-temperature' }], position: features_position || 'inline' });

  class HeaterTile extends HTMLElement {
    connectedCallback() {
      watchers.add(this);
      // For the minutes that are left.
      this._clock = setInterval(() => { if (this.data && this.data.boost && this.data.boost.left) this.refresh(); }, 10000);
    }

    disconnectedCallback() {
      watchers.delete(this);
      clearInterval(this._clock);
    }

    static getConfigElement() { return el('heater-tile-editor'); }

    static getStubConfig(hass) {
      const found = Object.values(hass.states).filter((st) => st.entity_id.startsWith('climate.') && (st.attributes.hvac_modes || []).includes('heat'));
      return { entity: found.length ? found[0].entity_id : '' };
    }

    setConfig(config) {
      if (!config || typeof config.entity !== 'string' || !config.entity.startsWith('climate.')) throw new Error('Set entity to a heater, for example climate.bedroom');
      const { features, features_position: position } = config;
      if (features && !Array.isArray(features)) throw new Error('Set features to a list');
      if (position && !POSITIONS.includes(position)) throw new Error(`Set features_position to ${POSITIONS.join(' or ')}`);
      this._config = config;
      this._row = undefined;
      this.refresh();
    }

    set hass(hass) {
      const old = this._hass;
      this._hass = hass;
      for (const node of this._features || []) node.hass = hass;
      if (!isSame(old, hass, this.data)) this.refresh();
    }

    get hass() { return this._hass; }

    // Set by the dashboard: "grid" in a section, where a card has a fixed number of rows.
    set layout(layout) {
      if (layout === this._place) return;
      this._place = layout;
      this._row = undefined;
      this.refresh();
    }

    get layout() { return this._place; }

    // As on Home Assistant's own tile: inline puts the first feature next to the name and the others below, in two columns.
    get _layout() {
      const { features, position } = featuresOf(this._config || {});
      if (position !== 'inline') return { inline: [], below: features, columns: 1 };
      const below = features.slice(1);
      return { inline: features.slice(0, 1), below, columns: clamp(below.length, 1, 2) };
    }

    getCardSize() { return 1 + Math.ceil(this._layout.below.length / this._layout.columns); }

    getGridOptions() {
      const size = this.getCardSize();
      return { columns: this._layout.inline.length ? 12 : 6, rows: size, min_columns: 6, min_rows: size };
    }

    call(domain, service, data) {
      this.dispatchEvent(new CustomEvent('haptic', { detail: 'light', bubbles: true, composed: true }));
      this._hass.callService(domain, service, data);
    }

    // Home Assistant runs the action and asks first, if the action says so.
    act(action) {
      this.dispatchEvent(new CustomEvent('hass-action', { detail: { config: { entity: this._config.entity, tap_action: action }, action: 'tap' }, bubbles: true, composed: true }));
    }

    refresh() {
      if (!this._config || !this._hass) return;
      const d = this.data = readHeater(this._hass, this._config);
      loadControls(this._config.entity, ['target-temperature', 'climate-hvac-modes', 'toggle', 'select-options', 'numeric-input', 'trend-graph']);
      if (!this.shadowRoot) this.attachShadow({ mode: 'open' });
      if (d.error) {
        const card = el('ha-card');
        card.append(el('div', 'error', { textContent: d.error }));
        this._row = undefined;
        this.shadowRoot.replaceChildren(el('style', '', { textContent: STYLE }), card);
        return;
      }
      if (!this._row) this._build();
      const boosting = !!(d.boost && d.boost.active);
      const color = d.active ? d.color : OFF;
      this._row.update({
        hass: this._hass, entity: d.climate, name: d.name, color,
        icon: this._config.icon || (boosting ? 'mdi:heat-wave' : d.on || d.gone ? 'mdi:radiator' : 'mdi:radiator-off'),
        state: this._config.hide_state ? undefined : stateContent(d, this._config),
        problems: problemsOnTile(d, this._config),
      });
      // For the frame of the card and the features below the row.
      this._card.style.setProperty('--color', color);
      // While it boosts, the target has no effect, so a button to stop takes its place.
      // Home Assistant keeps the element of a feature once it is there, so the whole list is replaced.
      if (this._swaps && this._boosting !== boosting) {
        const old = this._inline;
        this._inline = this._featureList(boosting ? [{ type: BOOST_FEATURE }] : this._layout.inline, 'inline');
        this._features.splice(this._features.indexOf(old), 1);
        old.replaceWith(this._inline);
      }
      this._boosting = boosting;
      if (this.onData) this.onData(d);
    }

    _build() {
      // Home Assistant runs the actions. Undefined if there is nothing to do.
      const run = (prefix, action, ours) => {
        const config = this._config[`${prefix}${action}_action`];
        if (!config) return ours;
        if (config.action === 'none') return undefined;
        const detail = { config: { entity: this._config.entity, [`${action}_action`]: config }, action };
        return () => this.dispatchEvent(new CustomEvent('hass-action', { detail, bubbles: true, composed: true }));
      };
      // Unlike a light, a heater is not switched by its icon: nobody would notice a wrong tap before the room is cold.
      const presses = (prefix) => ({ tap: run(prefix, 'tap', () => this.open()), hold: run(prefix, 'hold'), double_tap: run(prefix, 'double_tap') });
      this._row = new Row({ onInfo: presses(''), onIcon: presses('icon_') });
      const card = this._card = el('ha-card');
      card.append(this._row.root);
      const { inline, below, columns } = this._layout;
      card.classList.toggle('two-lines', inline.length > 0 && below.length > 0);
      card.classList.toggle('fixed', this._place === 'grid' && (this._config.grid_options || {}).rows !== 'auto');
      this._features = [];
      this._boosting = false;
      this._inline = inline.length ? this._featureList(inline, 'inline') : undefined;
      this._swaps = inline.length > 0 && inline[0].type === 'target-temperature' && !below.some((f) => f.type === BOOST_FEATURE);
      if (this._inline) this._row.root.append(this._inline);
      if (below.length) card.append(this._featureList(below, 'bottom', columns));
      this.shadowRoot.replaceChildren(el('style', '', { textContent: STYLE }), card);
    }

    // Home Assistant's own list of features, as in its tile.
    _featureList(features, position, columns = 1) {
      const own = features.map((f) => (f.type === BOOST_FEATURE && this._config.boost_minutes ? { boost_minutes: this._config.boost_minutes, ...f } : f));
      const list = el('hui-card-features', 'features', { hass: this._hass, context: { entity_id: this._config.entity }, color: this._config.color, position, columns, features: own });
      this._features.push(list);
      return list;
    }

    open(page) {
      this.dispatchEvent(new CustomEvent('show-dialog', {
        detail: { dialogTag: 'heater-tile-dialog', dialogImport: () => customElements.whenDefined('heater-tile-dialog'), dialogParams: { tile: this, config: this._config, page } },
        bubbles: true,
        composed: true,
      }));
    }
  }

  // ================================================================ heater: the editor

  function configForm(text) {
    // Folded sections, with the names and icons of Home Assistant's own tile. "flatten" keeps the options on one level.
    const section = (name, icon, schema) => ({ type: 'expandable', name, icon, flatten: true, schema });
    const label = (name) => ({ entity: text.entity, windows: text.windows, window_section: text.windows, popup_section: text.popup, schedule_bar: text.showBar, temperature_graph: text.showGraph, boost_minutes: text.times, state_content: text.stateContent, hide_state: text.hideState, show_problems: text.showProblems })[name];
    return {
      first: [
        { name: 'entity', required: true, selector: { entity: { filter: { domain: 'climate' } } } },
        section('content', 'mdi:text-short', [
          { name: 'name', selector: { entity_name: {} }, context: { entity: 'entity' } },
          { name: 'icon', selector: { icon: {} }, context: { icon_entity: 'entity' } },
          { name: 'color', selector: { ui_color: { default_color: 'state', include_state: true } } },
          { name: 'hide_state', selector: { boolean: {} } },
          // Home Assistant's own list of state contents has no room for those of the card.
          { name: 'state_content', visible: { field: 'hide_state', operator: 'not_eq', value: true },
            selector: { select: { multiple: true, reorder: true, mode: 'dropdown', options: Object.entries(STATE_CONTENT).map(([value, key]) => ({ value, label: text[key] })) } } },
          { name: 'show_problems', selector: { boolean: {} } },
        ]),
        section('popup_section', 'mdi:card-text-outline', [
          { name: 'schedule_bar', selector: { boolean: {} } },
          { name: 'temperature_graph', selector: { boolean: {} } },
        ]),
        section('window_section', 'mdi:window-open-variant', [
          { name: 'windows', selector: { entity: { multiple: true, filter: { domain: 'binary_sensor', device_class: ['window', 'door', 'opening'] } } } },
        ]),
      ],
      boost: [{ name: 'boost_minutes', selector: { select: { multiple: true, options: [15, 30, 60, 90, 120, 180].map((n) => ({ value: String(n), label: formatMinutes(n, document.documentElement.lang || 'en') })) } } }],
      last: [
        section('interactions', 'mdi:gesture-tap', [
          { name: 'tap_action', selector: { ui_action: {} } },
          { name: 'icon_tap_action', selector: { ui_action: {} } },
          { name: '', type: 'optional_actions', flatten: true, schema: ['hold_action', 'icon_hold_action', 'double_tap_action', 'icon_double_tap_action']
            .map((name) => ({ name, selector: { ui_action: { default_action: 'none' } } })) },
        ]),
      ],
      // Undefined keeps Home Assistant's own, translated label.
      computeLabel: (field) => label(field.name),
      computeHelper: (field) => ({ state_content: text.content, show_problems: text.problemsHint, windows: text.windowsHint, schedule_bar: text.barHint, tap_action: text.tap, icon_tap_action: text.tap })[field.name],
    };
  }

  class HeaterTileEditor extends TileEditor {
    _sections() {
      const text = editorText();
      const { first, boost, last, computeLabel, computeHelper } = configForm(text);
      this._labels = { computeLabel, computeHelper };
      // Empty lists are the default, and so are the switches that are on.
      const clean = (config) => { const result = { ...config }; for (const key of ['windows', 'boost_minutes']) if (result[key] && !result[key].length) delete result[key]; for (const key of ['show_problems', 'schedule_bar', 'temperature_graph']) if (result[key]) delete result[key]; return result; };
      this._forms = [this._form(first, (value) => this._change(clean(value)))];
      this._times = this._form(boost, ({ boost_minutes: minutes }) => this._change(clean({ ...this._config, boost_minutes: [...minutes].map(Number).sort((a, b) => a - b) })));
      this._setup = el('div', 'setup');
      const content = el('div', 'content');
      content.append(this._setup, this._times);
      const panel = el('ha-expansion-panel', '', { outlined: true, header: text.boost });
      panel.append(el('ha-icon', '', { slot: 'leading-icon', icon: 'mdi:heat-wave' }), content);
      this._forms.push(this._form(last));
      return [this._forms[0], panel, this._forms[1]];
    }

    _fill() {
      this._forms[0].data = { show_problems: true, schedule_bar: true, temperature_graph: true, ...this._config };
      this._times.hass = this._hass;
      this._times.data = { boost_minutes: timesOf(this._config).map(String) };
      this._showSetup();
    }

    connectedCallback() { watchers.add(this); }

    disconnectedCallback() { watchers.delete(this); }

    refresh() { this._update(); }

    _showSetup() {
      const hass = this._hass;
      const d = this._config.entity && hass.states[this._config.entity] && readHeater(hass, this._config);
      const boost = d && d.boost;
      const admin = !!hass.user && hass.user.is_admin;
      const ready = !!boost && boost.ready;
      this._times.hidden = !ready;
      if (ready && admin && this._version === undefined) {
        this._version = 0;
        boostSetup.version(hass).then((version) => { this._version = version; this._showSetup(); }, () => {});
      }
      const old = ready && this._version > 0 && this._version < SCRIPT_VERSION;
      const key = JSON.stringify([this._config.entity, !!boost, admin, ready, old, this._busy, this._asked, this._error]);
      if (key === this._setupKey) return;
      this._setupKey = key;
      const text = editorText();
      const line = (textContent, cls = '') => el('p', cls, { textContent });
      const button = (label, onclick, more = {}) => el('ha-button', '', { textContent: label, disabled: !!this._busy, onclick, ...more });
      // The dialog only offers to save if the settings of the card changed, so the times become part of them.
      const { entity } = this._config;
      const store = (minutes) => {
        if (this._config.entity !== entity) return;
        const { boost_minutes: old, ...config } = this._config;
        this._change(minutes ? { ...config, boost_minutes: minutes } : config);
      };
      const work = (job) => async () => {
        this._busy = true; this._error = undefined; this._asked = false; this._showSetup();
        try { await job(); } catch (err) { this._error = put(text.failed, (err && err.body && err.body.message) || (err && err.message) || String(err)); }
        this._busy = false; this._version = undefined; this._showSetup();
      };
      const create = work(() => boostSetup.create(hass, entity).then(() => store(timesOf(this._config))));
      const nodes = [];
      if (!boost) nodes.push(line(text.noBoost));
      else if (!ready) {
        nodes.push(line(text.why));
        if (admin) {
          const list = el('ul');
          list.append(...[[text.aTimer, !boost.timer], [text.aScript, !hass.states[`script.${SCRIPT}`]]].filter(([, needed]) => needed).map(([textContent]) => el('li', '', { textContent })));
          nodes.push(line(text.creates), list, button(text.setUp, create));
        } else nodes.push(line(text.admin));
      } else {
        nodes.push(line(old ? text.newer : text.ready));
        if (admin && old) nodes.push(button(text.renew, create));
        if (admin) nodes.push(button(this._asked ? text.sure : text.remove, this._asked ? work(() => boostSetup.remove(hass, entity).then(() => store())) : () => { this._asked = true; this._showSetup(); }, { appearance: 'plain', variant: this._asked ? 'danger' : 'brand' }));
      }
      if (boost) {
        const at = nodes.findIndex((node) => node.localName === 'ha-button');
        const help = el('a', '', { href: BOOST_HELP, target: '_blank', rel: 'noopener noreferrer', textContent: text.howBoost });
        nodes.splice(at < 0 ? nodes.length : at, 0, help);
      }
      if (this._error) nodes.push(line(this._error, 'error'));
      this._setup.replaceChildren(...nodes);
    }
  }

  // ================================================================ registration

  if (customElements.get('heater-tile')) return;
  customElements.define('heater-tile-boost', BoostFeature);
  customElements.define('heater-tile-editor', HeaterTileEditor);
  customElements.define('heater-tile-dialog', HeaterDialog);
  customElements.define('heater-tile', HeaterTile);
  const isHeater = (hass, entity) => !!entity && entity.startsWith('climate.') && !!hass.states[entity] && (hass.states[entity].attributes.hvac_modes || []).includes('heat');
  window.customCardFeatures = window.customCardFeatures || [];
  window.customCardFeatures.unshift({
    type: 'heater-tile-boost',
    get name() { return editorText().boost; },
    isSupported: (hass, { entity_id }) => isHeater(hass, entity_id) && !!functionsOf(hass, entity_id).boost_heating,
  });
  // Lets any other card or badge on the same page open the pop-up, or one of its pages, with Home Assistant's action for
  // custom cards: { action: fire-dom-event, heater_tile: { entity: climate.bedroom, page: schedule } }.
  window.addEventListener('ll-custom', ({ detail }) => {
    const { entity, page } = (detail && detail.heater_tile) || {};
    const tile = entity && [...watchers].find((one) => one instanceof HeaterTile && one.data && !one.data.error && one.data.climate.entity_id === entity);
    if (tile) tile.open(page);
  });
  window.customCards = window.customCards || [];
  window.customCards.push({
    type: 'heater-tile',
    name: 'Heater Tile',
    description: 'A radiator thermostat in one row: target temperature, boost and problems, and a pop-up with everything else.',
    preview: true,
    documentationURL: README,
    getEntitySuggestion: (hass, entity) => (isHeater(hass, entity) ? { config: { type: 'custom:heater-tile', entity } } : null),
  });
  console.info(`%c HEATER-TILE %c ${VERSION} `, 'color:#fff;background:#e65100', 'color:#e65100');
})();
