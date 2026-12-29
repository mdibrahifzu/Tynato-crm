import subprocess
import tempfile
from pathlib import Path

from app.services.audio_validation import FORMAT_TO_MIME, detect_format

# Formats Gemini reads without conversion.
GEMINI_NATIVE = {"mp3", "wav", "aiff", "aac", "ogg", "flac"}
FFMPEG_TIMEOUT_SECONDS = 300


def to_gemini_native(data: bytes) -> tuple[bytes, str, str]:
    """Return (bytes, mime, extension) that Gemini accepts, converting if needed."""
    fmt = detect_format(data)
    if fmt is None:
        raise RuntimeError("Unrecognised audio format.")

    if fmt in GEMINI_NATIVE:
        ext = {"mp3": ".mp3", "wav": ".wav", "aiff": ".aiff", "aac": ".aac",
               "ogg": ".ogg", "flac": ".flac"}[fmt]
        return data, FORMAT_TO_MIME[fmt], ext

    # Some containers (M4A with the index at the end) cannot be piped, so use a file.
    with tempfile.NamedTemporaryFile(suffix=f".{fmt}") as src:
        src.write(data)
        src.flush()
        proc = subprocess.run(
            [
                "ffmpeg", "-hide_banner", "-loglevel", "error", "-y",
                "-i", src.name,
                "-vn", "-ac", "1", "-ar", "16000", "-b:a", "64k",
                "-f", "mp3", "pipe:1",
            ],
            capture_output=True,
            timeout=FFMPEG_TIMEOUT_SECONDS,
            check=False,
        )
    if proc.returncode != 0 or not proc.stdout:
        raise RuntimeError(f"Audio conversion failed for {fmt}.")
    return proc.stdout, "audio/mpeg", ".mp3"