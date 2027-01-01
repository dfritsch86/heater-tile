/*!
 * Heater Tile for Home Assistant
 * A radiator thermostat in one row, in the look of Home Assistant's own tiles, with a pop-up for everything else.
 * Made for the Bosch Radiator thermostat II (BTH-RA) with Zigbee2MQTT; others show what they have.
 * No dependencies, no build step. MIT license.
 */
(() => {
  'use strict';

  const VERSION = '0.15.0';

  const README = 'https://github.com/dfritsch86/heater-tile';

  // ================================================================ helpers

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

  // Home Assistant lets people choose number punctuation independently of the language.
  function decimal(value, locale, options) {
    const { number_format: style, language } = locale;
    const languages = { comma_decimal: 'en-US', decimal_comma: 'de', space_comma: 'fr', quote_decimal: 'de-CH', none: 'en-US' };
    return formatNumber(value, style === 'system' ? undefined : languages[style] || language,
      style === 'none' ? { ...options, useGrouping: false } : options);
  }

  function clockTime(hass, date, options = {}) {
    const { language, time_format: style, time_zone: zone } = hass.locale;
    const twelve = style === '12' || (style !== '24' &&
      new Intl.DateTimeFormat(style === 'system' ? undefined : language, { hour: 'numeric' }).resolvedOptions().hour12);
    return new Intl.DateTimeFormat(language, { hour: 'numeric', minute: '2-digit', hourCycle: twelve ? 'h12' : 'h23',
      timeZone: zone === 'server' ? hass.config.time_zone : undefined, ...options }).format(date);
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

  // Only the states of this device matter, of all that change in a home.
  const isSame = (old, hass, d) => !!old && !!d?.ids
    && old.devices === hass.devices && old.config === hass.config && old.entities === hass.entities
    && old.localize === hass.localize && old.locale === hass.locale
    && old.formatEntityName === hass.formatEntityName && old.formatEntityState === hass.formatEntityState && !d.ids.some((id) => old.states[id] !== hass.states[id]);

  // The chosen name: a text, or what Home Assistant's name setting made of it.
  const nameFor = (hass, st, { name }) => (typeof name === 'string' ? name : name ? hass.formatEntityName(st, name) : st.attributes.friendly_name || st.entity_id);

  // ================================================================ words every card needs

  // Only those Home Assistant has no translation for. A card adds its own in TEXT, which wins if a word is in both.
  const WORDS = {
    en: { deepLink: 'Deep link', deepLinkHint: 'Enter the part after # in the view URL. Leave empty to disable.',
      mode: 'Mode', settings: 'Settings', off: 'Off', left: '{n} left', device: 'Device', firmware: 'Firmware', upToDate: 'Up to date', update: 'Update available',
      showProblems: 'Show errors and warnings', problemsHint: 'Badge on the icon, and the message instead of the state. The pop-up always shows them.',
      stateContent: 'State content', hideState: 'Hide state', cChanged: 'Last changed', tap: 'Default: opens the pop-up' },
    de: { deepLink: 'Direktlink', deepLinkHint: 'Gib den Teil nach # in der URL der Ansicht ein. Zum Deaktivieren leer lassen.',
      mode: 'Modus', settings: 'Einstellungen', off: 'Aus', left: 'noch {n}', device: 'Gerät', firmware: 'Firmware', upToDate: 'Aktuell', update: 'Update verfügbar',
      showProblems: 'Fehler und Warnungen anzeigen', problemsHint: 'Badge am Symbol und die Meldung anstelle des Status. Das Pop-up zeigt sie immer.',
      stateContent: 'Statusinhalt', hideState: 'Status ausblenden', cChanged: 'Zuletzt geändert', tap: 'Standard: öffnet das Pop-up' },
    es: { deepLink: 'Enlace directo', deepLinkHint: 'Introduce la parte que sigue a # en la URL de la vista. Déjalo vacío para desactivar.',
      mode: 'Modo', settings: 'Ajustes', off: 'Apagado', left: 'queda {n}', device: 'Dispositivo', firmware: 'Firmware', upToDate: 'Actualizado', update: 'Actualización disponible',
      showProblems: 'Mostrar errores y avisos', problemsHint: 'Insignia en el icono y el mensaje en lugar del estado. La ventana emergente los muestra siempre.',
      stateContent: 'Contenido del estado', hideState: 'Ocultar estado', cChanged: 'Último cambio', tap: 'Por defecto: abre la ventana' },
    fr: { deepLink: 'Lien direct', deepLinkHint: 'Saisissez la partie après # dans l’URL de la vue. Laissez vide pour désactiver.',
      mode: 'Mode', settings: 'Paramètres', off: 'Éteint', left: 'reste {n}', device: 'Appareil', firmware: 'Micrologiciel', upToDate: 'À jour', update: 'Mise à jour disponible',
      showProblems: 'Afficher les erreurs et avertissements', problemsHint: 'Badge sur l\'icône et message à la place de l\'état. La fenêtre contextuelle les affiche toujours.',
      stateContent: 'Contenu de l\'état', hideState: 'Masquer l\'état', cChanged: 'Dernière modification', tap: 'Par défaut : ouvre la fenêtre' },
    it: { deepLink: 'Link diretto', deepLinkHint: 'Inserisci la parte dopo # nell’URL della vista. Lascia vuoto per disattivare.',
      mode: 'Modalità', settings: 'Impostazioni', off: 'Spento', left: 'resta {n}', device: 'Dispositivo', firmware: 'Firmware', upToDate: 'Aggiornato', update: 'Aggiornamento disponibile',
      showProblems: 'Mostra errori e avvisi', problemsHint: 'Badge sull\'icona e messaggio al posto dello stato. La finestra popup li mostra sempre.',
      stateContent: 'Contenuto dello stato', hideState: 'Nascondi stato', cChanged: 'Ultima modifica', tap: 'Predefinito: apre la finestra' },
    nl: { deepLink: 'Directe link', deepLinkHint: 'Vul het deel na # in de URL van de weergave in. Laat leeg om uit te schakelen.',
      mode: 'Modus', settings: 'Instellingen', off: 'Uit', left: 'nog {n}', device: 'Apparaat', firmware: 'Firmware', upToDate: 'Bijgewerkt', update: 'Update beschikbaar',
      showProblems: 'Fouten en waarschuwingen tonen', problemsHint: 'Badge op het pictogram en de melding in plaats van de status. De pop-up toont ze altijd.',
      stateContent: 'Inhoud van de status', hideState: 'Status verbergen', cChanged: 'Laatst gewijzigd', tap: 'Standaard: opent de pop-up' },
  };

  const texts = {};
  function textFor(language) {
    const wanted = (language || 'en').split('-')[0];
    const key = TEXT[wanted] ? wanted : 'en';
    return texts[key] = texts[key] || { ...WORDS[key], ...TEXT[key] };
  }
  // The editor form gets no data, but Home Assistant sets the page's language.
  const editorText = () => textFor(document.documentElement.lang);

  // ================================================================ Home Assistant's elements

  // Let the native tile choose and render its warning, including while Home Assistant starts.
  const MISSING_ENTITY = Symbol('missing entity');
  async function showMissingEntity(host) {
    const { entity } = host._config;
    const root = host.shadowRoot;
    const current = root.firstElementChild;
    if (current?.localName === 'hui-tile-card' && current.dataset.entity === entity) {
      current.hass = host.hass;
      return;
    }
    const pending = document.createComment(entity);
    root.replaceChildren(pending);
    const helpers = await window.loadCardHelpers();
    if (!pending.parentNode) return; // The entity arrived or the card changed while loading.
    const tile = helpers.createCardElement({ type: 'tile', entity });
    tile.dataset.entity = entity;
    tile.style.display = 'block';
    tile.style.height = '100%';
    if (host.hass) tile.hass = host.hass;
    pending.replaceWith(tile);
  }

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

  // ================================================================ the look

  // A card adds what only it has.
  const BASE_STYLE = `
    ha-card { height: 100%; box-sizing: border-box; display: flex; flex-direction: column; }
    ha-card:not(.plain) { transition: box-shadow .18s ease-in-out, border-color .18s ease-in-out; }
    ha-card:has(ha-tile-container[focused]) { border-color: var(--color);
      box-shadow: var(--ha-card-box-shadow, 0 0 0 0 transparent), 0 0 0 1px var(--color); }
    ha-tile-container { --tile-color: var(--color); }
    ha-tile-icon { --tile-icon-color: var(--tile-color); }
    ha-tile-badge { position: absolute; top: 3px; inset-inline-end: 3px; }
    ha-tile-badge span { font-size: 11px; font-weight: 700; line-height: 16px; }
    hui-card-features { --feature-color: var(--tile-color); }
    [slot=secondary][hidden], .row[hidden] { display: none; }
    /* Rows in the pop-up. */
    .row { position: relative; display: flex; align-items: center; gap: 10px; min-width: 0; --tile-color: var(--color); }
    .background { position: absolute; inset: -4px -8px; border-radius: var(--ha-card-border-radius, var(--ha-border-radius-lg)); overflow: hidden;
      -webkit-tap-highlight-color: transparent; --ha-ripple-color: var(--color); --ha-ripple-hover-opacity: .04; --ha-ripple-pressed-opacity: .12; }
    .background[role=button] { cursor: pointer; }
    .background:focus { outline: none; }
    .background:focus-visible { box-shadow: inset 0 0 0 2px var(--color); }
    .content { position: relative; flex: 1; min-width: 0; min-height: 42px; box-sizing: border-box; display: flex; align-items: center; gap: 10px;
      pointer-events: none; }
    .symbol { position: relative; display: flex; flex: none; }
    ha-tile-icon:not([slot=icon]) { position: relative; padding: 6px; margin: -6px; }
    ha-tile-info:not([slot=info]) { position: relative; min-width: 0; }
    .error { padding: 16px; color: var(--error-color); }
    /* The pop-up. */
    .page { display: flex; flex-direction: column; gap: 12px; }
    .page.columns { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px 18px; }
    .page.lines .name, .page.lines .state { white-space: normal; overflow-wrap: anywhere; }
    .control { position: relative; flex: none; width: calc(50% - 4px); }
    .value { position: relative; flex: none; max-width: 60%; font-size: 14px; color: var(--secondary-text-color); pointer-events: none; }
    /* The value next to a finger or the mouse, with the look of that of Home Assistant's slider. */
    .bubble { position: fixed; inset: auto; margin: 0; border: 0; padding: .2em .4em; pointer-events: none; user-select: none;
      transform: translate(-50%, -100%); font-size: 14px; line-height: normal; white-space: nowrap; border-radius: 12px;
      color: var(--primary-text-color); background: var(--clear-background-color, var(--card-background-color));
      box-shadow: 0 2px 5px rgba(0, 0, 0, .2); }
    h3 { margin: 4px 0 0; font-size: 14px; font-weight: 500; line-height: 20px; color: var(--secondary-text-color); }
    hr { width: 100%; border: 0; border-top: 1px solid var(--divider-color); margin: 4px 0; }
    .arrow { position: relative; flex: none; color: var(--secondary-text-color); pointer-events: none; }
    .arrow:dir(rtl) { transform: scaleX(-1); }
    ha-control-select, ha-control-select-menu, ha-control-switch { display: block; width: 100%; }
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
  `;

  const EDITOR_BASE_STYLE = `
    :host { display: flex; flex-direction: column; gap: 24px; }
    ha-form { display: block; }
    ha-form[hidden] { display: none; }
    .content { display: flex; flex-direction: column; gap: 24px; padding: 12px; }
    ha-expansion-panel { --expansion-panel-content-padding: 0; --ha-card-border-radius: var(--ha-border-radius-md); }
    ha-icon { color: var(--secondary-text-color); }
  `;

  // On a phone always the full height, like Home Assistant's own details.
  const DIALOG_STYLE = `
    ha-adaptive-dialog { --ha-bottom-sheet-height: calc(100dvh - max(var(--safe-area-inset-top), 48px));
      --ha-bottom-sheet-max-height: var(--ha-bottom-sheet-height); }
    ha-adaptive-dialog.details { --dialog-content-padding: 0; }
    ha-more-info-info, ha-more-info-history-and-logbook { flex: 1; min-width: 0; }
    ha-more-info-history-and-logbook { padding: 8px 0 24px; }
  `;

  // ================================================================ controls of the pop-up

  // A control shows the chosen value until the device has reported it, for a few seconds at most.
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

  // One of Home Assistant's own features, next to the name of a row.
  class Native {
    constructor(feature, cls = 'control native') { this.root = el('hui-card-features', cls, { position: 'inline', features: [feature] }); }

    update({ hass, id }) {
      this.root.hass = hass;
      if (!this.root.context || this.root.context.entity_id !== id) this.root.context = { entity_id: id };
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

  // ================================================================ one row

  // Icon, name with state, and controls. The elements stay in place and only their values change, so an update never
  // interrupts a finger on a slider. Without an icon it is a line of a page with settings.
  let rows = 0;
  class Row {
    constructor({ onIcon, onInfo = {}, control, arrow, plain, tile }) {
      const id = `info-${rows += 1}`;
      const used = Object.values(onInfo).some(Boolean);
      const info = el('ha-tile-info', '', { id });
      info.append(this.name = el('span', 'name', { slot: 'primary' }), this.state = el('span', 'state', { slot: 'secondary' }));
      if (!plain) {
        const active = !!onIcon && Object.values(onIcon).some(Boolean);
        this.icon = el('ha-tile-icon', '', { interactive: active, actionHandlerOptions: pressOptions(onIcon || {}) });
        if (active) this.icon.style.pointerEvents = 'auto';
        // With only hold or double tap on the icon, a single tap still belongs to the tile.
        const actions = tile && active && !onIcon.tap ? { ...onIcon, tap: onInfo.tap } : onIcon;
        runPresses(this.icon, actions || {});
        this.icon.append(this.symbol = el('ha-state-icon', '', { slot: 'icon' }));
      }

      // On the dashboard Home Assistant owns the entire surface, including presses and feature placement.
      if (tile) {
        this.root = el('ha-tile-container', '', { interactive: used, actionHandlerOptions: { ...pressOptions(onInfo), disabled: !used } });
        runPresses(this.root, onInfo);
        this.icon.slot = 'icon';
        info.slot = 'info';
        this.name.id = 'name';
        this.root.append(this.icon, info);
        return;
      }

      // Dialog rows can have a trailing control, a navigation arrow or no icon at all.
      this.root = el('div', 'row');
      this.background = el('div', 'background');
      this.background.append(el('ha-ripple', '', { disabled: !used }));
      if (used) {
        this.background.setAttribute('role', 'button');
        this.background.setAttribute('aria-labelledby', id);
        this.background.tabIndex = 0;
        runPresses(this.background, onInfo);
      }
      listenForPresses(this.background, { ...pressOptions(onInfo), disabled: !used });
      const content = el('div', 'content');
      if (this.icon) {
        const box = el('div', 'symbol');
        box.append(this.icon);
        content.append(box);
      }
      content.append(info);
      this.root.append(this.background, content);
      this.control = control;
      if (control) this.root.append(control.root);
      if (arrow) this.root.append(el('ha-icon', 'arrow', { icon: 'mdi:chevron-right' }));
    }

    // A text in place of the state for now, such as the value under a finger. Without one, the state is back.
    say(text) {
      this.said = text;
      if (text !== undefined) this.state.textContent = text;
      else if (this.last) this._showState(this.last);
    }

    // Several parts. A part that is no text is for Home Assistant's own state display, which also keeps times up to date.
    _showState({ state, entity, hass }) {
      const parts = [state].flat().filter(Boolean);
      this.state.hidden = !parts.length;
      const old = [...this.state.children];
      this.state.replaceChildren(...parts.flatMap((part, i) => {
        const node = typeof part === 'string' ? part
          : Object.assign(old.find((n) => n.content === part.content) || el('state-display'), { content: part.content, stateObj: entity, hass });
        return i ? [' · ', node] : [node];
      }));
    }

    update(v) {
      this.last = v;
      this.root.hidden = !!v.hidden;
      this.root.style.setProperty('--color', v.color);
      this.name.textContent = v.name;
      if (this.said === undefined) this._showState(v);
      if (this.icon) {
        this.symbol.icon = v.icon;
        this.symbol.stateObj = v.entity;
        this.symbol.hass = v.hass;
        this.icon.accessibleLabel = v.iconLabel || v.name;
        // Older tile icons take the button name from their slotted content.
        if (this.icon.interactive && !('accessibleLabel' in Object.getPrototypeOf(this.icon))) {
          this.symbol.role = 'img';
          this.symbol.ariaLabel = this.icon.accessibleLabel;
        }
        // The number of problems, if there are several, in the color of the worst one.
        const problems = v.problems || [];
        if (problems.length) {
          if (!this.badge) {
            this.badge = el('ha-tile-badge');
            this.icon.append(this.badge);
          }
          this.badge.style.setProperty('--tile-badge-background-color', problemColor(problems[0]));
          if (problems.length > 1) this.badge.replaceChildren(el('span', '', { textContent: problems.length }));
          else this.badge.replaceChildren(el('ha-icon', '', { icon: problems[0].icon || 'mdi:exclamation-thick' }));
        } else if (this.badge) {
          this.badge.remove();
          this.badge = undefined;
        }
      }
      if (this.control) this.control.update({ name: v.name, hass: v.hass, ...v.control });
      if (v.value !== undefined) {
        if (!this.value) this.root.append(this.value = el('div', 'value'));
        this.value.textContent = v.value;
      }
    }
  }

  // ================================================================ the pop-up

  // What changes while a pop-up is open: the contexts it subscribes to, and what of Home Assistant's data each one is.
  // https://developers.home-assistant.io/docs/frontend/data#available-contexts
  const LIVE = { states: (states) => ({ states }), entities: (entities) => ({ entities }), devices: (devices) => ({ devices }),
    hassConfig: (all) => all, hassFormatters: (all) => all, hassInternationalization: (all) => all };

  // The native details combine history and logbook. Numeric sensors have no logbook entries.
  const hasHistory = (hass) => hass.config.components.includes('history');
  function showHistory(hass, id) {
    const st = hass.states[id];
    if (!st) return false;
    const { unit_of_measurement, state_class } = st.attributes;
    return hasHistory(hass) || (hass.config.components.includes('logbook') &&
      !(id.startsWith('sensor.') && (unit_of_measurement || state_class)));
  }

  // Opened through Home Assistant's dialog manager. Its pages are views inside the same dialog, with an arrow back.
  // It takes from the tile only how to read the device: read(hass). It gets the news itself, because the dashboard can
  // replace or hide the tile while the pop-up is open, for example after a lost connection. A card gives the first page (_mainPage) and those
  // that can be opened alone (_pages: name -> [page, title], or nothing if this device does not have it).
  class PagesDialog extends HTMLElement {
    constructor() {
      super();
      this.dialogNext = true;
      this.params = undefined;
    }

    connectedCallback() {
      if (!this.params) return;
      if (!this._dialog) this._build();
      if (!this._d.error) this._subscribe();
    }

    _build() {
      const { tile } = this.params;
      this._views = [];
      this._dialog = el('ha-adaptive-dialog', '', { width: 'medium' });
      this._dialog.addEventListener('closed', (ev) => {
        if (ev.target !== this._dialog) return;
        this._closed();
        this.remove();
      });
      this.attachShadow({ mode: 'open' }).append(el('style', '', { textContent: STYLE + DIALOG_STYLE }), this._dialog);
      this._hass = tile.hass;
      this._d = tile.read(this._hass, this.params.config);
      if (this._d.error) {
        queueMicrotask(() => { this._closed(); this.remove(); });
        return;
      }
      this._start();
      this._dialog.open = true;
    }

    _subscribe() {
      this._stops = new Set();
      for (const [context, read] of Object.entries(LIVE)) {
        const event = new Event('context-request', { bubbles: true, composed: true, cancelable: true });
        event.context = context;
        event.subscribe = true;
        event.callback = (value, stop) => {
          if (stop) this._stops.add(stop);
          if (!value) return;
          const old = this._hass;
          this._hass = { ...old, ...read(value) };
          if (!isSame(old, this._hass, this._d)) this.refresh();
        };
        this.dispatchEvent(event);
      }
    }

    refresh() {
      const d = this.params.tile.read(this._hass, this.params.config);
      if (d.error) this.closeDialog();
      else this._update(d);
    }

    _start() {
      const [open, title] = this._pages(this._d)[this.params.page] || [this._mainPage];
      this._openPage(open.call(this, this._d), () => title || this._d.name);
    }

    disconnectedCallback() {
      for (const stop of this._stops || []) stop();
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
      return this._row({ control, onInfo: { tap: () => this._openDetails(id) } }, (d) => ({ entity: d.hass.states[id], ...read(d) }));
    }

    // "more" is what else the line shows, such as a color.
    _switchLine(id, iconOn, iconOff, name, more) {
      return this._line(id, new Switch((on) => this._call(id.split('.')[0], on ? 'turn_on' : 'turn_off', { entity_id: id }), iconOn, iconOff),
        ({ hass: { states } }) => ({ name, icon: isOn(states[id]) ? iconOn : iconOff, ...more, control: { value: isOn(states[id]), gone: isGone(states[id]) } }));
    }

    // One row for each problem that can come up while the pop-up is open.
    _problemRows(most) {
      return Array.from({ length: most }, (_, i) => this._row({ onInfo: { tap: () => this._openDetails(this._d.problems[i].st.entity_id) } },
        (d) => { const p = d.problems[i]; return p ? { name: p.name, state: p.state, icon: p.icon, color: problemColor(p) } : { name: '', hidden: true }; }));
    }

    // -------------------------------------------------------------- views

    _push(view) {
      const below = this._views[this._views.length - 1];
      if (below) {
        // A keyboard user should be able to go back without tabbing through the whole dialog.
        let focused = this.shadowRoot.activeElement;
        while (focused?.shadowRoot?.activeElement) focused = focused.shadowRoot.activeElement;
        below.returnFocus = focused?.matches(':focus-visible') ? focused : undefined;
        below.scrolled = this._scrolled();
        for (const node of below.nodes) node.style.display = 'none';
        const arrow = el('ha-icon-button-prev', '', { slot: 'headerNavigationIcon' });
        arrow.addEventListener('click', () => this._goBack());
        view.back = arrow;
        view.nodes.push(arrow);
      }
      this._views.push(view);
      this._dialog.append(...view.nodes);
      this._showTop();
      view.update(this._d);
      if (below?.returnFocus) {
        requestAnimationFrame(() => {
          if (this._views.at(-1) !== view || !view.back.isConnected) return;
          // In 2026.9 only the inner icon button delegates focus.
          const root = view.back.shadowRoot;
          const button = root.delegatesFocus ? view.back : root.querySelector('ha-icon-button');
          button.focus({ preventScroll: true });
        });
      }
    }

    _openPage({ rows: list, lines, columns }, title) {
      const root = el('div', `page${lines ? ' lines' : ''}`);
      if (columns) root.classList.add('columns');
      root.append(...list.map((row) => row.root));
      this._push({ title, nodes: [root], update: (d) => { for (const row of list) if (row.update) row.update(d); } });
    }

    // One of the device's entities, without the name of the device.
    _nameOf(st) { return this._d.hass.formatEntityName(st, { type: 'entity' }) || this._d.name; }

    // Something of Home Assistant about one entity, with buttons at the top right.
    _openEntity(tag, entityId, buttons = []) {
      const { hass } = this._d;
      const content = el(tag, '', { hass, entityId });
      const name = () => this._d.hass.states[entityId] ? this._nameOf(this._d.hass.states[entityId]) : this._d.name;
      this._push({ title: name, entityId, details: true, nodes: [content, ...buttons], update: (d) => { content.hass = d.hass; } });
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
      const buttons = [];
      if (showHistory(hass, entityId)) buttons.push(button('history', 'mdi:chart-box-outline', () => this._openEntity('ha-more-info-history-and-logbook', entityId)));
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
      const view = this._views.at(-1);
      const target = view.returnFocus;
      view.returnFocus = undefined;
      if (target?.isConnected) target.focus({ preventScroll: true });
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
      const old = this._d;
      this._d = d;
      // Rows capture entity IDs and translated labels when built. Recreate them only when their
      // structure changes, so ordinary state updates leave sliders and navigation alone.
      const componentsChanged = ['history', 'logbook', 'recorder'].some((key) =>
        old.hass.config.components.includes(key) !== d.hass.config.components.includes(key));
      if (this._pages && (old.text !== d.text || old.structure !== d.structure || componentsChanged)) {
        for (const view of this._views) for (const node of view.nodes) node.remove();
        this._views = [];
        this._start();
        return;
      }
      while (this._views.some(({ entityId }) => entityId && (!d.hass.states[entityId] || componentsChanged ||
          old.hass.locale.language !== d.hass.locale.language))) this._goBack();
      for (const view of this._views) view.update(d);
      this._dialog.headerTitle = this._views.at(-1).title();
    }

    _call(domain, service, data) {
      this.dispatchEvent(new CustomEvent('haptic', { detail: 'light', bubbles: true, composed: true }));
      this._hass.callService(domain, service, data);
    }

    _closed() {
      if (this._told) return;
      this._told = true;
      this.dispatchEvent(new CustomEvent('dialog-closed', { detail: { dialog: this.localName }, bubbles: true, composed: true }));
    }

    closeDialog() {
      // On browser or Companion Back, HA has already popped its dialog entry.
      // Restore just that entry and tell the manager to keep us on its stack.
      if (this._dialog?.open && this._views.length > 1 && history.state?.opensDialog) {
        history.pushState({ dialog: this.localName }, '');
        this._goBack();
        return false;
      }
      if (this._dialog) this._dialog.open = false;
      return true;
    }

    // card-mod calls these on every dialog, because Home Assistant's own ones have them.
    requestUpdate() {}

    get updateComplete() { return Promise.resolve(true); }
  }

  // ================================================================ a tile with features

  const POSITIONS = ['bottom', 'inline'];

  // Places, sizes and actions as on Home Assistant's own tile. A card says which features it has without a choice
  // (featuresOf) and how to build itself anew (_rebuild).
  const WithFeatures = (Base) => class extends Base {
    _checkFeatures({ features, features_position: position }) {
      if (features && !Array.isArray(features)) throw new Error('Set features to a list');
      if (position && !POSITIONS.includes(position)) throw new Error(`Set features_position to ${POSITIONS.join(' or ')}`);
    }

    // Set by the dashboard: "grid" in a section, where a card has a fixed number of rows.
    set layout(layout) {
      if (layout === this._place) return;
      this._place = layout;
      this._rebuild();
    }

    get layout() { return this._place; }

    // Inline puts the first feature next to the name and the others below, in two columns.
    get _layout() {
      const { features, position } = featuresOf(this._config || {});
      const shown = features.filter((feature) => this._isUseful(feature));
      if (position !== 'inline') return { inline: [], below: shown, columns: 1 };
      const below = shown.slice(1);
      return { inline: shown.slice(0, 1), below, columns: clamp(below.length, 1, 2) };
    }

    _isUseful() { return true; }

    getCardSize() { return 1 + Math.ceil(this._layout.below.length / this._layout.columns); }

    // Half the width like Home Assistant's own tile, unless a feature is next to the name.
    getGridOptions() {
      const rows = this.getCardSize();
      return { columns: this._layout.inline.length ? 12 : 6, rows, min_columns: 6, min_rows: rows };
    }

    // What a tap, a hold and a double tap do, on the tile or on its icon ("icon_"). Home Assistant runs the actions.
    // Undefined if there is nothing to do.
    _presses(prefix, tap) {
      const run = (action, ours) => {
        const config = this._config[`${prefix}${action}_action`];
        if (!config) return ours;
        if (config.action === 'none') return undefined;
        const detail = { config: { entity: this._config.entity, [`${action}_action`]: config }, action };
        return () => this.dispatchEvent(new CustomEvent('hass-action', { detail, bubbles: true, composed: true }));
      };
      return { tap: run('tap', tap), hold: run('hold'), double_tap: run('double_tap') };
    }

    _tileIconLabel(name, defaultAction, i18n = this._hass) {
      const action = this._config.icon_tap_action?.action ?? defaultAction;
      return action === 'toggle' ? i18n.localize('ui.card.tile.icon_toggle', { name }) || name : name;
    }

    _arrange(card, row) {
      card.append(row.root);
      const { inline, below, columns } = this._layout;
      row.root.featurePosition = inline.length ? 'inline' : 'bottom';
      row.root.fixedInfoHeight = this._place === 'grid' && this._config.grid_options?.rows !== 'auto';
      if (inline.length || below.length) {
        card.setAttribute('role', 'group');
        card.setAttribute('aria-labelledby', 'name');
      }
      this._features = [];
      this._inline = inline.length ? this._featureList(inline, 'inline') : undefined;
      if (this._inline) row.root.append(this._inline);
      if (below.length) row.root.append(this._featureList(below, 'bottom', columns));
    }

    // Home Assistant's own list of features, as in its tile.
    _featureList(features, position, columns = 1) {
      const list = el('hui-card-features', 'features', { slot: position === 'inline' ? 'features-inline' : 'features', hass: this._hass, context: { entity_id: this._config.entity }, color: this._featureColor, position, columns, features });
      this._features.push(list);
      return list;
    }

    get _featureColor() { return this._config.color; }

    _showDialog(tag, params) {
      this.dispatchEvent(new CustomEvent('show-dialog', {
        detail: { dialogTag: tag, dialogImport: () => customElements.whenDefined(tag), dialogParams: { tile: this, ...params } },
        bubbles: true,
        composed: true,
      }));
    }
  };

  // Lets any other card or badge on the same page open the pop-up, or one of its pages, with Home Assistant's action for
  // custom cards, for example: { action: fire-dom-event, dyson_tile: { entity: fan.living_room, page: air_quality } }.
  // "tiles" are those on the page: they have open(), and _canOpen once they have something to show.
  function listenForOpening(key, tiles) {
    window.addEventListener('ll-custom', ({ detail }) => {
      const { entity, page } = (detail && detail[key]) || {};
      const tile = entity && [...tiles].find((one) => one._canOpen && one._config.entity === entity);
      if (tile) tile.open(page);
    });
  }

  // ================================================================ the tile

  // Without a choice, the card's DEFAULT_FEATURE is next to the name.
  const featuresOf = ({ features, features_position }) => (features ? { features, position: features_position || 'bottom' }
    : { features: [DEFAULT_FEATURE], position: features_position || 'inline' });

  // The pop-up always lists the problems, the tile only if they are wanted.
  const problemsOnTile = (d, config) => (d.gone || config.show_problems === false ? [] : d.problems);

  // Everything on the page that has a refresh() for news that do not come with "hass".
  const watchers = new Set();

  // The row with its features. A card gives its data (_read), what depends on them (_look), and says what a tap on the
  // icon does if it is not the pop-up.
  class BaseTile extends WithFeatures(HTMLElement) {
    connectedCallback() { watchers.add(this); }

    disconnectedCallback() { watchers.delete(this); }

    setConfig(config) {
      const { domain, example } = this.constructor;
      if (!config || typeof config.entity !== 'string' || !config.entity.startsWith(`${domain}.`)) throw new Error(`Set entity to ${example}`);
      this._checkFeatures(config);
      this._config = config;
      this._rebuild();
    }

    _rebuild() {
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

    call(domain, service, data) {
      this.dispatchEvent(new CustomEvent('haptic', { detail: 'light', bubbles: true, composed: true }));
      this._hass.callService(domain, service, data);
    }

    _pressIcon() { this.open(); }

    get _canOpen() { return !!this.data && !this.data.error; }

    // Also for the pop-up, even if this tile is no longer on the page.
    read(hass, config = this._config) { return this._read(hass, config); }

    refresh() {
      if (!this._config || !this._hass) return;
      const d = this.data = this.read(this._hass);
      loadControls(this._config.entity, this.constructor.controls);
      if (!this.shadowRoot) this.attachShadow({ mode: 'open' });
      if (d.error) {
        this._row = undefined;
        this._features = [];
        if (d.error === MISSING_ENTITY) return showMissingEntity(this);
        const card = el('ha-card');
        card.append(el('div', 'error', { textContent: d.error }));
        this.shadowRoot.replaceChildren(el('style', '', { textContent: STYLE }), card);
        return;
      }
      if (!this._row) this._build();
      const look = this._look(d);
      this._row.update({ hass: this._hass, name: d.name, iconLabel: this._tileIconLabel(d.name, this.constructor.iconAction),
        state: this._config.hide_state ? undefined : stateContent(d, this._config), problems: problemsOnTile(d, this._config), ...look });
      // For the frame of the card and the features below the row.
      this._card.style.setProperty('--color', look.color);
      this._checkLink();
    }

    _build() {
      this._row = new Row({ tile: true, onInfo: this._presses('', () => this.open()), onIcon: this._presses('icon_', () => this._pressIcon()) });
      this._card = el('ha-card');
      this._arrange(this._card, this._row);
      this.shadowRoot.replaceChildren(el('style', '', { textContent: STYLE }), this._card);
    }

    open(page) { this._showDialog(`${this.localName}-dialog`, { config: this._config, page }); }
  }

  // ================================================================ the editor

  // Folded sections, with the names and icons of Home Assistant's own tile. "flatten" keeps the options on one level.
  const section = (name, icon, schema, more) => ({ type: 'expandable', name, icon, flatten: true, schema, ...more });
  const contentSection = (text, without = []) => section('content', 'mdi:text-short', [
    { name: 'name', selector: { entity_name: {} }, context: { entity: 'entity' } },
    { name: 'icon', selector: { icon: {} }, context: { icon_entity: 'entity' } },
    { name: 'color', selector: { ui_color: { default_color: 'state', include_state: true } } },
    { name: 'hide_state', selector: { boolean: {} } },
    // Home Assistant's own list of state contents has no room for those of the card.
    { name: 'state_content', visible: { field: 'hide_state', operator: 'not_eq', value: true },
      selector: { select: { multiple: true, reorder: true, mode: 'dropdown', options: Object.entries(STATE_CONTENT).map(([value, key]) => ({ value, label: text[key] })) } } },
    { name: 'deep_link', selector: { text: {} } },
    { name: 'show_problems', selector: { boolean: {} } },
  ].filter(({ name }) => !without.includes(name)));
  const interactionsSection = () => section('interactions', 'mdi:gesture-tap', [
    { name: 'tap_action', selector: { ui_action: {} } },
    { name: 'icon_tap_action', selector: { ui_action: {} } },
    { name: '', type: 'optional_actions', flatten: true, schema: ['hold_action', 'icon_hold_action', 'double_tap_action', 'icon_double_tap_action']
      .map((name) => ({ name, selector: { ui_action: { default_action: 'none' } } })) },
  ]);

  // The labels and helper texts of these sections, with those of the card. Without one, Home Assistant's own is used.
  const fieldTexts = (text, labels = {}, helpers = {}) => {
    const label = { deep_link: text.deepLink, entity: text.entity, state_content: text.stateContent, hide_state: text.hideState, show_problems: text.showProblems, ...labels };
    const helper = { deep_link: text.deepLinkHint, state_content: text.content, show_problems: text.problemsHint, tap_action: text.tap, icon_tap_action: text.tap, ...helpers };
    return { computeLabel: ({ name }) => label[name], computeHelper: ({ name }) => helper[name] };
  };

  // Forms, with Home Assistant's own list of features as the last section, as in the editor of its tile.
  class TileEditor extends HTMLElement {
    // Settings that are on unless somebody turns them off, so they only leave something behind while they are off.
    get _onByDefault() { return ['show_problems']; }

    _shown(config) { return { ...Object.fromEntries(this._onByDefault.map((key) => [key, true])), ...config }; }

    _clean(config) { return Object.fromEntries(Object.entries(config).filter(([key, value]) => !(value && this._onByDefault.includes(key)))); }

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

    // What else belongs into the section with the features.
    _moreOfFeatures() { return []; }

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
      content.append(this._list, this._position, ...this._moreOfFeatures());
      const panel = el('ha-expansion-panel', '', { outlined: true, header: this._hass.localize('ui.panel.lovelace.editor.card.generic.features') });
      panel.append(el('ha-icon', '', { slot: 'leading-icon', icon: 'mdi:list-box' }), content);
      (this.shadowRoot || this.attachShadow({ mode: 'open' })).replaceChildren(el('style', '', { textContent: EDITOR_STYLE }), ...sections, panel);
    }

    _update() {
      if (!this._config || !this._hass) return;
      const language = this._hass.locale.language;
      if (!this.shadowRoot || language !== this._language) {
        this._language = language;
        this._text = textFor(language);
        this._key = undefined;
        this._build();
      }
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
      if (this._fill) this._fill();
    }
  }
  // Optional for tiles with a dialog. Home Assistant uses location-changed for its
  // own navigation. A direct link can arrive before either the tile or its data.
  const linkEvents = ['location-changed', 'hashchange', 'popstate'];
  const WithDeepLink = (Base) => class extends Base {
    connectedCallback() {
      super.connectedCallback();
      for (const event of linkEvents) window.addEventListener(event, this._checkLink);
      this._checkLink();
    }

    disconnectedCallback() {
      for (const event of linkEvents) window.removeEventListener(event, this._checkLink);
      cancelAnimationFrame(this._linkFrame);
      this._linkFrame = undefined;
      super.disconnectedCallback();
    }

    _checkLink = () => {
      if (!this._config?.deep_link || !location.hash || !this.isConnected || !this._canOpen || this._linkFrame !== undefined) return;
      // Let the view finish mounting, then recheck in case navigation replaced it.
      this._linkFrame = requestAnimationFrame(() => {
        this._linkFrame = undefined;
        const link = this._config.deep_link;
        if (!this._canOpen || typeof link !== 'string' || !location.hash) return;
        const url = new URL(location.href);
        const hash = url.hash;
        url.hash = link.trim();
        if (url.hash !== hash) return;
        // Consume once before HA pushes its dialog history entry. Back and close
        // then return to the view without opening the dialog again.
        url.hash = '';
        history.replaceState(history.state, '', url);
        this.open();
      });
    };
  };

  // Status and program on the left. Keep each reading with its label on the right.
  const headingStyle = (name) => `
    .${name}-heading { display: flex; gap: 12px; align-items: center; min-height: 56px; padding: 3px 0; }
    .${name}-heading .status-icon { display: grid; place-items: center; flex: 0 0 40px; height: 40px; border-radius: 50%;
      color: var(--status-color); background: color-mix(in srgb, var(--status-color) 20%, transparent); }
    .${name}-labels { flex: 1; min-width: 0; overflow-wrap: anywhere; }
    .${name}-labels:has(> .${name}-estimate:not([hidden])) {
      display: grid; grid-template-columns: minmax(0, 1fr) var(--reading-width, 55%);
      align-items: center; column-gap: 12px;
    }
    .${name}-heading h2 { margin: 0; font-size: 20px; font-weight: 600; line-height: 1.25; align-self: end; }
    .${name}-heading p { margin: 0; color: var(--secondary-text-color); font-size: 13px; line-height: 18px; align-self: start; }
    .${name}-estimate { grid-column: 2; grid-row: 1 / 3; display: grid; gap: 4px; min-width: 0;
      color: var(--secondary-text-color); font-size: 13px; }
    .${name}-estimate > div { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
    .${name}-estimate strong { color: var(--color); font-size: 17px; font-weight: 600; text-align: end;
      font-variant-numeric: tabular-nums; overflow-wrap: normal; flex-shrink: 0; max-width: 60%; }
    @media (max-width: 365px) {
      .${name}-heading { gap: 8px; }
      .${name}-labels:has(> .${name}-estimate:not([hidden])) { column-gap: 8px; grid-template-columns: minmax(0, 1fr) var(--reading-width, 58%); }
    }
  `;
  // Let the status and the readings wrap as units. Reserve the trailing 42 px
  // for power even when a long scene name pushes the readings to a second line.
  const powerHeadingStyle = (name) => headingStyle(name) + `
    .power-heading { position: relative; container: heading / inline-size; flex-wrap: wrap;
      gap: 10px 12px; --power-space: 54px; }
    .power-heading:has(.header-power[hidden]) { --power-space: 0px; }
    .power-heading .header-power { position: absolute; inset-inline-end: 0; top: min(50%, 31px); transform: translateY(-50%);
      width: 42px; height: 42px; pointer-events: auto; }
    .power-heading .header-power[hidden], .power-heading [hidden] { display: none; }
    .power-heading .heading-status { display: flex; align-items: center; gap: 12px; min-height: 42px;
      flex: 100 1 max-content; min-width: 0; max-width: calc(100% - var(--power-space)); }
    .power-heading .${name}-labels { flex: 1 1 auto; }
    .power-heading .${name}-estimate { flex: 1 1 max-content; min-width: 144px;
      max-width: calc(100% - var(--power-space)); margin-inline-end: var(--power-space); line-height: 20px; }
    .power-heading .${name}-estimate strong { font-size: 16px; overflow-wrap: anywhere; }
    .power-heading .${name}-estimate > div { overflow-wrap: anywhere; }
    @container heading (max-width: 339px) {
      .power-heading .header-power { top: 3px; transform: none; }
      .power-heading .${name}-estimate { flex-basis: 100%; max-width: 100%; margin: 0;
        grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 12px; }
      .power-heading .${name}-estimate > div { flex-direction: column; gap: 2px; line-height: 18px; }
      .power-heading .${name}-estimate strong { max-width: 100%; font-size: 17px; line-height: 20px; text-align: start; }
    }
  `;

  function powerHeading(root, status, readings, toggle) {
    root.classList.add('power-heading');
    status.classList.add('heading-status');
    const power = el('ha-control-button', 'header-power');
    power.append(el('ha-icon', '', { icon: 'mdi:power' }));
    power.onclick = () => {
      if (power.isConnected && !power.hidden && !power.disabled) toggle();
    };
    root.append(status, readings, power);
    return (label, available, supported = true) => {
      power.label = power.ariaLabel = label;
      power.hidden = !supported;
      power.disabled = !available || !supported;
    };
  }
  // Bosch BTH-RA via Zigbee2MQTT. Temperatures on the wire are always Celsius.
  // https://www.zigbee2mqtt.io/devices/BTH-RA.html
  const WEEK_STYLE = `
    .week { display:flex; flex-direction:column; gap:12px; font-size:14px; }
    .week button, .week input { font:inherit; font-weight:500; cursor:pointer; padding:0 12px; min-height:40px;
      border:0; border-radius:12px; color:var(--primary-text-color); background:color-mix(in srgb,var(--color) 16%,transparent); }
    .week button:disabled { background:var(--secondary-background-color); color:var(--disabled-text-color); cursor:default; }
    .week button[aria-pressed=true], .week .primary:enabled { background:var(--color); color:var(--text-primary-color,#fff); }
    .week .days { display:grid; grid-template-columns:repeat(7,minmax(0,1fr)); gap:4px; }
    .week .days button { padding:0; border-radius:24px; }
    .week .days .taken { text-decoration:line-through; color:var(--secondary-text-color); }
    .week .group { display:flex; align-items:center; justify-content:space-between; text-align:start; background:none; padding:0; font-size:16px; }
    .week .group:disabled { background:none; }
    .week .group:disabled ha-icon { color:inherit; }
    .week .group ha-icon { color:var(--secondary-text-color); }
    .week .change { display:grid; grid-template-columns:minmax(0,1fr) minmax(136px,1.35fr) 32px; align-items:center; gap:16px; }
    .week input { box-sizing:border-box; width:100%; min-width:0; padding:0 6px; text-align:center; font-size:14px;
      height:36px; min-height:36px; border-radius:10px; background:var(--secondary-background-color); color-scheme:var(--ha-color-scheme, normal); }
    .week .remove { padding:0; background:none; }
    .week .warning { color:var(--warning-color); }
    .week .failure { color:var(--error-color); }
    @container (max-width: 339px) {
      .week .change { grid-template-columns:minmax(0,1fr) 128px 28px; gap:12px; }
      .week input { font-size:14px; padding:0; }
    }
    .week .change > * { min-width:0; }
    .week .timeline { position:relative; display:grid; gap:6px 8px; align-items:center; grid-template-columns:minmax(0,1fr); }
    .week .timeline.split { grid-template-columns:fit-content(22%) minmax(0,1fr); }
    .week .timeline .times { grid-column:-2; top:0; margin:0; font-variant-numeric:tabular-nums; }
    .week .timeline .hint { font-size:13px; line-height:16px; }
    .week .timeline .slot-info { position:absolute; bottom:calc(100% + 4px); justify-self:center; padding:4px 10px;
      background:var(--primary-text-color); color:var(--card-background-color); border-radius:8px;
      font-size:13px; pointer-events:none; z-index:1; }
    .week .timeline .blocks { cursor:pointer; }
    .week .timeline .blocks span { min-width:1px; }
    @container (max-width: 290px) { .week .timeline .times { font-size:10px; } }
    .week .block-preview { display:contents; }
    .week .timeline:empty { display:none; }
    .week .blocks span { container-type:inline-size; background-color:color-mix(in srgb,var(--color) var(--strength),transparent); }
    .week .blocks b { font-weight:500; }
    @container (max-width: 27px) { .week .blocks b { display:none; } }
    @container (max-width: 40px) { .week .blocks b.fraction { display:none; } }
    .calendar { display:grid; grid-template-columns:22px repeat(7,minmax(0,1fr)); gap:10px 4px;
      text-align:center; direction:ltr; font-size:13px; font-weight:500; margin:4px 0 8px; }
    .calendar .hours { display:flex; flex-direction:column; justify-content:space-between;
      color:var(--secondary-text-color); font-size:11px; line-height:0; text-align:start; }
    .calendar .blocks { height:clamp(320px,53dvh,520px); border-radius:8px; }
    .calendar.empty .blocks { height:180px; }
    .calendar .blocks span { left:0; right:0; bottom:auto; container-type:size; cursor:pointer;
      font-size:clamp(10px,3cqw,13px); min-height:1px; box-shadow:inset 0 -1px var(--card-background-color,#fff); }
    .week .blocks span.selected { background-color:color-mix(in srgb,var(--color) min(100%, calc(var(--strength) + 24%)),transparent); }
    .calendar .blocks .missing { top:0; bottom:0; cursor:default; color:var(--secondary-text-color); }
    .calendar .blocks b.fraction { display:block; font-size:min(30cqw,12px); }
    @container (max-height: 15px) { .calendar .blocks span b, .calendar .blocks span b.fraction { display:none; } }
    .week .slot-info { text-align:center; font-variant-numeric:tabular-nums; }
    .week .slot-info:empty { display:none; }
    .week { container-type:inline-size; }
    .week .blocks { touch-action:none; user-select:none; -webkit-user-select:none; }
    .week-import ha-control-select-menu { margin-bottom:12px; }
    .week-import footer { display:flex; justify-content:flex-end; gap:8px; flex-wrap:wrap; }
    .week hr { width:100%; }
  `;

  function encodeWeek(rows) {
    return rows.map(({ time, value }) => `${time}/${value}`).join(' ');
  }

  function parseWeek(raw) {
    if (!raw?.trim()) return null;
    const rows = [];
    for (const token of raw.trim().split(/\s+/)) {
      const match = /^([01]?\d|2[0-3]):([0-5]\d)\/(\d{1,2}(?:[.,]\d)?)$/.exec(token);
      if (!match) return null;
      const time = match[1].padStart(2, '0') + ':' + match[2];
      const value = Number(match[3].replace(',', '.'));
      if (value < 5 || value > 30 || rows.length === 10 || rows.some((row) => row.time === time)) return null;
      rows.push({ time, value });
    }
    return rows.sort((a, b) => a.time.localeCompare(b.time));
  }

  function readWeek(d) {
    return DAYS.map((key, index) => {
      const st = d.get('weekly_schedule_' + key);
      const raw = st?.state;
      const rows = parseWeek(raw);
      const date = new Date(2025, 0, 6 + index);
      const name = (weekday) => date.toLocaleDateString(d.language, { weekday });
      return { index, id: st?.entity_id, raw, rows, value: rows && encodeWeek(rows),
        writable: !!(isKnown(st) && st.entity_id.startsWith('text.') && (rows || raw === '')),
        long: name('long'), code: name('long').slice(0, 3), short: name('short').replace(/\.$/, '') };
    });
  }

  function groupWeek(days) {
    const groups = new Map();
    for (const day of days) {
      if (!groups.has(day.value)) groups.set(day.value, []);
      groups.get(day.value).push(day);
    }
    return [...groups.values()];
  }

  function dayNames(days) {
    return days.map((day) => day.code).join(', ');
  }

  // Search at most one week. Never infer through an unreadable day.
  function midnight(days, day, selected = [], rows = day.rows) {
    if (rows?.[0]?.time === '00:00') return;
    for (let offset = 1; offset <= 7; offset++) {
      const prior = days[(day.index + 7 - offset) % 7];
      const changes = selected.includes(prior) ? rows : prior.rows;
      if (changes?.length) return changes.at(-1).value;
      if (!prior.writable) return;
    }
  }

  function weekStatus(d) {
    const days = readWeek(d);
    const groups = groupWeek(days.filter((day) => day.rows));
    if (!groups.length) return days.some((day) => !day.writable) ? d.text.unreadable : d.text.emptyWeek;
    return groups.map((group) => {
      if (group.length === 7) return d.text.everyDay;
      if (group.length > 1 && group.at(-1).index - group[0].index === group.length - 1) {
        return group[0].short + '–' + group.at(-1).short;
      }
      return group.map((day) => day.short).join(', ');
    }).join(', ');
  }

  const weekLabel = (textContent, cls = 'hint') => el('div', cls, { textContent });
  const weekButton = (textContent, onclick, cls) => el('button', cls, { type: 'button', textContent, onclick });
  function weekRoot(d) {
    const root = el('div', 'week');
    root.style.setProperty('--color', d.color);
    return root;
  }

  function trackSlots(grid, info) {
    const hint = info.textContent;
    const clear = () => {
      const current = grid.querySelector('.selected');
      if (!current) return;
      current.classList.remove('selected');
      info.textContent = hint;
    };
    grid.onfocusout = grid.onpointerleave = grid.onpointercancel = clear;
    // Touch devices capture the initial target. Hit-test inside the card's shadow root.
    const selectAt = (event) => {
      const hit = grid.getRootNode().elementFromPoint(event.clientX, event.clientY);
      const slot = hit?.closest('.blocks span[role=button]');
      if (!slot || !grid.contains(slot)) return clear();
      if (!slot.classList.contains('selected')) slot.click();
    };
    // Keep a vertical drag on the calendar out of the dialog's swipe-to-close gesture.
    for (const type of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) {
      grid.addEventListener(type, (event) => event.stopPropagation(), { passive: true });
    }
    grid.onpointerdown = (event) => {
      if (!event.isPrimary || event.button || !event.target.closest('.blocks')) return;
      event.preventDefault();
      event.stopPropagation();
      grid.setPointerCapture(event.pointerId);
      selectAt(event);
    };
    grid.onpointerup = (event) => {
      if (event.pointerType === 'mouse') selectAt(event);
      else clear();
    };
    grid.onpointermove = (event) => {
      if (grid.hasPointerCapture(event.pointerId) || event.pointerType === 'mouse') selectAt(event);
    };
  }

  function temperatureBlocks(d, rows, start, labelDays, info, vertical = false) {
    const minutes = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
    const blocks = el('div', 'blocks');
    const slots = start == null ? rows : [{ time: '00:00', value: start }, ...rows];
    slots.forEach(({ time, value }, i) => {
      const from = minutes(time);
      const until = slots[i + 1] ? minutes(slots[i + 1].time) : 1440;
      const label = decimal(value, d.hass.locale) + '°';
      const end = slots[i + 1]?.time || '24:00';
      const title = time + '–' + end + ' · ' + label;
      const block = el('span');
      const detail = labelDays ? labelDays + ' · ' + title : title;
      const show = () => {
        info.parentNode.querySelector('.blocks .selected')?.classList.remove('selected');
        block.classList.add('selected');
        info.textContent = detail;
      };
      Object.assign(block, { tabIndex: 0, role: 'button', ariaLabel: detail, onfocus: show,
        // Pointer events already handled the gesture. Ignore the click after a tap.
        onclick: (event) => { if (!event.detail) show(); },
        onkeydown: (event) => {
          if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); show(); }
        } });
      block.append(el('b', Number.isInteger(value) ? '' : 'fraction', { textContent: label }));
      block.style[vertical ? 'top' : 'left'] = from / 14.4 + '%';
      block.style[vertical ? 'height' : 'width'] = (until - from) / 14.4 + '%';
      // Reserve most of the color range for 18–22 °C, with gentler slopes at either end.
      const strength = value < 18 ? 16 - (18 - value) * 0.8 :
        value > 22 ? 72 + (value - 22) * 2 : 16 + (value - 18) * 14;
      block.style.setProperty('--strength', strength + '%');
      blocks.append(block);
    });
    return blocks;
  }

  // The program before midnight can differ even for days with identical start times.
  // Leave the first interval empty if the previous day hasn't been reported.
  function timeline(d, days, selected, rows) {
    const root = el('div', 'timeline day');
    if (!rows?.length) return root;
    const starts = new Map();
    for (const day of selected) {
      const start = midnight(days, day, selected, rows);
      if (!starts.has(start)) starts.set(start, []);
      starts.get(start).push(day);
    }
    if (!starts.size) starts.set(undefined, []);
    const info = weekLabel('', 'slot-info');
    info.role = 'status';
    const split = starts.size > 1;
    root.classList.toggle('split', split);
    for (const [start, group] of starts) {
      const label = split ? dayNames(group) : '';
      if (split) root.append(weekLabel(label));
      root.append(temperatureBlocks(d, rows, start, label, info));
    }
    const times = el('div', 'times');
    for (const hour of [0, 6, 12, 18, 24]) {
      const tick = el('span', '', { textContent: String(hour).padStart(2, '0') + ':00' });
      tick.style.left = hour / 24 * 100 + '%';
      times.append(tick);
    }
    root.append(times, info);
    trackSlots(root, info);
    return root;
  }

  function weekViewer(dialog, d) {
    const root = weekRoot(d);
    const t = d.text;
    let previous;
    const update = (now) => {
      const days = readWeek(now);
      const auto = now.climate.state === 'auto';
      const signature = JSON.stringify([auto, days]);
      if (previous === signature) return;
      previous = signature;
      const empty = days.every((day) => !day.rows);
      const grid = el('div', empty ? 'calendar empty' : 'calendar');
      const info = weekLabel(empty ? '' : t.slotHint, 'slot-info hint');
      info.role = 'status';
      grid.append(el('div'));
      for (const day of days) grid.append(el('div', '', { textContent: day.short.slice(0, 2), title: day.long }));
      const hours = el('div', 'hours');
      for (let h = 0; h <= 24; h += 3) hours.append(el('div', '', { textContent: String(h).padStart(2, '0') }));
      grid.append(hours);
      trackSlots(grid, info);
      for (const day of days) {
        const start = midnight(days, day);
        if (day.rows || (day.writable && start != null)) {
          grid.append(temperatureBlocks(now, day.rows || [], start, day.long, info, true));
        } else {
          const column = el('div', 'blocks');
          column.append(el('span', 'missing', { textContent: day.writable ? '–' : '!', title: day.writable ? t.emptyWeek : t.unreadable }));
          grid.append(column);
        }
      }
      root.replaceChildren(grid, info);
      if (!auto) {
        const warning = el('ha-alert', '', { alertType: 'warning' });
        const mode = now.hass.formatEntityState(now.climate, 'auto');
        warning.append(el('strong', '', { textContent: t.inactiveWeek }), el('br'),
          t.followWeek.replace('{mode}', t.mode).replace('{auto}', mode));
        root.prepend(warning);
      }
      const unavailable = days.filter((day) => !day.writable);
      if (unavailable.length) root.append(weekLabel(dayNames(unavailable) + ' · ' + t.unreadable, 'warning'));
      if (empty && !unavailable.length) root.append(weekLabel(t.emptyWeek));
      if (days.some((day) => !day.rows)) root.append(weekLabel(t.needWeek));
      if (days.some((day) => day.writable)) {
        root.append(weekButton(t.editWeek, () => dialog._openPage(editWeek(dialog, dialog._d), () => t.editWeek), 'primary'));
      }
    };
    return { rows: [{ root, update }] };
  }

  function importSources(hass, destination) {
    const sources = new Map();
    const current = hass.entities[destination]?.device_id;
    for (const [id, entry] of Object.entries(hass.entities)) {
      if (!id.startsWith('climate.') || entry.hidden || entry.device_id === current ||
          !isBoschWeek(hass.devices[entry.device_id]) || !isKnown(hass.states[id])) continue;
      const ids = functionsOf(hass, id);
      const days = readWeek({ language: hass.language, get: (key) => hass.states[ids[key]] });
      if (days.every((day) => day.writable) && days.some((day) => day.rows)) {
        sources.set(id, { name: hass.states[id].attributes.friendly_name || id, days });
      }
    }
    return sources;
  }

  function importDialog(dialog, apply) {
    const t = dialog._d.text;
    const modal = el('ha-dialog', 'week-import', { type: 'alert', open: true, width: 'small', headerTitle: t.importWeek });
    const picker = el('ha-control-select-menu', '', { ariaLabel: t.entity, showArrow: true, hideLabel: true });
    const notice = el('ha-alert', '', { alertType: 'info' });
    const actions = el('footer', '', { slot: 'footer' });
    const close = () => { modal.open = false; };
    const accept = el('ha-button', '', { textContent: t.importDraft, onclick: () => {
      const source = sources().get(picker.value);
      if (!modal.open || !dialog._dialog.open) return;
      if (!source) { update(); return; }
      close();
      apply(source.days);
    } });
    const sources = () => importSources(dialog._hass, dialog._d.climate.entity_id);
    let lastChoices;
    const update = () => {
      const choices = sources();
      const signature = JSON.stringify([...choices].map(([id, source]) => [id, source.name]));
      if (signature === lastChoices) return;
      lastChoices = signature;
      const previous = picker.value;
      picker.options = [{ value: '', label: t.entity }, ...Array.from(choices, ([value, source]) => ({ value, label: source.name }))];
      picker.value = choices.has(previous) ? previous : '';
      picker.disabled = !choices.size;
      accept.disabled = !picker.value;
      notice.textContent = choices.size ? t.importHint : t.noSource;
    };
    picker.addEventListener('wa-select', (event) => {
      picker.value = event.detail.item.value;
      accept.disabled = !picker.value;
    });
    actions.append(el('ha-button', '', { appearance: 'plain', textContent: t.cancelImport, onclick: close }), accept);
    modal.append(picker, notice, actions);
    modal.addEventListener('closed', () => modal.remove(), { once: true });
    dialog.shadowRoot.append(modal);
    update();
    return () => { if (modal.isConnected && modal.open) update(); };
  }

  // This page owns the draft. Leaving it discards all local assignments.
  function editWeek(dialog, d) {
    const t = d.text;
    const root = weekRoot(d);
    const original = readWeek(d);
    const days = original.map((day) => ({ ...day }));
    const missingAlert = el('ha-alert', '', { alertType: 'warning', hidden: true });
    const status = weekLabel('');
    status.role = 'status';
    const save = weekButton(t.saveWeek, write, 'primary');
    const pending = () => days.filter((day) => day.value !== original[day.index].value);
    const unchanged = (day, now) => {
      return dialog._d.boschWeek && !dialog._d.gone && now.writable && now.id === day.id && now.raw === day.raw;
    };
    const stillCurrent = (changed) => {
      const current = readWeek(dialog._d);
      return changed.every((day) => unchanged(day, current[day.index]));
    };
    let refreshImport;
    let busy = false;
    let checkReport;
    const update = () => {
      if (busy) { checkReport?.(); return; }
      refreshImport?.();
      const changed = pending();
      const missing = days.filter((day) => !day.rows);
      const stale = !stillCurrent(days);
      save.disabled = !changed.length || !!missing.length || stale;
      missingAlert.hidden = !missing.length;
      missingAlert.textContent = t.missingWeek.replace('{days}', dayNames(missing));
      status.hidden = !!missing.length;
      status.className = stale ? 'failure' : 'hint';
      status.textContent = stale ? t.stale :
        changed.length ? t.changesFor + ' · ' + dayNames(changed) : t.sameWeek;
    };
    const open = (group) => {
      const apply = (targets, selected, rows) => {
        for (const day of targets) {
          day.rows = selected.has(day) ? rows : null;
          day.value = day.rows && encodeWeek(day.rows);
        }
        dialog._goBack();
        render();
      };
      dialog._openPage(weekEditor(dialog, d, days, original, group, apply), () => group.length ? t.editBlock : t.addBlock);
    };
    const render = () => {
      const load = weekButton(t.importWeek, () => {
        refreshImport = importDialog(dialog, (source) => {
          if (!active() || busy) return;
          for (const day of days) {
            const { rows, value } = source[day.index];
            if (rows) Object.assign(day, { rows, value });
          }
          render();
        });
      });
      load.disabled = days.some((day) => !day.writable);
      root.replaceChildren(load);
      const editable = days.filter((day) => day.writable);
      const free = editable.filter((day) => !day.rows);
      for (const group of groupWeek(editable.filter((day) => day.rows))) {
        const button = weekButton(dayNames(group), () => open(group), 'group');
        button.append(el('ha-icon', '', { icon: 'mdi:chevron-right' }));
        root.append(button, timeline(d, days, group, group[0].rows), el('hr'));
      }
      if (free.length) root.append(weekLabel(t.freeDays + ' · ' + dayNames(free)), weekButton(t.addBlock, () => open([])));
      const unavailable = days.filter((day) => !day.writable);
      if (unavailable.length) root.append(weekLabel(dayNames(unavailable) + ' · ' + t.unreadable, 'warning'));
      if (pending().some((day) => !original[day.index].rows)) root.append(weekLabel(t.blank, 'warning'));
      root.append(status, missingAlert, save);
      update();
    };
    render();
    // Wait for the heater to report each changed day before sending another.
    const active = () => root.isConnected && dialog._views.at(-1)?.nodes[0].contains(root);
    async function write() {
      if (busy || save.disabled || !active() || !stillCurrent(days) || days.some((day) => !day.rows?.length)) return;
      busy = save.disabled = true;
      for (const button of root.querySelectorAll('button')) button.disabled = true;
      const confirmed = [];
      for (const day of pending()) {
        if (!active()) return;
        status.textContent = t.keepOpen;
        save.textContent = t.savingDay.replace('{day}', day.long);
        try {
          if (!stillCurrent([day])) throw new Error();
          const expected = day.value;
          await dialog._hass.callService('text', 'set_value', { entity_id: day.id, value: expected });
          await new Promise((resolve, reject) => {
            const timeout = setTimeout(reject, 30000);
            checkReport = () => {
              const now = readWeek(dialog._d)[day.index];
              if (now.id === day.id && now.value === expected) {
                clearTimeout(timeout);
                resolve();
              }
            };
            checkReport();
          });
          confirmed.push(day.short);
        } catch {
          save.textContent = t.unconfirmed;
          status.className = 'failure';
          status.textContent = [confirmed.length && t.confirmed + ' · ' + confirmed.join(', '), day.long + ' · ' + t.unconfirmed].filter(Boolean).join(' — ');
          return;
        } finally {
          checkReport = undefined;
        }
      }
      if (active()) dialog._goBack();
    }
    return { rows: [{ root, update }] };
  }

  function weekEditor(dialog, d, days, original, group, apply) {
    const t = d.text;
    const root = weekRoot(d);
    const selected = new Set(group);
    const picker = el('div', 'days');
    const changes = el('div', 'week');
    const add = weekButton('+ ' + t.addTime, () => addRow('', 20));
    const message = weekLabel('');
    const preview = el('div', 'block-preview');
    message.role = 'status';
    const done = weekButton(t.saveBlock, () => {
      const proposed = selected.size ? parseWeek(encodeWeek(values())) : null;
      const targets = changed(proposed, days);
      if (!targets.length) return;
      apply(targets, selected, proposed);
    }, 'primary');
    const values = () => [...changes.children].map((row) => row.read());
    const changed = (proposed, baseline) => {
      if (selected.size && !proposed) return [];
      const value = proposed && encodeWeek(proposed);
      return days.filter((day) => {
        if (!selected.has(day) && !group.includes(day)) return false;
        return baseline[day.index].value !== (selected.has(day) ? value : null);
      });
    };
    const validate = () => {
      const rows = values();
      add.disabled = rows.length >= 10;
      const duplicate = rows.some(({ time }, i) => time && rows.slice(0, i).some((other) => other.time === time));
      const complete = rows.filter((row) => row.time);
      const proposed = parseWeek(encodeWeek(complete));
      const previewDays = days.map((day) => group.includes(day) && !selected.has(day) ? { ...day, rows: null } : day);
      const graph = timeline(d, previewDays, days.filter((day) => selected.has(day)), proposed);
      preview.replaceChildren(...(graph.childElementCount ? [el('hr'), graph] : []));
      // Show differences from the heater even when this block was already saved in the draft.
      const valid = complete.length === rows.length && proposed;
      const targets = changed(valid, original);
      message.textContent = !selected.size && group.length ? t.freeDays + ' · ' + dayNames(group) : duplicate ? t.duplicate : !selected.size ? t.chooseDays :
        !rows.length || rows.some((row) => !row.time) ? t.addTime : targets.length ? t.changesFor + ' · ' + dayNames(targets) : t.sameWeek;
      message.className = duplicate ? 'failure' : 'hint';
      done.disabled = !changed(valid, days).length;
    };
    for (const day of days) {
      const button = weekButton(day.short.slice(0, 2), () => {
        if (selected.has(day)) selected.delete(day);
        else selected.add(day);
        button.ariaPressed = String(selected.has(day));
        validate();
      });
      button.ariaLabel = day.long;
      button.ariaPressed = String(selected.has(day));
      const taken = day.writable && !!day.rows && !group.includes(day);
      button.disabled = !day.writable || taken;
      if (taken) {
        button.classList.add('taken');
        button.ariaDescription = t.taken;
      }
      picker.append(button);
    }
    function addRow(time, value) {
      const row = el('div', 'change');
      const input = el('input', '', { type: 'time', value: time, required: true, ariaLabel: t.startTime, oninput: validate });
      const target = el('ha-control-number-buttons', '', { min: 5, max: 30, step: 0.5, unit: '°C', value, locale: d.hass.locale,
        formatOptions: { maximumFractionDigits: 1 } });
      target.addEventListener('value-changed', (event) => {
        target.value = Math.round(event.detail.value * 2) / 2;
        validate();
      });
      const remove = weekButton('', () => { row.remove(); validate(); add.focus(); }, 'remove');
      remove.ariaLabel = t.removeTime;
      remove.append(el('ha-icon', '', { icon: 'mdi:close' }));
      row.read = () => ({ time: input.value, value: target.value });
      row.append(input, target, remove);
      changes.append(row);
      validate();
      if (!time && input.isConnected) input.focus();
    }
    const headings = el('div', 'change');
    headings.append(weekLabel(t.startTime), weekLabel(t.target));
    root.append(weekLabel(t.chooseDays), picker);
    if (picker.querySelector('.taken')) {
      const hint = weekLabel(t.taken);
      hint.append(el('br'), t.moveDay);
      root.append(hint);
    }
    root.append(el('hr'), headings, changes, add, preview, weekLabel(t.carry), el('hr'), message, done);
    for (const row of group[0]?.rows || [{ time: '', value: 20 }]) addRow(row.time, row.value);
    return { rows: [{ root }] };
  }

  const HEIGHT = 137.54; // History plot and SVG coordinates, in pixels.
  const STYLE = `${BASE_STYLE} ${WEEK_STYLE}
    ${powerHeadingStyle('heater')}
    .heater-estimate strong { color: color-mix(in srgb, var(--color) 65%, var(--primary-text-color)); }
    .heater-estimate > div[hidden] { display: none; }
    /* Another card inside the pop-up, without a frame of its own. */
    .scheduler { margin: 0 -16px; --ha-card-border-width: 0; --ha-card-box-shadow: none; --ha-card-background: transparent; }
    /* What the schedules plan for today. */
    .pictures { display: flex; flex-direction: column; gap: 14px; }
    .pictures:not(:has(> :not(hr, [hidden]))) { display: none; }
    /* Match ha-more-info-logbook and account for its own horizontal padding. */
    .history-heading { display:flex; align-items:center; justify-content:space-between; gap:8px;
      font-family:var(--ha-font-family-body); font-size:var(--ha-font-size-m); font-weight:var(--ha-font-weight-normal);
      line-height:var(--ha-line-height-normal); -webkit-font-smoothing:var(--ha-font-smoothing); }
    .history-heading h2 { margin:0; font-size:var(--ha-font-size-xl); font-weight:var(--ha-font-weight-medium); }
    .history-heading a { color:var(--primary-color); text-decoration:underline; }
    .temperatures + ha-more-info-logbook { margin:var(--ha-space-4, 16px) calc(-1 * var(--ha-space-6, 24px)) 0; }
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
    .plot { position: relative; height: ${HEIGHT}px; margin-right: 30px; touch-action: pan-y; cursor: crosshair; user-select: none; -webkit-user-select: none;
      -webkit-touch-callout: none; border-radius: 4px; }
    .plot:focus { outline: none; }
    .plot:focus-visible { box-shadow: 0 0 0 2px var(--divider-color); }
    .plot svg { display: block; width: 100%; height: ${HEIGHT}px; }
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
    ha-control-number-buttons { --feature-height: 36px; --control-number-buttons-focus-color: var(--color); --control-number-buttons-border-radius: 12px; }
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

  const EDITOR_STYLE = `${EDITOR_BASE_STYLE}
    .setup { display: flex; flex-direction: column; align-items: flex-start; gap: 12px; }
    .setup p, .setup ul { margin: 0; line-height: 20px; }
    .setup ul { padding-inline-start: 20px; }
    .setup a { color: var(--primary-color); line-height: 20px; }
    .setup .error { color: var(--error-color); }
  `;

  // ================================================================ heater: data

  const HEAT = 'var(--state-climate-heat-color, var(--deep-orange-color, #ff6f22))';

  // The words Home Assistant has no translation for. Everything else comes from it.
  const TEXT = {
    en: { boost: 'Boost', stop: 'Stop', upTo: 'up to {n}', schedule: 'Schedule', editSchedules: 'Edit schedules', at: '{v} at {t}', today: 'Schedule today', history: 'History', now: 'now',
      manualMode: 'Manual mode', paused: 'Heating paused', windowOpen: 'Window open', windowHeating: 'Window open while heating', batteryLow: 'Battery low', batteries: 'Replace batteries', needsCalibration: 'Valve needs calibration', fault: 'Heater fault',
      controls: 'Controls', display: 'Display', childLock: 'Child lock', windowMode: 'Pause heating now', windowModeHint: 'to air the room', shows: 'Display shows', room: 'Room', target: 'Target', brightness: 'Display brightness', displayOff: 'Display stays on', rotate: 'Upside down',
      offset: 'Temperature offset', sensor: 'External room sensor', valve: 'Valve open', calibration: 'Valve calibration', requested: 'Calibration requested', calibrate: 'Calibrate', calibrateAsk: 'Calibrate the valve now? The heater moves its valve for a few minutes.',
      adapt: { none: 'Not done yet', ready_to_calibrate: 'Needed', calibration_in_progress: 'Running', error: 'Failed', success: 'Done' }, battery: 'Battery',
      changed: 'Target last set', sources: { manual: 'on the heater', schedule: 'by its own schedule', externally: 'by Home Assistant' },
      weekly: 'Heater schedule',
      inactiveWeek: 'Schedule inactive', followWeek: 'Set {mode} to {auto} to follow this schedule.',
      slotHint: 'Tap or drag to see details.',
      importWeek: 'Import from another heater', importDraft: 'Import', cancelImport: 'Cancel',
      importHint: 'Only scheduled days are copied into your draft. Other days stay unchanged.',
      noSource: 'No other compatible heater has a schedule.',
      missingWeek: 'To save, add a schedule for {days}.',
      editWeek: 'Edit schedule',
      addBlock: 'Add block',
      editBlock: 'Edit block',
      taken: 'Crossed-out days belong to another block.',
      freeDays: 'Unassigned',
      moveDay: 'To move a day, deselect it in its current block first.',
      saveBlock: 'Save block', emptyWeek: 'No schedule reported', everyDay: 'Every day',
      carry: 'Each target stays until the next change, even across days.',
      blank: 'No times reported. Saving replaces any schedule on these days.',
      unreadable: 'Unavailable or invalid schedule',
      needWeek: 'Set all seven days before using Auto.',
      chooseDays: 'Apply to',
      startTime: 'Start time',
      addTime: 'Add time',
      removeTime: 'Remove time',
      duplicate: 'Use each time only once.',
      changesFor: 'Changes for',
      keepOpen: 'Keep this page open while saving.',
      sameWeek: 'No changes',
      saveWeek: 'Save to heater',
      savingDay: 'Saving {day}',
      stale: 'Schedule changed or unavailable. Reopen the editor.',
      confirmed: 'Confirmed',
      unconfirmed: 'Not confirmed. Check the week before retrying.', weeklyHint: 'Used in Auto mode',
      showPowerButton: 'Show power button',
      popup: 'Pop-up', showBar: 'Schedule bar', barHint: 'Shown on days with an active schedule for this heater.', entity: 'Heater', windows: 'Windows', windowsHint: 'Default: the window sensors in the same room. An open one is shown while the heater is on.', times: 'Times on the buttons',
      content: 'Default: heating and room temperature. A problem takes their place.', cAction: 'Heating or idle', cRoom: 'Room temperature', cTarget: 'Target temperature', cNext: 'Next schedule change', cValve: 'Valve open',
      why: 'This heater ends a boost by itself after 5 minutes. For longer times, Home Assistant has to keep it going.', creates: 'This will be created:', aTimer: 'a timer for this heater', aScript: 'a script for all heaters', howBoost: 'How the boost works', setUp: 'Set up boost', ready: 'Longer boosts are set up for this heater and work right away, even without saving the card.', newer: 'There is a newer version of the script.', renew: 'Update script', remove: 'Remove boost', sure: 'Really remove?',
      noBoost: 'This heater has no boost.', admin: 'Only an administrator can set this up.', foreign: 'There already is another script called heater_boost, so nothing was changed.', failed: 'That did not work: {e}' },
    de: { boost: 'Boost', stop: 'Stopp', upTo: 'bis zu {n}', schedule: 'Zeitplan', editSchedules: 'Zeitpläne bearbeiten', at: '{v} um {t}', today: 'Zeitplan heute', history: 'Verlauf', now: 'jetzt',
      manualMode: 'Manueller Modus', paused: 'Heizen pausiert', windowOpen: 'Fenster offen', windowHeating: 'Fenster offen beim Heizen', batteryLow: 'Batterie schwach', batteries: 'Batterien wechseln', needsCalibration: 'Ventil muss kalibriert werden', fault: 'Fehler am Thermostat',
      controls: 'Bedienung', display: 'Display', childLock: 'Kindersicherung', windowMode: 'Heizen jetzt pausieren', windowModeHint: 'zum Lüften', shows: 'Display zeigt', room: 'Raum', target: 'Ziel', brightness: 'Displayhelligkeit', displayOff: 'Display bleibt an', rotate: 'Kopfüber',
      offset: 'Temperaturkorrektur', sensor: 'Externer Raumsensor', valve: 'Ventil offen', calibration: 'Ventilkalibrierung', requested: 'Kalibrierung angefordert', calibrate: 'Kalibrieren', calibrateAsk: 'Ventil jetzt kalibrieren? Das Thermostat bewegt das Ventil einige Minuten lang.',
      adapt: { none: 'Noch nicht erfolgt', ready_to_calibrate: 'Nötig', calibration_in_progress: 'Läuft', error: 'Fehlgeschlagen', success: 'Erledigt' }, battery: 'Batterie',
      changed: 'Ziel zuletzt gesetzt', sources: { manual: 'am Thermostat', schedule: 'vom eigenen Zeitplan', externally: 'von Home Assistant' },
      weekly: 'Heizplan',
      inactiveWeek: 'Heizplan inaktiv', followWeek: 'Stelle {mode} auf {auto}, um den Heizplan zu nutzen.',
      slotHint: 'Für Details tippen oder ziehen.',
      importWeek: 'Von anderer Heizung importieren', importDraft: 'Importieren', cancelImport: 'Abbrechen',
      importHint: 'Nur Tage mit Heizplan werden in deinen Entwurf übernommen. Andere Tage bleiben unverändert.',
      noSource: 'Keine andere passende Heizung hat einen Heizplan.',
      missingWeek: 'Zum Speichern fehlt der Heizplan für {days}.',
      editWeek: 'Heizplan bearbeiten',
      addBlock: 'Block hinzufügen',
      editBlock: 'Block bearbeiten',
      taken: 'Durchgestrichene Tage gehören zu einem anderen Block.',
      freeDays: 'Nicht zugewiesen',
      moveDay: 'Um einen Tag zu verschieben, wähle ihn zuerst in seinem Block ab.',
      saveBlock: 'Block speichern', emptyWeek: 'Kein Heizplan gemeldet', everyDay: 'Jeden Tag',
      carry: 'Jede Temperatur gilt bis zur nächsten Änderung, auch über mehrere Tage.',
      blank: 'Keine Zeiten gemeldet. Speichern ersetzt bestehende Pläne dieser Tage.',
      unreadable: 'Nicht verfügbar oder ungültiger Plan',
      needWeek: 'Vor dem Automatikbetrieb alle sieben Tage einrichten.',
      chooseDays: 'Anwenden auf',
      startTime: 'Startzeit',
      addTime: 'Zeit hinzufügen',
      removeTime: 'Zeit entfernen',
      duplicate: 'Jede Uhrzeit nur einmal verwenden.',
      changesFor: 'Änderungen für',
      keepOpen: 'Diese Seite beim Speichern geöffnet lassen.',
      sameWeek: 'Keine Änderungen',
      saveWeek: 'Im Thermostat speichern',
      savingDay: 'Speichere {day}',
      stale: 'Plan geändert oder nicht verfügbar. Editor erneut öffnen.',
      confirmed: 'Bestätigt',
      unconfirmed: 'Nicht bestätigt. Vor erneutem Versuch die Woche prüfen.', weeklyHint: 'Gilt im Modus Auto',
      showPowerButton: 'Ein/Aus-Taste anzeigen',
      popup: 'Pop-up', showBar: 'Zeitplan-Balken', barHint: 'Erscheint an Tagen mit einem aktiven Zeitplan für dieses Thermostat.', entity: 'Thermostat', windows: 'Fenster', windowsHint: 'Standard: die Fenstersensoren im selben Raum. Ein offenes wird angezeigt, solange geheizt wird.', times: 'Zeiten auf den Tasten',
      content: 'Standard: Heizen und Raumtemperatur. Ein Problem steht an ihrer Stelle.', cAction: 'Heizt oder inaktiv', cRoom: 'Raumtemperatur', cTarget: 'Zieltemperatur', cNext: 'Nächste Änderung im Zeitplan', cValve: 'Ventil offen',
      why: 'Dieses Thermostat beendet einen Boost nach 5 Minuten selbst. Für längere Zeiten muss Home Assistant ihn fortsetzen.', creates: 'Das wird angelegt:', aTimer: 'ein Timer für dieses Thermostat', aScript: 'ein Skript für alle Thermostate', howBoost: 'So funktioniert der Boost', setUp: 'Boost einrichten', ready: 'Längere Boosts sind für dieses Thermostat eingerichtet und funktionieren sofort, auch ohne die Karte zu speichern.', newer: 'Es gibt eine neuere Version des Skripts.', renew: 'Skript aktualisieren', remove: 'Boost entfernen', sure: 'Wirklich entfernen?',
      noBoost: 'Dieses Thermostat hat keinen Boost.', admin: 'Das kann nur ein Administrator einrichten.', foreign: 'Es gibt schon ein anderes Skript namens heater_boost. Es wurde nichts geändert.', failed: 'Das hat nicht geklappt: {e}' },
    es: { boost: 'Boost', stop: 'Parar', upTo: 'hasta {n}', schedule: 'Horario', editSchedules: 'Editar horarios', at: '{v} a las {t}', today: 'Horario de hoy', history: 'Historial', now: 'ahora',
      manualMode: 'Modo manual', paused: 'Calefacción en pausa', windowOpen: 'Ventana abierta', windowHeating: 'Ventana abierta al calentar', batteryLow: 'Batería baja', batteries: 'Cambiar pilas', needsCalibration: 'Hay que calibrar la válvula', fault: 'Fallo del termostato',
      controls: 'Controles', display: 'Pantalla', childLock: 'Bloqueo infantil', windowMode: 'Pausar calefacción ahora', windowModeHint: 'para ventilar', shows: 'La pantalla muestra', room: 'Actual', target: 'Objetivo', brightness: 'Brillo de pantalla', displayOff: 'Pantalla encendida', rotate: 'Boca abajo',
      offset: 'Corrección de temperatura', sensor: 'Sensor externo', valve: 'Válvula abierta', calibration: 'Calibración de válvula', requested: 'Calibración solicitada', calibrate: 'Calibrar', calibrateAsk: '¿Calibrar la válvula ahora? El termostato la moverá durante unos minutos.',
      adapt: { none: 'Sin hacer', ready_to_calibrate: 'Necesaria', calibration_in_progress: 'En curso', error: 'Fallida', success: 'Hecha' }, battery: 'Batería',
      changed: 'Último ajuste', sources: { manual: 'en el termostato', schedule: 'por su propio horario', externally: 'por Home Assistant' },
      weekly: 'Horario de calefacción',
      inactiveWeek: 'Horario inactivo', followWeek: 'Cambia {mode} a {auto} para seguir este horario.',
      slotHint: 'Toca o arrastra para ver detalles.',
      importWeek: 'Importar de otro radiador', importDraft: 'Importar', cancelImport: 'Cancelar',
      importHint: 'Solo se copian al borrador los días con horario. Los demás días no cambian.',
      noSource: 'Ningún otro radiador compatible tiene un horario.',
      missingWeek: 'Para guardar, añade un horario para {days}.',
      editWeek: 'Editar horario',
      addBlock: 'Añadir bloque',
      editBlock: 'Editar bloque',
      taken: 'Los días tachados pertenecen a otro bloque.',
      freeDays: 'Sin asignar',
      moveDay: 'Para mover un día, desmárcalo primero en su bloque.',
      saveBlock: 'Guardar bloque', emptyWeek: 'Sin horario registrado', everyDay: 'Todos los días',
      carry: 'La temperatura se mantiene hasta el próximo cambio, incluso de un día a otro.',
      blank: 'Sin horas registradas. Al guardar se sustituirán los horarios de esos días.',
      unreadable: 'Horario no disponible o inválido',
      needWeek: 'Configura los siete días antes de usar el modo automático.',
      chooseDays: 'Aplicar a',
      startTime: 'Inicio',
      addTime: 'Añadir hora',
      removeTime: 'Quitar hora',
      duplicate: 'No repitas la misma hora.',
      changesFor: 'Cambios para',
      keepOpen: 'Mantén esta página abierta mientras se guarda.',
      sameWeek: 'Sin cambios',
      saveWeek: 'Guardar en el termostato',
      savingDay: 'Guardando {day}',
      stale: 'Horario cambiado o no disponible. Vuelve a abrir el editor.',
      confirmed: 'Confirmado',
      unconfirmed: 'Sin confirmar. Revisa la semana antes de reintentar.', weeklyHint: 'Se usa en modo Auto',
      showPowerButton: 'Mostrar botón de encendido',
      popup: 'Ventana emergente', showBar: 'Barra del horario', barHint: 'Aparece los días con un horario activo para este termostato.', entity: 'Termostato', windows: 'Ventanas', windowsHint: 'Por defecto: los sensores de ventana de la misma habitación. Se avisa si hay una abierta con la calefacción encendida.', times: 'Tiempos de los botones',
      content: 'Por defecto: calefacción y temperatura actual. Un problema ocupa su lugar.', cAction: 'Calentando o inactivo', cRoom: 'Temperatura actual', cTarget: 'Temperatura objetivo', cNext: 'Próximo cambio del horario', cValve: 'Válvula abierta',
      why: 'Este termostato termina el boost por sí mismo a los 5 minutos. Para más tiempo, Home Assistant tiene que mantenerlo.', creates: 'Se creará:', aTimer: 'un temporizador para este termostato', aScript: 'un script para todos los termostatos', howBoost: 'Cómo funciona el boost', setUp: 'Configurar boost', ready: 'Los boosts largos están configurados para este termostato y ya funcionan, incluso sin guardar la tarjeta.', newer: 'Hay una versión más nueva del script.', renew: 'Actualizar script', remove: 'Quitar boost', sure: '¿Quitar de verdad?',
      noBoost: 'Este termostato no tiene boost.', admin: 'Solo un administrador puede configurarlo.', foreign: 'Ya existe otro script llamado heater_boost. No se ha cambiado nada.', failed: 'No ha funcionado: {e}' },
    fr: { boost: 'Boost', stop: 'Arrêter', upTo: 'jusqu\'à {n}', schedule: 'Programme', editSchedules: 'Modifier les programmes', at: '{v} à {t}', today: 'Programme du jour', history: 'Historique', now: 'maintenant',
      manualMode: 'Mode manuel', paused: 'Chauffage en pause', windowOpen: 'Fenêtre ouverte', windowHeating: 'Fenêtre ouverte, chauffage allumé', batteryLow: 'Batterie faible', batteries: 'Remplacer les piles', needsCalibration: 'Vanne à calibrer', fault: 'Défaut du thermostat',
      controls: 'Commandes', display: 'Écran', childLock: 'Sécurité enfant', windowMode: 'Suspendre le chauffage', windowModeHint: 'maintenant, pour aérer', shows: 'L\'écran affiche', room: 'Pièce', target: 'Cible', brightness: 'Luminosité de l\'écran', displayOff: 'Écran allumé', rotate: 'À l\'envers',
      offset: 'Correction de température', sensor: 'Capteur externe', valve: 'Vanne ouverte', calibration: 'Calibrage de la vanne', requested: 'Calibrage demandé', calibrate: 'Calibrer', calibrateAsk: 'Calibrer la vanne maintenant ? Le thermostat la fait bouger pendant quelques minutes.',
      adapt: { none: 'Pas encore fait', ready_to_calibrate: 'Nécessaire', calibration_in_progress: 'En cours', error: 'Échoué', success: 'Fait' }, battery: 'Batterie',
      changed: 'Dernier réglage', sources: { manual: 'sur le thermostat', schedule: 'par son programme', externally: 'par Home Assistant' },
      weekly: 'Programme de chauffage',
      inactiveWeek: 'Programme inactif', followWeek: 'Réglez {mode} sur {auto} pour suivre ce programme.',
      slotHint: 'Touchez ou faites glisser pour voir les détails.',
      importWeek: 'Importer depuis un autre radiateur', importDraft: 'Importer', cancelImport: 'Annuler',
      importHint: 'Seuls les jours programmés sont copiés dans le brouillon. Les autres jours restent inchangés.',
      noSource: 'Aucun autre radiateur compatible n’a de programme.',
      missingWeek: 'Pour enregistrer, ajoutez un programme pour {days}.',
      editWeek: 'Modifier le programme',
      addBlock: 'Ajouter un bloc',
      editBlock: 'Modifier le bloc',
      taken: 'Les jours barrés appartiennent à un autre bloc.',
      freeDays: 'Non attribués',
      moveDay: 'Pour déplacer un jour, désélectionnez-le d’abord dans son bloc.',
      saveBlock: 'Enregistrer le bloc', emptyWeek: 'Aucun programme signalé', everyDay: 'Tous les jours',
      carry: 'La consigne reste active jusqu’au prochain changement, même d’un jour à l’autre.',
      blank: 'Aucun horaire reçu. Enregistrer remplacera les programmes de ces jours.',
      unreadable: 'Programme indisponible ou incorrect',
      needWeek: 'Réglez les sept jours avant de passer en mode automatique.',
      chooseDays: 'Appliquer à',
      startTime: 'Début',
      addTime: 'Ajouter une heure',
      removeTime: 'Supprimer cette heure',
      duplicate: 'Utilisez chaque heure une seule fois.',
      changesFor: 'Modifications pour',
      keepOpen: 'Gardez cette page ouverte pendant l’enregistrement.',
      sameWeek: 'Aucun changement',
      saveWeek: 'Enregistrer sur le thermostat',
      savingDay: 'Enregistrement de {day}',
      stale: 'Programme modifié ou indisponible. Rouvrez l’éditeur.',
      confirmed: 'Confirmé',
      unconfirmed: 'Non confirmé. Vérifiez la semaine avant de réessayer.', weeklyHint: 'Utilisé en mode Auto',
      showPowerButton: 'Afficher le bouton marche/arrêt',
      popup: 'Fenêtre contextuelle', showBar: 'Barre du programme', barHint: 'Affichée les jours où un programme est actif pour ce thermostat.', entity: 'Thermostat', windows: 'Fenêtres', windowsHint: 'Par défaut : les capteurs de fenêtre de la même pièce. Une fenêtre ouverte est signalée quand le chauffage est allumé.', times: 'Durées des boutons',
      content: 'Par défaut : chauffage et température de la pièce. Un problème prend leur place.', cAction: 'En chauffe ou inactif', cRoom: 'Température de la pièce', cTarget: 'Température cible', cNext: 'Prochain changement', cValve: 'Vanne ouverte',
      why: 'Ce thermostat arrête un boost de lui-même après 5 minutes. Pour plus longtemps, Home Assistant doit le prolonger.', creates: 'Seront créés :', aTimer: 'un minuteur pour ce thermostat', aScript: 'un script pour tous les thermostats', howBoost: 'Comment fonctionne le boost', setUp: 'Configurer le boost', ready: 'Les boosts plus longs sont configurés pour ce thermostat et fonctionnent déjà, même sans enregistrer la carte.', newer: 'Une version plus récente du script existe.', renew: 'Mettre à jour le script', remove: 'Supprimer le boost', sure: 'Vraiment supprimer ?',
      noBoost: 'Ce thermostat n\'a pas de boost.', admin: 'Seul un administrateur peut le configurer.', foreign: 'Un autre script nommé heater_boost existe déjà. Rien n\'a été modifié.', failed: 'Cela n\'a pas fonctionné : {e}' },
    it: { boost: 'Boost', stop: 'Ferma', upTo: 'fino a {n}', schedule: 'Programma', editSchedules: 'Modifica programmi', at: '{v} alle {t}', today: 'Programma di oggi', history: 'Cronologia', now: 'ora',
      manualMode: 'Modalità manuale', paused: 'Riscaldamento in pausa', windowOpen: 'Finestra aperta', windowHeating: 'Finestra aperta col riscaldamento', batteryLow: 'Batteria scarica', batteries: 'Sostituisci le batterie', needsCalibration: 'Valvola da calibrare', fault: 'Guasto del termostato',
      controls: 'Comandi', display: 'Schermo', childLock: 'Blocco bambini', windowMode: 'Sospendi riscaldamento', windowModeHint: 'subito, per arieggiare', shows: 'Lo schermo mostra', room: 'Stanza', target: 'Obiettivo', brightness: 'Luminosità schermo', displayOff: 'Schermo acceso', rotate: 'Capovolto',
      offset: 'Correzione temperatura', sensor: 'Sensore esterno', valve: 'Valvola aperta', calibration: 'Calibrazione valvola', requested: 'Calibrazione richiesta', calibrate: 'Calibra', calibrateAsk: 'Calibrare la valvola adesso? Il termostato la muove per qualche minuto.',
      adapt: { none: 'Non ancora fatta', ready_to_calibrate: 'Necessaria', calibration_in_progress: 'In corso', error: 'Non riuscita', success: 'Fatta' }, battery: 'Batteria',
      changed: 'Ultima impostazione', sources: { manual: 'sul termostato', schedule: 'dal suo programma', externally: 'da Home Assistant' },
      weekly: 'Programma di riscaldamento',
      inactiveWeek: 'Programma inattivo', followWeek: 'Imposta {mode} su {auto} per seguire il programma.',
      slotHint: 'Tocca o trascina per i dettagli.',
      importWeek: 'Importa da un altro radiatore', importDraft: 'Importa', cancelImport: 'Annulla',
      importHint: 'Solo i giorni programmati vengono copiati nella bozza. Gli altri giorni restano invariati.',
      noSource: 'Nessun altro radiatore compatibile ha un programma.',
      missingWeek: 'Per salvare, aggiungi un programma per {days}.',
      editWeek: 'Modifica programma',
      addBlock: 'Aggiungi blocco',
      editBlock: 'Modifica blocco',
      taken: 'I giorni barrati appartengono a un altro blocco.',
      freeDays: 'Non assegnati',
      moveDay: 'Per spostare un giorno, deselezionalo prima nel suo blocco.',
      saveBlock: 'Salva blocco', emptyWeek: 'Nessun programma segnalato', everyDay: 'Ogni giorno',
      carry: 'La temperatura resta fino alla modifica successiva, anche da un giorno all’altro.',
      blank: 'Nessun orario ricevuto. Il salvataggio sostituisce i programmi di questi giorni.',
      unreadable: 'Programma non disponibile o non valido',
      needWeek: 'Imposta tutti i sette giorni prima di usare la modalità automatica.',
      chooseDays: 'Applica a',
      startTime: 'Inizio',
      addTime: 'Aggiungi orario',
      removeTime: 'Rimuovi orario',
      duplicate: 'Usa ogni orario una sola volta.',
      changesFor: 'Modifiche per',
      keepOpen: 'Tieni aperta questa pagina durante il salvataggio.',
      sameWeek: 'Nessuna modifica',
      saveWeek: 'Salva nel termostato',
      savingDay: 'Salvataggio di {day}',
      stale: 'Programma cambiato o non disponibile. Riapri l’editor.',
      confirmed: 'Confermato',
      unconfirmed: 'Non confermato. Controlla la settimana prima di riprovare.', weeklyHint: 'Usato in modalità Auto',
      showPowerButton: 'Mostra pulsante di accensione',
      popup: 'Finestra popup', showBar: 'Barra del programma', barHint: 'Appare nei giorni con un programma attivo per questo termostato.', entity: 'Termostato', windows: 'Finestre', windowsHint: 'Predefinito: i sensori delle finestre nella stessa stanza. Una aperta viene segnalata con il riscaldamento acceso.', times: 'Durate sui pulsanti',
      content: 'Predefinito: riscaldamento e temperatura della stanza. Un problema prende il loro posto.', cAction: 'In riscaldamento o inattivo', cRoom: 'Temperatura della stanza', cTarget: 'Temperatura obiettivo', cNext: 'Prossimo cambio del programma', cValve: 'Valvola aperta',
      why: 'Questo termostato termina da solo un boost dopo 5 minuti. Per tempi più lunghi deve prolungarlo Home Assistant.', creates: 'Verranno creati:', aTimer: 'un timer per questo termostato', aScript: 'uno script per tutti i termostati', howBoost: 'Come funziona il boost', setUp: 'Configura boost', ready: 'I boost più lunghi sono configurati per questo termostato e funzionano già, anche senza salvare la scheda.', newer: 'C\'è una versione più recente dello script.', renew: 'Aggiorna script', remove: 'Rimuovi boost', sure: 'Rimuovere davvero?',
      noBoost: 'Questo termostato non ha il boost.', admin: 'Solo un amministratore può configurarlo.', foreign: 'Esiste già un altro script chiamato heater_boost. Non è stato modificato nulla.', failed: 'Non ha funzionato: {e}' },
    nl: { boost: 'Boost', stop: 'Stop', upTo: 'tot {n}', schedule: 'Schema', editSchedules: 'Schema\'s bewerken', at: '{v} om {t}', today: 'Schema vandaag', history: 'Geschiedenis', now: 'nu',
      manualMode: 'Handmatige modus', paused: 'Verwarmen gepauzeerd', windowOpen: 'Raam open', windowHeating: 'Raam open tijdens verwarmen', batteryLow: 'Batterij bijna leeg', batteries: 'Batterijen vervangen', needsCalibration: 'Klep moet gekalibreerd worden', fault: 'Storing in de thermostaat',
      controls: 'Bediening', display: 'Scherm', childLock: 'Kinderslot', windowMode: 'Verwarmen nu pauzeren', windowModeHint: 'om te luchten', shows: 'Scherm toont', room: 'Kamer', target: 'Doel', brightness: 'Helderheid scherm', displayOff: 'Scherm blijft aan', rotate: 'Ondersteboven',
      offset: 'Temperatuurcorrectie', sensor: 'Externe kamersensor', valve: 'Klep open', calibration: 'Klepkalibratie', requested: 'Kalibratie aangevraagd', calibrate: 'Kalibreren', calibrateAsk: 'De klep nu kalibreren? De thermostaat beweegt de klep een paar minuten.',
      adapt: { none: 'Nog niet gedaan', ready_to_calibrate: 'Nodig', calibration_in_progress: 'Bezig', error: 'Mislukt', success: 'Klaar' }, battery: 'Batterij',
      changed: 'Doel laatst ingesteld', sources: { manual: 'op de thermostaat', schedule: 'door eigen schema', externally: 'door Home Assistant' },
      weekly: 'Verwarmingsschema',
      inactiveWeek: 'Schema inactief', followWeek: 'Zet {mode} op {auto} om dit schema te volgen.',
      slotHint: 'Tik of sleep voor details.',
      importWeek: 'Importeren van een andere verwarming', importDraft: 'Importeren', cancelImport: 'Annuleren',
      importHint: 'Alleen dagen met een schema worden naar je concept gekopieerd. Andere dagen blijven ongewijzigd.',
      noSource: 'Geen andere geschikte verwarming heeft een schema.',
      missingWeek: 'Voeg een schema toe voor {days} om op te slaan.',
      editWeek: 'Schema bewerken',
      addBlock: 'Blok toevoegen',
      editBlock: 'Blok bewerken',
      taken: 'Doorgestreepte dagen horen bij een ander blok.',
      freeDays: 'Niet toegewezen',
      moveDay: 'Om een dag te verplaatsen, deselecteer je die eerst in het huidige blok.',
      saveBlock: 'Blok opslaan', emptyWeek: 'Geen schema gemeld', everyDay: 'Elke dag',
      carry: 'De temperatuur geldt tot de volgende wijziging, ook over meerdere dagen.',
      blank: 'Geen tijden ontvangen. Opslaan vervangt bestaande schema’s voor deze dagen.',
      unreadable: 'Schema niet beschikbaar of ongeldig',
      needWeek: 'Stel alle zeven dagen in voor gebruik van de automatische modus.',
      chooseDays: 'Toepassen op',
      startTime: 'Starttijd',
      addTime: 'Tijd toevoegen',
      removeTime: 'Tijd verwijderen',
      duplicate: 'Gebruik elke tijd maar één keer.',
      changesFor: 'Wijzigingen voor',
      keepOpen: 'Houd deze pagina open tijdens het opslaan.',
      sameWeek: 'Geen wijzigingen',
      saveWeek: 'Opslaan op thermostaat',
      savingDay: '{day} opslaan',
      stale: 'Schema gewijzigd of niet beschikbaar. Open de editor opnieuw.',
      confirmed: 'Bevestigd',
      unconfirmed: 'Niet bevestigd. Controleer de week voordat je het opnieuw probeert.', weeklyHint: 'Gebruikt in de modus Auto',
      showPowerButton: 'Aan/uit-knop tonen',
      popup: 'Pop-up', showBar: 'Schemabalk', barHint: 'Zichtbaar op dagen met een actief schema voor deze thermostaat.', entity: 'Thermostaat', windows: 'Ramen', windowsHint: 'Standaard: de raamsensoren in dezelfde kamer. Een open raam wordt getoond zolang de verwarming aan is.', times: 'Tijden op de knoppen',
      content: 'Standaard: verwarmen en kamertemperatuur. Een probleem komt ervoor in de plaats.', cAction: 'Verwarmt of inactief', cRoom: 'Kamertemperatuur', cTarget: 'Doeltemperatuur', cNext: 'Volgende wijziging in schema', cValve: 'Klep open',
      why: 'Deze thermostaat stopt een boost zelf na 5 minuten. Voor langere tijden moet Home Assistant hem laten doorgaan.', creates: 'Dit wordt aangemaakt:', aTimer: 'een timer voor deze thermostaat', aScript: 'een script voor alle thermostaten', howBoost: 'Zo werkt de boost', setUp: 'Boost instellen', ready: 'Langere boosts zijn ingesteld voor deze thermostaat en werken meteen, ook zonder de kaart op te slaan.', newer: 'Er is een nieuwere versie van het script.', renew: 'Script bijwerken', remove: 'Boost verwijderen', sure: 'Echt verwijderen?',
      noBoost: 'Deze thermostaat heeft geen boost.', admin: 'Alleen een beheerder kan dit instellen.', foreign: 'Er is al een ander script met de naam heater_boost. Er is niets gewijzigd.', failed: 'Dat is niet gelukt: {e}' },
  };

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
  const known = new Map();
  function functionsOf(hass, entity) {
    const { device_id: device } = hass.entities[entity] || {};
    if (!device) return {};
    const ids = Object.values(hass.entities).filter((e) => e.device_id === device && !e.hidden).map((e) => e.entity_id).sort();
    const key = JSON.stringify([device, ids]);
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

  const temperature = (hass, value) => `${decimal(value, hass.locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} ${hass.config.unit_system.temperature}`;

  // The times of a schedule are those of the home, wherever somebody looks at them.
  function formatTime(hass, date, options = {}) {
    return clockTime(hass, date, { timeZone: hass.config.time_zone, ...options });
  }

  // Only the hour, as "6 PM" or "18:00".
  function formatHour(hass, date, options) {
    const full = formatTime(hass, date, options);
    return /[^\d:.\s]/.test(full) ? formatTime(hass, date, { ...options, minute: undefined }) : full;
  }

  // Whether a schedule applies today. The integration takes workdays from a sensor with this name, if there is one.
  function isToday(hass, { attributes: { weekdays = [] } }) {
    const today = new Date().toLocaleDateString('en', { timeZone: hass.config.time_zone, weekday: 'short' }).toLowerCase();
    const sensor = hass.states['binary_sensor.workday_sensor'];
    const workday = isKnown(sensor) ? isOn(sensor) : !['sat', 'sun'].includes(today);
    return !weekdays.length || weekdays.some((day) => day === 'daily' || day === today || day === (workday ? 'workday' : 'weekend'));
  }

  // Those of the Scheduler integration, which lists the heaters of each schedule.
  function readSchedules(hass, entity, text) {
    const found = Object.values(hass.states).filter(({ entity_id: id, attributes: a }) => id.startsWith('switch.')
      && Array.isArray(a.timeslots) && Array.isArray(a.actions) && [a.entities].flat().includes(entity)).map((st) => {
      const { timeslots, actions, next_slot: next, next_trigger: trigger, current_slot: current } = st.attributes;
      const slots = timeslots.map((slot, i) => {
        const { service = '', data = {} } = actions[i] || {};
        const off = data.hvac_mode === 'off' || service.endsWith('turn_off');
        const [hour, minute] = String(slot).split(':').map(Number);
        const [from, to] = String(slot).split(' - ').map((part) => { const [h, m] = part.split(':').map(Number); return h * 60 + m; });
        return { from, to, off, degrees: off ? undefined : data.temperature, value: off ? text.off : data.temperature !== undefined ? temperature(hass, data.temperature) : '–',
          time: Number.isFinite(minute) ? formatTime(hass, new Date(Date.UTC(2025, 0, 1, hour, minute)), { timeZone: 'UTC' }) : String(slot) };
      });
      const on = st.state !== 'off' && !isGone(st);
      const full = hass.formatEntityName(st, { type: 'entity' }) || st.attributes.friendly_name || st.entity_id;
      const at = trigger && new Date(trigger);
      let change;
      if (on && at && slots[next]) {
        const day = (date) => date.toLocaleDateString('en', { timeZone: hass.config.time_zone });
        const { value } = slots[next];
        change = { at, text: day(at) === day(new Date()) ? text.at.replace('{v}', value).replace('{t}', formatTime(hass, at))
          : `${value} · ${formatTime(hass, at, { weekday: 'short' })}` };
      }
      return { st, id: st.entity_id, on, slots, current: on ? current : undefined, change, name: full.split(': ').pop() };
    });
    const next = found.map((s) => s.change).filter(Boolean).sort((a, b) => a.at - b.at)[0];
    return { list: found, next };
  }

  // Sensors of the class "door" are only used if chosen: in a kitchen, that can be the one of the oven.
  function readWindows(hass, config) {
    const area = areaOf(hass, config.entity);
    // Watch candidates in the room even before their state (and device class) arrives.
    const ids = config.windows ? [config.windows].flat()
      : Object.values(hass.entities).filter((e) => area && !e.hidden && e.entity_id.startsWith('binary_sensor.')
        && areaOf(hass, e.entity_id) === area).map((e) => e.entity_id);
    const open = ids.map((id) => hass.states[id]).filter((st) => isOn(st) &&
      (config.windows || ['window', 'opening'].includes(st.attributes.device_class)));
    return { ids, open };
  }

  function isBoschWeek(device) {
    return device?.model_id === 'BTH-RA' ||
      (device?.manufacturer === 'Bosch' && device.model === 'Radiator thermostat II');
  }

  function readHeater(hass, config) {
    const { states } = hass;
    const { entity } = config;
    const climate = states[entity];
    if (!climate) return { error: MISSING_ENTITY };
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
    const schedules = readSchedules(hass, entity, text);
    const device = hass.devices[hass.entities[entity]?.device_id];
    const boschWeek = isBoschWeek(device);
    const weekly = DAYS.map((day) => get(`weekly_schedule_${day}`)).filter(Boolean);
    const adapt = get('valve_adapt_status');
    const fault = get('error_state');
    const low = get('battery_low');
    const battery = get('battery');
    const batteryLevel = numberOf(battery);
    const batteryLow = batteryLevel === undefined ? isOn(low) : batteryLevel <= 10;
    const pause = get('window_detection');

    const problems = [];
    if (!gone) {
      if (isKnown(fault) && fault.state && fault.state !== 'ok') problems.push({ st: fault, icon: 'mdi:alert-circle', name: text.fault, state: hass.formatEntityState(fault) });
      if (batteryLow) problems.push({ warning: true, st: battery || low, icon: 'mdi:battery-alert', name: text.batteries, short: text.batteryLow, state: batteryLevel === undefined ? '' : percent(batteryLevel) });
      // Without the calibration, the heater does not know how far to open the valve.
      if (adapt && ['ready_to_calibrate', 'error'].includes(adapt.state)) problems.push({ st: adapt, icon: 'mdi:valve', name: text.needsCalibration });
      if (on && windows.open.length && !isOn(pause)) problems.push({ warning: true, st: windows.open[0], icon: 'mdi:window-open-variant', name: text.windowHeating, short: text.windowOpen, state: windows.open.map((st) => st.attributes.friendly_name).join(', ') });
    }
    bySeverity(problems);
    const actionText = action && action !== 'idle' && action !== 'off' ? hass.formatEntityAttributeValue(climate, 'hvac_action') : undefined;
    const roomText = Number.isFinite(room) ? temperature(hass, room) : undefined;
    const hot = on && (action ? ['heating', 'preheating'].includes(action) : climate.state === 'heat');
    const color = cssColor(config.color) || HEAT;
    return {
      settings: !!(adapt && get('valve_adapt_process')) || ['child_lock', 'window_detection', 'local_temperature_calibration', 'displayed_temperature',
        'display_brightness', 'display_switch_on_duration', 'display_orientation'].some((key) => get(key)),
      device: !!adapt || ['battery', 'pi_heating_demand', 'remote_temperature', 'setpoint_change_source', 'automatic_valve_adapt',
        'update', 'error_state'].some((key) => get(key)),
      hass, text, language, percent, climate, gone, on, action, actionText, roomText, target, hot, color, boost, windows, schedules, weekly, boschWeek, adapt, battery, pause, problems, get,
      temperature: (value) => temperature(hass, value),
      stateText: hass.formatEntityState(climate),
      active: hot || !!(boost && boost.active),
      modes: climate.attributes.hvac_modes || [],
      name: nameFor(hass, climate, config),
      structure: JSON.stringify([functions, Object.values(functions).filter((id) => states[id]), schedules.list.map((s) => s.id), climate.attributes.supported_features]),
      ids: [entity, 'binary_sensor.workday_sensor', ...Object.values(functions), timerOf(entity), `script.${SCRIPT}`, ...windows.ids,
        ...schedules.list.map((s) => s.id), ...Object.keys(hass.entities).filter((id) => id.startsWith('switch.') && !states[id])],
    };
  }

  // What the tile can say below its name. Anything else, such as an attribute, is left to Home Assistant.
  const STATE_CONTENT = { hvac_action: 'cAction', current_temperature: 'cRoom', temperature: 'cTarget', next_change: 'cNext', valve: 'cValve', last_changed: 'cChanged' };
  const DEFAULT_CONTENT = ['hvac_action', 'current_temperature'];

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
      const key = JSON.stringify([list, boost?.button.entity_id, !!boost?.left, id]);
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
      if (!this._config || !this._hass || !this._entity) { this.hidden = true; return; }
      const d = this._d = readHeater(this._hass, { entity: this._entity, color: this._color });
      this.hidden = !!d.error;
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

  const SCHEDULER_CARD = 'scheduler-card';
  const MODE_ICONS = { off: 'mdi:power', heat: 'mdi:fire', auto: 'mdi:thermostat-auto', heat_cool: 'mdi:sun-snowflake-variant', cool: 'mdi:snowflake', dry: 'mdi:water-percent', fan_only: 'mdi:fan' };

  // ================================================================ heater: the pictures in the pop-up

  const minutesOfDay = (hass) => {
    const [hour, minute] = new Date().toLocaleTimeString('en-GB', { timeZone: hass.config.time_zone, hour: '2-digit', minute: '2-digit' }).split(':').map(Number);
    return hour * 60 + minute;
  };

  function heaterToday(d) {
    if (!d.boschWeek || d.climate.state !== 'auto' || !d.weekly.length) return [];
    const days = readWeek(d);
    const weekday = new Date().toLocaleDateString('en', { weekday: 'long', timeZone: d.hass.config.time_zone });
    const day = days[DAYS.indexOf(weekday.toLowerCase())];
    if (!day.rows && !day.writable) return [];
    const start = midnight(days, day);
    const slots = (day.rows || []).map(({ time, value }) => {
      const [hour, minute] = time.split(':').map(Number);
      return { from: hour * 60 + minute, degrees: value };
    });
    if (start != null) slots.unshift({ from: 0, degrees: start });
    return slots;
  }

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

    update({ hass, color }, slots, title) {
      this.root.hidden = !slots.length;
      if (!slots.length) return;
      this.root.style.setProperty('--color', color);
      this.title.textContent = title;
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
        const block = el('span', current ? 'current' : '', { textContent: share < (known ? 8 : 12) ? '' : known ? `${decimal(slot.degrees, hass.locale)}°` : slot.value });
        block.style.left = `${(slot.from / DAY_MINUTES) * 100}%`;
        block.style.width = `${share}%`;
        // The warmer, the stronger.
        const strength = known ? 12 + (26 * (slot.degrees - lowest)) / range : 0;
        block.style.backgroundColor = current ? (slot.off ? OFF : 'var(--color)') : `color-mix(in srgb, var(--color) ${Math.round(strength)}%, transparent)`;
        return block;
      }));
      this.now.style.left = `${(now / DAY_MINUTES) * 100}%`;
      this.times.replaceChildren(...[0, 6, 12, 18, 24].map((hour) => {
        const node = el('span', '', { textContent: formatHour(hass, new Date(Date.UTC(2025, 0, 1, hour)), { timeZone: 'UTC' }) });
        node.style.left = `${(hour / 24) * 100}%`;
        return node;
      }));
    }
  }

  const DAY = 24 * 60 * 60 * 1000;
  const STEPS = 96; // One point of the line for every 15 minutes.
  const WIDTH = 1000; // Stretched to the width of the pop-up.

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
      this.root.append(this.plot, this.times, this.legend);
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
      const { hass } = this.d;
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
        const node = el('span', 'degrees', { textContent: `${decimal(value, hass.locale)}°` });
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
        const node = el('span', 'free', { textContent: formatHour(hass, date) });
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
      const { hass, text, temperature: degrees } = this.d;
      const part = (this.at + 0.5) / STEPS;
      const { target, off } = this.periods.find(({ from, to }) => from <= part && part < to) || {};
      const { left, top, width } = this.plot.getBoundingClientRect();
      this.line.style.left = this.dot.style.left = `${part * 100}%`;
      this.dot.style.top = `${this.height(value)}px`;
      this.plot.ariaValueNow = String(this.at);
      this.plot.ariaValueText = [formatTime(hass, new Date(this.start + part * DAY)), degrees(Math.round(value * 10) / 10),
        off ? text.off : target !== undefined && `${text.target} ${degrees(target)}`].filter(Boolean).join(' · ');
      this.bubble.show(left + part * width, top, this.plot.ariaValueText);
    }
  }

  // ================================================================ heater: the pop-up

  class HeaterDialog extends PagesDialog {
    connectedCallback() {
      super.connectedCallback();
      watchers.add(this);
      // The pictures move on with the time, and so do the minutes that are left of a boost.
      this._clocks = [setInterval(() => this.refresh(), 60000), setInterval(() => { if (this._d.boost && this._d.boost.left) this.refresh(); }, 10000)];
    }

    disconnectedCallback() {
      this._clocks.forEach(clearInterval);
      watchers.delete(this);
      super.disconnectedCallback();
    }

    // Home Assistant runs the action and asks first, if the action says so.
    _act(action) {
      this.dispatchEvent(new CustomEvent('hass-action', { detail: { config: { entity: this.params.config.entity, tap_action: action }, action: 'tap' }, bubbles: true, composed: true }));
    }

    _heaterWeek(d) {
      return d.boschWeek ? weekViewer(this, d) : this._weeklyPage(d);
    }

    _pages({ text, settings, device, schedules, weekly }) {
      return { settings: settings && [this._settingsPage, text.settings], device: device && [this._devicePage, text.device],
        weekly: weekly.length && [(now) => this._heaterWeek(now), text.weekly],
        schedule: schedules.list.length && [this._schedulePage, text.schedule] };
    }

    _heading({ text }) {
      const root = el('div', 'heater-heading');
      const icon = el('ha-icon', 'status-icon');
      const labels = el('div', 'heater-labels');
      const status = el('h2');
      const mode = el('p');
      const readings = el('div', 'heater-estimate');
      const reading = (name) => {
        const line = el('div');
        const value = el('strong');
        line.append(name, value);
        readings.append(line);
        return { line, value };
      };
      const room = reading(text.room);
      const valve = reading(text.valve);
      labels.append(status, mode);
      const summary = el('div');
      summary.append(icon, labels);
      // ClimateEntityFeature.TURN_OFF and TURN_ON. The thermostat chooses its own mode on wake.
      const canToggle = (st) => this.params.config.show_power_button !== false &&
        (st.attributes.supported_features & 384) === 384;
      const power = powerHeading(root, summary, readings, () => {
        const { climate, on } = this._d;
        if (isKnown(climate) && canToggle(climate))
          this._call('climate', on ? 'turn_off' : 'turn_on', { entity_id: climate.entity_id });
      });
      return { root, update: (d) => {
        const known = isKnown(d.climate);
        power(d.hass.localize('ui.card.tile.icon_toggle', { name: d.name }) || d.name, known, canToggle(d.climate));
        const paused = known && isOn(d.pause);
        const action = d.on && known && d.action && d.hass.formatEntityAttributeValue(d.climate, 'hvac_action');
        status.textContent = paused ? text.paused : action || d.stateText;
        const manual = d.boschWeek && d.climate.state === 'heat';
        mode.textContent = d.on && (paused || action) ? (manual ? text.manualMode : d.stateText) : '';
        icon.icon = known && !d.on ? 'mdi:radiator-off' : 'mdi:radiator';
        root.style.setProperty('--status-color', known && d.active && !paused ? d.color : OFF);
        root.style.setProperty('--color', known && d.on ? d.color : OFF);
        room.value.textContent = known && d.roomText || '—';
        const sensor = d.get('pi_heating_demand');
        const opening = numberOf(sensor);
        valve.line.hidden = !sensor;
        valve.value.textContent = known && opening !== undefined ? d.percent(opening) : '—';
      } };
    }

    _mainPage(d) {
      const { text } = d;
      const id = d.climate.entity_id;
      const has = (flag) => ((d.climate.attributes.supported_features || 0) & flag) !== 0;
      const list = this._problemRows(4);
      list.push(this._heading(d));
      list.push(this._row({ control: has(1) ? new Native({ type: 'target-temperature' }) : undefined, onInfo: { tap: () => this._openDetails(id) } }, (now) => ({
        name: text.target, icon: 'mdi:thermometer', color: now.on ? now.color : OFF, control: { id },
        state: !has(1) && Number.isFinite(now.target) ? now.temperature(now.target) : undefined })));
      if (d.modes.length > 1 || d.boost) list.push({ root: el('hr') });
      if (d.modes.length > 1) {
        const choose = (mode) => {
          const now = this._d;
          if (mode === 'auto' && now.boschWeek && now.weekly.length && readWeek(now).some((day) => !day.rows)) {
            this._act({ action: 'perform-action', perform_action: 'climate.set_hvac_mode', target: { entity_id: id },
              data: { hvac_mode: mode }, confirmation: { text: text.needWeek } });
          } else this._call('climate', 'set_hvac_mode', { entity_id: id, hvac_mode: mode });
        };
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
      if (d.weekly.length) {
        list.push(this._link(text.weekly, (now) => this._heaterWeek(now), (now) => ({
          name: text.weekly, icon: 'mdi:calendar-week', state: weekStatus(now) })));
      }
      if (d.schedules.list.length) {
        list.push(this._link(text.schedule, (now) => this._schedulePage(now), (now) => ({ name: d.weekly.length ? 'Scheduler' : text.schedule, icon: 'mdi:calendar-clock',
          color: now.schedules.next ? now.color : OFF, state: now.schedules.next ? now.schedules.next.text : text.off })));
      }
      if (showHistory(d.hass, id)) {
        const name = d.hass.localize('ui.dialogs.more_info_control.history') || text.history;
        const label = () => ({ name, icon: 'mdi:chart-line' });
        if (hasHistory(d.hass)) {
          list.push(this._link(d.name, (now) => this._historyPage(now, name), label));
        } else {
          list.push(this._row({ arrow: true, onInfo: { tap: () => this._openEntity('ha-more-info-history-and-logbook', id) } }, label));
        }
      }
      if (d.settings) list.push(this._link(text.settings, (now) => this._settingsPage(now), () => ({ name: text.settings, icon: 'mdi:cog' })));
      if (d.device) list.push(this._link(text.device, (now) => this._devicePage(now), (now) => ({ name: text.device, icon: 'mdi:information-outline',
        state: numberOf(now.battery) === undefined ? undefined : `${text.battery} ${now.percent(numberOf(now.battery))}` })));
      // Only to look at, so they are apart from the rows that open something.
      if (this.params.config.schedule_bar !== false) {
        const heater = new DayBar();
        const scheduler = new DayBar();
        const root = el('div', 'pictures');
        root.append(el('hr'), heater.root, scheduler.root);
        list.push({ root, update: (now) => {
          const { hass, schedules } = now;
          const internal = heaterToday(now);
          const external = schedules.list.filter((s) => s.on && isToday(hass, s.st)).flatMap((s) => s.slots).filter((s) => Number.isFinite(s.from)).sort((a, b) => a.from - b.from);
          const both = internal.length && external.length;
          heater.update(now, internal, both ? text.today + ' · ' + text.weekly : text.today);
          scheduler.update(now, external, both ? text.today + ' · Scheduler' : text.today);
        } });
      }
      return { rows: list };
    }

    _historyPage({ hass, climate }, title) {
      const entityId = climate.entity_id;
      const heading = el('div', 'history-heading');
      const query = new URLSearchParams({ entity_id: entityId, start_date: new Date(Date.now() - DAY).toISOString(), back: '1' });
      heading.append(el('h2', '', { textContent: title }), el('a', '', {
        href: '/history?' + query, textContent: hass.localize('ui.dialogs.more_info_control.show_more') || 'Show more',
      }));
      const rows = [{ root: heading }, new TemperatureGraph()];
      if (hass.config.components.includes('logbook')) {
        const root = el('ha-more-info-logbook', '', { entityId });
        rows.push({ root, update: (now) => { root.hass = now.hass; } });
      }
      return { rows };
    }

    _schedulePage(d) {
      const { text } = d;
      const list = [];
      const find = (now, id) => now.schedules.list.find((s) => s.id === id);
      for (const { id, name } of d.schedules.list) {
        list.push(this._line(id, new Switch((on) => this._call('switch', on ? 'turn_on' : 'turn_off', { entity_id: id }), 'mdi:calendar-check', 'mdi:calendar-remove'), (now) => {
          const s = find(now, id);
          return s ? { name, icon: 'mdi:calendar-clock', state: s.change ? s.change.text : text.off, control: { value: s.on, gone: isGone(s.st) } } : { name, hidden: true, control: { gone: true } };
        }));
      }
      // Only the Scheduler card can edit a schedule, so without it there is nothing to open.
      if (customElements.get(SCHEDULER_CARD)) list.push(this._link(text.editSchedules, (now) => this._editSchedulesPage(now), () => ({ name: text.editSchedules, icon: 'mdi:calendar-edit' })));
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
      const section = (title, rows) => {
        const found = rows.filter(Boolean);
        if (!found.length) return;
        if (list.length) list.push({ root: el('hr') });
        list.push(this._title(title), ...found);
      };
      const onOff = (key, on, off, name, hint) => d.get(key) && this._switchLine(d.get(key).entity_id, on, off, name, { state: hint });
      const number = (key, name, step) => d.get(key) && this._numberLine(key, name, step);
      const option = (key) => (value_) => this._call('select', 'select_option', { entity_id: d.get(key).entity_id, option: value_ });
      const UPSIDE_DOWN = 'rotated_by_180_degrees';

      section(text.controls, [
        onOff('child_lock', 'mdi:lock', 'mdi:lock-open-variant', text.childLock),
        // Pauses heating right away. The heater does not notice open windows by itself, so the text must not sound like an automation.
        onOff('window_detection', 'mdi:window-open-variant', 'mdi:window-closed-variant', text.windowMode, text.windowModeHint),
        number('local_temperature_calibration', text.offset, 0.5),
      ]);
      section(text.display, [
        d.get('displayed_temperature') && this._line(d.get('displayed_temperature').entity_id, new Choice(option('displayed_temperature')), (now) => ({ name: text.shows, icon: 'mdi:thermometer',
          control: { value: now.get('displayed_temperature').state, gone: isGone(now.get('displayed_temperature')), options: [{ value: 'measured_temperature', label: text.room }, { value: 'set_temperature', label: text.target }] } })),
        number('display_brightness', text.brightness, 10),
        number('display_switch_on_duration', text.displayOff, 5),
        d.get('display_orientation') && this._line(d.get('display_orientation').entity_id,
          new Switch((on) => option('display_orientation')(on ? UPSIDE_DOWN : 'standard_arrangement'), 'mdi:rotate-3d-variant', 'mdi:format-vertical-align-top'),
          (now) => ({ name: text.rotate, icon: 'mdi:rotate-3d-variant', control: { value: now.get('display_orientation').state === UPSIDE_DOWN, gone: isGone(now.get('display_orientation')) } })),
      ]);
      if (d.adapt && d.get('valve_adapt_process')) {
        if (list.length) list.push({ root: el('hr') });
        list.push(this._calibrationLine());
      }
      return { lines: true, rows: list };
    }

    _devicePage(d) {
      const { text } = d;
      const value = (key, name, read) => d.get(key) && this._line(d.get(key).entity_id, undefined, (now) => ({ name, icon: {
        valve_adapt_status: 'mdi:tune', pi_heating_demand: 'mdi:valve', remote_temperature: 'mdi:thermometer', setpoint_change_source: 'mdi:history',
        automatic_valve_adapt: 'mdi:valve-open', update: 'mdi:package-up', error_state: 'mdi:alert-circle-outline',
      }[key], state: isKnown(now.get(key)) && read ? read(now.get(key), now) : now.hass.formatEntityState(now.get(key)) }));
      return { lines: true, columns: true, rows: [
        value('battery', text.battery, (st, now) => now.percent(Number(st.state))),
        value('pi_heating_demand', text.valve, (st, now) => now.percent(Number(st.state))),
        // 0 means that none has ever sent a temperature.
        value('remote_temperature', text.sensor, (st, now) => (Number(st.state) ? now.temperature(Number(st.state)) : '–')),
        value('setpoint_change_source', text.changed, (st) => text.sources[st.state] || st.state),
        value('valve_adapt_status', text.calibration, (st) => text.adapt[st.state] || d.hass.formatEntityState(st)),
        value('automatic_valve_adapt', text.requested),
        value('update', text.firmware, (st) => (isOn(st) ? text.update : text.upToDate)),
        value('error_state', text.fault, (st) => (st.state === 'ok' ? '–' : st.state)),
      ].filter(Boolean) };
    }

    // The heater only accepts a calibration when it asks for one, or after one that failed.
    _calibrationLine() {
      const { text } = this._d;
      const button = this._d.get('valve_adapt_process');
      const node = el('ha-control-button', '', { label: text.calibrate, onclick: () => this._act({
        action: 'perform-action', perform_action: 'button.press', target: { entity_id: button.entity_id }, confirmation: { text: text.calibrateAsk } }) });
      node.append(el('span', 'inside', { textContent: text.calibrate }));
      const root = el('div', 'control buttons');
      root.append(node);
      return this._line(this._d.adapt.entity_id, button && { root, update: ({ gone }) => { node.disabled = gone; root.classList.toggle('disabled', gone); } }, (now) => ({
        name: text.calibration, icon: 'mdi:tune', state: text.adapt[now.adapt.state] || now.hass.formatEntityState(now.adapt), control: { gone: !['ready_to_calibrate', 'error'].includes(now.adapt.state) } }));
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
        list.push(this._line(d.get(key).entity_id, undefined, (now) => { const st = now.get(key); return { name, icon: 'mdi:calendar', state: isKnown(st) && st.state ? st.state.replaceAll('/', ' → ').replaceAll(/ (?=\d+:)/g, ' · ') : '–' }; }));
      });
      return { lines: true, rows: list };
    }

    // Coarser steps than the heater allows, to get there with a few taps. The details have the fine ones.
    _numberLine(key, name, step) {
      const id = this._d.get(key).entity_id;
      return this._line(id, new Stepper((value) => this._call('number', 'set_value', { entity_id: id, value })), (d) => {
        const st = d.get(key);
        const { min, max, step: own, unit_of_measurement: unit } = st.attributes;
        const icon = { local_temperature_calibration: 'mdi:thermometer-lines', display_brightness: 'mdi:brightness-6', display_switch_on_duration: 'mdi:timer-outline' }[key];
        return { name, icon, control: { value: numberOf(st), min, max, step: Math.max(step, own || 0), digits: own < 1 ? 1 : 0, unit, gone: isGone(st) } };
      });
    }
  }

  // ================================================================ heater: the tile

  const BOOST_FEATURE = 'custom:heater-tile-boost';
  // Those of Home Assistant that fit a heater. Our own comes first.
  const FEATURES = ['target-temperature', 'climate-hvac-modes', 'climate-preset-modes', 'trend-graph'];
  const DEFAULT_FEATURE = { type: 'target-temperature' };

  class HeaterTile extends WithDeepLink(BaseTile) {
    static domain = 'climate';

    static example = 'a heater, for example climate.bedroom';

    static controls = ['target-temperature', 'climate-hvac-modes', 'toggle', 'select-options', 'numeric-input', 'trend-graph'];

    static getConfigElement() { return el('heater-tile-editor'); }

    static getStubConfig(hass) {
      const found = Object.values(hass.states).filter((st) => st.entity_id.startsWith('climate.') && (st.attributes.hvac_modes || []).includes('heat'));
      return { entity: found.length ? found[0].entity_id : '' };
    }

    connectedCallback() {
      super.connectedCallback();
      // For the minutes that are left.
      this._clock = setInterval(() => { if (this.data && this.data.boost && this.data.boost.left) this.refresh(); }, 10000);
    }

    disconnectedCallback() {
      super.disconnectedCallback();
      clearInterval(this._clock);
    }

    _read(hass, config) { return readHeater(hass, config); }

    // Unlike a light, a heater is not switched by its icon, which opens the pop-up as well: nobody would notice a wrong
    // tap before the room is cold.
    _look(d) {
      const boosting = !!(d.boost && d.boost.active);
      return { entity: d.climate, color: d.active ? d.color : OFF, icon: this._config.icon || (boosting ? 'mdi:heat-wave' : d.on || d.gone ? 'mdi:radiator' : 'mdi:radiator-off') };
    }

    // While it boosts, the target has no effect, so a button to stop takes its place.
    // Home Assistant keeps the element of a feature once it is there, so the whole list is replaced.
    refresh() {
      super.refresh();
      if (!this._row) return;
      const boosting = !!(this.data.boost && this.data.boost.active);
      if (this._swaps && this._boosting !== boosting) {
        const old = this._inline;
        this._inline = this._featureList(boosting ? [{ type: BOOST_FEATURE }] : this._layout.inline, 'inline');
        this._features.splice(this._features.indexOf(old), 1);
        old.replaceWith(this._inline);
      }
      this._boosting = boosting;
    }

    _build() {
      super._build();
      const { inline, below } = this._layout;
      this._boosting = false;
      this._swaps = inline.length > 0 && inline[0].type === 'target-temperature' && !below.some((f) => f.type === BOOST_FEATURE);
    }

    _featureList(features, position, columns) {
      const { boost_minutes: minutes } = this._config;
      return super._featureList(features.map((f) => (f.type === BOOST_FEATURE && minutes ? { boost_minutes: minutes, ...f } : f)), position, columns);
    }
  }

  // ================================================================ heater: the editor

  function configForm(text, language) {
    return {
      first: [
        { name: 'entity', required: true, selector: { entity: { filter: { domain: 'climate' } } } },
        contentSection(text),
        section('popup_section', 'mdi:card-text-outline', [
          { name: 'show_power_button', selector: { boolean: {} } },
          { name: 'schedule_bar', selector: { boolean: {} } },
        ]),
        section('window_section', 'mdi:window-open-variant', [
          { name: 'windows', selector: { entity: { multiple: true, filter: { domain: 'binary_sensor', device_class: ['window', 'door', 'opening'] } } } },
        ]),
      ],
      boost: [{ name: 'boost_minutes', selector: { select: { multiple: true, options: [15, 30, 60, 90, 120, 180].map((n) => ({ value: String(n), label: formatMinutes(n, language) })) } } }],
      last: [interactionsSection()],
      texts: fieldTexts(text, { windows: text.windows, window_section: text.windows, popup_section: text.popup, show_power_button: text.showPowerButton, schedule_bar: text.showBar, boost_minutes: text.times },
        { windows: text.windowsHint, schedule_bar: text.barHint }),
    };
  }

  class HeaterTileEditor extends TileEditor {
    get _onByDefault() { return [...super._onByDefault, 'show_power_button', 'schedule_bar']; }

    // Empty lists are the default, too.
    _clean(config) {
      const result = super._clean(config);
      delete result.temperature_graph;
      for (const key of ['windows', 'boost_minutes']) if (result[key] && !result[key].length) delete result[key];
      return result;
    }

    _sections() {
      this._setupKey = undefined;
      const text = this._text;
      const { first, boost, last, texts: labels } = configForm(text, this._language);
      this._labels = labels;
      this._forms = [this._form(first, (value) => this._change(this._clean(value)))];
      this._times = this._form(boost, ({ boost_minutes: minutes = [] }) => this._change(this._clean({ ...this._config, boost_minutes: [...minutes].map(Number).sort((a, b) => a - b) })));
      this._setup = el('div', 'setup');
      const content = el('div', 'content');
      content.append(this._setup, this._times);
      const panel = el('ha-expansion-panel', '', { outlined: true, header: text.boost });
      panel.append(el('ha-icon', '', { slot: 'leading-icon', icon: 'mdi:heat-wave' }), content);
      this._forms.push(this._form(last));
      return [this._forms[0], panel, this._forms[1]];
    }

    _fill() {
      this._forms[0].data = this._shown(this._config);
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
      const text = this._text;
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
  listenForOpening('heater_tile', watchers);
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
