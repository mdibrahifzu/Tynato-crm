import base64
import json
from datetime import datetime
from uuid import UUID

from fastapi import (
    APIRouter,
    Depends,
    File,
    Form,
    HTTPException,
    Query,
    Response,
    UploadFile,
)
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.dependencies import get_current_team, get_current_user, get_db
from app.repositories.audio_repository import AudioRepository, _is_platform_admin
from app.services.audio_config import AUDIO_MAX_PROCESSING_ATTEMPTS
from app.services.audio_service import create_upload
from app.services.audio_storage import delete_audio

router = APIRouter(prefix="/audio", tags=["Audio"])
_repo = AudioRepository()


def _encode_cursor(created_at: datetime, row_id) -> str:
    raw = json.dumps([created_at.isoformat(), str(row_id)]).encode()
    return base64.urlsafe_b64encode(raw).decode().rstrip("=")


def _decode_cursor(cursor: str | None):
    if not cursor:
        return None
    try:
        padded = cursor + "=" * (-len(cursor) % 4)
        ts, row_id = json.loads(base64.urlsafe_b64decode(padded))
        return datetime.fromisoformat(ts), UUID(row_id)
    except (ValueError, TypeError, KeyError):
        raise HTTPException(status_code=400, detail="Invalid cursor.")


@router.post("/upload")
def upload_audio_file(
    file: UploadFile = File(...),
    custom_lead_id: UUID | None = Form(None),
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
    team=Depends(get_current_team),
):
    if custom_lead_id:
        lead = db.execute(
            text("""
                SELECT id
                FROM public.custom_leads
                WHERE id = :custom_lead_id
                  AND (
                        :is_admin = TRUE
                        OR (:team_id IS NOT NULL AND team_id = :team_id)
                        OR (:team_id IS NULL AND owner_id = :owner_id AND team_id IS NULL)
                  )
                LIMIT 1
            """),
            {
                "custom_lead_id": custom_lead_id,
                "owner_id": current_user["id"],
                "team_id": team["team_id"] if team else None,
                "is_admin": _is_platform_admin(current_user),
            },
        ).mappings().first()

        if not lead:
            raise HTTPException(status_code=404, detail="Custom lead not found.")

    record = create_upload(
        db,
        file,
        current_user,
        team,
        custom_lead_id=custom_lead_id,
    )

    return {
        "audio_id": record["id"],
        "custom_lead_id": custom_lead_id,
        "status": record["status"],
        "message": "Upload complete. Transcription is starting.",
    }


@router.get("")
def list_audio(
    response: Response,
    limit: int = Query(5, ge=1, le=20),
    cursor: str | None = Query(None, max_length=200),
    custom_lead_id: UUID | None = Query(None),
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
    team=Depends(get_current_team),
):
    rows = _repo.list_page(
        db,
        current_user,
        team,
        limit=limit,
        after=_decode_cursor(cursor),
        custom_lead_id=custom_lead_id,
    )

    if len(rows) > limit:
        rows = rows[:limit]
        last = rows[-1]
        response.headers["X-Next-Cursor"] = _encode_cursor(last["created_at"], last["id"])

    return [dict(r) for r in rows]


@router.get("/evaluations/history")
def get_evaluation_history(
    limit: int = Query(20, ge=1, le=100),
    custom_lead_id: UUID | None = Query(None),
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
    team=Depends(get_current_team),
):
    return _repo.get_evaluation_history(
        db,
        current_user,
        team,
        limit=limit,
        custom_lead_id=custom_lead_id,
    )


@router.get("/{audio_id}/status")
def get_audio_status(
    audio_id: UUID,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
    team=Depends(get_current_team),
):
    result = _repo.get_status_for_user(db, audio_id, current_user, team)
    if not result:
        raise HTTPException(status_code=404, detail="Audio not found.")
    return result


@router.get("/{audio_id}")
def get_audio(
    audio_id: UUID,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
    team=Depends(get_current_team),
):
    record = _repo.get_for_user(db, audio_id, current_user, team)
    if not record:
        raise HTTPException(status_code=404, detail="Audio not found.")
    return record


@router.post("/{audio_id}/retry")
def retry_audio(
    audio_id: UUID,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
    team=Depends(get_current_team),
):
    gate = _repo.get_evaluation_gate(db, audio_id, current_user, team)
    if not gate:
        raise HTTPException(status_code=404, detail="Audio not found.")

    if gate["status"] != "failed":
        raise HTTPException(status_code=409, detail="Only failed audio can be retried.")

    if gate["owner_id"] != current_user["id"] and not _is_platform_admin(current_user):
        raise HTTPException(
            status_code=403,
            detail="Only the owner or a super admin can retry this audio.",
        )

    if gate["processing_attempts"] >= AUDIO_MAX_PROCESSING_ATTEMPTS:
        raise HTTPException(status_code=429, detail="Maximum processing attempts reached.")

    db.execute(
        text("""
            UPDATE public.audio_files
            SET status = 'uploaded',
                run_after = NOW(),
                locked_until = NULL,
                error_message = NULL,
                updated_at = NOW()
            WHERE id = :audio_id
              AND status = 'failed'
              AND processing_attempts < :max_attempts
        """),
        {"audio_id": audio_id, "max_attempts": AUDIO_MAX_PROCESSING_ATTEMPTS},
    )
    db.commit()

    return {"audio_id": audio_id, "status": "uploaded"}


@router.post("/{audio_id}/evaluate")
def evaluate_audio_call(
    audio_id: UUID,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
    team=Depends(get_current_team),
):
    gate = _repo.get_evaluation_gate(db, audio_id, current_user, team)
    if not gate:
        raise HTTPException(status_code=404, detail="Audio not found.")

    if gate["status"] != "completed":
        raise HTTPException(
            status_code=409,
            detail="Audio processing must be completed before evaluation.",
        )

    if not gate["has_transcript"]:
        raise HTTPException(status_code=422, detail="No transcript is available for evaluation.")

    existing = _repo.get_evaluation(db, audio_id)

    if existing and existing["status"] == "completed":
        return {"audio_id": audio_id, "status": "completed", "message": "AI evaluation already completed."}

    if existing and existing["status"] in {"pending", "processing"}:
        return {
            "audio_id": audio_id,
            "status": "processing",
            "message": "AI evaluation is already queued or processing.",
        }

    evaluation_record = _repo.start_evaluation(db, audio_id, AUDIO_MAX_PROCESSING_ATTEMPTS)

    if not evaluation_record:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Evaluation is already processing or the maximum attempts have been reached.",
        )

    db.commit()

    return {
        "audio_id": audio_id,
        "status": "processing",
        "message": "AI evaluation queued. The evaluation worker will process it.",
    }


@router.get("/{audio_id}/evaluation")
def get_audio_evaluation(
    audio_id: UUID,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
    team=Depends(get_current_team),
):
    record = _repo.get_for_user(db, audio_id, current_user, team)
    if not record:
        raise HTTPException(status_code=404, detail="Audio not found.")

    evaluation = _repo.get_evaluation(db, audio_id)
    if not evaluation:
        raise HTTPException(status_code=404, detail="Evaluation not found.")

    return evaluation


@router.delete("/{audio_id}")
def delete_audio_file(
    audio_id: UUID,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
    team=Depends(get_current_team),
):
    record = _repo.delete(db, audio_id, current_user, team)
    if not record:
        db.rollback()
        raise HTTPException(status_code=404, detail="Audio not found.")

    db.commit()

    try:
        delete_audio(record["storage_path"])
    except Exception:
        pass

    return {"success": True, "audio_id": audio_id}