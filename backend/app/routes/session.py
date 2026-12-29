from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.dependencies import get_db, get_current_user

router = APIRouter()

# One round trip: active team and module access for this user.
# Module rule matches require_module():
#   no team            -> global default
#   team not active    -> every module disabled
#   team active        -> team override, else global default
SESSION_SQL = text("""
SELECT
    t.id     AS team_id,
    t.name   AS team_name,
    t.status AS team_status,
    tm.role  AS team_role,
    COALESCE(mods.modules, '[]'::jsonb) AS modules
FROM (SELECT CAST(:user_id AS UUID) AS uid) u
LEFT JOIN LATERAL (
    SELECT m.team_id, m.role
    FROM public.team_members m
    WHERE m.member_id = u.uid
      AND m.status = 'active'
    ORDER BY m.team_id
    LIMIT 1
) tm ON TRUE
LEFT JOIN public.teams t
    ON t.id = tm.team_id
LEFT JOIN LATERAL (
    SELECT jsonb_agg(jsonb_build_object(
        'module_key', cm.module_key,
        'module_name', cm.module_name,
        'enabled', CASE
            WHEN t.id IS NULL THEN cm.is_enabled
            WHEN t.status IS DISTINCT FROM 'active' THEN FALSE
            ELSE COALESCE(
                ctm.access_override,
                cm.is_enabled AND COALESCE(ctm.is_enabled, TRUE)
            )
        END
    )) AS modules
    FROM public.crm_module_settings cm
    LEFT JOIN public.crm_team_module_settings ctm
        ON ctm.team_id = t.id
       AND ctm.module_key = cm.module_key
) mods ON TRUE
""")


@router.get("/session")
def get_session(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    """Access profile for the frontend. Route guards still enforce access
    on every protected endpoint; this response only controls what is shown."""
    row = db.execute(SESSION_SQL, {"user_id": current_user["id"]}).mappings().one()

    team = None
    if row["team_id"] is not None:
        team = {
            "team_id": str(row["team_id"]),
            "team_name": row["team_name"],
            "team_role": row["team_role"],
            "team_status": row["team_status"],
        }

    return {
        "user_id": str(current_user["id"]),
        "email": current_user["email"],
        "full_name": current_user["full_name"],
        "role": current_user["role"],
        "platform_role": current_user["platform_role"],
        "is_super_admin": current_user["platform_role"] == "super_admin",
        "is_sales_scheduler": bool(current_user.get("is_sales_scheduler")),
        "team": team,
        "modules": {m["module_key"]: bool(m["enabled"]) for m in (row["modules"] or [])},
    }