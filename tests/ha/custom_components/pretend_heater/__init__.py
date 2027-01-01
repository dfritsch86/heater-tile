"""Pretend heaters for the tests, with the entities, unique IDs and options of a Bosch BTH-RA in Zigbee2MQTT.

As the real one, they end a boost by themselves, after BOOST_SECONDS instead of five minutes.
The service pretend_heater.change sets any part, and pretend_heater.reset puts everything back to the state below.
"""

import copy

from homeassistant.helpers import area_registry, device_registry
from homeassistant.helpers.dispatcher import async_dispatcher_send

DOMAIN = "pretend_heater"
UPDATED = "pretend_heater_updated"
PLATFORMS = ["climate", "select", "number", "switch", "sensor", "binary_sensor", "update", "button", "text"]
BOOST_SECONDS = 6
DAYS = ("monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday")


def heater(name, area, **more):
    """One with everything. Numbers are [value, min, max, step, unit], selects [value, options]."""
    data = {
        "name": name, "area": area, "available": True, "obeys": True,
        "climate": {"mode": "heat", "action": "idle", "room": 20.0, "target": 18.5, "modes": ["off", "heat", "auto"]},
        "switch": {"boost_heating": False, "child_lock": False, "window_detection": False},
        "select": {"displayed_temperature": ["set_temperature", ["set_temperature", "measured_temperature"]],
                   "display_orientation": ["standard_arrangement", ["standard_arrangement", "rotated_by_180_degrees"]]},
        "number": {"display_brightness": [100, 0, 100, 10, "%"], "display_switch_on_duration": [10, 5, 30, 1, "s"],
                   "local_temperature_calibration": [0, -5, 5, 0.1, "°C"], "remote_temperature": [20.0, 0, 35, 0.01, "°C"]},
        "sensor": {"pi_heating_demand": 0, "valve_adapt_status": "success", "error_state": "ok", "battery": 100, "setpoint_change_source": "externally"},
        "binary_sensor": {"battery_low": False, "automatic_valve_adapt": False},
        "text": {f"weekly_schedule_{day}": "" for day in DAYS},
    }
    for key, value in more.items():
        data[key] = {**data[key], **value} if isinstance(value, dict) and data.get(key) else value
    return data


HEATERS = {
    "bedroom": heater("Heater Bedroom", "Bedroom"),
    "kitchen": heater("Heater Kitchen", "Kitchen", climate={"action": "heating", "room": 18.5, "target": 20}, sensor={"pi_heating_demand": 65}),
    # Problems of every kind, and a long name.
    "office": heater("Heater in the small office under the roof", "Office", climate={"action": "heating", "room": 17.5, "target": 21},
                     sensor={"valve_adapt_status": "ready_to_calibrate", "error_state": "E01 - E03", "battery": 6}, binary_sensor={"battery_low": True}),
    "bathroom": heater("Heater Bathroom", "Bathroom", climate={"mode": "off", "action": "off", "room": 17.5}),
    # With a schedule of its own.
    "hall": heater("Heater Hall", "Hall", climate={"mode": "auto"}, text={f"weekly_schedule_{day}": ("06:00/20 08:30/17 17:00/21 22:00/17" if day in DAYS[:5] else "08:00/21 23:00/17") for day in DAYS}),
    "entrance": heater("Heater Entrance", "Entrance", text={f"weekly_schedule_{day}": ("06:20/21" if day in DAYS[:5] else "") for day in DAYS}),
    "cellar": heater("Heater Cellar", "Cellar", available=False),
    # Another make: a thermostat and nothing else.
    "plain": heater("Plain thermostat", "Living room", climate={"modes": ["off", "heat", "cool", "heat_cool"], "action": None}, switch=None, select=None, number=None,
                    sensor=None, binary_sensor=None, text=None, plain=True),
    # Each for one test that changes something, so that the tests can run side by side.
    "program": heater("Heater Program", "Program"),
    "attic": heater("Heater Attic", "Attic", climate={"action": "heating", "room": 18.5, "target": 20}, sensor={"pi_heating_demand": 65}),
    "guest": heater("Heater Guest room", "Guest room"),
    "boost_a": heater("Heater A", "Boost A"),
    "boost_b": heater("Heater B", "Boost B"),
    "boost_c": heater("Heater C", "Boost C"),
}

