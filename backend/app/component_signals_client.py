from __future__ import annotations

import asyncio
import hashlib
import hmac
import json
import logging
import os
import sqlite3
import threading
import time
import urllib.error
import urllib.request
import uuid
from datetime import datetime, timezone, timedelta
from pathlib import Path
from contextlib import contextmanager
from typing import Any

logger = logging.getLogger("tynato.crm.monitoring_telemetry")

_COMPONENTS: dict[str, tuple[str, str, str]] = {
    "meta_crm": ("meta_crm", "META_CRM_FAILED", "high"),
    "invoice_generation": ("invoice_generation", "INVOICE_GENERATION_FAILED", "critical"),
    "audio_evaluation": ("audio_evaluation", "AUDIO_EVALUATION_FAILED", "high"),
}
_DETAIL_KEYS = {
    "error_code", "exception_type", "operation", "provider", "http_status",
    "status_code", "attempt_count", "model", "job_type", "source",
}
_START_LOCK = threading.Lock()
_STARTED = False
_STOP = threading.Event()
_CONFIG_WARNED = False

def _now() -> datetime:
    return datetime.now(timezone.utc)


def _stamp(value: datetime | None = None) -> str:
    return (value or _now()).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def _enabled() -> bool:
    return os.getenv("MONITORING_EVENTS_ENABLED", "1").strip().lower() in {"1", "true", "yes", "on"}


def _spool_path() -> Path:
    # Must be a writable path that survives restarts (a file, not a folder).
    configured = os.getenv("MONITORING_EVENT_SPOOL_PATH", "").strip()
    if not configured:
        raise RuntimeError("MONITORING_EVENT_SPOOL_PATH must point to persistent writable storage")
    path = Path(configured).expanduser()
    if not path.is_absolute():
        path = (Path.cwd() / path).resolve()
    return path

def _connect() -> sqlite3.Connection:
    path = _spool_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(path), timeout=5)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute("PRAGMA synchronous=FULL")
    conn.execute("PRAGMA busy_timeout=5000")
    conn.execute("""CREATE TABLE IF NOT EXISTS monitoring_event_outbox (
        event_id TEXT PRIMARY KEY,
        payload TEXT NOT NULL,
        created_at TEXT NOT NULL,
        next_attempt_at TEXT NOT NULL,
        attempts INTEGER NOT NULL DEFAULT 0,
        lease_until TEXT,
        sent_at TEXT,
        failed_at TEXT,
        last_error TEXT
    )""")
    conn.execute("CREATE INDEX IF NOT EXISTS ix_monitoring_event_outbox_due ON monitoring_event_outbox(sent_at,failed_at,next_attempt_at)")
    return conn


@contextmanager
def _db_connection():
    conn = _connect()
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def _safe_details(details: dict[str, Any] | None, *, error_code: str | None, exception_type: str | None, operation: str | None) -> dict[str, Any]:
    safe: dict[str, Any] = {}
    source = details if isinstance(details, dict) else {}
    for key, value in source.items():
        key = str(key)[:80].lower()
        if key not in _DETAIL_KEYS:
            continue
        if isinstance(value, (str, int, float, bool)) and value is not None:
            safe[key] = str(value)[:160] if isinstance(value, str) else value
    if error_code:
        safe["error_code"] = error_code[:120]
    if exception_type:
        safe["exception_type"] = exception_type[:120]
    if operation:
        safe["operation"] = operation[:120]
    return safe


def _build_event(
    component: str,
    *,
    outcome: str,
    summary: str,
    customer_id: str | None = None,
    team_id: str | None = None,
    details: dict[str, Any] | None = None,
    error_code: str | None = None,
    exception_type: str | None = None,
    operation: str | None = None,
    severity: str | None = None,
) -> dict[str, Any]:
    if component not in _COMPONENTS:
        raise ValueError(f"Unsupported monitoring component: {component}")
    if outcome not in {"failure", "success"}:
        raise ValueError("outcome must be 'failure' or 'success'")
    service, category, default_severity = _COMPONENTS[component]
    if severity is not None and severity not in {"critical", "high", "medium", "low"}:
        raise ValueError("Invalid severity")
    title = (summary or f"{component.replace('_', ' ').title()} {outcome}")[:500]
    return {
        "event_id": str(uuid.uuid4()),
        "service": service,
        # Keep category identical for failures and their verified recovery events.
        "category": category,
        "status": outcome,
        "severity": severity or (default_severity if outcome == "failure" else "low"),
        "occurred_at": _stamp(),
        "customer_id": str(customer_id)[:128] if customer_id is not None else None,
        "team_id": str(team_id)[:128] if team_id is not None else None,
        "summary": title,
        "details": _safe_details(details, error_code=error_code, exception_type=exception_type, operation=operation),
    }


