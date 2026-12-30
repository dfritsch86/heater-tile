"""Pretend thermostats."""

from homeassistant.components.climate import ClimateEntity, ClimateEntityFeature as Feature
from homeassistant.const import UnitOfTemperature

from .entity import HeaterEntity


async def async_setup_entry(hass, entry, async_add_entities):
    home = entry.runtime_data
    async_add_entities(PretendClimate(home, name, "climate") for name in home.all["heaters"])


class PretendClimate(HeaterEntity, ClimateEntity):
    platform_name = "climate"
    _attr_temperature_unit = UnitOfTemperature.CELSIUS
    _attr_supported_features = Feature.TARGET_TEMPERATURE | Feature.TURN_ON | Feature.TURN_OFF
    _attr_target_temperature_step = 0.5
    _attr_min_temp = 5
    _attr_max_temp = 30

    @property
    def hvac_modes(self):
        return self.values["modes"]

    @property
    def hvac_mode(self):
        return self.values["mode"]

    @property
    def hvac_action(self):
        return self.values["action"]

    @property
    def current_temperature(self):
        return self.values["room"]

    @property
    def target_temperature(self):
        return self.values["target"]

    async def async_set_hvac_mode(self, hvac_mode):
        self.values.update(mode=hvac_mode, action="off" if hvac_mode == "off" else "idle")
        self.home.updated()

    async def async_set_temperature(self, temperature=None, **kwargs):
        self.values.update(target=temperature)
        self.home.updated()
