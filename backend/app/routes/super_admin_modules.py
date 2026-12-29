from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.dependencies import get_db, require_super_admin
from app.repositories.super_admin_repository import (
    clear_team_module_override,
    create_audit_log,
    get_team_header,
    get_team_module_context,
    list_team_modules,
    set_team_module_override,
)
from app.services.admin_query import effective_module_state

MODULE_KEY_MAX = 64

router = APIRouter(prefix="/super-admin", tags=["Super Admin - Modules"])


class ModuleOverrideRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    access_override: bool | None = None


@router.get("/organizations/{team_id}/modules")
def get_organization_modules(
    team_id: UUID,
    db: Session = Depends(get_db),
    _=Depends(require_super_admin),
):
    team = get_team_header(db, team_id)
    if not team:
        raise HTTPException(status_code=404, detail="Organization not found.")

    return {
        "team_id": str(team["id"]),
        "team_name": team["name"],
        "team_status": team["status"],
        "modules": list_team_modules(db, team_id),
    }


@router.patch("/organizations/{team_id}/modules/{module_key}")
def update_organization_module_override(
    team_id: UUID,
    module_key: str,
    payload: ModuleOverrideRequest,
    db: Session = Depends(get_db),
	actor=Depends(require_super_admin),):
    if len(module_key) > MODULE_KEY_MAX:
        raise HTTPException(status_code=404, detail="Organization or module not found.")

    before = get_team_module_context(db, team_id, module_key)
    if before is None:
        raise HTTPException(status_code=404, detail="Organization or module not found.")

    try:
        if payload.access_override is None:
            # Clears only access_override. The legacy is_enabled flag is preserved.
            clear_team_module_override(db, team_id, module_key)
        else:
            set_team_module_override(db, team_id, module_key, payload.access_override)

        effective_after = effective_module_state(
            team_status=before["team_status"],
            global_enabled=before["global_enabled"],
            access_override=payload.access_override,
            legacy_enabled=before["legacy_org_enabled"],
        )

        create_audit_log(
            db,
            actor_user_id=actor["id"],
            action="organization_module_override_updated",
            target_type="organization_module",
            target_id=team_id,
            before_data={
                "global_enabled": before["global_enabled"],
                "access_override": before["old_override"],
                "legacy_org_enabled": before["legacy_org_enabled"],
            },
            after_data={
                "global_enabled": before["global_enabled"],
                "access_override": payload.access_override,
                "legacy_org_enabled": before["legacy_org_enabled"],
                "effective_enabled": effective_after,
            },
            metadata={
                "module_key": module_key,
                "module_name": before["module_name"],
            },
        )
        db.commit()
    except SQLAlchemyError:
        db.rollback()
        raise HTTPException(status_code=500, detail="Failed to update module override.")

    return {
        "success": True,
        "team_id": str(team_id),
        "module_key": module_key,
        "module_name": before["module_name"],
        "global_enabled": before["global_enabled"],
        "access_override": payload.access_override,
        "effective_enabled": effective_after,
    }