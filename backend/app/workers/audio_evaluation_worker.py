"""Durable Stage 2 AI evaluation worker for Tynato CRM.

Run as a dedicated systemd service, separate from Uvicorn and the transcription worker.
"""

from __future__ import annotations
from app.services.tenant_keys import MissingTenantKey
import logging
import os
import signal
import socket
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from app.services.audio_evaluator_service import evaluate_with_policy
from app.services.gemini_policy import (
    Action,
    ChainOutcome,
    ErrorKind,
    MAX_TRANSIENT_ATTEMPTS,
    decide,
    failure,
)
from app.database import SessionLocal
from app.repositories.audio_repository import AudioRepository
from app.component_signals_client import (
    report_component_failure,
    report_component_success,
)

logger = logging.getLogger("tynato.audio.evaluation_worker")
_repo = AudioRepository()

LEASE_SECONDS = max(120, int(os.getenv("AUDIO_EVALUATION_LEASE_SECONDS", "300")))
WORKER_CONCURRENCY = max(
    1, min(4, int(os.getenv("AUDIO_EVALUATION_WORKER_CONCURRENCY", "2")))
)
IDLE_MIN = 2
IDLE_MAX = 15
_shutdown = threading.Event()


def _request_shutdown(signum, _frame) -> None:
    logger.info("Audio evaluation worker received signal %s; finishing active jobs", signum)
    _shutdown.set()


