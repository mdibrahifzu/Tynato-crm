import hashlib
import os
import threading

from google import genai
from google.genai import types
from sqlalchemy import text

from app.database import SessionLocal
from app.meta.crypto import decrypt_secret


class MissingTenantKey(Exception):
    """No usable AI key for this workspace, and the platform key is not allowed."""


_clients: dict[str, genai.Client] = {}
_lock = threading.Lock()


def key_fingerprint(secret: str) -> str:
    return hashlib.sha256(secret.encode("utf-8")).hexdigest()[:16]


def _client(secret: str) -> tuple[genai.Client, str]:
    fp = key_fingerprint(secret)
    with _lock:
        client = _clients.get(fp)
        if client is None:
            client = genai.Client(
                api_key=secret,
                http_options=types.HttpOptions(timeout=600_000),
            )
            _clients[fp] = client
    return client, fp


def gemini_for_team(team_id) -> tuple[genai.Client, str]:
    """Return (client, key_fingerprint). The tenant's own key wins over the platform key."""
    platform = os.getenv("GEMINI_API_KEY", "").strip()

    if team_id is None:
        if not platform:
            raise MissingTenantKey("The platform Gemini key is not configured.")
        return _client(platform)

    db = SessionLocal()
    try:
        row = db.execute(
            text("""
                SELECT t.use_platform_keys, i.encrypted_secret
                FROM public.teams t
                LEFT JOIN public.team_integrations i
                  ON i.team_id = t.id AND i.provider = 'gemini'
                WHERE t.id = :team_id
            """),
            {"team_id": team_id},
        ).mappings().first()
    finally:
        db.close()

    if row is None:
        raise MissingTenantKey("Workspace not found.")
    if row["encrypted_secret"]:
        return _client(decrypt_secret(row["encrypted_secret"]))
    if row["use_platform_keys"] and platform:
        return _client(platform)
    raise MissingTenantKey("This workspace has no Gemini key configured.")