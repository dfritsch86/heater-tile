"""What all pretend entities share."""

from homeassistant.helpers.device_registry import DeviceInfo
from homeassistant.helpers.dispatcher import async_dispatcher_connect

from . import DOMAIN, HEATERS, UPDATED


class PretendEntity:
    _attr_should_poll = False

    async def async_added_to_hass(self):
        await super().async_added_to_hass()
        self.async_on_remove(async_dispatcher_connect(self.hass, UPDATED, self.async_write_ha_state))


class HeaterEntity(PretendEntity):
    """As in Zigbee2MQTT: the names are texts of its own, and the unique ID has the name of the function."""

    _attr_has_entity_name = True
    platform_name = None

    def __init__(self, home, heater, key):
        self.home = home
        self.heater = home.all["heaters"][heater]
        self.key = key
        address = f"0x18fc2600000{list(HEATERS).index(heater):05x}"
        self._attr_unique_id = f"{address}_{'switch_' if self.platform_name == 'switch' else ''}{key}_zigbee2mqtt"
        self.entity_id = f"{self.platform_name}.heater_{heater}" + ("" if key == "climate" else f"_{key}")
        self._attr_name = None if key == "climate" else key.replace("_", " ").capitalize()
        self._attr_device_info = DeviceInfo(identifiers={(DOMAIN, heater)}, name=self.heater["name"], manufacturer="Pretend", model_id="BTH-RA" if not self.heater.get("plain") else None)

    @property
    def values(self):
        return self.heater[self.platform_name]

    @property
    def available(self):
        return self.heater["available"]

    def set(self, value):
        self.values[self.key] = value
        self.home.updated()


def entities(entry, async_add_entities, entity):
    """One for each key that a heater has for this platform."""
    home = entry.runtime_data
    async_add_entities(entity(home, name, key) for name, one in home.all["heaters"].items() for key in one.get(entity.platform_name) or {})
