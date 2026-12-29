import hashlib
import os
from functools import lru_cache

from cryptography.fernet import Fernet, InvalidToken, MultiFernet


def _build(env_name: str) -> MultiFernet:
    raw = os.getenv(env_name, "").strip()
    if not raw:
        raise RuntimeError(f"{env_name} is not configured")
    try:
        keys = [Fernet(k.strip().encode("ascii")) for k in raw.split(",") if k.strip()]
    except Exception as exc:
        raise RuntimeError(f"{env_name} must contain valid Fernet keys") from exc
    if not keys:
        raise RuntimeError(f"{env_name} is not configured")
    return MultiFernet(keys)


@lru_cache(maxsize=None)
def _meta() -> MultiFernet:
    return _build("META_ENCRYPTION_KEY")


@lru_cache(maxsize=None)
def _tenant() -> MultiFernet:
    return _build("TENANT_SECRET_KEYS")


def _encrypt(f: MultiFernet, value: str) -> str:
    if not value:
        raise ValueError("Value cannot be empty")
    return f.encrypt(value.encode("utf-8")).decode("ascii")


def _decrypt(f: MultiFernet, ciphertext: str) -> str:
    try:
        return f.decrypt(ciphertext.encode("ascii")).decode("utf-8")
    except InvalidToken as exc:
        # Never include the ciphertext in the error.
        raise RuntimeError("Stored credential could not be decrypted") from exc


# Meta credentials (existing callers)
def encrypt_token(token: str) -> str:
    return _encrypt(_meta(), token)


def decrypt_token(ciphertext: str) -> str:
    return _decrypt(_meta(), ciphertext)


# Tenant provider keys (Gemini, Resend, others)
def encrypt_secret(secret: str) -> str:
    return _encrypt(_tenant(), secret)


def decrypt_secret(ciphertext: str) -> str:
    return _decrypt(_tenant(), ciphertext)


def hash_state(state: str) -> str:
    return hashlib.sha256(state.encode("utf-8")).hexdigest()