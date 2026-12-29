"""Shared query contract for every list endpoint.

Page sizes and caps come from environment variables, so no route hardcodes a
limit. Values are clamped to safe bounds, so a bad value cannot break a list.
"""
import base64
import json
import os
import uuid
from datetime import datetime
from typing import Optional, Tuple


def _env_int(name: str, default: int, low: int, high: int) -> int:
    try:
        value = int(os.getenv(name, str(default)))
    except ValueError:
        value = default
    return max(low, min(high, value))


LIST_MAX_LIMIT = _env_int("LIST_MAX_LIMIT", 100, 1, 500)
LIST_DEFAULT_LIMIT = _env_int("LIST_DEFAULT_LIMIT", 25, 1, LIST_MAX_LIMIT)
PICKER_DEFAULT_LIMIT = _env_int("PICKER_DEFAULT_LIMIT", 20, 1, LIST_MAX_LIMIT)
PREVIEW_MAX_ROWS = _env_int("PREVIEW_MAX_ROWS", 50, 1, 500)
IMPORT_MAX_ROWS = _env_int("IMPORT_MAX_ROWS", 5000, 1, 50000)
FILTER_OPTIONS_MAX = _env_int("FILTER_OPTIONS_MAX", 200, 1, 1000)

# Aliases kept so existing imports keep working.
DEFAULT_LIMIT = LIST_DEFAULT_LIMIT
MAX_LIMIT = LIST_MAX_LIMIT

MAX_SEARCH_LENGTH = 100
MAX_CURSOR_LENGTH = 300

LEAD_STATUSES = frozenset({
    "new", "converted", "not_interested", "interested", "follow_up", "junk",
})
LEAD_SOURCES = frozenset({"meta", "import"})
AUDIO_STATUSES = frozenset({"uploaded", "processing", "completed", "failed"})


def clamp_limit(value: int) -> int:
    return max(1, min(int(value), LIST_MAX_LIMIT))


def normalize_search(value: Optional[str]) -> Optional[str]:
    if not value:
        return None
    cleaned = " ".join(value.split())[:MAX_SEARCH_LENGTH]
    return cleaned or None


def escape_like(value: str) -> str:
    """Make user input match literally inside an ILIKE pattern."""
    return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def encode_cursor(sort_value: datetime, row_id) -> str:
    raw = json.dumps(
        {"t": sort_value.isoformat(), "id": str(row_id)},
        separators=(",", ":"),
    ).encode()
    return base64.urlsafe_b64encode(raw).decode().rstrip("=")


def decode_cursor(cursor: Optional[str]) -> Optional[Tuple[datetime, str]]:
    if not cursor:
        return None
    if len(cursor) > MAX_CURSOR_LENGTH:
        raise ValueError("Cursor too long")
    try:
        padded = cursor + "=" * (-len(cursor) % 4)
        data = json.loads(base64.urlsafe_b64decode(padded.encode()).decode())
        sort_value = datetime.fromisoformat(data["t"])
        row_id = str(uuid.UUID(str(data["id"])))
    except (ValueError, KeyError, TypeError) as exc:
        raise ValueError("Invalid cursor") from exc
    return sort_value, row_id