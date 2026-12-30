"""Pretend sensors."""

from homeassistant.components.sensor import SensorDeviceClass, SensorEntity

from .entity import HeaterEntity, entities


async def async_setup_entry(hass, entry, async_add_entities):
    entities(entry, async_add_entities, PretendSensor)


class PretendSensor(HeaterEntity, SensorEntity):
    platform_name = "sensor"

    def __init__(self, home, heater, key):
        super().__init__(home, heater, key)
        self._attr_native_unit_of_measurement = "%" if key in ("battery", "pi_heating_demand") else None
        self._attr_device_class = SensorDeviceClass.BATTERY if key == "battery" else None

    @property
    def native_value(self):
        return self.values[self.key]
