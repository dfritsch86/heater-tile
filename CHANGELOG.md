# Changelog

## 0.15.0 (2027-01-01)

- Import scheduled days from another compatible heater. Blank days leave your draft unchanged.
- See room temperature and valve opening above the target control. Hide the power button independently of the mode selector.

## 0.14.0 (2027-01-01)

- Open History for a larger temperature graph and see thermostat and Scheduler timelines together.
- See which day is being saved and use the import menu to copy a weekly schedule. Schedule highlights clear when you lift your finger or move away.

## 0.13.0 (2026-12-31)

**New**
- View and edit the weekly schedule on a Bosch Radiator Thermostat II with Zigbee2MQTT. Group days, preview changes and save a complete week to the heater.
- Import a schedule from another compatible heater into your draft.
- Tap or drag across the calendar and timelines to see exact times and temperatures. The preview shows targets carried over from the previous day.
- Open the tile dialog from a dashboard link or notification with an optional deep link.

**Better**
- Find settings and device information directly from the pop-up.
- See which days differ from the heater and which still need a schedule before saving.

## 0.12.1 (2026-12-31)

**Fixed**
- The low-battery warning starts at 10% when the heater reports a percentage. If the percentage is unavailable, the card uses the heater’s low-battery signal.

## 0.12.0 (2026-12-30)

**Fixed**
- The pop-up no longer stops updating when the dashboard is rebuilt while it is open, for example after a lost connection. Temperatures, battery, valve and everything else in it stay up to date, and its buttons keep working.

**Better**
- The readme explains how to add features to the tile.

**Changed**
- The card now needs Home Assistant 2026.9 or newer (before: 2026.8).
- The version jumps from 0.1.0 to 0.12.0: from now on, Heater Tile, Dyson Tile and Hue Room Tile always have the same number, because they share a part of their code.

## 0.1.0 (2026-12-30)

The first version, made for the Bosch Radiator Thermostat II (BTH-RA) with Zigbee2MQTT.

- **Tile**: set the target temperature, and see whether the heater is heating and how warm the room is. A problem, such as a low battery, an open window or a valve that needs calibration, shows up right there.
- **Boost** for as long as you like. The heater itself stops after 5 minutes. One button in the card's settings sets up what is needed for longer times, see [How the boost works](https://github.com/dfritsch86/heater-tile#how-the-boost-works).
- **Pop-up** with target temperature, mode, boost, schedule, history and settings.
- **Schedules** of the Scheduler integration: today's times as a bar, the next change, and switches for each schedule.
- **Last 24 hours** of room and target temperature, with the times of heating. Drag over the graph to read it.
- **Settings of the heater**: child lock, pause heating, temperature offset, display, calibration and firmware.
- In English, Dutch, French, German, Italian and Spanish.
