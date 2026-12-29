"""Durable, bounded-concurrency transcription worker for Tynato CRM.

The API stores an upload as a durable job and returns immediately. This
standalone worker dispatches jobs into a bounded thread pool. PostgreSQL
leases and FOR UPDATE SKIP LOCKED keep claims safe across worker processes.
"""

from __future__ import annotations

import logging
import os
import signal
import socket
import threading
import time
from concurrent.futures import FIRST_COMPLETED, Future, ThreadPoolExecutor, wait
from pathlib import Path
from typing import Any
from app.database import SessionLocal
from app.repositories.audio_repository import AudioRepository
from app.services.audio_config import (
    AUDIO_MAX_CONCURRENT_PROCESSING,
    AUDIO_MAX_PROCESSING_ATTEMPTS,
    AUDIO_WORKER_CONCURRENCY,
)
from app.services.audio_storage import download_audio
from app.services.gemini_service import summarize_audio

logger = logging.getLogger("tynato.audio.worker")
_repo = AudioRepository()

LEASE_SECONDS = max(60, int(os.getenv("AUDIO_LEASE_SECONDS", "300")))
# Per-owner fairness limit, enforced by the claim SQL.
PER_OWNER_MAX_CONCURRENT = max(1, AUDIO_MAX_CONCURRENT_PROCESSING)
# Total transcription jobs executed by this worker process.
WORKER_CONCURRENCY = max(1, min(8, AUDIO_WORKER_CONCURRENCY))
DISPATCH_POLL_SECONDS = max(0.5, float(os.getenv("AUDIO_DISPATCH_POLL_SECONDS", "1")))
# Backoff ceiling while the queue is empty. Set to 1 to keep the old cadence.
DISPATCH_IDLE_MAX_SECONDS = max(
    DISPATCH_POLL_SECONDS,
    float(os.getenv("AUDIO_DISPATCH_IDLE_MAX_SECONDS", "5")),
)
LEASE_RECOVERY_INTERVAL_SECONDS = max(
    15, int(os.getenv("AUDIO_LEASE_RECOVERY_INTERVAL_SECONDS", "30"))
)
_shutdown = threading.Event()
_recovery_lock = threading.Lock()
_last_recovery_at = 0.0


def _request_shutdown(signum, _frame) -> None:
    logger.info("Audio worker received signal %s; draining active jobs", signum)
    _shutdown.set()


