import logging
import os
import re
import time

import requests
from sqlalchemy import text

from app.database import engine
from app.meta.crypto import decrypt_secret

log = logging.getLogger("tynato.email")

API_URL = os.getenv("EMAIL_API_URL", "https://api.resend.com/emails")
PLATFORM_KEY = os.getenv("EMAIL_API_KEY", "").strip()
PLATFORM_FROM = os.getenv("EMAIL_FROM", "").strip()
MAX_ATTEMPTS = int(os.getenv("EMAIL_MAX_ATTEMPTS", "5"))
POLL_SECONDS = int(os.getenv("EMAIL_POLL_SECONDS", "30"))
BATCH_SIZE = 20
LEASE_SECONDS = 300
PERMANENT_STATUS = {400, 403, 404, 422}
_EMAIL_IN_TEXT = re.compile(r"[\w.+-]+@[\w-]+\.[\w.-]+")


class EmailProviderError(Exception):
    def __init__(self, status: int, message: str):
        super().__init__(f"HTTP {status} {message}")
        self.status = status
        self.message = message


class Undeliverable(Exception):
    """This row cannot be sent with the configuration that applies to its team."""

    def __init__(self, label: str):
        super().__init__(label)
        self.label = label


def _provider_message(response) -> str:
    try:
        body = response.json()
        text_out = str(body.get("message") or body.get("name") or body)
    except ValueError:
        text_out = response.text or ""
    return _EMAIL_IN_TEXT.sub("[email]", text_out)[:200]


def _claim(conn):
    return conn.execute(
        text("""
            UPDATE public.email_outbox
            SET attempts = attempts + 1,
                next_attempt_at = NOW() + (:lease * INTERVAL '1 second')
            WHERE id IN (
                SELECT id FROM public.email_outbox
                WHERE status = 'pending' AND next_attempt_at <= NOW()
                ORDER BY created_at
                LIMIT :limit
                FOR UPDATE SKIP LOCKED
            )
            RETURNING id, team_id, recipient, subject, body_text, attempts
        """),
        {"limit": BATCH_SIZE, "lease": LEASE_SECONDS},
    ).mappings().all()


def _tenant_senders(team_ids) -> dict[str, dict]:
    """One query for every team in the batch. Keys are decrypted once per batch."""
    ids = [str(t) for t in set(team_ids) if t is not None]
    if not ids:
        return {}
    with engine.connect() as conn:
        rows = conn.execute(
            text("""
                SELECT t.id AS team_id,
                       t.use_platform_keys,
                       i.encrypted_secret,
                       i.config ->> 'from_address' AS from_address
                FROM public.teams t
                LEFT JOIN public.team_integrations i
                  ON i.team_id = t.id AND i.provider = 'resend'
                WHERE t.id = ANY(CAST(:ids AS uuid[]))
            """),
            {"ids": ids},
        ).mappings().all()

    out: dict[str, dict] = {}
    for r in rows:
        entry = {"key": None, "from": r["from_address"],
                 "use_platform": r["use_platform_keys"], "error": False}
        if r["encrypted_secret"]:
            try:
                entry["key"] = decrypt_secret(r["encrypted_secret"])
            except RuntimeError:
                entry["error"] = True
        out[str(r["team_id"])] = entry
    return out


def _route(row, senders) -> tuple[str, str]:
    """Return (api_key, from_address) for this row, or raise Undeliverable."""
    if row["team_id"] is None:
        if not PLATFORM_KEY or not PLATFORM_FROM:
            raise Undeliverable("PLATFORM_EMAIL_NOT_CONFIGURED")
        return PLATFORM_KEY, PLATFORM_FROM

    tenant = senders.get(str(row["team_id"]))
    if tenant is None:
        raise Undeliverable("TENANT_NOT_FOUND")
    if tenant["error"]:
        raise Undeliverable("TENANT_KEY_UNREADABLE")
    if tenant["key"]:
        if not tenant["from"]:
            raise Undeliverable("TENANT_FROM_NOT_SET")
        return tenant["key"], tenant["from"]
    if not tenant["use_platform"]:
        raise Undeliverable("TENANT_EMAIL_NOT_CONFIGURED")
    if not PLATFORM_KEY or not PLATFORM_FROM:
        raise Undeliverable("PLATFORM_EMAIL_NOT_CONFIGURED")
    return PLATFORM_KEY, PLATFORM_FROM


