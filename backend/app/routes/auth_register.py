import os

import httpx
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from app.password_policy import normalize_email, password_errors

router = APIRouter(prefix="/auth", tags=["Auth"])

SUPABASE_URL = os.getenv("SUPABASE_URL", "").strip().rstrip("/")
SERVICE_KEY = os.getenv("SUPABASE_SECRET_KEY", "").strip()


class RegisterRequest(BaseModel):
    full_name: str = Field(min_length=1, max_length=120)
    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=1, max_length=200)


@router.post("/register", status_code=201)
def register(payload: RegisterRequest):
    """Creates an account after validating the password on the server.

    Only this route uses the service key. The password is sent to Supabase
    and is never logged or stored by the CRM.
    """
    full_name = payload.full_name.strip()
    if not full_name:
        raise HTTPException(status_code=422, detail="Enter your full name.")

    email = normalize_email(payload.email)
    if email is None:
        raise HTTPException(status_code=422, detail="Enter a valid email address.")

    missing = password_errors(payload.password)
    if missing:
        raise HTTPException(
            status_code=422,
            detail={
                "message": "Password must include: " + ", ".join(missing) + ".",
                "missing": missing,
            },
        )

    if not SUPABASE_URL or not SERVICE_KEY:
        raise HTTPException(status_code=503, detail="Registration is not configured.")

    try:
        response = httpx.post(
            f"{SUPABASE_URL}/auth/v1/admin/users",
            headers={
                "apikey": SERVICE_KEY,
                "Authorization": f"Bearer {SERVICE_KEY}",
                "Content-Type": "application/json",
            },
            json={
                "email": email,
                "password": payload.password,
                "email_confirm": True,
                "user_metadata": {"full_name": full_name},
            },
            timeout=10,
        )
    except httpx.RequestError:
        raise HTTPException(status_code=502, detail="Could not reach the authentication service.")

    if response.status_code in (200, 201):
        return {"success": True}

    error_code = ""
    try:
        error_code = str(response.json().get("error_code", ""))
    except ValueError:
        pass

    # Log the status and error code only, never the request body.
    print(f"[auth/register] supabase status={response.status_code} code={error_code}", flush=True)

    if error_code == "email_exists" or response.status_code == 409:
        raise HTTPException(
            status_code=409,
            detail="An account with this email already exists. Sign in instead.",
        )
    if error_code == "weak_password":
        raise HTTPException(
            status_code=422,
            detail="That password does not meet the security requirements.",
        )
    raise HTTPException(status_code=502, detail="Registration failed. Please try again.")