def _start_lease_heartbeat(audio_id, attempt: int):
    stop_event = threading.Event()
    lost_event = threading.Event()
    interval = max(15, LEASE_SECONDS // 3)

    def renew_loop() -> None:
        while not stop_event.wait(interval):
            db = SessionLocal()
            try:
                renewed = _repo.renew_evaluation_lease(
                    db, audio_id, attempt, LEASE_SECONDS
                )
                db.commit()
                if not renewed:
                    lost_event.set()
                    logger.warning(
                        "Evaluation worker lost lease: audio_id=%s attempt=%s",
                        audio_id,
                        attempt,
                    )
                    return
            except Exception:
                db.rollback()
                logger.exception(
                    "Evaluation lease renewal failed: audio_id=%s attempt=%s",
                    audio_id,
                    attempt,
                )
            finally:
                db.close()

    thread = threading.Thread(
        target=renew_loop,
        name=f"audio-evaluation-lease-{audio_id}",
        daemon=True,
    )
    thread.start()
    return stop_event, lost_event, thread


def _load_job_input(audio_id):
    db = SessionLocal()
    try:
        record = _repo.get_for_evaluation(db, audio_id)
        if not record:
            return None, None
        return record["transcript"], record["team_id"]
    finally:
        db.close()

def process_one() -> bool:
    db = SessionLocal()
    outcome: ChainOutcome | None = None
    try:
        logger.info("Starting AI evaluation: audio_id=%s attempt=%s", audio_id, attempt)
        transcript, team_id = _load_job_input(audio_id)
        if not isinstance(transcript, str) or not transcript.strip():
            decision = failure("EMPTY_TRANSCRIPT")
        else:
            outcome = evaluate_with_policy(transcript, team_id)
            decision = decide(outcome, failures_so_far=attempt)
    except MissingTenantKey:
        decision = failure("AI_KEY_MISSING")
    except Exception:
        logger.exception("Evaluation crashed: audio_id=%s attempt=%s", audio_id, attempt)
        decision = decide(
            ChainOutcome(kind=ErrorKind.UNKNOWN, last_error="worker exception"),
            failures_so_far=attempt,
        )
    finally:
        db.close()

    audio_id = job["audio_id"]
    attempt = int(job["processing_attempts"])
    stop_heartbeat, lease_lost, heartbeat_thread = _start_lease_heartbeat(audio_id, attempt)

    outcome: ChainOutcome | None = None
    try:
        logger.info("Starting AI evaluation: audio_id=%s attempt=%s", audio_id, attempt)
        transcript = _load_transcript(audio_id)
        if not isinstance(transcript, str) or not transcript.strip():
            decision = failure("EMPTY_TRANSCRIPT")
        else:
            outcome = evaluate_with_policy(transcript)
            decision = decide(outcome, failures_so_far=attempt)
    except Exception:
        logger.exception("Evaluation crashed: audio_id=%s attempt=%s", audio_id, attempt)
        decision = decide(
            ChainOutcome(kind=ErrorKind.UNKNOWN, last_error="worker exception"),
            failures_so_far=attempt,
        )

    try:
        if lease_lost.is_set():
            logger.warning("Discarding outcome after lease loss: audio_id=%s", audio_id)
        elif decision.action is Action.COMPLETE:
            if outcome is not None:
                _save_success(audio_id, attempt, outcome)
            else:
                logger.error("Success decision without evaluation value: audio_id=%s", audio_id)
        else:
            _record(audio_id, attempt, decision)
    finally:
        stop_heartbeat.set()
        heartbeat_thread.join(timeout=2)
    return True


def _save_success(audio_id, attempt: int, outcome: ChainOutcome) -> None:
    evaluation = outcome.value
    db = SessionLocal()
    try:
        result = _repo.save_evaluation_success(
            db, audio_id, evaluation, outcome.model,
            evaluation.model_dump(mode="json"), worker_attempt=attempt,
        )
        if not result:
            db.rollback()
            logger.warning("Result not saved; lease no longer current: audio_id=%s", audio_id)
            return

        db.commit()
        logger.info("Evaluation completed: audio_id=%s model=%s", audio_id, outcome.model)
        try:
            report_component_success("audio_evaluation", summary="Audio evaluation saved")
        except Exception:
            logger.exception("Telemetry failed after success: audio_id=%s", audio_id)
        try:
            from app.services.ai_follow_up import schedule_ai_follow_up
            schedule_ai_follow_up(db, audio_id, evaluation.model_dump(mode="json"))
            db.commit()
        except Exception:
            db.rollback()
            logger.exception("Follow-up scheduling failed: audio_id=%s", audio_id)
    except Exception:
        db.rollback()
        logger.exception("Saving evaluation failed: audio_id=%s", audio_id)
    finally:
        db.close()


def _record(audio_id, attempt: int, decision) -> None:
    db = SessionLocal()
    try:
        applied = _repo.record_evaluation_outcome(db, audio_id, attempt, decision)
        db.commit()
        if not applied:
            logger.warning("Outcome not applied; lease no longer current: audio_id=%s", audio_id)
            return
        logger.warning(
            "Evaluation %s: audio_id=%s code=%s retry_in=%ss consumes_attempt=%s",
            decision.action.value, audio_id, decision.error_code,
            decision.delay_seconds, decision.consume_attempt,
        )
        if decision.action is Action.FAIL:
            try:
                report_component_failure("audio_evaluation", summary=decision.error_code)
            except Exception:
                logger.exception("Telemetry failed: audio_id=%s", audio_id)
    except Exception:
        db.rollback()
        logger.exception("Recording outcome failed: audio_id=%s", audio_id)
    finally:
        db.close()


def _worker_loop(worker_number: int) -> None:
    idle = IDLE_MIN
    while not _shutdown.is_set():
        try:
            had_work = process_one()
        except Exception:
            logger.exception("Audio evaluation worker loop %s failed", worker_number)
            had_work = False

        if had_work:
            idle = IDLE_MIN
        else:
            _shutdown.wait(idle)
            idle = min(idle * 2, IDLE_MAX)


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    signal.signal(signal.SIGTERM, _request_shutdown)
    signal.signal(signal.SIGINT, _request_shutdown)
    logger.info(
        "Audio evaluation worker started on %s with concurrency=%s",
        socket.gethostname(),
        WORKER_CONCURRENCY,
    )
    with ThreadPoolExecutor(
        max_workers=WORKER_CONCURRENCY,
        thread_name_prefix="audio-evaluation-worker",
    ) as executor:
        futures = [
            executor.submit(_worker_loop, index + 1)
            for index in range(WORKER_CONCURRENCY)
        ]
        for future in futures:
            future.result()


if __name__ == "__main__":
    main()
