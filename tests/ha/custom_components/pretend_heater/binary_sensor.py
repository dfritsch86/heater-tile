"""The pretend battery warning, and windows and doors."""

from homeassistant.components.binary_sensor import BinarySensorDeviceClass, BinarySensorEntity
from homeassistant.helpers import area_registry, entity_registry

from . import WINDOWS
from .entity import HeaterEntity, PretendEntity, entities


async def async_setup_entry(hass, entry, async_add_entities):
    entities(entry, async_add_entities, PretendProblem)
    async_add_entities(PretendWindow(entry.runtime_data, key) for key in WINDOWS)


class PretendProblem(HeaterEntity, BinarySensorEntity):
    platform_name = "binary_sensor"

    @property
    def device_class(self):
        return BinarySensorDeviceClass.BATTERY if self.key == "battery_low" else None

    @property
    def is_on(self):
        return self.values[self.key]


class PretendWindow(PretendEntity, BinarySensorEntity):
    def __init__(self, home, key):
        self.home = home
        self.key = key
        self._attr_name, self.area, kind = WINDOWS[key]
        self._attr_device_class = BinarySensorDeviceClass(kind)
        self._attr_unique_id = key
        self.entity_id = f"binary_sensor.{key}"

    async def async_added_to_hass(self):
        await super().async_added_to_hass()
        area = area_registry.async_get(self.hass).async_get_or_create(self.area)
        entity_registry.async_get(self.hass).async_update_entity(self.entity_id, area_id=area.id)

    @property
    def is_on(self):
        return self.home.all["windows"][self.key]
