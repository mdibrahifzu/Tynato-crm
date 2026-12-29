from uuid import UUID
import json
import logging

from sqlalchemy import text

email_log = logging.getLogger("tynato.email")

AUDIO_SCOPE_SQL = """
(
    (af.team_id IS NULL AND af.owner_id = :owner_id)
    OR (
        CAST(:team_id AS UUID) IS NULL
        AND :is_admin = TRUE
        AND af.team_id IS NULL
    )
    OR (
        CAST(:team_id AS UUID) IS NOT NULL
        AND af.team_id = CAST(:team_id AS UUID)
    )
)
"""


def _evaluation_email_body(row, audio_id) -> str:
    return "\n".join([
        "Hello,",
        "",
        "Here is the summary of the call:",
        "",
        row["summary"].strip()[:2000],
        "",
        "Regards,",
        "Tynato",
    ])


def _is_platform_admin(user) -> bool:
    # Super admin only. The legacy profiles.role == "admin" label grants nothing.
    return user.get("platform_role") == "super_admin" and bool(user.get("is_active"))


class AudioRepository:
    def get_daily_upload_count(self, db, owner_id: UUID) -> int:
        value = db.execute(
            text("""
                SELECT COUNT(*)
                FROM public.audio_files
                WHERE owner_id = :owner_id
                  AND created_at >= CURRENT_DATE
                  AND created_at < CURRENT_DATE + INTERVAL '1 day'
            """),
            {"owner_id": owner_id},
        ).scalar()
        return int(value or 0)

    def get_processing_count(self, db, owner_id: UUID) -> int:
        value = db.execute(
            text("""
                SELECT COUNT(*)
                FROM public.audio_files
                WHERE owner_id = :owner_id
                  AND status = 'processing'
            """),
            {"owner_id": owner_id},
        ).scalar()
        return int(value or 0)

    def create(
        self,
        db,
        *,
        owner_id,
        team_id,
        custom_lead_id,
        original_filename,
        storage_path,
        mime_type,
        file_size,
    ):
        result = db.execute(
            text("""
                INSERT INTO public.audio_files (
                    owner_id,
                    team_id,
                    custom_lead_id,
                    original_filename,
                    storage_path,
                    mime_type,
                    file_size,
                    status,
                    processing_attempts
                )
                VALUES (
                    :owner_id,
                    :team_id,
                    :custom_lead_id,
                    :original_filename,
                    :storage_path,
                    :mime_type,
                    :file_size,
                    'uploaded',
                    0
                )
                RETURNING *
            """),
            {
                "owner_id": owner_id,
                "team_id": team_id,
                "custom_lead_id": custom_lead_id,
                "original_filename": original_filename,
                "storage_path": storage_path,
                "mime_type": mime_type,
                "file_size": file_size,
            },
        )
        return result.mappings().first()

    def get_for_user(self, db, audio_id, current_user, team):
        result = db.execute(
            text(f"""
                SELECT
                    af.*,
                    s.transcript,
                    s.summary,
                    s.key_points,
                    s.action_items,
                    s.decisions,
                    s.follow_up
                FROM public.audio_files af
                LEFT JOIN public.audio_summaries s ON s.audio_id = af.id
                WHERE af.id = :audio_id
                  AND {AUDIO_SCOPE_SQL}
                LIMIT 1
            """),
            {
                "audio_id": audio_id,
                "owner_id": current_user["id"],
                "is_admin": _is_platform_admin(current_user),
                "team_id": team["team_id"] if team else None,
            },
        ).mappings().first()
        return result

    def get_status_for_user(self, db, audio_id, current_user, team):
        result = db.execute(
            text(f"""
                SELECT
                    af.id AS audio_id,
                    af.status AS transcription_status,
                    af.processing_attempts AS transcription_attempts,
                    af.error_message AS transcription_error,
                    af.updated_at AS transcription_updated_at,
                    ae.status AS evaluation_status,
                    ae.processing_attempts AS evaluation_attempts,
                    ae.error_message AS evaluation_error,
                    ae.updated_at AS evaluation_updated_at
                FROM public.audio_files af
                LEFT JOIN public.audio_evaluations ae ON ae.audio_id = af.id
                WHERE af.id = :audio_id
                  AND {AUDIO_SCOPE_SQL}
                LIMIT 1
            """),
            {
                "audio_id": audio_id,
                "owner_id": current_user["id"],
                "is_admin": _is_platform_admin(current_user),
                "team_id": team["team_id"] if team else None,
            },
        ).mappings().first()

        if not result:
            return None

        return {
            "audio_id": result["audio_id"],
            "transcription": {
                "status": result["transcription_status"],
                "processing_attempts": result["transcription_attempts"],
                "error_message": result["transcription_error"],
                "updated_at": result["transcription_updated_at"],
            },
            "evaluation": (
                {
                    "status": result["evaluation_status"],
                    "processing_attempts": result["evaluation_attempts"],
                    "error_message": result["evaluation_error"],
                    "updated_at": result["evaluation_updated_at"],
                }
                if result["evaluation_status"] is not None
                else None
            ),
        }

    def list_page(
        self,
        db,
        current_user,
        team,
        *,
        limit: int,
        after=None,
        custom_lead_id=None,
    ):
        after_ts = after[0] if after else None
        after_id = after[1] if after else None

        result = db.execute(
            text(f"""
                SELECT
                    af.id,
                    af.custom_lead_id,
                    af.original_filename,
                    af.file_size,
                    af.status,
                    af.processing_attempts,
                    af.error_message,
                    af.created_at,
                    af.updated_at,
                    cl.full_name AS lead_name,
                    cl.phone_number AS lead_phone
                FROM public.audio_files af
                LEFT JOIN public.custom_leads cl
                    ON cl.id = af.custom_lead_id
                WHERE {AUDIO_SCOPE_SQL}
                  AND (
                      CAST(:custom_lead_id AS UUID) IS NULL
                      OR af.custom_lead_id = CAST(:custom_lead_id AS UUID)
                  )
                  AND (
                      CAST(:after_ts AS TIMESTAMPTZ) IS NULL
                      OR (af.created_at, af.id) <
                         (CAST(:after_ts AS TIMESTAMPTZ), CAST(:after_id AS UUID))
                  )
                ORDER BY af.created_at DESC, af.id DESC
                LIMIT :fetch_limit
            """),
            {
                "owner_id": current_user["id"],
                "is_admin": _is_platform_admin(current_user),
                "team_id": team["team_id"] if team else None,
                "custom_lead_id": custom_lead_id,
                "after_ts": after_ts,
                "after_id": after_id,
                "fetch_limit": limit + 1,
            },
        )
        return result.mappings().all()

    def get_evaluation_gate(self, db, audio_id, current_user, team):
        result = db.execute(
            text(f"""
                SELECT
                    af.id,
                    af.owner_id,
                    af.status,
                    af.processing_attempts,
                    (s.transcript IS NOT NULL AND BTRIM(s.transcript) <> '') AS has_transcript
                FROM public.audio_files af
                LEFT JOIN public.audio_summaries s ON s.audio_id = af.id
                WHERE af.id = :audio_id
                  AND {AUDIO_SCOPE_SQL}
                LIMIT 1
            """),
            {
                "audio_id": audio_id,
                "owner_id": current_user["id"],
                "is_admin": _is_platform_admin(current_user),
                "team_id": team["team_id"] if team else None,
            },
        ).mappings().first()
        return result

    def get_internal(self, db, audio_id):
        return db.execute(
            text("SELECT * FROM public.audio_files WHERE id = :audio_id LIMIT 1"),
            {"audio_id": audio_id},
        ).mappings().first()

    def get_for_evaluation(self, db, audio_id):
        """
        Internal lookup for the background evaluation job.
        No ownership filter — ownership was already checked
        when /evaluate was triggered.
        """
        result = db.execute(
            text("""
                SELECT
                    af.id,
                    af.team_id,
                    af.status,
                    s.transcript
                FROM public.audio_files af
                LEFT JOIN public.audio_summaries s ON s.audio_id = af.id
                WHERE af.id = :audio_id
                LIMIT 1
            """),
            {"audio_id": audio_id},
        ).mappings().first()
        return result

    def claim_processing(self, db, audio_id, owner_id, max_concurrent: int) -> bool:
        result = db.execute(
            text("""
                UPDATE public.audio_files af
                SET
                    status = 'processing',
                    processing_attempts = processing_attempts + 1,
                    error_message = NULL,
                    updated_at = NOW()
                WHERE af.id = :audio_id
                  AND af.owner_id = :owner_id
                  AND af.status = 'uploaded'
                  AND af.processing_attempts < :max_attempts
                  AND (
                      SELECT COUNT(*)
                      FROM public.audio_files p
                      WHERE p.owner_id = af.owner_id
                        AND p.status = 'processing'
                  ) < :max_concurrent
                RETURNING af.id, af.processing_attempts
            """),
            {
                "audio_id": audio_id,
                "owner_id": owner_id,
                "max_concurrent": max_concurrent,
                "max_attempts": 2,
            },
        ).mappings().first()
        return result is not None

    def save_gemini_file_id(self, db, audio_id, gemini_file_id: str):
        db.execute(
            text("""
                UPDATE public.audio_files
                SET gemini_file_id = :gemini_file_id,
                    updated_at = NOW()
                WHERE id = :audio_id
            """),
            {"audio_id": audio_id, "gemini_file_id": gemini_file_id},
        )

    def _upsert_summary(self, db, audio_id, summary):
        db.execute(
            text("""
                INSERT INTO public.audio_summaries (
                    audio_id, transcript, summary,
                    key_points, action_items, decisions, follow_up
                )
                VALUES (
                    :audio_id, :transcript, :summary,
                    CAST(:key_points AS jsonb),
                    CAST(:action_items AS jsonb),
                    CAST(:decisions AS jsonb),
                    CAST(:follow_up AS jsonb)
                )
                ON CONFLICT (audio_id) DO UPDATE SET
                    transcript = EXCLUDED.transcript,
                    summary = EXCLUDED.summary,
                    key_points = EXCLUDED.key_points,
                    action_items = EXCLUDED.action_items,
                    decisions = EXCLUDED.decisions,
                    follow_up = EXCLUDED.follow_up,
                    updated_at = NOW()
            """),
            {
                "audio_id": audio_id,
                "transcript": summary.transcript,
                "summary": summary.summary,
                "key_points": json.dumps(summary.key_points),
                "action_items": json.dumps(summary.action_items),
                "decisions": json.dumps(summary.decisions),
                "follow_up": json.dumps(summary.follow_up),
            },
        )

        # Email the Call summary. A savepoint keeps an email problem
        # from undoing the saved summary.
        try:
            with db.begin_nested():
                self._enqueue_evaluation_email(db, audio_id, {"summary": summary.summary})
        except Exception as exc:
            email_log.error(
                "Email queueing failed: audio_id=%s %s", audio_id, type(exc).__name__
            )

    def save_success(self, db, audio_id, summary):
        """Legacy helper. New processing must use complete_if_leased()."""
        self._upsert_summary(db, audio_id, summary)
        db.execute(
            text("""
                UPDATE public.audio_files
                SET status = 'completed',
                    locked_until = NULL,
                    error_message = NULL,
                    updated_at = NOW()
                WHERE id = :audio_id
            """),
            {"audio_id": audio_id},
        )

    def get_evaluation(self, db, audio_id):
        result = db.execute(
            text("""
                SELECT
                    ae.id,
                    ae.audio_id,
                    af.custom_lead_id,
                    ae.status,
                    ae.processing_attempts,
                    ae.error_message,
                    ae.client_name,
                    ae.is_new_conversation,
                    ae.performance_score,
                    ae.summary,
                    ae.model_name,
                    ae.raw_response,
                    ae.analysis,
                    ae.created_at,
                    ae.updated_at
                FROM public.audio_evaluations ae
                INNER JOIN public.audio_files af
                    ON af.id = ae.audio_id
                WHERE ae.audio_id = :audio_id
                LIMIT 1
            """),
            {
                "audio_id": audio_id,
            },
        ).mappings().first()

        return result

    def start_evaluation(self, db, audio_id, max_attempts: int):
        return db.execute(
            text("""
                INSERT INTO public.audio_evaluations (
                    audio_id, status, processing_attempts, error_message, error_code,
                    run_after, locked_until
                )
                VALUES (:audio_id, 'pending', 0, NULL, NULL, NOW(), NULL)
                ON CONFLICT (audio_id) DO UPDATE SET
                    status = 'pending',
                    processing_attempts = 0,
                    error_code = NULL,
                    error_message = NULL,
                    run_after = NOW(),
                    locked_until = NULL,
                    updated_at = NOW()
                WHERE audio_evaluations.status = 'failed'
                RETURNING *
            """),
            {"audio_id": audio_id},
        ).mappings().first()

    def save_evaluation_success(
        self,
        db,
        audio_id,
        evaluation,
        model_name: str,
        raw_response: dict,
        worker_attempt: int | None = None,
    ):
        analysis = evaluation.model_dump(mode="json")
        lease_clause = ""
        params = {
            "audio_id": audio_id,
            "client_name": evaluation.client_name,
            "is_new_conversation": evaluation.is_new_conversation,
            "performance_score": evaluation.performance_score,
            "summary": evaluation.summary,
            "model_name": model_name,
            "raw_response": json.dumps(raw_response),
            "analysis": json.dumps(analysis),
        }
        if worker_attempt is not None:
            lease_clause = """
                AND status = 'processing'
                AND processing_attempts = :worker_attempt
                AND locked_until > NOW()
            """
            params["worker_attempt"] = worker_attempt

        result = db.execute(
            text(f"""
                UPDATE public.audio_evaluations
                SET
                    status = 'completed',
                    client_name = :client_name,
                    is_new_conversation = :is_new_conversation,
                    performance_score = :performance_score,
                    summary = :summary,
                    model_name = :model_name,
                    raw_response = CAST(:raw_response AS jsonb),
                    analysis = CAST(:analysis AS jsonb),
                    error_message = NULL,
                    locked_until = NULL,
                    updated_at = NOW()
                WHERE audio_id = :audio_id
                {lease_clause}
                RETURNING *
            """),
            params,
        ).mappings().first()

        return result

    def save_evaluation_failure(
        self,
        db,
        audio_id,
        error_message: str,
        final: bool,
    ):
        status = "failed" if final else "pending"

        result = db.execute(
            text("""
                UPDATE public.audio_evaluations
                SET
                    status = :status,
                    error_message = :error_message,
                    updated_at = NOW()
                WHERE audio_id = :audio_id
                RETURNING *
            """),
            {
                "audio_id": audio_id,
                "status": status,
                "error_message": error_message[:1000],
            },
        ).mappings().first()

        return result

    def save_failure(self, db, audio_id, error_message: str, final: bool):
        status = "failed" if final else "uploaded"
        db.execute(
            text("""
                UPDATE public.audio_files
                SET status = :status,
                    error_message = :error_message,
                    updated_at = NOW()
                WHERE id = :audio_id
            """),
            {
                "audio_id": audio_id,
                "status": status,
                "error_message": error_message[:1000],
            },
        )

    def delete(self, db, audio_id, current_user, team):
        result = db.execute(
            text(f"""
                DELETE FROM public.audio_files AS af
                WHERE af.id = :audio_id
                  AND {AUDIO_SCOPE_SQL}
                RETURNING
                    af.id,
                    af.storage_path
            """),
            {
                "audio_id": audio_id,
                "owner_id": current_user["id"],
                "is_admin": _is_platform_admin(current_user),
                "team_id": (
                    team["team_id"]
                    if team
                    else None
                ),
            },
        ).mappings().first()

        return result

    def get_evaluation_history(
        self,
        db,
        current_user,
        team,
        limit: int = 20,
        custom_lead_id=None,
    ):
        result = db.execute(
            text(f"""
                SELECT
                    ae.id,
                    ae.audio_id,
                    af.custom_lead_id,
                    ae.client_name,
                    ae.performance_score,
                    ae.summary,
                    ae.model_name,
                    ae.analysis,
                    ae.created_at,
                    ae.updated_at
                FROM public.audio_evaluations ae
                INNER JOIN public.audio_files af
                    ON af.id = ae.audio_id
                WHERE {AUDIO_SCOPE_SQL}
                AND ae.status = 'completed'
                AND (
                    CAST(:custom_lead_id AS UUID) IS NULL
                    OR af.custom_lead_id = CAST(:custom_lead_id AS UUID)
                )
                ORDER BY ae.created_at ASC
                LIMIT :limit
            """),
            {
                "owner_id": current_user["id"],
                "is_admin": _is_platform_admin(current_user),
                "team_id": team["team_id"] if team else None,
                "custom_lead_id": custom_lead_id,
                "limit": limit,
            },
        )

        return result.mappings().all()

    def claim_next_evaluation(self, db, max_attempts: int, lease_seconds: int):
        """Atomically claims one due evaluation job across concurrent workers."""
        return db.execute(
            text("""
                WITH next_job AS (
                    SELECT ae.id
                    FROM public.audio_evaluations ae
                    WHERE ae.status = 'pending'
                      AND ae.run_after <= NOW()
                      AND ae.processing_attempts < :max_attempts
                    ORDER BY ae.run_after, ae.created_at
                    LIMIT 1
                    FOR UPDATE SKIP LOCKED
                )
                UPDATE public.audio_evaluations ae
                SET status = 'processing',
                    locked_until = NOW() + (:lease_seconds * INTERVAL '1 second'),
                    error_message = NULL,
                    updated_at = NOW()
                FROM next_job
                WHERE ae.id = next_job.id
                RETURNING ae.id, ae.audio_id, ae.processing_attempts
            """),
            {"max_attempts": max_attempts, "lease_seconds": lease_seconds},
        ).mappings().first()

    def requeue_expired_evaluation_leases(self, db, max_attempts: int) -> int:
        result = db.execute(
            text("""
                UPDATE public.audio_evaluations
                SET status = CASE
                        WHEN processing_attempts >= :max_attempts THEN 'failed'
                        ELSE 'pending'
                    END,
                    processing_attempts = CASE
                        WHEN processing_attempts < :max_attempts THEN processing_attempts + 1
                        ELSE processing_attempts
                    END,
                    run_after = NOW() + INTERVAL '30 seconds',
                    locked_until = NULL,
                    error_message = 'Evaluation worker lease expired. Retrying.',
                    updated_at = NOW()
                WHERE status = 'processing'
                  AND locked_until IS NOT NULL
                  AND locked_until <= NOW()
            """),
            {"max_attempts": max_attempts},
        )
        return int(result.rowcount or 0)

    def renew_evaluation_lease(
        self, db, audio_id, worker_attempt: int, lease_seconds: int
    ) -> bool:
        row = db.execute(
            text("""
                UPDATE public.audio_evaluations
                SET locked_until = NOW() + (:lease_seconds * INTERVAL '1 second'),
                    updated_at = NOW()
                WHERE audio_id = :audio_id
                  AND status = 'processing'
                  AND processing_attempts = :attempt
                  AND locked_until > NOW()
                RETURNING id
            """),
            {
                "audio_id": audio_id,
                "attempt": worker_attempt,
                "lease_seconds": lease_seconds,
            },
        ).first()
        return row is not None

    def release_evaluation_for_retry(
        self,
        db,
        audio_id,
        worker_attempt: int,
        max_attempts: int,
        error_message: str,
        permanent: bool = False,
    ) -> bool:
        row = db.execute(
            text("""
                UPDATE public.audio_evaluations
                SET status = CASE
                        WHEN :permanent IS TRUE OR processing_attempts >= :max_attempts THEN 'failed'
                        ELSE 'pending'
                    END,
                    processing_attempts = CASE
                        WHEN :permanent IS FALSE AND processing_attempts < :max_attempts
                            THEN processing_attempts + 1
                        ELSE processing_attempts
                    END,
                    run_after = NOW() + (
                        LEAST(900, 30 * POWER(2, GREATEST(processing_attempts - 1, 0)))
                        * INTERVAL '1 second'
                    ),
                    locked_until = NULL,
                    error_message = :error_message,
                    updated_at = NOW()
                WHERE audio_id = :audio_id
                  AND status = 'processing'
                  AND processing_attempts = :attempt
                  AND locked_until > NOW()
                RETURNING id
            """),
            {
                "audio_id": audio_id,
                "attempt": worker_attempt,
                "max_attempts": max_attempts,
                "error_message": error_message[:1000],
                "permanent": permanent,
            },
        ).first()
        return row is not None

    def renew_audio_lease(
        self, db, audio_id, worker_attempt: int, lease_seconds: int
    ) -> bool:
        row = db.execute(
            text("""
                UPDATE public.audio_files
                SET locked_until = NOW() + (:lease_seconds * INTERVAL '1 second'),
                    updated_at = NOW()
                WHERE id = :audio_id
                  AND status = 'processing'
                  AND processing_attempts = :attempt
                  AND locked_until > NOW()
                RETURNING id
            """),
            {
                "audio_id": audio_id,
                "attempt": worker_attempt,
                "lease_seconds": lease_seconds,
            },
        ).first()
        return row is not None

    def claim_next_upload(
        self, db, max_attempts: int, lease_seconds: int, max_concurrent: int = 2
    ):
        """Claims one due recording for processing, using a lease. Safe with many workers."""
        return db.execute(
            text("""
                WITH next_job AS (
                    SELECT af.id
                    FROM public.audio_files af
                    WHERE af.status = 'uploaded'
                      AND af.run_after <= NOW()
                      AND af.processing_attempts < :max_attempts
                      AND (
                          SELECT COUNT(*)
                          FROM public.audio_files active
                          WHERE active.owner_id = af.owner_id
                            AND active.status = 'processing'
                      ) < :max_concurrent
                    ORDER BY af.run_after, af.created_at
                    LIMIT 1
                    FOR UPDATE SKIP LOCKED
                )
                UPDATE public.audio_files af
                SET status = 'processing',
                    processing_attempts = af.processing_attempts + 1,
                    locked_until = NOW() + (:lease_seconds * INTERVAL '1 second'),
                    error_message = NULL,
                    updated_at = NOW()
                FROM next_job
                WHERE af.id = next_job.id
                RETURNING af.id, af.owner_id, af.team_id, af.storage_path, af.original_filename,
                          af.mime_type, af.processing_attempts
            """),
            {
                "max_attempts": max_attempts,
                "lease_seconds": lease_seconds,
                "max_concurrent": max_concurrent,
            },
        ).mappings().first()

    def requeue_expired_leases(self, db, max_attempts: int) -> int:
        """Recovers recordings whose worker died. Failed when no attempts remain."""
        result = db.execute(
            text("""
                UPDATE public.audio_files
                SET status = CASE WHEN processing_attempts >= :max_attempts
                                  THEN 'failed' ELSE 'uploaded' END,
                    run_after = NOW() + INTERVAL '30 seconds',
                    locked_until = NULL,
                    error_message = 'Processing was interrupted. Retrying.',
                    updated_at = NOW()
                WHERE status = 'processing'
                  AND locked_until IS NOT NULL
                  AND locked_until <= NOW()
            """),
            {"max_attempts": max_attempts},
        )
        return int(result.rowcount or 0)

    def complete_if_leased(
        self,
        db,
        audio_id,
        worker_attempt: int,
        summary,
        gemini_file_id: str | None,
    ) -> bool:
        """Save a result only while this exact attempt still owns a live lease."""
        row = db.execute(
            text("""
                UPDATE public.audio_files
                SET status = 'completed',
                    gemini_file_id = :gemini_file_id,
                    locked_until = NULL,
                    error_message = NULL,
                    updated_at = NOW()
                WHERE id = :audio_id
                  AND status = 'processing'
                  AND processing_attempts = :attempt
                  AND locked_until > NOW()
                RETURNING id
            """),
            {
                "audio_id": audio_id,
                "attempt": worker_attempt,
                "gemini_file_id": gemini_file_id,
            },
        ).first()
        if row is None:
            return False

        # This write shares the same DB transaction as the guarded status update.
        # If saving the summary fails, the caller rolls back both writes and the
        # trigger-generated Realtime status event.
        self._upsert_summary(db, audio_id, summary)
        return True

    def release_for_retry(
        self,
        db,
        audio_id,
        worker_attempt: int,
        max_attempts: int,
        error_message: str,
    ) -> bool:
        row = db.execute(
            text("""
                UPDATE public.audio_files
                SET status = CASE
                        WHEN processing_attempts >= :max_attempts THEN 'failed'
                        ELSE 'uploaded'
                    END,
                    run_after = NOW() + (
                        LEAST(900, 30 * POWER(2, GREATEST(processing_attempts - 1, 0)))
                        * INTERVAL '1 second'
                    ),
                    locked_until = NULL,
                    error_message = :error_message,
                    updated_at = NOW()
                WHERE id = :audio_id
                  AND status = 'processing'
                  AND processing_attempts = :attempt
                  AND locked_until > NOW()
                RETURNING id
            """),
            {
                "audio_id": audio_id,
                "attempt": worker_attempt,
                "max_attempts": max_attempts,
                "error_message": error_message[:1000],
            },
        ).first()
        return row is not None



    def _enqueue_evaluation_email(self, db, audio_id, row) -> None:
        summary = row.get("summary") if hasattr(row, "get") else row["summary"]
        if not summary or not summary.strip():
            return

        db.execute(
            text("""
                WITH flagged AS (
                    SELECT tm.member_id AS recipient_id, p.email AS recipient
                    FROM public.audio_files af
                    JOIN public.team_members tm
                      ON tm.team_id = af.team_id
                     AND tm.status = 'active'
                     AND tm.evaluation_email = TRUE
                    JOIN public.profiles p ON p.id = tm.member_id
                    WHERE af.id = :audio_id
                      AND NULLIF(BTRIM(p.email), '') IS NOT NULL
                ),
                fallback AS (
                    SELECT af.owner_id AS recipient_id, p.email AS recipient
                    FROM public.audio_files af
                    JOIN public.profiles p ON p.id = af.owner_id
                    WHERE af.id = :audio_id
                      AND NULLIF(BTRIM(p.email), '') IS NOT NULL
                      AND NOT EXISTS (SELECT 1 FROM flagged)
                ),
                recipients AS (
                    SELECT recipient_id, recipient FROM flagged
                    UNION ALL
                    SELECT recipient_id, recipient FROM fallback
                )
                INSERT INTO public.email_outbox (
                    (kind, audio_id, recipient_id, recipient, subject, body_text, team_id)                )
                SELECT 'evaluation_completed', :audio_id, r.member_id, r.email,
                       'Summary of your call', :body,
                       (SELECT af.team_id FROM public.audio_files af WHERE af.id = :audio_id)
            """),
            {
                "audio_id": audio_id,
                "body": _evaluation_email_body(row, audio_id),
            },
        )

    def record_evaluation_outcome(self, db, audio_id, worker_attempt: int, decision) -> bool:
        """Applies one failure decision. Guarded by the lease and attempt number."""
        row = db.execute(
            text("""
                UPDATE public.audio_evaluations
                SET status = :status,
                    processing_attempts = processing_attempts + :consume,
                    run_after = NOW() + (:delay * INTERVAL '1 second'),
                    locked_until = NULL,
                    error_code = :code,
                    error_message = :message,
                    updated_at = NOW()
                WHERE audio_id = :audio_id
                  AND status = 'processing'
                  AND processing_attempts = :attempt
                  AND locked_until > NOW()
                RETURNING id
            """),
            {
                "audio_id": audio_id,
                "attempt": worker_attempt,
                "status": decision.status,
                "consume": 1 if decision.consume_attempt else 0,
                "delay": decision.delay_seconds,
                "code": decision.error_code,
                "message": decision.message,
            },
        ).first()
        return row is not None
