from typing import List
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.dependencies import get_db, require_team_leader

router = APIRouter(prefix="/team/evaluation-email-recipients", tags=["team"])



class RecipientsUpdate(BaseModel):
    member_ids: List[UUID] = Field(default_factory=list, max_length=50)


@router.get("")
def get_recipients(db: Session = Depends(get_db), team=Depends(require_team_leader)):
    rows = db.execute(
        text("""
            SELECT tm.member_id, p.full_name, p.email
            FROM public.team_members tm
            JOIN public.profiles p ON p.id = tm.member_id
            WHERE tm.team_id = :team_id
              AND tm.status = 'active'
              AND tm.evaluation_email
            ORDER BY p.full_name NULLS LAST
        """),
        {"team_id": team["team_id"]},
    ).mappings().all()
    leader = db.execute(
        text("""
            SELECT t.owner_id AS member_id, p.full_name, p.email,
                   t.owner_evaluation_email AS selected
            FROM public.teams t
            JOIN public.profiles p ON p.id = t.owner_id
            WHERE t.id = :team_id
        """),
        {"team_id": team["team_id"]},
    ).mappings().first()
    items = [dict(r) for r in rows]
    if leader:
        leader = dict(leader)
        listed = any(i["member_id"] == leader["member_id"] for i in items)
        if leader["selected"] and not listed:
            items.append({k: leader[k] for k in ("member_id", "full_name", "email")})
        leader["selected"] = leader["selected"] or listed
    return {"items": items, "leader": leader}


@router.put("")
def set_recipients(
    payload: RecipientsUpdate,
    db: Session = Depends(get_db),
    team=Depends(require_team_leader),
):
    team_id = team["team_id"]
    member_ids = [str(m) for m in set(payload.member_ids)]

    owner_id = str(db.execute(
        text("SELECT owner_id FROM public.teams WHERE id = :team_id"),
        {"team_id": team_id},
    ).scalar())
    others = [m for m in member_ids if m != owner_id]

    if others:
        valid = db.execute(
            text("""
                SELECT COUNT(*) FROM public.team_members
                WHERE team_id = :team_id
                  AND status = 'active'
                  AND member_id = ANY(CAST(:ids AS uuid[]))
            """),
            {"team_id": team_id, "ids": others},
        ).scalar()
        if valid != len(others):
            raise HTTPException(
                status_code=400,
                detail="Every recipient must be an active member of this team.",
            )

    # One statement flags exactly the chosen active members.
    db.execute(
        text("""
            UPDATE public.team_members
            SET evaluation_email = (member_id = ANY(CAST(:ids AS uuid[])))
            WHERE team_id = :team_id
              AND status = 'active'
        """),
        {"team_id": team_id, "ids": member_ids},
    )
    db.execute(
        text("""
            UPDATE public.teams
            SET owner_evaluation_email = (owner_id = ANY(CAST(:ids AS uuid[])))
            WHERE id = :team_id
        """),
        {"team_id": team_id, "ids": member_ids},
    )
    db.execute(
        text("UPDATE public.teams SET recipients_configured = TRUE WHERE id = :team_id"),
        {"team_id": team_id},
    )
    db.commit()
    return {"saved": len(member_ids)}