"""Pretend numbers: [value, min, max, step, unit]."""

from homeassistant.components.number import NumberEntity

from .entity import HeaterEntity, entities


async def async_setup_entry(hass, entry, async_add_entities):
    entities(entry, async_add_entities, PretendNumber)


class PretendNumber(HeaterEntity, NumberEntity):
    platform_name = "number"

    def __init__(self, home, heater, key):
        super().__init__(home, heater, key)
        _, self._attr_native_min_value, self._attr_native_max_value, self._attr_native_step, self._attr_native_unit_of_measurement = self.values[key]

    @property
    def native_value(self):
        return self.values[self.key][0]

    async def async_set_native_value(self, value):
        self.set([value, *self.values[self.key][1:]])
