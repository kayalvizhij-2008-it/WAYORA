"""Security helpers: salted password hashing, session validation, and sliding-window rate limits."""

from __future__ import annotations

import hashlib
import hmac
import secrets
import time
from collections import defaultdict, deque
from typing import Deque

from fastapi import HTTPException, Request


def hash_password(password: str) -> str:
    """Create a salted scrypt password digest formatted as `salt$hex`."""
    salt = secrets.token_hex(16)
    digest = hashlib.scrypt(
        password.encode("utf-8"),
        salt=salt.encode("utf-8"),
        n=16384,
        r=8,
        p=1,
    ).hex()
    return f"{salt}${digest}"


def verify_password(password: str, stored_hash: str) -> bool:
    if "$" not in stored_hash:
        return False
    salt, expected = stored_hash.split("$", 1)
    candidate = hashlib.scrypt(
        password.encode("utf-8"),
        salt=salt.encode("utf-8"),
        n=16384,
        r=8,
        p=1,
    ).hex()
    return hmac.compare_digest(candidate, expected)


class SlidingWindowLimiter:
    """Lightweight per-key rate limiter for voice, upload, and write endpoints."""

    def __init__(self) -> None:
        self._buckets: dict[str, Deque[float]] = defaultdict(deque)

    def check(self, key: str, limit: int, window_s: float = 60.0) -> None:
        now = time.monotonic()
        q = self._buckets[key]
        cutoff = now - window_s
        while q and q[0] < cutoff:
            q.popleft()
        if len(q) >= limit:
            raise HTTPException(
                status_code=429,
                detail=f"Rate limit exceeded ({limit} requests per {int(window_s)}s). Please wait briefly.",
            )
        q.append(now)

    def reset(self) -> None:
        self._buckets.clear()


rate_limiter = SlidingWindowLimiter()


def extract_client_key(request: Request, scope: str = "global") -> str:
    host = request.client.host if request.client else "local"
    session_hdr = request.headers.get("X-Wayora-Session") or ""
    auth_hdr = request.headers.get("Authorization") or ""
    ident = session_hdr[:24] or auth_hdr[:24] or host
    return f"{scope}:{ident}"
