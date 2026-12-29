def effective_module_state(
    *,
    team_status: str,
    global_enabled: bool,
    access_override: bool | None,
    legacy_enabled: bool | None,
) -> bool:
    """Same rule as the database view: suspended org locks everything,
    an explicit override wins, otherwise global AND legacy flag."""
    if team_status != "active":
        return False
    if access_override is not None:
        return bool(access_override)
    return bool(global_enabled and (legacy_enabled if legacy_enabled is not None else True))