from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.dependencies import get_db, require_team_leader
from app.services.integration_repository import status_for_team
router = APIRouter(prefix="/team", tags=["team"])


@router.get("/integrations")
def my_integrations_status(
    db: Session = Depends(get_db),
    team=Depends(require_team_leader),
):
    return {
        "managed_by": "Tynato support",
        "providers": status_for_team(db, team["team_id"]),
    }