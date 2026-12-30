"""Pretend switches, and schedules like those of the Scheduler integration."""

from datetime import timedelta

from homeassistant.components.switch import SwitchEntity
from homeassistant.helpers.event import async_call_later
from homeassistant.util import dt

from . import BOOST_SECONDS, SCHEDULES
from .entity import HeaterEntity, PretendEntity, entities


async def async_setup_entry(hass, entry, async_add_entities):
    entities(entry, async_add_entities, PretendSwitch)
    async_add_entities(PretendSchedule(entry.runtime_data, key) for key in SCHEDULES)


class PretendSwitch(HeaterEntity, SwitchEntity):
    platform_name = "switch"
    _ends = None

    @property
    def is_on(self):
        return self.values[self.key]

    async def async_turn_on(self, **kwargs):
        if not self.heater["obeys"]:
            return
        self.set(True)
        if self.key == "boost_heating":
            self._stop()
            self._ends = async_call_later(self.hass, BOOST_SECONDS, lambda now: self.hass.loop.call_soon_threadsafe(self.set, False))

    async def async_turn_off(self, **kwargs):
        self._stop()
        self.set(False)

    def _stop(self):
        if self._ends:
            self._ends()
            self._ends = None


class PretendSchedule(PretendEntity, SwitchEntity):
    def __init__(self, home, key):
        self.home = home
        self.key = key
        name, self.heater, self.slots = SCHEDULES[key]
        self._attr_name = name
        self._attr_unique_id = f"schedule_{key}"
        self.entity_id = f"switch.schedule_{key}"

    @property
    def is_on(self):
        return self.home.all["schedules"][self.key]

    @property
    def extra_state_attributes(self):
        now = dt.now()
        starts = [int(start[:2]) for start, _, _ in self.slots]
        current = max(i for i, hour in enumerate(starts) if hour <= now.hour)
        following = (current + 1) % len(starts)
        at = now.replace(hour=starts[following], minute=0, second=0, microsecond=0)
        if following == 0:
            at += timedelta(days=1)
        return {
            "weekdays": ["daily"], "entities": [f"climate.heater_{self.heater}"],
            "timeslots": [f"{start} - {stop}" for start, stop, _ in self.slots],
            "actions": [{"service": "climate.set_hvac_mode", "data": {"hvac_mode": "off"}} if temperature == 0
                        else {"service": "climate.set_temperature", "data": {"hvac_mode": "heat", "temperature": temperature}} for _, _, temperature in self.slots],
            "current_slot": current, "next_slot": following, "next_trigger": at.isoformat(),
        }

    async def async_turn_on(self, **kwargs):
        self.home.all["schedules"][self.key] = True
        self.home.updated()

    async def async_turn_off(self, **kwargs):
        self.home.all["schedules"][self.key] = False
        self.home.updated()
