# Heater Tile

Control a **Bosch Radiator Thermostat II** from one small tile that looks like it belongs to Home Assistant. Set the temperature, start a boost, see when something needs attention, and tap its name for a pop-up with everything else.

## Made for

This card is made for one specific device and the way it is connected:

- **Heater**: the **Bosch Radiator Thermostat II** (model BTH-RA).
- **Connection**: [Zigbee2MQTT](https://www.zigbee2mqtt.io/devices/BTH-RA.html). The card finds the functions of the heater by the names that Zigbee2MQTT gives them, so with another connection, such as ZHA or Bosch's own Smart Home Controller, most of them are missing.

Other thermostats are not supported. The card may show their temperature, but it is not made for them or tested with them.

## How the boost works

A boost opens the valve fully, whatever the target temperature is, to warm up a room quickly. The heater can do this by itself, but it always **ends a boost after 5 minutes**. That is often too short, for example to warm up a bathroom before a shower. This card can make a boost last as long as you like, such as 1 or 2 hours.

### Why this needs a script and a timer

To keep a boost going, something has to switch it on again each time the heater ends it. The card cannot do that, because it only runs while you have the dashboard open. So Home Assistant does it in the background, with two helpers:

- **A script**, one for all heaters. It switches the boost on, waits until the heater ends it, and switches it on again until the time is up.
- **A timer**, one for each heater. It remembers when the boost ends. The script checks it to know when to stop, and the card reads it to show the time left, the same on every phone and tablet.

### What "Set up boost" does

Open the settings of the card, unfold **Boost** and press **Set up boost**. You need to be an administrator. The card then creates, for a heater called `climate.heater_bathroom`:

| What | Name | |
| --- | --- | --- |
| Script | `script.heater_boost` | Only with the first heater. All others use the same one |
| Timer | `timer.heater_bathroom_boost` | In the same area as the heater |

You find them in Home Assistant under **Settings**, with your other scripts and helpers. Nothing is changed on the heater itself, and no boost starts. Repeat this for each heater that you want to boost for longer.

If you already have another script called `heater_boost`, the card leaves it alone and tells you.

Afterwards you can choose the times on the buttons in the same place. The default is 1 and 2 hours.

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

If you control your heater with the [Scheduler integration](https://github.com/nielsfaber/scheduler-component), the card finds its schedules by itself. There is nothing to set up. As soon as at least one schedule uses the heater, the pop-up has an additional row, **Schedule**, which shows the next change, for example "21 °C at 17:30". Without a schedule, the row is not there.

At the bottom of the pop-up, a bar shows what the schedules plan for today, from midnight to midnight: the warmer, the stronger the color, and the current part in full color. The bar is only there on days with an active schedule. To leave it out, switch off **Pop-up > Schedule bar** in the card's settings.

A tap on the row opens a page with:

- **Each schedule of this heater**, with its next change and a switch to turn it on or off.
- **Its times and temperatures** for the whole day. The part that applies right now is marked.
- **Edit schedules**, which lists the schedules of this heater. Tap one to open its editor, or add another one. This needs the [Scheduler card](https://github.com/nielsfaber/scheduler-card), because the editor is part of it. Without that card, the row is not there.

The tile can show the next change as well: choose **Next schedule change** under **Content > State content**.

Only schedules of the Scheduler integration are shown, not Home Assistant's own schedule helpers or automations.

## License

MIT
