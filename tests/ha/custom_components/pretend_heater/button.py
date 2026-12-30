"""The pretend button to calibrate the valve."""

from homeassistant.components.button import ButtonEntity

from .entity import HeaterEntity


async def async_setup_entry(hass, entry, async_add_entities):
    home = entry.runtime_data
    async_add_entities(PretendButton(home, name, "valve_adapt_process") for name, one in home.all["heaters"].items() if not one.get("plain"))


class PretendButton(HeaterEntity, ButtonEntity):
    platform_name = "button"

    async def async_press(self):
        self.heater["sensor"]["valve_adapt_status"] = "calibration_in_progress"
        self.home.updated()
