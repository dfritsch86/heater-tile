# Heater Tile

Control a **Bosch Radiator Thermostat II** from one small tile that looks like it belongs to Home Assistant. Set the temperature, start a boost, see when something needs attention, and tap its name for a pop-up with everything else.

**Made for one specific heater:** the Bosch Radiator Thermostat II (model **BTH-RA**), connected through [Zigbee2MQTT](https://www.zigbee2mqtt.io/devices/BTH-RA.html). Other thermostats and other connections are not supported, see [Requirements](#requirements).

<img src="https://raw.githubusercontent.com/dfritsch86/heater-tile/main/images/demo.gif" width="309" alt="Setting the temperature on the tile, opening the pop-up, starting and stopping a boost, reading the temperatures of the day with a finger, and looking at the schedule and settings">

| Light | Dark |
| --- | --- |
| ![The pop-up with target temperature, mode, boost, schedule and History](https://raw.githubusercontent.com/dfritsch86/heater-tile/main/images/popup-light.png) | ![The pop-up in dark mode](https://raw.githubusercontent.com/dfritsch86/heater-tile/main/images/popup-dark.png) |

- Follows your theme, in light and dark mode
- Boosts for as long as you like, not only the 5 minutes of the heater ([how it works](#how-the-boost-works))
- Shows today’s active schedules and a 24-hour temperature graph in History
- Tells you when something needs attention, such as an empty battery, an open window or a valve that needs calibration
- Covers the child lock, the display, the temperature offset, calibration and firmware
- Set up in the visual editor, no YAML needed
- Needs no other custom card

## Requirements

- Home Assistant 2026.9 or newer (tested with 2026.12)
- A **Bosch Radiator Thermostat II** (BTH-RA)
- **Zigbee2MQTT**, connected to Home Assistant. The card finds the functions of the heater by the names that Zigbee2MQTT gives them. With another connection, such as ZHA or Bosch's own Smart Home Controller, most of them are missing.

Other thermostats may show their temperature and mode, but the card is not made for them or tested with them.

## Installation

[![Open this repository in your Home Assistant.](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=dfritsch86&repository=heater-tile&category=plugin)

Or by hand: open **Settings > Marketplace**, choose **Add from link** and enter `https://github.com/dfritsch86/heater-tile`. Then install **Heater Tile** and reload the page.

## Usage

Add a card to your dashboard, choose **Heater Tile** and pick your heater. In YAML:

```yaml
type: custom:heater-tile
entity: climate.bedroom
```

<img src="https://raw.githubusercontent.com/dfritsch86/heater-tile/main/images/tiles.png" width="412" alt="Three tiles: a heater that is heating, one with a warning about an open window, and one with a running boost and a button to stop it">

| Option | Description |
| --- | --- |
| `entity` | **Required.** The thermostat (climate) entity of your heater |
| `name` | A text, or a combination of entity, device, area and floor name |
| `icon` | An icon instead of the radiator |
| `color` | A color such as `teal` or `#8855ff` (default: that of heating in your theme) |
| `state_content` | What the tile says below the name, one or a list of: `hvac_action`, `current_temperature`, `temperature` (the target), `next_change` (of the schedule), `valve`, `last_changed`, or an attribute of the thermostat (default: `hvac_action` and `current_temperature`) |
| `hide_state` | `true` leaves only the name |
| `show_problems` | `false` leaves errors and warnings to the pop-up: no badge on the icon, and the usual text below the name (default: `true`) |
| `show_power_button` | `false` hides the power button in the pop-up header. The mode selector stays available (default `true`). |
| `schedule_bar` | `false` hides both schedule bars in the pop-up (default: `true`) |
| `windows` | A list of window sensors to watch (default: the window sensors in the same area as the heater) |
| `boost_minutes` | Up to three times for the boost buttons (default: `[60, 120]`). Needs the [boost to be set up](#how-the-boost-works) |
| `features` | The controls on the tile, see [Features](#features): `target-temperature`, `climate-hvac-modes`, `climate-preset-modes`, `trend-graph`, and `custom:heater-tile-boost` for the boost (default: the target temperature next to the name). `[]` for none |
| `features_position` | `bottom`: all below the name. `inline`: the first one next to the name, the others below. Without `features`, the target temperature is `inline`; with them, the default is `bottom` |
| `tap_action`, `icon_tap_action` | An [action](https://www.home-assistant.io/dashboards/actions/) for a tap on the name or the icon, instead of the pop-up |
| `hold_action`, `icon_hold_action` | An action for holding the name or the icon (default: none) |
| `double_tap_action`, `icon_double_tap_action` | An action for a double tap on the name or the icon (default: none). With it, a single tap reacts a moment later |

### Features

Add them in the card's settings with **Add feature**, as on Home Assistant's own tile, and drag them into the order you like. The boost buttons are also a feature for Home Assistant's own tile card: choose **Boost** under **Add feature**.

<img src="https://raw.githubusercontent.com/dfritsch86/heater-tile/main/images/features.png" width="412" alt="A tile with the target temperature next to the name, and the modes and boost buttons below">

## Open from a badge or notification

Under **Content → Deep link**, enter a unique name such as `heater` (YAML option `deep_link: heater`). Add `#heater` to the URL of the view containing the tile, for example `/dashboard-home/room#heater`. Use that path as the badge’s navigation path or the notification’s destination. The tile opens its dialog once and removes the fragment. Leave the field empty to disable this behavior.

## The pop-up

The header shows heating status, mode, room temperature and valve opening when available. When the thermostat supports both power commands, you can hide the header button under **Pop-up → Show power button**. Set the target temperature with the − and + buttons below it. Heater schedule, Scheduler, Settings and Device open directly from the first page. Settings includes valve calibration when supported. Device shows readings such as battery level and valve position.

![The pages for schedule, settings and device](https://raw.githubusercontent.com/dfritsch86/heater-tile/main/images/pages.png)

- **Details**: tap the name of a row for Home Assistant's own details of that entity, with its history and settings at the top right.
- **History** shows room and target temperatures and heating periods for the last 24 hours. **Show more** opens the heater in Home Assistant’s full history. Drag over the graph with a finger or the mouse to read a moment.

  <img src="https://raw.githubusercontent.com/dfritsch86/heater-tile/main/images/graph.png" width="388" alt="The graph with room and target temperature, the times of heating, and the values of one moment">

- **Heater schedule** opens the weekly program on the thermostat. **Scheduler** opens external schedules if present. See [Schedules in the pop-up](#schedules-in-the-pop-up).
- **Pause heating now**, in the settings: pauses the heating while you air the room. It is a switch and not an automation: the heater does not notice open windows by itself. Switch it off again afterwards, or let an automation do both.

  <img src="https://raw.githubusercontent.com/dfritsch86/heater-tile/main/images/pause.png" width="376" alt="The switch Pause heating now, switched on">

### Open it from elsewhere

Any badge or card on the same page can open the pop-up, or one of its pages directly:

```yaml
type: entity
entity: climate.bedroom
tap_action:
  action: fire-dom-event
  heater_tile:
    entity: climate.bedroom
    page: schedule
```

`page` is `weekly` (thermostat), `schedule` (Scheduler), `settings` or `device`. Without it, the first page opens. The Heater Tile of that heater must be on the same page of the dashboard.

## How it behaves

- **Icon**: opens the pop-up too. It does not switch the heater off, because nobody would notice a wrong tap before the room is cold.
- **Problems**: the most urgent one takes the place of the state on the tile, with a badge: **red** for an error (a fault of the heater, or a valve that needs calibration), **orange** for a warning while it still works (a battery at 10% or below, or a window that is open while the heater is on). If there are several, the badge has their number and the color of the worst one, and the pop-up lists them all at the top. If the battery percentage is unavailable, the card uses the heater’s low-battery signal.

  <img src="https://raw.githubusercontent.com/dfritsch86/heater-tile/main/images/problems.png" width="412" alt="A tile with a red badge for a heater fault, and one with an orange badge for a low battery">

- **Windows**: the card only tells you about an open window, it does not stop the heating. Sensors of the type "door" are left out unless you choose them, because the one in a kitchen could belong to the oven.
- **While a boost runs**, the tile has a button to stop it in place of the target temperature, which has no effect during that time.

  <img src="https://raw.githubusercontent.com/dfritsch86/heater-tile/main/images/boost-running.png" width="412" alt="A tile with 42 minutes of boost left and a button to stop it">

- **Auto mode** is available when the heater supports it. If the Bosch weekly schedule has missing or unreadable days, Home Assistant asks for confirmation before switching to Auto.
- **Calibration** can only be started when the heater asks for it, or after one that failed. The card asks before it starts.
- **Languages**: English, Dutch, French, German, Italian and Spanish. Other languages show the texts of the card in English.

The card is built from Home Assistant's own elements: the icon, the name, the buttons, the features and the pop-up. That is why it looks and reacts like the tile card and follows your theme. They are not an official interface for custom cards, so an update of Home Assistant can require an update of this card.

Every change is tested automatically in several versions of Home Assistant, see [tests](https://github.com/dfritsch86/heater-tile/tree/main/tests). The [changelog](https://github.com/dfritsch86/heater-tile/blob/main/CHANGELOG.md) lists what is new.

Something not working? Please [open an issue](https://github.com/dfritsch86/heater-tile/issues).

## How the boost works

A boost opens the valve fully, whatever the target temperature is, to warm up a room quickly. The heater can do this by itself, but it always **ends a boost after 5 minutes**. That is often too short, for example to warm up a bathroom before a shower. This card can make a boost last as long as you like, such as 1 or 2 hours.

### Why this needs a script and a timer

To keep a boost going, something has to switch it on again each time the heater ends it. The card cannot do that, because it only runs while you have the dashboard open. So Home Assistant does it in the background, with two helpers:

- **A script**, one for all heaters. It switches the boost on, waits until the heater ends it, and switches it on again until the time is up.
- **A timer**, one for each heater. It remembers when the boost ends. The script checks it to know when to stop, and the card reads it to show the time left, the same on every phone and tablet.

### What "Set up boost" does

Open the settings of the card, unfold **Boost** and press **Set up boost**. You need to be an administrator. The card then creates, for a heater called `climate.heater_bathroom`:

<img src="https://raw.githubusercontent.com/dfritsch86/heater-tile/main/images/boost-setup.png" width="412" alt="The section Boost in the settings of the card, with the button Set up boost and what it will create">

| What | Name | |
| --- | --- | --- |
| Script | `script.heater_boost` | Only with the first heater. All others use the same one |
| Timer | `timer.heater_bathroom_boost` | In the same area as the heater |

You find them in Home Assistant under **Settings**, with your other scripts and helpers. Nothing is changed on the heater itself, and no boost starts. Repeat this for each heater that you want to boost for longer.

If you already have another script called `heater_boost`, the card leaves it alone and tells you.

Afterwards you can choose the times on the buttons in the same place. The default is 1 and 2 hours.

<img src="https://raw.githubusercontent.com/dfritsch86/heater-tile/main/images/boost-times.png" width="412" alt="The same section after the setup, with the times on the buttons">

<img src="https://raw.githubusercontent.com/dfritsch86/heater-tile/main/images/boost-buttons.png" width="376" alt="The row Boost in the pop-up, with buttons for 1 and 2 hours">

### Good to know

- **Without the setup**, the card still has a button for the 5 minutes that the heater can do by itself.
- **During a long boost**, the valve pauses for some seconds every 5 minutes, until the script has switched the boost on again.
- **Stop** ends the boost early. Choosing a time again while a boost runs is also possible with the script, and sets a new end.
- **If Home Assistant restarts** during a boost, the boost is not continued. The heater ends it by itself after 5 minutes at most.
- **If you change the entity ID of the heater**, set up the boost again, because the timer is found by that name.
- **Remove boost**, in the same place, deletes the timer of this heater. The script is deleted together with the last timer.
- **Update script** appears there when a new version of the card brings a better script.

### Use it in your automations

Once a heater is set up, you can also start the script yourself, for example to warm up the bathroom in the morning:

```yaml
action: script.turn_on
target:
  entity_id: script.heater_boost
data:
  variables:
    heater: climate.heater_bathroom
    minutes: 60
```

With `stop: true` instead of `minutes`, it ends a running boost.

## Schedules in the pop-up

### On the heater

On a [Bosch BTH-RA with Zigbee2MQTT](https://www.zigbee2mqtt.io/devices/BTH-RA.html), open **Heater schedule**. Check the seven days on the calendar, then choose **Edit schedule**. Use **Add block** for unassigned days or tap an existing group of days. Select the days to apply the changes to. Each day takes 1–10 distinct start times with a target of 5–30 °C in 0.5 °C steps. Each target stays until the next change, even across days. For a warm morning add, for example, 06:00 at 21 °C and 08:00 at 17 °C.

<img src="https://raw.githubusercontent.com/dfritsch86/heater-tile/main/images/weekly-phone.png" width="290" alt="Weekly calendar with temperatures for each day">

Each column shows one day. Tap or drag on the calendar to see the exact times and temperature. Targets carry over from the previous day, including Sunday into Monday. If a block starts with different overnight temperatures, its timelines share one time axis. Hover or drag across them to inspect each interval.

**Save block** updates your draft. Both editors show which days differ from the schedule on the heater. To move Friday to the weekend, deselect it in the weekday block, save that block, then select Friday in the weekend block and save it. Each day needs at least one entry before you can save the week.

<img src="https://raw.githubusercontent.com/dfritsch86/heater-tile/main/images/weekly-split.png" width="295" alt="Schedule blocks with a shared time axis"> <img src="https://raw.githubusercontent.com/dfritsch86/heater-tile/main/images/weekly-split-edit.png" width="295" alt="Editing weekend times and previewing the overnight temperatures">

**Import from another heater** copies scheduled days from another compatible Bosch thermostat into your draft. Blank days leave your draft unchanged. Fill any remaining gaps before saving. The source heater stays unchanged.

**Save to heater** sends only the changed days. Going back from a block drops its unapplied edits. Leaving **Edit schedule** or closing the pop-up before saving drops the whole draft.

Blank readings can mean the heater has not reported its program. Check those before overwriting. Leave the page open while each day is saved and confirmed. If interrupted, check the week before retrying. Saving leaves the mode unchanged. Use Auto only after checking the whole week. An updated target may take effect at the next change.

### Schedule today

The bottom of the pop-up shows the thermostat’s program in Auto mode and any enabled Scheduler schedules that apply today. When both are active, each gets a separate bar. The bars show planned temperatures. Open **History** to see what the heater actually did.

Each bar runs from midnight to midnight. Warmer periods have stronger colors and the current period appears in full color. The thermostat’s last reported target carries over until the first change of the day. Unknown periods stay blank. Turn off **Pop-up > Schedule bar** to hide both bars.

### Scheduler integration

If you control your heater with the [Scheduler integration](https://github.com/nielsfaber/scheduler-component), the card finds its schedules by itself. There is nothing to set up. As soon as at least one schedule uses the heater, the pop-up has an additional row, **Scheduler** (or **Schedule** on its own), which shows the next change, for example "21 °C at 17:30". Without a schedule, the row is not there.

<img src="https://raw.githubusercontent.com/dfritsch86/heater-tile/main/images/schedule-row.png" width="376" alt="The row Schedule in the pop-up, with the next change">


<img src="https://raw.githubusercontent.com/dfritsch86/heater-tile/main/images/schedule-bar.png" width="388" alt="The bar with the schedule of today and a mark for the current time">

<img src="https://raw.githubusercontent.com/dfritsch86/heater-tile/main/images/popup-options.png" width="412" alt="The section Pop-up in the settings of the card, with the schedule bar switch">

A tap on the row opens a page with:

- **Each schedule of this heater**, with its next change and a switch to turn it on or off.
- **Its times and temperatures** for the whole day. The part that applies right now is marked.
- **Edit schedules**, which lists the schedules of this heater. Tap one to open its editor, or add another one. This needs the [Scheduler card](https://github.com/nielsfaber/scheduler-card), because the editor is part of it. Without that card, the row is not there.

  <img src="https://raw.githubusercontent.com/dfritsch86/heater-tile/main/images/schedule-page.png" width="404" alt="The page Schedule with a switch for each schedule, and their times and temperatures">

The tile can show the next change as well: choose **Next schedule change** under **Content > State content**.

The next change on the Scheduler row comes from the Scheduler integration. Home Assistant schedule helpers and automations are outside its scope.

## License

MIT. This project is not connected with Bosch.
