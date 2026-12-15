"""Password hashing and standards-compliant short-lived HS256 JWT session cookies."""

from __future__ import annotations

import base64
import hashlib
import hmac
import secrets
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

import jwt
from fastapi import HTTPException, Request, status

from backend.app.database import store
from backend.app.settings import get_settings


TOKEN_TTL_SECONDS = 60 * 60 * 12
JWT_ALGORITHM = "HS256"
SESSION_COOKIE_NAME = "hermes_session"
_COMMON_WEAK_PASSWORDS = frozenset(
    {
        "password",
        "password1",
        "password123",
        "12345678",
        "123456789",
        "qwerty123",
        "iloveyou",
        "admin123",
        "welcome1",
        "letmein1",
        "football",
    }
)


@dataclass(frozen=True)
class CurrentUser:
    id: str
    username: str
    token_version: int = 0
    expires_at: int | None = None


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


def verify_login_password(password: str, encoded: str | None) -> bool:
    """Always run one scrypt verification to keep unknown-username timing indistinguishable."""
    return verify_password(password, encoded or _DUMMY_PASSWORD_HASH)


def validate_password_strength(password: str, username: str) -> None:
    lowered = password.lower()
    if lowered == username.lower():
        raise ValueError("Password must not match your username.")
    if lowered in _COMMON_WEAK_PASSWORDS:
        raise ValueError("That password is too common. Choose a less predictable password.")


def create_access_token(user: CurrentUser) -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "sub": user.id,
        "username": user.username,
        "ver": user.token_version,
        "iat": now,
        "exp": now + timedelta(seconds=TOKEN_TTL_SECONDS),
    }
    return jwt.encode(payload, get_settings().secret_key, algorithm=JWT_ALGORITHM)


def require_user(request: Request) -> CurrentUser:
    token = request.cookies.get(SESSION_COOKIE_NAME)
    if not token:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Sign in is required.")
    try:
        payload = jwt.decode(token, get_settings().secret_key, algorithms=[JWT_ALGORITHM], options={"require": ["sub", "username", "exp"]})
        if not isinstance(payload.get("sub"), str) or not isinstance(payload.get("username"), str):
            raise jwt.InvalidTokenError("Incomplete token")
        user = store.get_user_by_id(payload["sub"])
        token_version = int(user.get("token_version", 0)) if user is not None else 0
        if user is None or user["username"] != payload["username"] or int(payload.get("ver", 0)) != token_version:
            raise ValueError("Unknown or revoked user")
        return CurrentUser(id=user["id"], username=user["username"], token_version=token_version, expires_at=int(payload["exp"]))
    except (jwt.InvalidTokenError, ValueError, TypeError):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Your sign-in session is invalid or expired.") from None


def _b64(value: bytes) -> str:
    return base64.urlsafe_b64encode(value).decode("ascii").rstrip("=")


def _decode_b64(value: str) -> bytes:
    return base64.urlsafe_b64decode(value + "=" * (-len(value) % 4))


# Verified when a username does not exist so unknown usernames and wrong passwords
# still pay one scrypt verification and cannot be distinguished by response time.
_DUMMY_PASSWORD_HASH = hash_password("timing-equalizer-not-a-real-password")
