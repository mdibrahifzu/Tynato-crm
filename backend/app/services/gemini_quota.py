from sqlalchemy import text

from app.database import SessionLocal


class DbBlocker:
    """Daily-quota blocks for one API key. Shared by all processes."""

    def __init__(self, key_fp: str):
        self.key_fp = key_fp

    def blocked_map(self, models) -> dict[str, int]:
        db = SessionLocal()
        try:
            rows = db.execute(
                text("""
                    SELECT model,
                           GREATEST(1, CEIL(EXTRACT(EPOCH FROM (blocked_until - now()))))::int
                    FROM public.gemini_model_blocks
                    WHERE key_fp = :fp
                      AND model = ANY(CAST(:models AS text[]))
                      AND blocked_until > now()
                """),
                {"fp": self.key_fp, "models": list(models)},
            ).all()
            return {row[0]: int(row[1]) for row in rows}
        finally:
            db.close()

    def block(self, model: str, seconds: int) -> None:
        db = SessionLocal()
        try:
            db.execute(
                text("""
                    INSERT INTO public.gemini_model_blocks (key_fp, model, blocked_until)
                    VALUES (:fp, :m, now() + make_interval(secs => :s))
                    ON CONFLICT (key_fp, model) DO UPDATE
                    SET blocked_until = greatest(
                        public.gemini_model_blocks.blocked_until,
                        excluded.blocked_until)
                """),
                {"fp": self.key_fp, "m": model, "s": int(seconds)},
            )
            db.commit()
        finally:
            db.close()