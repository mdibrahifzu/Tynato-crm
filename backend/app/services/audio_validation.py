import logging
from pathlib import Path

from fastapi import HTTPException, UploadFile

from app.services.audio_config import AUDIO_MAX_FILENAME_LENGTH, AUDIO_MAX_FILE_SIZE_BYTES

log = logging.getLogger("tynato.upload")

# Extension is only a hint. Content decides the format.
EXTENSION_TO_FORMAT = {
    ".mp3": "mp3",
    ".wav": "wav",
    ".m4a": "m4a",
    ".aac": "aac",
    ".ogg": "ogg",
    ".flac": "flac",
    ".webm": "webm",
}

FORMAT_TO_MIME = {
    "mp3": "audio/mpeg",
    "wav": "audio/wav",
    "aiff": "audio/aiff",
    "aac": "audio/aac",
    "m4a": "audio/mp4",
    "ogg": "audio/ogg",
    "opus": "audio/ogg",
    "flac": "audio/flac",
    "webm": "audio/webm",
    "amr": "audio/amr",
    "wma": "audio/x-ms-wma",
}

_WMA_GUID = b"\x30\x26\xb2\x75\x8e\x66\xcf\x11"
_EBML = b"\x1a\x45\xdf\xa3"


def sanitize_filename(filename: str) -> str:
    filename = (filename or "").strip()
    if not filename or filename in {".", ".."}:
        raise HTTPException(status_code=400, detail="Invalid filename.")
    if len(filename) > AUDIO_MAX_FILENAME_LENGTH:
        raise HTTPException(status_code=400, detail="Filename is too long.")
    if any(char in filename for char in "\x00\r\n/\\"):
        raise HTTPException(status_code=400, detail="Invalid filename.")
    return filename


def _skip_id3(data: bytes) -> bytes:
    """Drop a leading ID3v2 tag and any zero padding after it."""
    if len(data) >= 10 and data[:3] == b"ID3":
        size = (
            (data[6] & 0x7F) << 21
            | (data[7] & 0x7F) << 14
            | (data[8] & 0x7F) << 7
            | (data[9] & 0x7F)
        )
        return data[10 + size:].lstrip(b"\x00")
    return data


def detect_format(data: bytes) -> str | None:
    """Identify the audio container from its bytes. Returns a key of FORMAT_TO_MIME or None."""
    if len(data) < 12:
        return None
    if data[:4] == b"RIFF" and data[8:12] == b"WAVE":
        return "wav"
    if data[:4] == b"FORM" and data[8:12] in (b"AIFF", b"AIFC"):
        return "aiff"
    if data[:4] == b"OggS":
        return "opus" if b"OpusHead" in data[:256] else "ogg"
    if data[:4] == b"fLaC":
        return "flac"
    if data[:4] == _EBML:
        return "webm"
    if data[4:8] == b"ftyp":
        return "m4a"
    if data[:5] == b"#!AMR":
        return "amr"
    if data[:8] == _WMA_GUID:
        return "wma"

    body = _skip_id3(data)
    if len(body) >= 2 and body[0] == 0xFF:
        # ADTS (raw AAC): layer bits must be 00.
        if (body[1] & 0xF6) == 0xF0:
            return "aac"
        # MPEG Layer III (MP3): sync bits set and layer bits equal 01.
        if (body[1] & 0xE0) == 0xE0 and (body[1] & 0x06) == 0x02:
            return "mp3"
    return None


def validate_upload_metadata(file: UploadFile) -> tuple[str, str, int, str]:
    filename = sanitize_filename(file.filename or "")
    extension = Path(filename).suffix.lower()

    if extension not in EXTENSION_TO_FORMAT:
        raise HTTPException(status_code=400, detail="Unsupported audio file type.")

    try:
        file.file.seek(0, 2)
        size = file.file.tell()
        file.file.seek(0)
    except Exception as exc:
        raise HTTPException(status_code=400, detail="Could not inspect uploaded file.") from exc

    if size <= 0:
        raise HTTPException(status_code=400, detail="Audio file is empty.")
    if size > AUDIO_MAX_FILE_SIZE_BYTES:
        raise HTTPException(
            status_code=413,
            detail=f"Audio file is too large. Maximum size is {AUDIO_MAX_FILE_SIZE_BYTES // (1024 * 1024)} MB.",
        )

    # The browser's MIME label is not trusted. It is replaced by the detected type.
    declared = (file.content_type or "").split(";", 1)[0].strip().lower()
    return filename, extension, size, declared


def validate_audio_signature(data: bytes, declared_mime: str | None = None) -> str:
    """Check the content and return the canonical MIME type for storage and Gemini."""
    fmt = detect_format(data)
    if fmt is None:
        log.warning("Rejected upload: head=%s", data[:12].hex())
        raise HTTPException(
            status_code=400,
            detail="The file is not a recognised audio file. Check that it is not corrupt.",
        )
    return FORMAT_TO_MIME[fmt]