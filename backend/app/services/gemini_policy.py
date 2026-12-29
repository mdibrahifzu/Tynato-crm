"""Gemini call policy: classify errors, walk the model chain, decide the outcome.

Pure logic except for an in-process table of models blocked by daily quota.
Retries are scheduled by the database (run_after). Nothing sleeps in a worker.
"""
from __future__ import annotations

import re
import threading
import time
from dataclasses import dataclass, field
from enum import Enum
from typing import Any, Callable, Iterable, Optional

MAX_TRANSIENT_ATTEMPTS = 4
BACKOFF_SECONDS = (60, 300, 900, 1800)
MAX_OVERLOAD_MODELS_PER_ATTEMPT = 2
QUOTA_WAIT_MIN = 300
QUOTA_WAIT_MAX = 6 * 3600
DEFAULT_DAILY_BLOCK = 3600


class ErrorKind(str, Enum):
    MODEL_UNAVAILABLE = "model_unavailable"
    DAILY_QUOTA = "daily_quota"
    RATE_LIMIT = "rate_limit"
    OVERLOAD = "overload"
    AUTH = "auth"
    BAD_OUTPUT = "bad_output"
    UNKNOWN = "unknown"


class Action(str, Enum):
    COMPLETE = "complete"
    RETRY = "retry"
    QUOTA_WAIT = "quota_wait"
    FAIL = "fail"


USER_MESSAGES = {
    "AI_DAILY_QUOTA": "Today's AI quota is used up. This will run automatically after the quota resets.",
    "AI_BUSY": "The AI service is busy. We will retry automatically.",
    "AI_UNAVAILABLE": "The AI service did not respond after several tries. Use Retry to start again.",
    "AI_BAD_OUTPUT": "The AI result could not be read. Use Retry to run the evaluation again.",
    "AI_KEY_REJECTED": "The AI service key was rejected. Contact support.",
    "AI_MODEL_UNAVAILABLE": "No AI model is available for this account. Contact support.",
    "EMPTY_TRANSCRIPT": "No speech was found in this recording.",
    
}
USER_MESSAGES["AI_KEY_MISSING"] = (
    "AI is not set up for this workspace yet. An administrator must add an AI key, then use Retry."
)

_RETRY_DELAY = re.compile(r"retryDelay['\"]?\s*:\s*['\"](\d+)s", re.IGNORECASE)


def _status_code(exc: BaseException) -> Optional[int]:
    for attr in ("code", "status_code"):
        value = getattr(exc, attr, None)
        if isinstance(value, int):
            return value
    return None


def classify(exc: BaseException) -> tuple[ErrorKind, Optional[int]]:
    code = _status_code(exc)
    text_ = str(exc)
    upper = text_.upper()

    if code == 404 or "NOT_FOUND" in upper:
        return ErrorKind.MODEL_UNAVAILABLE, None
    if code in (401, 403) or "API_KEY_INVALID" in upper or "PERMISSION_DENIED" in upper:
        return ErrorKind.AUTH, None
    if code == 429 or "RESOURCE_EXHAUSTED" in upper:
        match = _RETRY_DELAY.search(text_)
        wait = int(match.group(1)) if match else None
        if "PERDAY" in upper or "PER_DAY" in upper:
            return ErrorKind.DAILY_QUOTA, wait
        return ErrorKind.RATE_LIMIT, wait
    if code in (500, 502, 503, 504) or any(
        s in upper for s in ("UNAVAILABLE", "DEADLINE", "TIMEOUT", "TIMED OUT", "CONNECTION")
    ):
        return ErrorKind.OVERLOAD, None
    return ErrorKind.UNKNOWN, None


# Models out of daily quota, keyed by model name, valued by the unblock time.
_blocked_until: dict[str, float] = {}
_block_lock = threading.Lock()


def block_model(model: str, seconds: int) -> None:
    with _block_lock:
        _blocked_until[model] = max(_blocked_until.get(model, 0.0), time.time() + seconds)


def blocked_remaining(model: str) -> float:
    with _block_lock:
        return max(0.0, _blocked_until.get(model, 0.0) - time.time())


def reset_blocks() -> None:
    with _block_lock:
        _blocked_until.clear()


@dataclass
class ChainOutcome:
    value: Any = None
    model: Optional[str] = None
    kind: Optional[ErrorKind] = None
    retry_after: Optional[int] = None
    tried: list = field(default_factory=list)
    last_error: str = ""

    @property
    def ok(self) -> bool:
        return self.value is not None


_TRANSIENT = {ErrorKind.OVERLOAD, ErrorKind.RATE_LIMIT, ErrorKind.UNKNOWN}


def _dominant(kinds: list, tried: list, blocked: dict) -> ErrorKind:
    present = set(kinds)
    if present & _TRANSIENT:
        return ErrorKind.OVERLOAD
    if ErrorKind.DAILY_QUOTA in present or blocked or not tried:
        return ErrorKind.DAILY_QUOTA
    if ErrorKind.BAD_OUTPUT in present:
        return ErrorKind.BAD_OUTPUT
    return ErrorKind.MODEL_UNAVAILABLE