# As those of the Scheduler integration.
SCHEDULES = {
    "bedroom": ["Heater Schedule: Bedroom", "bedroom", [("00:00:00", "07:00:00", 16.5), ("07:00:00", "22:00:00", 20), ("22:00:00", "00:00:00", 18.5)]],
    "bedroom_weekend": ["Heater Schedule: Weekend", "bedroom", [("00:00:00", "09:00:00", 16.5), ("09:00:00", "23:00:00", 21), ("23:00:00", "00:00:00", 0)]],
    "bathroom": ["Heater Schedule: Bathroom", "bathroom", [("00:00:00", "06:00:00", 17), ("06:00:00", "00:00:00", 22)]],
}
SCHEDULES["guest"] = ["Heater Schedule: Guest", "guest", SCHEDULES["bedroom"][2]]
SCHEDULES["guest_weekend"] = ["Heater Schedule: Weekend guests", "guest", SCHEDULES["bedroom_weekend"][2]]
WINDOWS = {"bedroom_window": ["Bedroom window", "Bedroom", "window"], "kitchen_oven": ["Oven door", "Kitchen", "door"], "kitchen_window": ["Kitchen window", "Kitchen", "opening"],
           "attic_hatch": ["Attic hatch", "Attic", "door"], "attic_window": ["Attic window", "Attic", "opening"]}


def start():
    return copy.deepcopy({"heaters": HEATERS, "schedules": {key: key != "bathroom" for key in SCHEDULES}, "windows": dict.fromkeys(WINDOWS, False)})


class Home:
    """The state of everything."""

    def __init__(self, hass):
        self.hass = hass
        self.all = start()
        self.presses = []

    def updated(self):
        async_dispatcher_send(self.hass, UPDATED)


async def async_setup_entry(hass, entry):
    home = entry.runtime_data = Home(hass)

    async def reset(call):
        """Everything, or {"heater": "bedroom"} with its schedules and the windows of its room."""
        only = call.data.get("heater")
        belongs = {"heaters": lambda key: key, "schedules": lambda key: SCHEDULES[key][1],
                   "windows": lambda key: next((name for name, one in HEATERS.items() if one["area"] == WINDOWS[key][1]), None)}
        for part, values in start().items():
            for key, value in values.items():
                if only and belongs[part](key) != only:
                    continue
                if isinstance(value, dict):
                    home.all[part][key].clear()
                    home.all[part][key].update(value)
                else:
                    home.all[part][key] = value
        home.updated()

    async def change(call):
        """{"heater": "bedroom", "sensor": {"battery": 5}}, {"window": "bedroom_window", "open": true}."""
        if "window" in call.data:
            home.all["windows"][call.data["window"]] = call.data["open"]
        else:
            one = home.all["heaters"][call.data["heater"]]
            for key, value in call.data.items():
                if key != "heater":
                    one[key] = {**one[key], **value} if isinstance(value, dict) else value
        home.updated()

    hass.services.async_register(DOMAIN, "reset", reset)
    hass.services.async_register(DOMAIN, "change", change)
    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    devices = device_registry.async_get(hass)
    areas = area_registry.async_get(hass)
    for key, one in home.all["heaters"].items():
        device = devices.async_get_device(identifiers={(DOMAIN, key)})
        devices.async_update_device(device.id, area_id=areas.async_get_or_create(one["area"]).id)
    return True


async def async_unload_entry(hass, entry):
    return await hass.config_entries.async_unload_platforms(entry, PLATFORMS)
