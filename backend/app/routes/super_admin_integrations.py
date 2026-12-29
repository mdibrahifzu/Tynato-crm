from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.dependencies import get_db, require_super_admin
from app.services.integration_repository import (
        delete_integration,
    save_integration,
    status_for_team,
)
from app.repositories.super_admin_repository import create_audit_log

router = APIRouter(prefix="/super-admin/organizations", tags=["Super Admin - Integrations"])


class KeyWriteRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    secret: str = Field(min_length=8, max_length=500, repr=False)
    from_address: str | None = Field(default=None, max_length=320)


class AiModeRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    use_platform_keys: bool


def _team_or_404(db: Session, team_id: UUID):
    row = db.execute(
        text("SELECT id, status FROM public.teams WHERE id = :t"),
        {"t": team_id},
    ).mappings().first()
    if not row:
        raise HTTPException(status_code=404, detail="Organization not found.")
    return row


@router.get("/{team_id}/integrations")
def get_team_integrations(
    team_id: UUID,
    db: Session = Depends(get_db),
    _=Depends(require_super_admin),
):
    _team_or_404(db, team_id)
    use_platform = db.execute(
        text("SELECT use_platform_keys FROM public.teams WHERE id = :t"),
        {"t": team_id},
    ).scalar()
    return {
        "team_id": str(team_id),
        "use_platform_keys": bool(use_platform),
        "providers": status_for_team(db, team_id),
    }


@router.put("/{team_id}/integrations/{provider}")
def set_team_integration(
    team_id: UUID,
    provider: str,
    payload: KeyWriteRequest,
    db: Session = Depends(get_db),
    actor=Depends(require_super_admin),
):
    team = _team_or_404(db, team_id)
    if team["status"] != "active":
        raise HTTPException(status_code=409, detail="Organization is suspended.")
    try:
        last4 = save_integration(
            db,
            team_id=team_id,
            provider=provider,
            secret=payload.secret,
            from_address=payload.from_address,
        )
        create_audit_log(
            db,
            actor_user_id=actor["id"],
            action="team_integration_set",
            target_type="team_integration",
            target_id=team_id,
            metadata={"provider": provider, "last4": last4},
        )
        db.commit()
    except HTTPException:
        db.rollback()
        raise
    except SQLAlchemyError:
        db.rollback()
        raise HTTPException(status_code=500, detail="Could not save the key.")
    return {"success": True, "provider": provider, "set": True, "last4": last4}


@router.delete("/{team_id}/integrations/{provider}")
def clear_team_integration(
    team_id: UUID,
    provider: str,
    db: Session = Depends(get_db),
    actor=Depends(require_super_admin),
):
    _team_or_404(db, team_id)
    try:
        removed = delete_integration(db, team_id=team_id, provider=provider)
        if removed:
            create_audit_log(
                db,
                actor_user_id=actor["id"],
                action="team_integration_cleared",
                target_type="team_integration",
                target_id=team_id,
                metadata={"provider": provider},
            )
        db.commit()
    except HTTPException:
        db.rollback()
        raise
    except SQLAlchemyError:
        db.rollback()
        raise HTTPException(status_code=500, detail="Could not clear the key.")
    return {"success": True, "provider": provider, "set": False}


@router.put("/{team_id}/ai-mode")
def set_ai_mode(
    team_id: UUID,
    payload: AiModeRequest,
    db: Session = Depends(get_db),
    actor=Depends(require_super_admin),
):
    _team_or_404(db, team_id)
    try:
        db.execute(
            text("UPDATE public.teams SET use_platform_keys = :v WHERE id = :t"),
            {"v": payload.use_platform_keys, "t": team_id},
        )
        create_audit_log(
            db,
            actor_user_id=actor["id"],
            action="team_ai_mode_changed",
            target_type="team",
            target_id=team_id,
            metadata={"use_platform_keys": payload.use_platform_keys},
        )
        db.commit()
    except SQLAlchemyError:
        db.rollback()
        raise HTTPException(status_code=500, detail="Could not change AI mode.")
    return {"team_id": str(team_id), "use_platform_keys": payload.use_platform_keys}