def _start_lease_heartbeat(audio_id, attempt: int):
    stop_event = threading.Event()
    lost_event = threading.Event()
    interval = max(10, LEASE_SECONDS // 3)

    def renew_loop() -> None:
        while not stop_event.wait(interval):
            db = SessionLocal()
            try:
                renewed = _repo.renew_audio_lease(db, audio_id, attempt, LEASE_SECONDS)
                db.commit()
                if not renewed:
                    lost_event.set()
                    logger.warning(
                        "Audio worker lost lease: audio_id=%s attempt=%s",
                        audio_id,
                        attempt,
                    )
                    return
            except Exception:
                db.rollback()
                logger.exception(
                    "Audio lease renewal failed: audio_id=%s attempt=%s",
                    audio_id,
                    attempt,
                )
            finally:
                db.close()

    thread = threading.Thread(
        target=renew_loop,
        name=f"audio-lease-{audio_id}",
        daemon=True,
    )
    thread.start()
    return stop_event, lost_event, thread


def _recover_expired_leases(force: bool = False) -> None:
    """Run lease recovery on startup and periodically, not on every claim."""
    global _last_recovery_at
    now = time.monotonic()
    with _recovery_lock:
        if not force and now - _last_recovery_at < LEASE_RECOVERY_INTERVAL_SECONDS:
            return
        _last_recovery_at = now

    db = SessionLocal()
    try:
        recovered = _repo.requeue_expired_leases(db, AUDIO_MAX_PROCESSING_ATTEMPTS)
        db.commit()
        if recovered:
            logger.warning("Recovered %s expired transcription lease(s)", recovered)
    except Exception:
        db.rollback()
        logger.exception("Could not recover expired transcription leases")
        raise
    finally:
        db.close()


def _claim_next_job() -> dict[str, Any] | None:
    db = SessionLocal()
    try:
        job = _repo.claim_next_upload(
            db,
            AUDIO_MAX_PROCESSING_ATTEMPTS,
            LEASE_SECONDS,
            PER_OWNER_MAX_CONCURRENT,
        )
        db.commit()
        return dict(job) if job else None
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


def _process_claimed_job(job: dict[str, Any]) -> None:
    audio_id = job["id"]
    attempt = int(job["processing_attempts"])
    stop_heartbeat, lease_lost, heartbeat_thread = _start_lease_heartbeat(audio_id, attempt)

    try:
        logger.info(
            "Starting transcription: audio_id=%s attempt=%s",
            audio_id,
            attempt,
        )
        audio_bytes = download_audio(job["storage_path"])
        extension = Path(job["original_filename"]).suffix.lower()
        summary, gemini_file_id = summarize_audio(
            audio_bytes,
            job["mime_type"],
            extension,
            team_id=job.get("team_id"),
        )

        if lease_lost.is_set():
            logger.warning(
                "Discarding transcription result after lease loss: audio_id=%s attempt=%s",
                audio_id,
                attempt,
            )
            return

        db = SessionLocal()
        try:
            completed = _repo.complete_if_leased(
                db,
                audio_id,
                attempt,
                summary,
                gemini_file_id,
            )
            if not completed:
                db.rollback()
                logger.warning(
                    "Transcription result not saved because lease is no longer current: "
                    "audio_id=%s attempt=%s",
                    audio_id,
                    attempt,
                )
            else:
                db.commit()
                logger.info(
                    "Transcription completed: audio_id=%s attempt=%s",
                    audio_id,
                    attempt,
                )
        except Exception:
            db.rollback()
            raise
        finally:
            db.close()

    except Exception:
        logger.exception(
            "Transcription failed: audio_id=%s attempt=%s",
            audio_id,
            attempt,
        )
        db = SessionLocal()
        try:
            released = _repo.release_for_retry(
                db,
                audio_id,
                attempt,
                AUDIO_MAX_PROCESSING_ATTEMPTS,
                "Audio processing failed. Please retry.",
            )
            db.commit()
            if not released:
                logger.warning(
                    "Transcription failure was not released because the lease changed: "
                    "audio_id=%s attempt=%s",
                    audio_id,
                    attempt,
                )
        except Exception:
            db.rollback()
            logger.exception(
                "Could not release failed transcription job: audio_id=%s attempt=%s",
                audio_id,
                attempt,
            )
        finally:
            db.close()
    finally:
        stop_heartbeat.set()
        heartbeat_thread.join(timeout=2)


def process_one() -> bool:
    """Compatibility helper for operational tests and manual diagnostics."""
    job = _claim_next_job()
    if not job:
        return False
    _process_claimed_job(job)
    return True


def main() -> None:
    signal.signal(signal.SIGTERM, _request_shutdown)
    signal.signal(signal.SIGINT, _request_shutdown)
    logger.info(
        "Audio worker started on %s: worker_slots=%s per_owner_limit=%s "
        "poll=%.1fs idle_max=%.1fs",
        socket.gethostname(),
        WORKER_CONCURRENCY,
        PER_OWNER_MAX_CONCURRENT,
        DISPATCH_POLL_SECONDS,
        DISPATCH_IDLE_MAX_SECONDS,
    )

    _recover_expired_leases(force=True)
    active: dict[Future, str] = {}
    idle_wait = DISPATCH_POLL_SECONDS

    with ThreadPoolExecutor(
        max_workers=WORKER_CONCURRENCY,
        thread_name_prefix="audio-worker",
    ) as executor:
        while not _shutdown.is_set():
            completed_any = False
            for future, audio_id in list(active.items()):
                if future.done():
                    active.pop(future, None)
                    completed_any = True
                    try:
                        future.result()
                    except Exception:
                        logger.exception(
                            "Uncaught transcription task error: audio_id=%s",
                            audio_id,
                        )

            claimed_any = False
            try:
                _recover_expired_leases()
                while not _shutdown.is_set() and len(active) < WORKER_CONCURRENCY:
                    job = _claim_next_job()
                    if not job:
                        break
                    claimed_any = True
                    future = executor.submit(_process_claimed_job, job)
                    active[future] = str(job["id"])
            except Exception:
                logger.exception("Audio dispatcher iteration failed")

            # Fast polling when work moves; back off while the queue is empty.
            if claimed_any or completed_any:
                idle_wait = DISPATCH_POLL_SECONDS
            else:
                idle_wait = min(idle_wait * 2, DISPATCH_IDLE_MAX_SECONDS)

            if active:
                wait(set(active), timeout=idle_wait, return_when=FIRST_COMPLETED)
            else:
                _shutdown.wait(idle_wait)

    logger.info("Audio worker dispatcher stopped; active jobs drained")


if __name__ == "__main__":
    main()