def report_component_result(
    component: str,
    *,
    success: bool,
    summary: str,
    customer_id: str | None = None,
    team_id: str | None = None,
    details: dict[str, Any] | None = None,
    error_code: str | None = None,
    exception_type: str | None = None,
    operation: str | None = None,
    severity: str | None = None,
) -> bool:
    """Persist one event locally for async delivery. Never raises into business code."""
    global _CONFIG_WARNED
    if not _enabled():
        return False
    try:
        event = _build_event(
            component,
            outcome="success" if success else "failure",
            summary=summary,
            customer_id=customer_id,
            team_id=team_id,
            details=details,
            error_code=error_code,
            exception_type=exception_type,
            operation=operation,
            severity=severity,
        )
        payload = json.dumps(event, separators=(",", ":"), ensure_ascii=True)
        now = _stamp()
        with _db_connection() as conn:
            conn.execute(
                "INSERT OR IGNORE INTO monitoring_event_outbox(event_id,payload,created_at,next_attempt_at) VALUES(?,?,?,?)",
                (event["event_id"], payload, now, now),
            )
        return True
    except RuntimeError as exc:
        # Configuration problems are logged once, not once per Meta job.
        if "MONITORING_EVENT_SPOOL_PATH" in str(exc):
            if not _CONFIG_WARNED:
                _CONFIG_WARNED = True
                logger.error(
                    "Monitoring telemetry is enabled but MONITORING_EVENT_SPOOL_PATH is not set. "
                    "Set it to a writable file, or set MONITORING_EVENTS_ENABLED=0 for local development."
                )
            return False
        logger.exception("Could not persist monitoring telemetry for component=%s", component)
        return False
    except Exception:
        logger.exception("Could not persist monitoring telemetry for component=%s", component)
        return False

def report_component_failure(component: str, *, summary: str, **kwargs: Any) -> bool:
    return report_component_result(component, success=False, summary=summary, **kwargs)


def report_component_success(component: str, *, summary: str, **kwargs: Any) -> bool:
    """Call only after the business operation and its required persistence succeeded."""
    return report_component_result(component, success=True, summary=summary, **kwargs)


async def report_component_failure_async(component: str, *, summary: str, **kwargs: Any) -> bool:
    """Async-route variant; run the local SQLite spool write off the event loop."""
    return await asyncio.to_thread(report_component_failure, component, summary=summary, **kwargs)


async def report_component_success_async(component: str, *, summary: str, **kwargs: Any) -> bool:
    """Async-route variant; call only after verified operation success."""
    return await asyncio.to_thread(report_component_success, component, summary=summary, **kwargs)


def _send_one(row: sqlite3.Row) -> None:
    url = os.getenv("MONITORING_EVENT_URL", "").strip()
    secret = os.getenv("MONITORING_EVENT_HMAC_SECRET", "").strip()
    if not url.startswith("https://") or len(secret) < 32:
        raise RuntimeError("MONITORING_EVENT_URL HTTPS URL and 32+ character MONITORING_EVENT_HMAC_SECRET are required")
    body = row["payload"].encode("utf-8")
    timestamp = str(int(time.time()))
    digest = hmac.new(secret.encode("utf-8"), timestamp.encode("ascii") + b"." + body, hashlib.sha256).hexdigest()
    req = urllib.request.Request(
        url,
        data=body,
        method="POST",
        headers={
            "Content-Type": "application/json",
            "X-Monitor-Timestamp": timestamp,
            "X-Monitor-Signature": "sha256=" + digest,
        },
    )
    with urllib.request.urlopen(req, timeout=3.0) as response:
        if not 200 <= response.status < 300:
            raise RuntimeError(f"Monitoring API returned HTTP {response.status}")


