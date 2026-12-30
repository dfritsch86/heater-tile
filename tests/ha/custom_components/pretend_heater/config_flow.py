"""Adds the pretend heaters without asking anything."""

from homeassistant.config_entries import ConfigFlow


class PretendHeaterFlow(ConfigFlow, domain="pretend_heater"):
    async def async_step_user(self, user_input=None):
        return self.async_create_entry(title="Pretend heaters", data={})
