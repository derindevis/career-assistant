"""Password hashing and short-lived signed bearer tokens using only the standard library."""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import secrets
import time
from dataclasses import dataclass

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from backend.app.database import store
from backend.app.settings import get_settings


TOKEN_TTL_SECONDS = 60 * 60 * 12
_bearer = HTTPBearer(auto_error=False)


@dataclass(frozen=True)
class CurrentUser:
    id: str
    username: str


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=2**14, r=8, p=1)
    return f"scrypt$16384${_b64(salt)}${_b64(digest)}"


def verify_password(password: str, encoded: str) -> bool:
    try:
        algorithm, work_factor, salt_text, digest_text = encoded.split("$", 3)
        if algorithm != "scrypt" or work_factor != "16384":
            return False
        expected = _decode_b64(digest_text)
        actual = hashlib.scrypt(password.encode("utf-8"), salt=_decode_b64(salt_text), n=2**14, r=8, p=1)
        return hmac.compare_digest(actual, expected)
    except (ValueError, TypeError):
        return False


def create_access_token(user: CurrentUser) -> str:
    payload = {"sub": user.id, "username": user.username, "exp": int(time.time()) + TOKEN_TTL_SECONDS}
    encoded_payload = _b64(json.dumps(payload, separators=(",", ":")).encode("utf-8"))
    signature = hmac.new(get_settings().secret_key.encode("utf-8"), encoded_payload.encode("ascii"), hashlib.sha256).digest()
    return f"{encoded_payload}.{_b64(signature)}"


def require_user(credentials: HTTPAuthorizationCredentials | None = Depends(_bearer)) -> CurrentUser:
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Sign in is required.", headers={"WWW-Authenticate": "Bearer"})
    try:
        payload_text, signature_text = credentials.credentials.split(".", 1)
        expected_signature = hmac.new(get_settings().secret_key.encode("utf-8"), payload_text.encode("ascii"), hashlib.sha256).digest()
        received_signature = _decode_b64(signature_text)
        if not hmac.compare_digest(expected_signature, received_signature):
            raise ValueError("Invalid signature")
        payload = json.loads(_decode_b64(payload_text).decode("utf-8"))
        if not isinstance(payload.get("sub"), str) or not isinstance(payload.get("username"), str) or int(payload.get("exp", 0)) < time.time():
            raise ValueError("Expired or incomplete token")
        user = store.get_user_by_id(payload["sub"])
        if user is None or user["username"] != payload["username"]:
            raise ValueError("Unknown user")
        return CurrentUser(id=user["id"], username=user["username"])
    except (ValueError, TypeError, UnicodeDecodeError, json.JSONDecodeError):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Your sign-in session is invalid or expired.", headers={"WWW-Authenticate": "Bearer"}) from None


def _b64(value: bytes) -> str:
    return base64.urlsafe_b64encode(value).decode("ascii").rstrip("=")


def _decode_b64(value: str) -> bytes:
    return base64.urlsafe_b64decode(value + "=" * (-len(value) % 4))
