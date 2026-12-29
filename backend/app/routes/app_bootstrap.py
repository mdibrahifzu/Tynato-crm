from fastapi import APIRouter, Depends
from app.dependencies import get_current_user

router = APIRouter(tags=["App"])


@router.get("/app/bootstrap")
def app_bootstrap(current_user=Depends(get_current_user)):
    team = current_user["_team"]
    return {
        "session": {
            "user_id": str(current_user["id"]),
            "email": current_user["email"],
            "full_name": current_user["full_name"],
            "role": current_user["role"],
            "platform_role": current_user["platform_role"],
            "is_super_admin": current_user["platform_role"] == "super_admin",
            "is_sales_scheduler": bool(current_user["is_sales_scheduler"]),
            "team": None if team is None else {
                "team_id": str(team["team_id"]),
                "team_name": team["team_name"],
                "team_role": team["team_role"],
                "team_status": team["team_status"],
            },
        },
        "modules": {
            key: module.get("enabled") is True
            for key, module in current_user["_modules"].items()
        },
        "pending_membership": current_user["_pending"] is not None,
    }