def _claim_one() -> sqlite3.Row | None:
    now_dt = _now()
    now = _stamp(now_dt)
    lease = _stamp(now_dt + timedelta(seconds=30))
    with _db_connection() as conn:
        conn.execute("BEGIN IMMEDIATE")
        row = conn.execute(
            """SELECT * FROM monitoring_event_outbox
               WHERE sent_at IS NULL AND failed_at IS NULL AND next_attempt_at<=?
                 AND (lease_until IS NULL OR lease_until<?)
               ORDER BY created_at LIMIT 1""",
            (now, now),
        ).fetchone()
        if row is None:
            conn.commit()
            return None
        conn.execute("UPDATE monitoring_event_outbox SET lease_until=? WHERE event_id=?", (lease, row["event_id"]))
        conn.commit()
        return row


def _finish(event_id: str, *, success: bool, error: str | None = None) -> None:
    now_dt = _now()
    now = _stamp(now_dt)
    with _db_connection() as conn:
        row = conn.execute("SELECT attempts FROM monitoring_event_outbox WHERE event_id=?", (event_id,)).fetchone()
        if row is None:
            return
        attempts = int(row["attempts"]) + 1
        if success:
            conn.execute("UPDATE monitoring_event_outbox SET attempts=?,sent_at=?,lease_until=NULL,last_error=NULL WHERE event_id=?", (attempts, now, event_id))
        else:
            max_attempts = max(1, int(os.getenv("MONITORING_EVENT_MAX_ATTEMPTS", "20")))
            if attempts >= max_attempts:
                conn.execute("UPDATE monitoring_event_outbox SET attempts=?,failed_at=?,lease_until=NULL,last_error=? WHERE event_id=?", (attempts, now, (error or "delivery failed")[:300], event_id))
            else:
                delay = min(300, 5 * (2 ** min(attempts - 1, 6)))
                retry = _stamp(now_dt + timedelta(seconds=delay))
                conn.execute("UPDATE monitoring_event_outbox SET attempts=?,next_attempt_at=?,lease_until=NULL,last_error=? WHERE event_id=?", (attempts, retry, (error or "delivery failed")[:300], event_id))


def _prune_spool() -> None:
    now = _now()
    sent_before = _stamp(now - timedelta(days=14))
    failed_before = _stamp(now - timedelta(days=60))
    with _db_connection() as conn:
        conn.execute("DELETE FROM monitoring_event_outbox WHERE sent_at IS NOT NULL AND sent_at<?", (sent_before,))
        conn.execute("DELETE FROM monitoring_event_outbox WHERE failed_at IS NOT NULL AND failed_at<?", (failed_before,))


def _sender_loop() -> None:
    idle_cycles = 0
    while not _STOP.is_set():
        try:
            idle_cycles += 1
            if idle_cycles >= 300:
                _prune_spool()
                idle_cycles = 0
            row = _claim_one()
            if row is None:
                _STOP.wait(2.0)
                continue
            try:
                _send_one(row)
                _finish(row["event_id"], success=True)
            except (urllib.error.URLError, TimeoutError, OSError, RuntimeError, ValueError) as exc:
                _finish(row["event_id"], success=False, error=type(exc).__name__)
                logger.error("Monitoring event delivery attempt failed; event_id=%s error_type=%s", row["event_id"], type(exc).__name__)
        except Exception:
            logger.exception("Monitoring telemetry sender loop failed")
            _STOP.wait(2.0)


def start_telemetry_worker() -> bool:
    """Start one local sender thread; call once from application startup."""
    global _STARTED
    if not _enabled():
        logger.info("CRM component telemetry is disabled (MONITORING_EVENTS_ENABLED=0)")
        return False
    if not os.getenv("MONITORING_EVENT_SPOOL_PATH", "").strip():
        logger.warning(
            "Component telemetry not started: MONITORING_EVENT_SPOOL_PATH is not set. "
            "Set it to a writable file, or set MONITORING_EVENTS_ENABLED=0 for local development."
        )
        return False
    with _START_LOCK:
        if _STARTED:
            return True
        try:
            with _db_connection():
                pass
        except Exception as exc:
            logger.warning("Component telemetry not started: spool is not ready (%s)", type(exc).__name__)
            return False
        _STOP.clear()
        thread = threading.Thread(target=_sender_loop, daemon=True, name="crm-monitoring-telemetry-sender")
        thread.start()
        _STARTED = True
        return True

def stop_telemetry_worker(timeout: float = 2.0) -> None:
    """Best-effort shutdown hook for tests and graceful application shutdown."""
    global _STARTED
    _STOP.set()
    _STARTED = False
