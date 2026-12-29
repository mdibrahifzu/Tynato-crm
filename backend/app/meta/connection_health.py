from __future__ import annotations

import logging
from datetime import date

from sqlalchemy import text
from sqlalchemy.orm import Session

from app.meta.client import MetaAPIError, MetaClient
from app.meta.service import get_user_token
from app.routes.notifications import create_in_app_notification

logger = logging.getLogger("tynato.meta.health")


def verify_connections(db: Session) -> None:
    """Confirm each active connection still has a valid Meta login.

    A confirmed revocation (password changed, app removed, admin rights lost)
    moves the connection to reauth_required and notifies the connected user
    in-app. It is not an operator incident and sends no email. Transient,
    rate-limit and permission results leave the connection untouched.
    """
    client = MetaClient()
    rows = db.execute(text(
        "SELECT id, team_id, connected_by_user_id "
        "FROM public.meta_connections WHERE status = 'active'"
    )).mappings().all()

    for row in rows:
        try:
            client.me(get_user_token(db, row["id"], row["team_id"]))
        except MetaAPIError as exc:
            if exc.category != "credential_revoked":
                logger.warning("Meta identity check non-revoking for %s: %s", row["id"], exc.label)
                continue

            changed = db.execute(text("""
                UPDATE public.meta_connections
                SET status = 'reauth_required', last_error = :e, updated_at = NOW()
                WHERE id = :id AND status = 'active'
            """), {"e": exc.label[:2000], "id": row["id"]}).rowcount
            db.commit()

            if changed and row["connected_by_user_id"]:
                create_in_app_notification(
                    db,
                    team_id=row["team_id"],
                    user_id=row["connected_by_user_id"],
                    notification_type="META_RECONNECT_REQUIRED",
                    title="Reconnect Meta",
                    message=(
                        "Meta access was removed or the Facebook password changed. "
                        "Click Disconnect Meta, then Connect, to restore the connection."
                    ),
                    entity_type="meta_connection",
                    entity_id=str(row["id"]),
                    metadata={"connection_id": str(row["id"])},
                    dedupe_key=f"meta-reconnect:{row['id']}:{date.today().isoformat()}",
                )
                db.commit()
        except Exception:
            db.rollback()
            logger.exception("Meta identity check failed for connection %s", row["id"])