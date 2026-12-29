"""The one access rule for leads. Every lead route imports from here.

Read, write, picker and audio-attach all use lead_scope(), so a user can
never see a lead through one endpoint that another endpoint would deny.
"""
from typing import Any, Dict, Optional, Tuple

from fastapi import HTTPException

SUSPENDED_DETAIL = {
    "code": "ORGANIZATION_SUSPENDED",
    "message": "Your organization is currently suspended. Contact Tynato Support for assistance.",
}


def check_lead_access(current_user, team, pending_membership) -> None:
    """Platform admins are not restricted by team state. Everyone else is denied
    while their invitation is pending or their team is suspended."""
    if current_user["role"] == "admin":
        return
    if pending_membership:
        raise HTTPException(status_code=403, detail="Your team invitation is pending.")
    if team and team.get("team_status") != "active":
        raise HTTPException(status_code=403, detail=SUSPENDED_DETAIL)


def lead_scope(current_user, team, alias: Optional[str] = None) -> Tuple[str, Dict[str, Any]]:
    """Which rows the caller may see or change.

    - A team member (including an admin who belongs to a team): that team's rows.
    - A platform admin with no team: all rows.
    - Anyone else with no team: their own personal rows only.
    """
    prefix = f"{alias}." if alias else ""
    if team:
        return f"{prefix}team_id = :scope_team_id", {"scope_team_id": team["team_id"]}
    if current_user["role"] == "admin":
        return "TRUE", {}
    return (
        f"({prefix}owner_id = :scope_owner_id AND {prefix}team_id IS NULL)",
        {"scope_owner_id": current_user["id"]},
    )