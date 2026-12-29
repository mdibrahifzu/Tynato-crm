"""The one lead page query. Lists and reference pickers share the WHERE builder
here; no route builds its own lead SQL."""
from typing import Any, Dict, List, Optional, Sequence, Tuple

from fastapi import HTTPException, Response
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.lead_access import lead_scope
from app.query_contract import (
    LEAD_SOURCES,
    LEAD_STATUSES,
    clamp_limit,
    decode_cursor,
    encode_cursor,
    escape_like,
    normalize_search,
)

ACTIVE_FOLLOW_UP = ["scheduled", "processing", "reminded"]

# Meta-only lookups. Joined only when the page can contain Meta leads.
META_JOINS = """
LEFT JOIN LATERAL (
    SELECT sa.lead_id, sa.team_id, sa.meta_campaign_id, sa.campaign_name_snapshot,
           sa.meta_adset_id, sa.meta_ad_id, sa.meta_form_id,
           sa.form_name_snapshot, sa.leadgen_id
    FROM public.lead_source_attribution sa
    WHERE sa.lead_id = p.id AND sa.source = 'meta'
    ORDER BY sa.created_at DESC
    LIMIT 1
) a ON TRUE
LEFT JOIN LATERAL (
    SELECT ms.name
    FROM public.meta_adsets ms
    WHERE ms.team_id = a.team_id AND ms.meta_adset_id = a.meta_adset_id
    LIMIT 1
) adset ON TRUE
LEFT JOIN LATERAL (
    SELECT md.name
    FROM public.meta_ads md
    WHERE md.team_id = a.team_id AND md.meta_ad_id = a.meta_ad_id
    LIMIT 1
) ad ON TRUE
"""

META_ATTRIBUTION_SELECT = """
    CASE WHEN a.lead_id IS NULL THEN NULL ELSE jsonb_build_object(
        'campaign_id',   a.meta_campaign_id,
        'campaign_name', a.campaign_name_snapshot,
        'adset_id',      a.meta_adset_id,
        'adset_name',    adset.name,
        'ad_id',         a.meta_ad_id,
        'ad_name',       ad.name,
        'form_id',       a.meta_form_id,
        'form_name',     a.form_name_snapshot,
        'leadgen_id',    a.leadgen_id
    ) END AS attribution
"""
PAGE_SQL = """
WITH page AS (
    SELECT cl.id, cl.full_name, cl.phone_number, cl.email, cl.project_location,
           cl.ad_name, cl.form_name, cl.status, cl.notes, cl.source,
           cl.created_time, cl.created_at, cl.updated_at
    FROM public.custom_leads cl
    WHERE {where}
    ORDER BY COALESCE(cl.created_time, cl.created_at) DESC, cl.id DESC
    LIMIT :limit
)
SELECT
    p.id, p.full_name, p.phone_number, p.email, p.project_location,
    p.ad_name, p.form_name, p.status, p.notes, p.source,
    p.created_time, p.created_at, p.updated_at,
    {attribution_select},
    f.follow_up
FROM page p
{meta_joins}
LEFT JOIN LATERAL (
    SELECT jsonb_build_object(
        'id', lf.id,
        'custom_lead_id', lf.custom_lead_id,
        'assigned_to', lf.assigned_to,
        'follow_up_at', lf.follow_up_at,
        'reminder_offset_minutes', lf.reminder_offset_minutes,
        'remind_at', lf.remind_at,
        'status', lf.status
    ) AS follow_up
    FROM public.lead_follow_ups lf
    WHERE lf.custom_lead_id = p.id
      AND lf.status::text = ANY(CAST(:active_follow_up AS text[]))
    ORDER BY lf.updated_at DESC
    LIMIT 1
) f ON TRUE
ORDER BY COALESCE(p.created_time, p.created_at) DESC, p.id DESC
"""


def validate_status(status: Optional[str]) -> Optional[str]:
    if status is None:
        return None
    normalized = status.strip().lower()
    if not normalized:
        return None
    if normalized not in LEAD_STATUSES:
        raise HTTPException(status_code=400, detail="Invalid status.")
    return normalized


def parse_cursor(cursor: Optional[str]):
    try:
        return decode_cursor(cursor)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid cursor.")


def build_lead_where(
    current_user,
    team,
    *,
    source: Optional[str],
    status: Optional[str],
    q: Optional[str],
    cursor_position,
    extra_conditions: Sequence[str] = (),
    extra_params: Optional[Dict[str, Any]] = None,
) -> Tuple[str, Dict[str, Any]]:
    """The single WHERE builder for lead lists and pickers.
    Every user value is a bound parameter; only fixed fragments reach the SQL."""
    if source is not None and source not in LEAD_SOURCES:
        raise HTTPException(status_code=400, detail="source must be meta or import")

    scope_sql, scope_params = lead_scope(current_user, team, alias="cl")
    conditions: List[str] = [scope_sql, *extra_conditions]
    params: Dict[str, Any] = {**scope_params, **(extra_params or {})}

    if source:
        conditions.append("cl.source = :source")
        params["source"] = source

    if status:
        conditions.append("cl.status = :status")
        params["status"] = status

    term = normalize_search(q)
    if term:
        conditions.append("(cl.full_name ILIKE :q OR cl.phone_number ILIKE :q)")
        params["q"] = f"%{escape_like(term)}%"

    if cursor_position:
        conditions.append(
            "(COALESCE(cl.created_time, cl.created_at), cl.id) "
            "< (:cursor_ts, CAST(:cursor_id AS uuid))"
        )
        params["cursor_ts"], params["cursor_id"] = cursor_position

    return " AND ".join(conditions), params


def fetch_lead_page(
    db: Session,
    *,
    current_user,
    team,
    source: Optional[str],
    status: Optional[str],
    q: Optional[str],
    cursor_position,
    limit: int,
    extra_conditions: Sequence[str] = (),
    extra_params: Optional[Dict[str, Any]] = None,
):
    """Fetch limit + 1 rows so the caller can tell whether another page exists.
    Meta joins run only when the page can contain Meta leads."""
    limit = clamp_limit(limit)
    where_sql, params = build_lead_where(
        current_user,
        team,
        source=source,
        status=status,
        q=q,
        cursor_position=cursor_position,
        extra_conditions=extra_conditions,
        extra_params=extra_params,
    )
    params["limit"] = limit + 1
    params["active_follow_up"] = ACTIVE_FOLLOW_UP

    include_meta = source != "import"
    sql = PAGE_SQL.format(
        where=where_sql,
        meta_joins=META_JOINS if include_meta else "",
        attribution_select=META_ATTRIBUTION_SELECT if include_meta else "NULL::jsonb AS attribution",
    )
    return db.execute(text(sql), params).mappings().all()


def paginate(response: Response, rows, limit: int) -> List[Dict[str, Any]]:
    """Return one page and set X-Next-Cursor. Always returns a list."""
    limit = clamp_limit(limit)
    has_more = len(rows) > limit
    page = [dict(r) for r in rows[:limit]]

    if has_more and page:
        last = page[-1]
        response.headers["X-Next-Cursor"] = encode_cursor(
            last["created_time"] or last["created_at"],
            last["id"],
        )
    else:
        response.headers["X-Next-Cursor"] = ""
    return page