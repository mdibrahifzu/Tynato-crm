from typing import Any, Dict, Optional

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.dependencies import (
    get_current_team,
    get_current_user,
    get_db,
    get_pending_team_membership,
)
from app.lead_access import check_lead_access
from app.query_contract import PICKER_DEFAULT_LIMIT, clamp_limit, encode_cursor
from app.routes.lead_queries import build_lead_where, parse_cursor

router = APIRouter()

PICKER_FIELDS = (
    "id", "full_name", "phone_number", "email",
    "project_location", "source", "status",
)

PICKER_SQL = """
SELECT
    cl.id, cl.full_name, cl.phone_number, cl.email, cl.project_location,
    cl.source, cl.status,
    COALESCE(cl.created_time, cl.created_at) AS sort_at
FROM public.custom_leads cl
WHERE {where}
ORDER BY COALESCE(cl.created_time, cl.created_at) DESC, cl.id DESC
LIMIT :limit
"""


@router.get("/lead-picker")
def lead_picker(
    response: Response,
    q: Optional[str] = Query(None, max_length=100),
    source: Optional[str] = Query(None, max_length=16),
    limit: int = Query(PICKER_DEFAULT_LIMIT, ge=1),
    cursor: Optional[str] = Query(None, max_length=300),
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
    team=Depends(get_current_team),
    pending_membership=Depends(get_pending_team_membership),
):
    check_lead_access(current_user, team, pending_membership)

    limit = clamp_limit(limit)
    where_sql, params = build_lead_where(
        current_user,
        team,
        source=source or None,
        status=None,
        q=q,
        cursor_position=parse_cursor(cursor),
    )
    params["limit"] = limit + 1

    rows = db.execute(text(PICKER_SQL.format(where=where_sql)), params).mappings().all()

    has_more = len(rows) > limit
    items = [{f: r[f] for f in PICKER_FIELDS} for r in rows[:limit]]

    if has_more and items:
        last = rows[limit - 1]
        response.headers["X-Next-Cursor"] = encode_cursor(last["sort_at"], last["id"])
    else:
        response.headers["X-Next-Cursor"] = ""

    return items