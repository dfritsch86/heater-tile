"""Pretend firmware."""

from homeassistant.components.update import UpdateEntity

from .entity import HeaterEntity


async def async_setup_entry(hass, entry, async_add_entities):
    home = entry.runtime_data
    async_add_entities(PretendUpdate(home, name, "update") for name, one in home.all["heaters"].items() if not one.get("plain"))


class PretendUpdate(HeaterEntity, UpdateEntity):
    platform_name = "update"
    _attr_installed_version = "1.0"

    @property
    def latest_version(self):
        return self.heater.get("firmware", "1.0")