def _send(row, api_key: str, from_address: str) -> None:
    response = requests.post(
        API_URL,
        headers={
            "Authorization": f"Bearer {api_key}",
            "Idempotency-Key": str(row["id"]),
            "User-Agent": "tynato-crm/1.0",
        },
        json={
            "from": from_address,
            "to": [row["recipient"]],
            "subject": row["subject"],
            "text": row["body_text"],
        },
        timeout=10,
    )
    if not response.ok:
        raise EmailProviderError(response.status_code, _provider_message(response))


def _error_label(exc) -> str:
    if isinstance(exc, EmailProviderError):
        return f"HTTP {exc.status} {exc.message}"
    return type(exc).__name__


def process_batch() -> int:
    with engine.begin() as conn:
        rows = _claim(conn)
    if not rows:
        return 0

    senders = _tenant_senders(r["team_id"] for r in rows)

    sent_ids: list = []
    retry: list[tuple] = []
    dead: list[tuple] = []

    for row in rows:
        try:
            api_key, from_address = _route(row, senders)
            _send(row, api_key, from_address)
            sent_ids.append(row["id"])
        except Undeliverable as exc:
            log.warning("Email %s not routable: %s", row["id"], exc.label)
            dead.append((row["id"], exc.label))
        except Exception as exc:
            label = _error_label(exc)
            log.warning("Email %s failed: %s", row["id"], label)
            permanent = isinstance(exc, EmailProviderError) and exc.status in PERMANENT_STATUS
            if permanent or row["attempts"] >= MAX_ATTEMPTS:
                dead.append((row["id"], label))
            else:
                retry.append((row["id"], row["attempts"], label))

    with engine.begin() as conn:
        if sent_ids:
            conn.execute(
                text("""
                    UPDATE public.email_outbox
                    SET status = 'sent', sent_at = NOW(), last_error = NULL
                    WHERE id = ANY(CAST(:ids AS uuid[]))
                """),
                {"ids": [str(i) for i in sent_ids]},
            )
        if dead:
            conn.execute(
                text("""
                    UPDATE public.email_outbox o
                    SET status = 'dead', last_error = t.err
                    FROM unnest(CAST(:ids AS uuid[]), CAST(:errs AS text[])) AS t(id, err)
                    WHERE o.id = t.id
                """),
                {"ids": [str(i) for i, _ in dead], "errs": [e[:500] for _, e in dead]},
            )
        if retry:
            conn.execute(
                text("""
                    UPDATE public.email_outbox o
                    SET status = 'pending',
                        next_attempt_at = NOW() + (
                            LEAST(3600, 60 * POWER(2, t.attempts - 1)) * INTERVAL '1 second'
                        ),
                        last_error = t.err
                    FROM unnest(
                        CAST(:ids AS uuid[]),
                        CAST(:attempts AS int[]),
                        CAST(:errs AS text[])
                    ) AS t(id, attempts, err)
                    WHERE o.id = t.id
                """),
                {
                    "ids": [str(i) for i, _, _ in retry],
                    "attempts": [a for _, a, _ in retry],
                    "errs": [e[:500] for _, _, e in retry],
                },
            )
    return len(rows)


def run_forever() -> None:
    if not PLATFORM_KEY and not os.getenv("TENANT_SECRET_KEYS"):
        log.warning("Email sender disabled: no platform key and no tenant keys configured")
        return
    log.info("Email sender started")
    while True:
        try:
            sent = process_batch()
        except Exception:
            log.exception("Email cycle failed")
            sent = 0
        time.sleep(1 if sent else POLL_SECONDS)