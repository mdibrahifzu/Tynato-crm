import json

import requests
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.meta.crypto import decrypt_secret, encrypt_secret

PROVIDERS = ("gemini", "resend")


def _check_provider(provider: str) -> None:
    if provider not in PROVIDERS:
        raise HTTPException(status_code=404, detail="Unknown integration provider.")


def validate_secret(provider: str, secret: str) -> None:
    """One read-only provider call. Rejects a bad key before anything is stored."""
    try:
        if provider == "gemini":
            response = requests.get(
                "https://generativelanguage.googleapis.com/v1beta/models",
                headers={"x-goog-api-key": secret},
                timeout=10,
            )
        else:
            response = requests.get(
                "https://api.resend.com/domains",
                headers={"Authorization": f"Bearer {secret}"},
                timeout=10,
            )
    except requests.RequestException:
        raise HTTPException(status_code=502, detail="Could not reach the provider to validate this key.")

    if response.status_code in (401, 403):
        raise HTTPException(status_code=400, detail="The provider rejected this key.")
    if not response.ok:
        raise HTTPException(status_code=502, detail="The provider could not validate this key right now.")


def status_for_team(db: Session, team_id) -> dict:
    rows = db.execute(
        text("""
            SELECT provider, last4, config, updated_at
            FROM public.team_integrations
            WHERE team_id = :team_id
        """),
        {"team_id": team_id},
    ).mappings().all()
    by_provider = {r["provider"]: r for r in rows}

    result = {}
    for provider in PROVIDERS:
        row = by_provider.get(provider)
        result[provider] = {
            "set": row is not None,
            "last4": row["last4"] if row else None,
            "from_address": (row["config"] or {}).get("from_address") if row else None,
            "updated_at": row["updated_at"].isoformat() if row else None,
        }
    return result


def save_integration(
    db: Session,
    *,
    team_id,
    provider: str,
    secret: str,
    from_address: str | None,
) -> str:
    """Validate, encrypt, upsert. Returns last4. The caller commits."""
    _check_provider(provider)
    secret = secret.strip()
    if provider == "resend" and not from_address:
        raise HTTPException(status_code=400, detail="from_address is required for Resend.")

    validate_secret(provider, secret)

    config = {"from_address": from_address} if provider == "resend" else {}
    last4 = secret[-4:]
    db.execute(
        text("""
            INSERT INTO public.team_integrations
                (team_id, provider, encrypted_secret, last4, config, updated_at)
            VALUES (:team_id, :provider, :encrypted, :last4, CAST(:config AS jsonb), now())
            ON CONFLICT (team_id, provider) DO UPDATE SET
                encrypted_secret = EXCLUDED.encrypted_secret,
                last4 = EXCLUDED.last4,
                config = EXCLUDED.config,
                updated_at = now()
        """),
        {
            "team_id": team_id,
            "provider": provider,
            "encrypted": encrypt_secret(secret),
            "last4": last4,
            "config": json.dumps(config),
        },
    )
    return last4


def delete_integration(db: Session, *, team_id, provider: str) -> bool:
    _check_provider(provider)
    row = db.execute(
        text("""
            DELETE FROM public.team_integrations
            WHERE team_id = :team_id AND provider = :provider
            RETURNING provider
        """),
        {"team_id": team_id, "provider": provider},
    ).first()
    return row is not None


def get_decrypted_secret(db: Session, *, team_id, provider: str) -> str | None:
    """Workers and services only. No route may return this value."""
    _check_provider(provider)
    row = db.execute(
        text("""
            SELECT encrypted_secret
            FROM public.team_integrations
            WHERE team_id = :team_id AND provider = :provider
        """),
        {"team_id": team_id, "provider": provider},
    ).first()
    return decrypt_secret(row[0]) if row else None