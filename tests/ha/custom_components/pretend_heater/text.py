"""The pretend schedule that is stored in the heater, one text for each day."""

from homeassistant.components.text import TextEntity

from .entity import HeaterEntity, entities


async def async_setup_entry(hass, entry, async_add_entities):
    entities(entry, async_add_entities, PretendText)


class PretendText(HeaterEntity, TextEntity):
    platform_name = "text"

    @property
    def native_value(self):
        return self.values[self.key]

    async def async_set_value(self, value):
        self.set(value)
