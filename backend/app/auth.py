import os

from clerk_backend_api import AuthenticateRequestOptions, authenticate_request
from fastapi import HTTPException, Request
from clerk_backend_api import Clerk

AUTHORIZED_PARTIES = [
    o.strip() for o in os.environ.get("ALLOWED_ORIGINS", "http://localhost:3000").split(",")
]

def require_user(request: Request) -> str:
    """Returns the caller's Clerk user ID, or rejects with 401."""
    state = authenticate_request(
        request,
        AuthenticateRequestOptions(
            secret_key=os.environ["CLERK_SECRET_KEY"],
            authorized_parties=AUTHORIZED_PARTIES,
            accepts_token=["session_token"],
        ),
    )
    if not state.is_signed_in or not state.payload:
        reason = state.reason.name if state.reason else "UNKNOWN"
        raise HTTPException(status_code=401, detail=f"Not signed in: {reason}")
    return state.payload["sub"]

def fetch_primary_email(clerk_user_id: str) -> str | None:
    """Asks Clerk for the user's primary email, lowercased."""
    with Clerk(bearer_auth=os.environ["CLERK_SECRET_KEY"]) as clerk:
        user = clerk.users.get(user_id=clerk_user_id)
    for item in user.email_addresses or []:
        if item.id == user.primary_email_address_id:
            return item.email_address.lower()
    return None