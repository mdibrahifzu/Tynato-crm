import hmac
import os
import time

from fastapi import APIRouter, Header, HTTPException
from sqlalchemy import text

from app.database import SessionLocal
from app.meta.client import MetaAPIError, MetaClient
from app.meta.service import get_user_token

router = APIRouter(prefix="/internal", include_in_schema=False)


@router.get("/product-health")
def product_health(x_health_token: str | None = Header(default=None)):
    expected = os.getenv("INTERNAL_HEALTH_TOKEN", "")
    if len(expected) < 32 or not x_health_token or not hmac.compare_digest(x_health_token, expected):
        raise HTTPException(status_code=404)

    result = {"audio": {"state": "error"}, "meta": {"state": "unknown"}}
    db = SessionLocal()
    try:
        t = time.monotonic()
        db.execute(text("SELECT 1 FROM audio_evaluations LIMIT 1")).first()
        result["audio"] = {"state": "ok", "ms": round((time.monotonic() - t) * 1000)}

        row = db.execute(text(
            "SELECT id, team_id FROM meta_connections WHERE status = 'active' "
            "ORDER BY updated_at DESC LIMIT 1"
        )).mappings().first()
        if row:
            try:
                MetaClient().me(get_user_token(db, row["id"], row["team_id"]))
                result["meta"] = {"state": "ok"}
            except MetaAPIError as exc:
                if exc.category == "credential_revoked":
                    result["meta"] = {"state": "action_required", "reason": "credential_revoked"}
                else:
                    result["meta"] = {"state": "error", "reason": exc.category,
                                      "code": exc.meta_code}
    except Exception as exc:
        result["error"] = type(exc).__name__
    finally:
        db.close()
    return result