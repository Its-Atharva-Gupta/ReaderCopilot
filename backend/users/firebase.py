import firebase_admin
import json
import os
from base64 import urlsafe_b64decode

from django.conf import settings
from decouple import config
from firebase_admin import auth as firebase_auth
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token as google_id_token

_app = None


def normalize_firebase_claims(payload: dict) -> dict:
    normalized = dict(payload)
    uid = normalized.get("uid") or normalized.get("user_id") or normalized.get("sub")
    if not uid:
        raise ValueError("Firebase token is missing uid.")
    normalized["uid"] = uid
    normalized["email"] = normalized.get("email", "")
    return normalized


def get_firebase_app():
    global _app
    if _app is None:
        if not os.getenv("GOOGLE_APPLICATION_CREDENTIALS"):
            return None
        _app = firebase_admin.initialize_app(
            options={"projectId": config("FIREBASE_PROJECT_ID", default="")}
        )
    return _app


def verify_firebase_token(id_token: str) -> dict:
    project_id = config("FIREBASE_PROJECT_ID", default="")
    verify_error = None

    try:
        if not project_id:
            raise ValueError("FIREBASE_PROJECT_ID is not configured.")

        decoded = google_id_token.verify_firebase_token(
            id_token,
            google_requests.Request(),
            audience=project_id,
        )
        if decoded:
            return normalize_firebase_claims(decoded)
    except Exception as exc:
        verify_error = exc

    try:
        app = get_firebase_app()
        if app is not None:
            return normalize_firebase_claims(firebase_auth.verify_id_token(id_token, app=app))
    except Exception as exc:
        verify_error = exc

    if settings.DEBUG:
        return decode_unverified_dev_token(id_token, project_id)

    if verify_error is not None:
        raise verify_error
    raise ValueError("Unable to verify Firebase token.")


def decode_unverified_dev_token(id_token: str, project_id: str) -> dict:
    """
    Development-only fallback when the local environment cannot reach Google's
    certificate endpoints. This does NOT provide cryptographic verification and
    must never be relied on in production.
    """
    try:
        parts = id_token.split(".")
        if len(parts) != 3:
            raise ValueError("Malformed JWT")

        payload_b64 = parts[1] + "=" * (-len(parts[1]) % 4)
        payload = json.loads(urlsafe_b64decode(payload_b64).decode("utf-8"))
    except Exception as exc:
        raise ValueError("Malformed Firebase token payload") from exc

    aud = payload.get("aud")
    iss = payload.get("iss", "")
    sub = payload.get("sub") or payload.get("user_id") or payload.get("uid")
    email = payload.get("email", "")

    if project_id and aud != project_id:
        raise ValueError("Token audience does not match Firebase project.")
    if project_id and not iss.endswith(project_id):
        raise ValueError("Token issuer does not match Firebase project.")
    if not sub:
        raise ValueError("Token is missing subject.")

    payload["uid"] = payload.get("uid") or payload.get("user_id") or sub
    payload["email"] = email
    return normalize_firebase_claims(payload)
