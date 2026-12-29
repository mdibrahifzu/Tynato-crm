from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.dependencies import get_db, require_super_admin, require_super_admin
from app.repositories.super_admin_repository import (
    create_audit_log,
    get_dashboard_stats,
    get_global_module,
    get_organization,
    list_audit_logs,
    list_global_modules,
    list_organizations,
    list_users,
    update_global_module,
    update_organization_status,
)

router = APIRouter(prefix="/super-admin", tags=["Super Admin"])



class StatusChange(BaseModel):
    model_config = ConfigDict(extra="forbid")
    status: Literal["active", "suspended"]


class GlobalModuleChange(BaseModel):
    model_config = ConfigDict(extra="forbid")
    is_enabled: bool


def _audit(db, actor, action, target_type, target_id, before, after):
    create_audit_log(
        db,
        actor_user_id=actor["id"],
        action=action,
        target_type=target_type,
        target_id=target_id,
        before_data=before,
        after_data=after,
    )


@router.get("/dashboard")
def dashboard(db: Session = Depends(get_db), _=Depends(require_super_admin)):
    return get_dashboard_stats(db)


@router.get("/organizations")
def organizations(
    search: str | None = Query(None, max_length=100),
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
    _=Depends(require_super_admin),
):
    return [dict(r) for r in list_organizations(db, search=search, limit=limit, offset=offset)]


@router.get("/organizations/{team_id}")
def organization(team_id: UUID, db: Session = Depends(get_db), _=Depends(require_super_admin)):
    row = get_organization(db, team_id)
    if not row:
        raise HTTPException(status_code=404, detail="Organization not found.")
    return dict(row)


@router.patch("/organizations/{team_id}/status")
def change_organization_status(
    team_id: UUID,
    payload: StatusChange,
    db: Session = Depends(get_db),
    actor=Depends(require_super_admin),
):
    current = get_organization(db, team_id)
    if not current:
        raise HTTPException(status_code=404, detail="Organization not found.")
    if current["status"] == payload.status:
        return dict(current)

    try:
        updated = update_organization_status(db, team_id, payload.status)
        _audit(
            db, actor, "organization_status_changed", "organization", team_id,
            {"status": current["status"]}, {"status": payload.status}, 
        )
        db.commit()
    except SQLAlchemyError:
        db.rollback()
        raise HTTPException(status_code=500, detail="Failed to update organization status.")

    return dict(updated)


@router.get("/modules")
def modules(db: Session = Depends(get_db), _=Depends(require_super_admin)):
    return [dict(r) for r in list_global_modules(db)]


@router.patch("/modules/{module_key}")
def change_global_module(
    module_key: str,
    payload: GlobalModuleChange,
    db: Session = Depends(get_db),
    actor=Depends(require_super_admin),
):
    current = get_global_module(db, module_key)
    if not current:
        raise HTTPException(status_code=404, detail="Module not found.")
    if current["is_enabled"] == payload.is_enabled:
        return dict(current)

    try:
        updated = update_global_module(db, module_key, payload.is_enabled)
        _audit(
            db, actor, "global_module_changed", "module", None,
            {"module_key": module_key, "is_enabled": current["is_enabled"]},
            {"module_key": module_key, "is_enabled": payload.is_enabled},
        )
        db.commit()
    except SQLAlchemyError:
        db.rollback()
        raise HTTPException(status_code=500, detail="Failed to update global module.")

    return dict(updated)


@router.get("/users")
def users(
    search: str | None = Query(None, max_length=100),
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
    _=Depends(require_super_admin),
):
    return [dict(r) for r in list_users(db, search=search, limit=limit, offset=offset)]


@router.get("/audit-logs")
def audit_logs(
    limit: int = Query(100, ge=1, le=200),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
    _=Depends(require_super_admin),
):
    return [dict(r) for r in list_audit_logs(db, limit=limit, offset=offset)]
