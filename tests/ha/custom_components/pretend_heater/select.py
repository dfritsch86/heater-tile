"""Pretend lists of options: [chosen, options]."""

from homeassistant.components.select import SelectEntity

from .entity import HeaterEntity, entities


async def async_setup_entry(hass, entry, async_add_entities):
    entities(entry, async_add_entities, PretendSelect)


class PretendSelect(HeaterEntity, SelectEntity):
    platform_name = "select"

    @property
    def current_option(self):
        return self.values[self.key][0]

    @property
    def options(self):
        return self.values[self.key][1]

    async def async_select_option(self, option):
        self.set([option, self.options])