class InMemoryBlocker:
    def blocked_map(self, models) -> dict[str, int]:
        out = {}
        for m in models:
            left = blocked_remaining(m)
            if left > 0:
                out[m] = int(left) + 1
        return out

    def block(self, model: str, seconds: int) -> None:
        block_model(model, seconds)


def run_chain(models, call, validate, blocker=None):
    """Walk the model chain once. No sleeping. Skips models that are out of daily quota."""
    blocker = blocker or InMemoryBlocker()
    models = list(dict.fromkeys(models))
    if not models:
        return ChainOutcome(kind=ErrorKind.MODEL_UNAVAILABLE, last_error="no models configured")

    blocked = blocker.blocked_map(models)  # one query for the whole chain

    tried: list[str] = []
    kinds: list[ErrorKind] = []
    waits: list[int] = []
    overload_seen = 0
    last_error = ""

    for model in models:
        if model in blocked:
            continue
        tried.append(model)
        try:
            raw = call(model)
        except Exception as exc:
            kind, wait = classify(exc)
            last_error = str(exc)[:500]
            kinds.append(kind)
            if wait:
                waits.append(wait)
            if kind is ErrorKind.MODEL_UNAVAILABLE:
                continue
            if kind is ErrorKind.DAILY_QUOTA:
                blocker.block(model, wait or DEFAULT_DAILY_BLOCK)
                continue
            if kind is ErrorKind.AUTH:
                return ChainOutcome(kind=kind, model=model, tried=tried, last_error=last_error)
            overload_seen += 1
            if overload_seen >= MAX_OVERLOAD_MODELS_PER_ATTEMPT:
                break
            continue

        try:
            value = validate(raw)
        except ValueError as exc:
            kinds.append(ErrorKind.BAD_OUTPUT)
            last_error = str(exc)[:500]
            continue
        return ChainOutcome(value=value, model=model, tried=tried)

    if ErrorKind.DAILY_QUOTA in kinds and not (set(kinds) & _TRANSIENT):
        retry_after = max(waits) if waits else DEFAULT_DAILY_BLOCK
        return ChainOutcome(kind=ErrorKind.DAILY_QUOTA, tried=tried,
                            retry_after=retry_after, last_error=last_error)
    if not tried:
        # Every model is blocked. Wait for the earliest real reset time.
        retry_after = min(blocked.values()) if blocked else DEFAULT_DAILY_BLOCK
        return ChainOutcome(kind=ErrorKind.DAILY_QUOTA, tried=tried,
                            retry_after=retry_after, last_error="all models blocked")
    return ChainOutcome(kind=_dominant(kinds, tried, blocked), tried=tried,
                        retry_after=max(waits) if waits else None, last_error=last_error)


@dataclass(frozen=True)
class Decision:
    action: Action
    status: str                 # 'completed' | 'pending' | 'failed'
    delay_seconds: int
    consume_attempt: bool
    error_code: Optional[str]
    message: Optional[str]


def failure(code: str) -> Decision:
    return Decision(Action.FAIL, "failed", 0, False, code, USER_MESSAGES[code])


def decide(outcome: ChainOutcome, failures_so_far: int) -> Decision:
    """The only place that turns an outcome into a state change.

    failures_so_far is the job's stored processing_attempts (consumed failures).
    """
    if outcome.ok:
        return Decision(Action.COMPLETE, "completed", 0, False, None, None)

    kind = outcome.kind
    if kind is ErrorKind.AUTH:
        return failure("AI_KEY_REJECTED")
    if kind is ErrorKind.MODEL_UNAVAILABLE:
        return failure("AI_MODEL_UNAVAILABLE")
    if kind is ErrorKind.DAILY_QUOTA:
        wait = min(
            max(outcome.retry_after or DEFAULT_DAILY_BLOCK, QUOTA_WAIT_MIN),
            QUOTA_WAIT_MAX,
        )
        return Decision(Action.QUOTA_WAIT, "pending", wait, False,
                        "AI_DAILY_QUOTA", USER_MESSAGES["AI_DAILY_QUOTA"])

    if kind is ErrorKind.BAD_OUTPUT:
        code, exhausted_code = "AI_BAD_OUTPUT", "AI_BAD_OUTPUT"
    else:
        code, exhausted_code = "AI_BUSY", "AI_UNAVAILABLE"

    if failures_so_far + 1 >= MAX_TRANSIENT_ATTEMPTS:
        return failure(exhausted_code)

    delay = BACKOFF_SECONDS[min(failures_so_far, len(BACKOFF_SECONDS) - 1)]
    return Decision(Action.RETRY, "pending", delay, True, code, USER_MESSAGES[code])