"""Dashboard metrics.

Every count uses the same definitions as the lead lists:
- origin comes from custom_leads.source ('meta' or 'import'), not from a join;
- scope comes from lead_scope, the one access rule for leads.

Because source is NOT NULL with a check constraint, meta + manual always
equals the total.
"""
import time
from datetime import datetime, timezone
from typing import Any, Dict, Tuple

from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.dependencies import get_current_team, get_current_user, get_db
from app.lead_access import lead_scope

router = APIRouter()

CACHE_TTL_SECONDS = 30.0
_cache: Dict[str, Tuple[float, Dict[str, Any]]] = {}

METRICS_SQL = """
SELECT
    COUNT(*)                                          AS total_leads,
    COUNT(*) FILTER (WHERE cl.source = 'meta')        AS meta_leads,
    COUNT(*) FILTER (WHERE cl.source = 'import')      AS manual_imported_leads,
    COUNT(*) FILTER (WHERE cl.status = 'new')         AS new_count,
    COUNT(*) FILTER (WHERE cl.status = 'interested')  AS interested_count,
    COUNT(*) FILTER (WHERE cl.status = 'follow_up')   AS follow_up_count,
    COUNT(*) FILTER (WHERE cl.status = 'converted')   AS converted_count
FROM public.custom_leads cl
WHERE {scope}
"""

TEAM_USERS_SQL = text(
    """
    SELECT COUNT(*)
    FROM public.team_members
    WHERE team_id = :team_id
      AND status = 'active'
    """
)


@router.get("/dashboard/metrics")
def dashboard_metrics(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
    team=Depends(get_current_team),
):
    cache_key = f"team:{team['team_id']}" if team else f"user:{current_user['id']}"
    now = time.monotonic()
    cached = _cache.get(cache_key)
    if cached and now - cached[0] < CACHE_TTL_SECONDS:
        return cached[1]

    scope_sql, scope_params = lead_scope(current_user, team, alias="cl")
    row = db.execute(text(METRICS_SQL.format(scope=scope_sql)), scope_params).mappings().one()

    total_users = 0
    if team:
        total_users = int(
            db.execute(TEAM_USERS_SQL, {"team_id": team["team_id"]}).scalar() or 0
        )

    payload = {
        "total_leads": int(row["total_leads"]),
        "meta_leads": int(row["meta_leads"]),
        "manual_imported_leads": int(row["manual_imported_leads"]),
        "new": int(row["new_count"]),
        "interested": int(row["interested_count"]),
        "follow_up": int(row["follow_up_count"]),
        "converted": int(row["converted_count"]),
        "total_users": total_users,
        "generated_at": datetime.now(timezone.utc).isoformat(),
    }

    _cache[cache_key] = (now, payload)
    return payload