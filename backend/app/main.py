import logging
import os
import threading
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env", override=False)

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.component_signals_client import start_telemetry_worker, stop_telemetry_worker
from app.routes import dashboard_metrics, session
from app.routes.app_bootstrap import router as app_bootstrap_router
from app.routes.audio import router as audio_router
from app.routes.auth_register import router as auth_register_router
from app.routes.business_settings import router as business_settings_router
from app.routes.custom_leads import router as custom_leads_router
from app.routes.dashboard import router as dashboard_router
from app.routes.email_recipients import router as email_recipients_router
from app.routes.export import router as export_router
from app.routes.follow_ups import router as follow_ups_router
from app.routes.invoice import router as invoice_router
from app.routes.leads import router as leads_router
from app.routes.leads_upload import router as leads_upload_router
from app.routes.lead_picker import router as lead_picker_router
from app.routes.lead_status import router as lead_status_router
from app.routes.modules import router as modules_router
from app.routes.notifications import router as notifications_router
from app.routes.profile import router as profile_router
from app.routes.search import router as search_router
from app.routes.search_history import router as search_history_router
from app.routes.super_admin import router as super_admin_router
from app.routes.super_admin_modules import router as super_admin_modules_router
from app.routes.team import router as team_router
from app.routes.users import router as users_router
from app.routes.web_push import router as web_push_router
from app.sales_scheduling.routes import router as sales_scheduling_router
from app.workers.reminder_worker import main as reminder_loop
from app.routes.super_admin_integrations import router as super_admin_integrations_router
from app.routes.team_integrations import router as team_integrations_router

logger = logging.getLogger("tynato.main")

PRODUCTION = os.getenv("ENV", "").strip().lower() == "production"

app = FastAPI(
    docs_url=None if PRODUCTION else "/docs",
    redoc_url=None,
    openapi_url=None if PRODUCTION else "/openapi.json",
)


@app.exception_handler(RequestValidationError)
async def validation_error_handler(request: Request, exc: RequestValidationError):
    # Pydantic echoes submitted values in "input". On key routes that is a secret.
    return JSONResponse(
        status_code=422,
        content={"detail": [
            {"loc": e.get("loc"), "msg": e.get("msg"), "type": e.get("type")}
            for e in exc.errors()
        ]},
    )


@app.on_event("startup")
def start_background_workers():
    on = {"1", "true", "yes", "on"}

    try:
        start_telemetry_worker()
    except Exception:
        logger.exception("Component telemetry sender failed to start")

    if os.getenv("RUN_REMINDER_WORKER", "true").strip().lower() in on:
        threading.Thread(target=reminder_loop, daemon=True, name="reminder-worker").start()

    if (
        os.getenv("META_ENABLED", "false").strip().lower() in on
        and os.getenv("RUN_META_WORKER", "true").strip().lower() in on
    ):
        from app.meta.worker import run_forever as meta_loop

        threading.Thread(target=meta_loop, daemon=True, name="meta-worker").start()

    if os.getenv("RUN_EMAIL_WORKER", "true").strip().lower() in on:
        from app.services.email_sender import run_forever as email_loop

        threading.Thread(target=email_loop, daemon=True, name="email-worker").start()

    if os.getenv("RUN_PUSH_WORKER", "true").strip().lower() in on:
        try:
            from app.workers.web_push_worker import run_forever as push_loop

            threading.Thread(target=push_loop, daemon=True, name="web-push-worker").start()
        except Exception as exc:
            logger.warning("Web push worker not started: %r", exc)


@app.on_event("shutdown")
def stop_background_workers():
    try:
        stop_telemetry_worker()
    except Exception:
        logger.exception("Component telemetry sender failed to stop cleanly")


_CORS_ORIGINS = [
    o.strip()
    for o in os.getenv("CORS_ORIGINS", "https://crm.tynato.com").split(",")
    if o.strip()
]
if not PRODUCTION:
    _CORS_ORIGINS += ["http://localhost:3000", "http://127.0.0.1:3000"]

_CORS_ORIGINS = [
    o.strip()
    for o in os.getenv("CORS_ORIGINS", "https://crm.tynato.com").split(",")
    if o.strip()
]

# Development only: any localhost or 127.0.0.1 port, over http or https.
# Production never gets this regex.
_DEV_ORIGIN_REGEX = None if PRODUCTION else r"https?://(localhost|127\.0\.0\.1)(:\d+)?"

app.add_middleware(
    CORSMiddleware,
    allow_origins=_CORS_ORIGINS,
    allow_origin_regex=_DEV_ORIGIN_REGEX,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
    expose_headers=["X-Next-Cursor", "X-Invoice-Number", "X-Invoice-Id", "Content-Disposition"],
    max_age=86400,
)

for router in (
    profile_router,
    dashboard_metrics.router,
    session.router,
    search_router,
    leads_router,
    lead_picker_router,
    modules_router,
    super_admin_modules_router,
    leads_upload_router,
    dashboard_router,
    export_router,
    search_history_router,
    users_router,
    lead_status_router,
    team_router,
    team_integrations_router,
    notifications_router,
    super_admin_router,
    super_admin_integrations_router,
    audio_router,
    invoice_router,
    business_settings_router,
    custom_leads_router,
    web_push_router,
    follow_ups_router,
    sales_scheduling_router,
    app_bootstrap_router,
    auth_register_router,
    email_recipients_router,
):
    app.include_router(router)


@app.get("/")
def root():
    return {"message": "Tynato CRM API Running"}


if os.getenv("META_ENABLED", "false").strip().lower() in {"1", "true", "yes", "on"}:
    from app.meta.routes import router as meta_router
    from app.meta.webhooks import router as meta_webhook_router

    app.include_router(meta_router)
    app.include_router(meta_webhook_router)